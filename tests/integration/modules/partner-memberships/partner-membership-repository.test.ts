// @vitest-environment node
/** Exercises partner notices, pending claims and the partner membership source against an explicitly isolated Postgres branch. */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { createPostgresPool } from "@/src/modules/shared/infrastructure/database/postgres-pool";
import { runWithGuardedTransaction, type RequestDatabase } from "@/src/modules/shared/infrastructure/database/server-database-client";
import { PostgresPartnerMembershipRepository } from "@/src/modules/partner-memberships/infrastructure/repositories/postgres-partner-membership-repository";
import { processPartnerMembershipEvent, claimPendingPartnerMemberships } from "@/src/modules/partner-memberships/application/use-cases/manage-partner-memberships-use-cases";

const validationDatabaseUrl = process.env.ACADEMY_VALIDATION_DATABASE_URL;
const validationDatabaseHost = process.env.ACADEMY_VALIDATION_DATABASE_HOST;
const DAY_MILLISECONDS = 86_400_000;
const GRACE_DAYS = 10;

describe.skipIf(!validationDatabaseUrl)("partner membership notices", () => {
  let pool: ReturnType<typeof createPostgresPool>;
  let tribeId: string;
  let leaderId: string;
  let memberId: string;
  let partnerSlug: string;
  let userIds: string[];

  beforeAll(() => {
    if (!validationDatabaseHost || new URL(validationDatabaseUrl!).hostname !== validationDatabaseHost ||
      process.env.ACADEMY_VALIDATION_IS_EPHEMERAL !== "true") {
      throw new Error("Partner membership integration tests require an explicitly provisioned ephemeral database host.");
    }
    pool = createPostgresPool({ connectionString: validationDatabaseUrl!, operation: "partner-membership-validation" });
  });

  beforeEach(async () => {
    tribeId = randomUUID();
    leaderId = `partner-leader-${randomUUID()}`;
    memberId = `partner-member-${randomUUID()}`;
    partnerSlug = `partner-${randomUUID().slice(0, 8)}`;
    userIds = [leaderId, memberId];
    await pool.query('insert into public."user"(id,name,email,"emailVerified","createdAt","updatedAt") values($1,$2,$3,true,now(),now()),($4,$5,$6,true,now(),now())',
      [leaderId, "Líder ficticio", `${leaderId}@example.com`, memberId, "Integrante ficticio", `${memberId}@example.com`]);
    await pool.query("insert into public.tribes(id,name,slug,created_by) values($1,$2,$3,$4)", [tribeId, "Tribu ficticia", `partner-${randomUUID()}`, leaderId]);
    await pool.query("insert into public.tribe_members(tribe_id,user_id,role,status) values($1,$2,'leader','active')", [tribeId, leaderId]);
    await pool.query("insert into public.tribe_academy_settings(tribe_id,access_model,admission_enabled,sales_enabled) values($1,'academy',true,false)", [tribeId]);
    await pool.query("insert into public.membership_partners(slug,name,tribe_id,grace_days) values($1,'Partner ficticio',$2,$3)", [partnerSlug, tribeId, GRACE_DAYS]);
  });

  afterEach(async () => {
    await pool.query("delete from public.tribes where id=$1", [tribeId]);
    await pool.query('delete from public."user" where id=any($1)', [userIds]);
  });

  afterAll(async () => {
    await (pool as typeof pool | undefined)?.end();
  });

  /** The owner connection without a request identity, as `createPartnerMembershipModules` composes it. */
  function createUseCases() {
    const partnerMembershipRepository = new PostgresPartnerMembershipRepository(
      <Result>(work: (database: RequestDatabase) => Promise<Result>) => runWithGuardedTransaction(pool, work)
    );
    return {
      process: processPartnerMembershipEvent({ partnerMembershipRepository }),
      claim: claimPendingPartnerMemberships({ partnerMembershipRepository }),
    };
  }

  function notice(input: { type?: "membership.activated" | "membership.renewed" | "membership.canceled" | "membership.revoked"; email?: string; occurredAt?: Date; accessUntil?: Date | null; externalId?: string; webhookId?: string }) {
    return {
      partnerSlug,
      webhookId: input.webhookId ?? `msg_${randomUUID()}`,
      type: input.type ?? "membership.activated",
      occurredAt: input.occurredAt ?? new Date(),
      accessUntil: input.accessUntil ?? null,
      externalId: input.externalId ?? "customer-1",
      email: input.email ?? `${memberId}@example.com`,
    };
  }

  async function readMember(userId = memberId) {
    return (await pool.query("select role,status,status_reason,joined_via,partner_membership_effect_id from public.tribe_members where tribe_id=$1 and user_id=$2", [tribeId, userId])).rows[0];
  }

  async function readGrants(userId = memberId) {
    return (await pool.query("select source_type,ends_at,revoked_at from public.member_access_grants where tribe_id=$1 and user_id=$2 order by created_at", [tribeId, userId])).rows;
  }

  it("should admit a verified account as a tribemate with academy access until the paid date plus grace", async () => {
    const accessUntil = new Date(Date.now() + 20 * DAY_MILLISECONDS);

    const result = await createUseCases().process(notice({ accessUntil }));

    expect(result).toEqual({ status: "recorded", outcome: "applied" });
    expect(await readMember()).toMatchObject({ role: "tribemate", status: "active", status_reason: "none", joined_via: "partner_subscription", partner_membership_effect_id: null });
    const grants = await readGrants();
    expect(grants).toHaveLength(1);
    expect(grants[0].source_type).toBe("partner_subscription");
    expect(new Date(grants[0].ends_at).getTime()).toBe(accessUntil.getTime() + GRACE_DAYS * DAY_MILLISECONDS);
    expect((await pool.query("select 1 from public.member_product_enrollments where tribe_id=$1 and user_id=$2", [tribeId, memberId])).rowCount).toBe(1);
  });

  it("should answer a repeated delivery as a duplicate without writing again", async () => {
    const useCases = createUseCases();
    const first = notice({});

    await useCases.process(first);
    const repeated = await useCases.process(first);

    expect(repeated).toEqual({ status: "duplicate" });
    expect(await readGrants()).toHaveLength(1);
  });

  it("should consume a partner membership effect when the tribe is under admission control", async () => {
    // Activation requires its open policy in the same commit.
    const client = await pool.connect();
    try {
      await client.query("begin");
      await client.query("insert into public.academy_admission_policies(tribe_id,requires_whatsapp_number,mode,is_open,allow_common_exceptions,version,activated_at,changed_by_user_id) values($1,false,'manual_review',true,true,1,now(),$2)", [tribeId, leaderId]);
      await client.query("update public.tribes set admissions_control_activated_at=now() where id=$1", [tribeId]);
      await client.query("commit");
    } finally {
      client.release();
    }

    const result = await createUseCases().process(notice({}));

    expect(result).toEqual({ status: "recorded", outcome: "applied" });
    const member = await readMember();
    expect(member).toMatchObject({ role: "tribemate", status: "active" });
    const effect = (await pool.query("select applied_at,revoked_at from public.partner_membership_effects where id=$1", [member.partner_membership_effect_id])).rows[0];
    expect(effect.applied_at).not.toBeNull();
    expect(effect.revoked_at).toBeNull();
  });

  it("should keep a notice for an unknown email pending and grant it when that account signs in", async () => {
    const lateUserId = `partner-late-${randomUUID()}`;
    userIds.push(lateUserId);
    const useCases = createUseCases();

    const pending = await useCases.process(notice({ email: `${lateUserId}@Example.com ` }));
    expect(pending).toEqual({ status: "recorded", outcome: "pending_account" });

    await pool.query('insert into public."user"(id,name,email,"emailVerified","createdAt","updatedAt") values($1,$2,$3,true,now(),now())', [lateUserId, "Integrante tardío", `${lateUserId}@example.com`]);
    expect(await useCases.claim(lateUserId)).toBe(1);

    expect(await readMember(lateUserId)).toMatchObject({ role: "tribemate", status: "active" });
    expect(await readGrants(lateUserId)).toHaveLength(1);
    expect(await useCases.claim(lateUserId)).toBe(0);
  });

  it("should cut access on revocation and ignore an older activation delivered later", async () => {
    const useCases = createUseCases();
    const activatedAt = new Date(Date.now() - DAY_MILLISECONDS);
    await useCases.process(notice({ occurredAt: activatedAt }));

    const revoked = await useCases.process(notice({ type: "membership.revoked" }));
    const late = await useCases.process(notice({ occurredAt: new Date(activatedAt.getTime() + 1000) }));

    expect(revoked).toEqual({ status: "recorded", outcome: "revoked" });
    expect(late).toEqual({ status: "recorded", outcome: "stale" });
    expect((await readGrants()).every((grant) => grant.revoked_at !== null)).toBe(true);
  });

  it("should keep the stored email of an unclaimed subscriber when an older notice arrives late", async () => {
    const useCases = createUseCases();
    const newEmail = `pendiente-${randomUUID()}@example.com`;
    const renewedAt = new Date();
    await useCases.process(notice({ type: "membership.renewed", email: newEmail, occurredAt: renewedAt }));

    const late = await useCases.process(notice({ type: "membership.canceled", occurredAt: new Date(renewedAt.getTime() - DAY_MILLISECONDS) }));

    expect(late).toEqual({ status: "recorded", outcome: "stale" });
    const membership = (await pool.query("select email,user_id from public.partner_memberships where tribe_id=$1", [tribeId])).rows[0];
    expect(membership).toEqual({ email: newEmail, user_id: null });
    expect(await readGrants()).toHaveLength(0);
  });

  it("should not claim a pending membership of a partner disabled before the sign-in", async () => {
    const lateUserId = `partner-late-${randomUUID()}`;
    userIds.push(lateUserId);
    const useCases = createUseCases();
    await useCases.process(notice({ email: `${lateUserId}@example.com` }));
    await pool.query("update public.membership_partners set enabled=false where slug=$1", [partnerSlug]);
    await pool.query('insert into public."user"(id,name,email,"emailVerified","createdAt","updatedAt") values($1,$2,$3,true,now(),now())', [lateUserId, "Integrante tardío", `${lateUserId}@example.com`]);

    const claimed = await useCases.claim(lateUserId);

    expect(claimed).toBe(0);
    expect(await readMember(lateUserId)).toBeUndefined();
    expect(await readGrants(lateUserId)).toHaveLength(0);
  });

  it("should not admit an account blocked for conduct", async () => {
    await pool.query("insert into public.tribe_members(tribe_id,user_id,role,status,status_reason) values($1,$2,'tribemate','active','none')", [tribeId, memberId]);
    await pool.query("update public.tribe_members set status='blocked',status_reason='conduct_blocked' where tribe_id=$1 and user_id=$2", [tribeId, memberId]);

    const result = await createUseCases().process(notice({}));

    expect(result).toEqual({ status: "recorded", outcome: "blocked" });
    expect(await readMember()).toMatchObject({ status: "blocked", status_reason: "conduct_blocked" });
    expect(await readGrants()).toHaveLength(0);
  });

  it("should not grant access in a tribe that is not in academy mode", async () => {
    await pool.query("update public.tribe_academy_settings set access_model='legacy',admission_enabled=false where tribe_id=$1", [tribeId]);

    const result = await createUseCases().process(notice({}));

    expect(result).toEqual({ status: "recorded", outcome: "tribe_unavailable" });
    expect(await readMember()).toBeUndefined();
  });

  it("should reject a partner membership effect whose subscription already expired", async () => {
    await createUseCases().process(notice({ email: "nadie@example.com", occurredAt: new Date(Date.now() - 90 * DAY_MILLISECONDS) }));
    const membership = (await pool.query("select id from public.partner_memberships where tribe_id=$1", [tribeId])).rows[0];
    await pool.query("update public.partner_memberships set user_id=$2 where id=$1", [membership.id, memberId]);

    await expect(pool.query("insert into public.partner_membership_effects(partner_membership_id,tribe_id,user_id,member_id,target_status) values($1,$2,$3,$4,'active')",
      [membership.id, tribeId, memberId, randomUUID()])).rejects.toMatchObject({ code: "23514" });
  });

  it("should answer an unknown partner without storing anything", async () => {
    const result = await createUseCases().process({ ...notice({}), partnerSlug: "partner-inexistente" });

    expect(result).toEqual({ status: "unknown_partner" });
  });
});
