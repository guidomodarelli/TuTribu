/** Postgres store of partner notices, subscribers and the academy access they grant. @module postgres-partner-membership-repository */
import "server-only";
import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import type { RequestDatabase } from "@/src/modules/shared/infrastructure/database/server-database-client";
import {
  PARTNER_MEMBERSHIP_EVENT_OUTCOME,
  PARTNER_MEMBERSHIP_GRANT_SOURCE_PREFIX,
  PARTNER_MEMBERSHIP_GRANT_SOURCE_SEPARATOR,
  PARTNER_MEMBERSHIP_JOINED_VIA,
  type PartnerMembershipEventOutcome,
} from "@/src/modules/partner-memberships/constants/partner-memberships";
import {
  PARTNER_MEMBERSHIP_ERROR_CODE,
  PartnerMembershipError,
} from "@/src/modules/partner-memberships/domain/errors/partner-membership-error";
import type {
  PartnerMembershipRepository,
  RecordPartnerMembershipEventCommand,
  RecordPartnerMembershipEventResult,
} from "@/src/modules/partner-memberships/domain/repositories/partner-membership-repository";
import { decidePartnerMembershipChange } from "@/src/modules/partner-memberships/domain/services/partner-membership-decision";
import { resolveAccessEndsAt } from "@/src/modules/partner-memberships/domain/services/partner-membership-period";
import { ACCESS_GRANT_SOURCE_TYPE, PRODUCT_KEY, TRIBE_ACCESS_MODEL } from "@/src/modules/product-access/constants/product-access";
import { insertAcademyGrantWithEnrollment } from "@/src/modules/product-access/infrastructure/repositories/academy-access-sql";
import { ACADEMY_MEMBERSHIP_ELIGIBILITY } from "@/src/modules/tribes/constants/academy-membership";
import { TRIBE_MEMBER_ROLE } from "@/src/modules/tribes/constants/tribe-member-role";
import { TRIBE_MEMBERSHIP_STATUS_REASON } from "@/src/modules/tribes/constants/tribe-page-access";
import {
  evaluateAcademyMembershipEligibility,
  type AcademyMembershipStateFacts,
} from "@/src/modules/tribes/domain/value-objects/academy-membership-eligibility";

/** Runs a callback inside one guarded transaction of the privileged connection. */
export type PartnerMembershipTransactionRunner = <T>(callback: (database: RequestDatabase) => Promise<T>) => Promise<T>;

/** Kind of grant source: one per applied notice, or one per paid period claimed at sign-in. */
const GRANT_SOURCE_KIND = { event: "event", claim: "claim" } as const;

type PartnerRow = { id: string; tribe_id: string; grace_days: number; now: string };
type MembershipRow = {
  id: string; tribe_id: string; user_id: string | null; paid_until: string | null; canceled_at: string | null;
  revoked_at: string | null; last_event_at: string | null; grace_days: number;
};
type StoredMembershipRow = MembershipRow & { email: string };
type MemberRow = {
  id: string; role: AcademyMembershipStateFacts["role"]; status: AcademyMembershipStateFacts["status"];
  status_reason: string; commercial_recovery_status: AcademyMembershipStateFacts["commercialRecoveryStatus"];
};

const toDate = (value: string | null): Date | null => (value === null ? null : new Date(value));

/**
 * @param membershipId - Partner subscriber.
 * @param parts - Kind and unique suffix of the grant.
 * @returns Grant source key, `partner:<membershipId>:<kind>:<suffix>`.
 */
function buildGrantSourceKey(membershipId: string, ...parts: string[]): string {
  return [PARTNER_MEMBERSHIP_GRANT_SOURCE_PREFIX, membershipId, ...parts].join(PARTNER_MEMBERSHIP_GRANT_SOURCE_SEPARATOR);
}

/**
 * @param membershipId - Partner subscriber.
 * @returns LIKE pattern matching every grant of that subscriber (uuids contain no LIKE wildcards).
 */
function buildGrantSourcePattern(membershipId: string): string {
  return `${buildGrantSourceKey(membershipId)}${PARTNER_MEMBERSHIP_GRANT_SOURCE_SEPARATOR}%`;
}

/**
 * Resolves the TuTribu account of a pending subscriber: only an account whose email is verified.
 * @param database - Current transaction.
 * @param email - Normalized email sent by the partner.
 * @returns The account id, or null when no verified account has that email.
 */
async function findVerifiedUserByEmail(database: RequestDatabase, email: string): Promise<string | null> {
  const rows = (await database.execute<{ id: string }>(sql`
    select id from public."user" where lower(email)=${email} and "emailVerified" order by "createdAt" limit 1
  `)).rows;
  return rows[0]?.id ?? null;
}

/**
 * Makes a covered subscriber a basic tribemate (when allowed) and writes the academy grant of its paid period.
 * Under admission control the membership consumes a partner membership effect, the only way the source guard
 * accepts a new member that did not come through an admission or a payment.
 * @param database - Current transaction (owner connection).
 * @param membership - Locked subscriber with its user and paid period.
 * @param grantSourceKey - Idempotency key of the grant to write.
 * @param now - Database clock of this transaction.
 * @returns What the access step did.
 */
async function applyPartnerAccess(
  database: RequestDatabase,
  membership: { id: string; tribeId: string; userId: string; paidUntil: Date | null; graceDays: number },
  grantSourceKey: string,
  now: Date
): Promise<PartnerMembershipEventOutcome> {
  if (!membership.paidUntil) return PARTNER_MEMBERSHIP_EVENT_OUTCOME.expired;
  const endsAt = resolveAccessEndsAt(membership.paidUntil, membership.graceDays);
  if (endsAt.getTime() <= now.getTime()) return PARTNER_MEMBERSHIP_EVENT_OUTCOME.expired;

  const tribe = (await database.execute<{ access_model: string | null; protected: boolean }>(sql`
    select settings.access_model, public.tribe_admission_control_is_active(tribe.id) as protected
    from public.tribes tribe left join public.tribe_academy_settings settings on settings.tribe_id=tribe.id
    where tribe.id=${membership.tribeId} for update of tribe
  `)).rows[0];
  if (tribe?.access_model !== TRIBE_ACCESS_MODEL.academy) return PARTNER_MEMBERSHIP_EVENT_OUTCOME.tribeUnavailable;

  const member = (await database.execute<MemberRow>(sql`
    select id, role, status, status_reason, commercial_recovery_status from public.tribe_members
    where tribe_id=${membership.tribeId} and user_id=${membership.userId} for update
  `)).rows[0] ?? null;
  const eligibility = evaluateAcademyMembershipEligibility(member ? {
    role: member.role, status: member.status, statusReason: member.status_reason, commercialRecoveryStatus: member.commercial_recovery_status,
  } : null);
  if (eligibility.outcome === ACADEMY_MEMBERSHIP_ELIGIBILITY.blocked) return PARTNER_MEMBERSHIP_EVENT_OUTCOME.blocked;

  if (eligibility.outcome !== ACADEMY_MEMBERSHIP_ELIGIBILITY.alreadyMember) {
    const memberId = member?.id ?? randomUUID();
    const effectId = tribe.protected ? randomUUID() : null;
    if (effectId) {
      await database.execute(sql`
        insert into public.partner_membership_effects(id, partner_membership_id, tribe_id, user_id, member_id, target_status)
        values (${effectId}, ${membership.id}, ${membership.tribeId}, ${membership.userId}, ${memberId}, ${eligibility.status})
      `);
    }
    if (member) {
      await database.execute(sql`
        update public.tribe_members set status=${eligibility.status}, status_reason=${TRIBE_MEMBERSHIP_STATUS_REASON.none},
          partner_membership_effect_id=coalesce(${effectId}::uuid, partner_membership_effect_id)
        where id=${memberId}
      `);
    } else {
      await database.execute(sql`
        insert into public.tribe_members(id, tribe_id, user_id, role, status, status_reason, joined_via, partner_membership_effect_id)
        values (${memberId}, ${membership.tribeId}, ${membership.userId}, ${TRIBE_MEMBER_ROLE.tribemate}, ${eligibility.status},
          ${TRIBE_MEMBERSHIP_STATUS_REASON.none}, ${PARTNER_MEMBERSHIP_JOINED_VIA}, ${effectId})
      `);
    }
  }

  await insertAcademyGrantWithEnrollment(database, {
    createdBy: null,
    endsAt,
    sourceKey: grantSourceKey,
    sourceType: ACCESS_GRANT_SOURCE_TYPE.partnerSubscription,
    startsAt: null,
    tribeId: membership.tribeId,
    userId: membership.userId,
  });
  return PARTNER_MEMBERSHIP_EVENT_OUTCOME.applied;
}

/**
 * Revokes every academy grant written for one subscriber; access ends now, without grace.
 * @param database - Current transaction.
 * @param membership - Subscriber whose grants are revoked.
 */
async function revokePartnerGrants(database: RequestDatabase, membership: { id: string; tribeId: string }): Promise<void> {
  await database.execute(sql`
    update public.member_access_grants set revoked_at=now()
    where tribe_id=${membership.tribeId} and product_key=${PRODUCT_KEY.academy}
      and source_type=${ACCESS_GRANT_SOURCE_TYPE.partnerSubscription}
      and source_key like ${buildGrantSourcePattern(membership.id)} and revoked_at is null
  `);
}

/**
 * Picks the email used to resolve the subscriber's account: an ignored notice, or one older than the
 * last applied notice, keeps the stored email so a delayed delivery cannot redirect an unclaimed membership.
 * @param stored - Subscriber as stored before this notice.
 * @param command - Notice being recorded.
 * @param effect - Decision taken for the notice.
 * @returns The email to persist and resolve.
 */
function resolveMembershipEmail(
  stored: StoredMembershipRow,
  command: Pick<RecordPartnerMembershipEventCommand, "email" | "occurredAt">,
  effect: ReturnType<typeof decidePartnerMembershipChange>["effect"]
): string {
  const lastEventAt = toDate(stored.last_event_at);
  const isNewest = lastEventAt === null || command.occurredAt.getTime() >= lastEventAt.getTime();
  return effect !== "stale" && isNewest ? command.email : stored.email;
}

/** Store of partner notices on the privileged owner connection (machine-to-machine, no session). */
export class PostgresPartnerMembershipRepository implements PartnerMembershipRepository {
  /** @param runInTransaction - Guarded transaction runner of the owner connection. */
  constructor(private readonly runInTransaction: PartnerMembershipTransactionRunner) {}

  /** @inheritdoc */
  async recordEvent(command: RecordPartnerMembershipEventCommand): Promise<RecordPartnerMembershipEventResult> {
    try {
      return await this.runInTransaction(async (database) => {
        const partner = (await database.execute<PartnerRow>(sql`
          select id, tribe_id, grace_days, now()::text as now from public.membership_partners where slug=${command.partnerSlug} and enabled
        `)).rows[0];
        if (!partner) return { status: "unknown_partner" };

        // The unique (partner, webhook id) key serializes a concurrent retry: it waits here and then sees the row.
        const event = (await database.execute<{ id: string }>(sql`
          insert into public.partner_membership_events(partner_id, webhook_id, event_type, occurred_at, paid_until, outcome)
          values (${partner.id}, ${command.webhookId}, ${command.type}, ${command.occurredAt}, ${command.paidUntil}, ${PARTNER_MEMBERSHIP_EVENT_OUTCOME.stale})
          on conflict (partner_id, webhook_id) do nothing returning id
        `)).rows[0];
        if (!event) return { status: "duplicate" };

        await database.execute(sql`
          insert into public.partner_memberships(partner_id, tribe_id, external_id, email, last_event_at)
          values (${partner.id}, ${partner.tribe_id}, ${command.externalId}, ${command.email}, ${command.occurredAt})
          on conflict (partner_id, external_id) do nothing
        `);
        const stored = (await database.execute<StoredMembershipRow>(sql`
          select membership.id, membership.tribe_id, membership.user_id, membership.email, membership.paid_until::text, membership.canceled_at::text,
            membership.revoked_at::text, membership.last_event_at::text, ${partner.grace_days}::int as grace_days
          from public.partner_memberships membership where membership.partner_id=${partner.id} and membership.external_id=${command.externalId}
          for update
        `)).rows[0];
        if (!stored) throw new Error("partner membership row not resolved after upsert");

        const decision = decidePartnerMembershipChange({
          paidUntil: toDate(stored.paid_until), canceledAt: toDate(stored.canceled_at),
          revokedAt: toDate(stored.revoked_at), lastEventAt: toDate(stored.last_event_at),
        }, { type: command.type, occurredAt: command.occurredAt, paidUntil: command.paidUntil });
        const email = resolveMembershipEmail(stored, command, decision.effect);
        const userId = stored.user_id ?? (decision.effect === "stale" ? null : await findVerifiedUserByEmail(database, email));
        const next = decision.next;

        await database.execute(sql`
          update public.partner_memberships set email=${email}, user_id=${userId}, paid_until=${next.paidUntil},
            canceled_at=${next.canceledAt}, revoked_at=${next.revokedAt}, last_event_at=${next.lastEventAt ?? command.occurredAt}, updated_at=now()
          where id=${stored.id}
        `);

        let outcome: PartnerMembershipEventOutcome;
        if (decision.effect === "stale") outcome = PARTNER_MEMBERSHIP_EVENT_OUTCOME.stale;
        else if (decision.effect === "revoke") {
          await revokePartnerGrants(database, { id: stored.id, tribeId: stored.tribe_id });
          outcome = PARTNER_MEMBERSHIP_EVENT_OUTCOME.revoked;
        } else if (!userId) outcome = PARTNER_MEMBERSHIP_EVENT_OUTCOME.pendingAccount;
        else {
          outcome = await applyPartnerAccess(database, {
            id: stored.id, tribeId: stored.tribe_id, userId, paidUntil: next.paidUntil, graceDays: partner.grace_days,
          }, buildGrantSourceKey(stored.id, GRANT_SOURCE_KIND.event, event.id), new Date(partner.now));
        }

        await database.execute(sql`
          update public.partner_membership_events set outcome=${outcome}, partner_membership_id=${stored.id} where id=${event.id}
        `);
        return { status: "recorded", outcome };
      });
    } catch (error) {
      throw new PartnerMembershipError(PARTNER_MEMBERSHIP_ERROR_CODE.persistenceFailed, "recordEvent", { cause: error });
    }
  }

  /** @inheritdoc */
  async claimPendingForUser(userId: string): Promise<number> {
    try {
      return await this.runInTransaction(async (database) => {
        // Tribe order first: every claim takes the tribe locks of applyPartnerAccess in the same order, so two
        // accounts claiming memberships in the same tribes cannot deadlock.
        const pending = (await database.execute<MembershipRow & { now: string }>(sql`
          select membership.id, membership.tribe_id, membership.user_id, membership.paid_until::text, membership.canceled_at::text,
            membership.revoked_at::text, membership.last_event_at::text, partner.grace_days, now()::text as now
          from public.partner_memberships membership
          join public.membership_partners partner on partner.id=membership.partner_id
          join public."user" account on account.id=${userId} and account."emailVerified" and lower(account.email)=membership.email
          where membership.user_id is null and partner.enabled
          order by membership.tribe_id, membership.id
          for update of membership skip locked
        `)).rows;
        for (const membership of pending) {
          await database.execute(sql`update public.partner_memberships set user_id=${userId}, updated_at=now() where id=${membership.id}`);
          if (membership.revoked_at !== null) continue;
          const paidUntil = toDate(membership.paid_until);
          await applyPartnerAccess(database, {
            id: membership.id, tribeId: membership.tribe_id, userId, paidUntil, graceDays: membership.grace_days,
          }, buildGrantSourceKey(membership.id, GRANT_SOURCE_KIND.claim, String(paidUntil?.getTime() ?? 0)), new Date(membership.now));
        }
        return pending.length;
      });
    } catch (error) {
      throw new PartnerMembershipError(PARTNER_MEMBERSHIP_ERROR_CODE.persistenceFailed, "claimPendingForUser", { cause: error });
    }
  }
}
