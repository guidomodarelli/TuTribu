/** Projects the partner membership tables; versioned SQL owns their checks, guards and owner-only RLS. @module partner-membership-schema */
import { sql } from "drizzle-orm";
import { PARTNER_DEFAULT_GRACE_DAYS } from "@/src/modules/partner-memberships/constants/partner-memberships";
import { boolean, check, foreignKey, index, integer, pgTable, text, timestamp, unique, uuid, type AnyPgColumn, type PgTableExtraConfigValue } from "drizzle-orm/pg-core";

/** Parent columns supplied by the shared schema composition. */
type PartnerMembershipSchemaParents = {
  tribes: { id: AnyPgColumn }; users: { id: AnyPgColumn };
  members: { id: AnyPgColumn; tribeId: AnyPgColumn; userId: AnyPgColumn };
};

const timestampColumn = (name: string) => timestamp(name, { withTimezone: true });

/**
 * Builds the four partner membership tables.
 * @param parents - Tribe, account and membership columns.
 * @returns Partners, subscribers, delivered events and membership effects.
 */
export function createPartnerMembershipSchema(parents: PartnerMembershipSchemaParents) {
  const membershipPartners = pgTable("membership_partners", {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull(), name: text("name").notNull(), tribeId: uuid("tribe_id").notNull(),
    graceDays: integer("grace_days").notNull().default(PARTNER_DEFAULT_GRACE_DAYS), enabled: boolean("enabled").notNull().default(true),
    createdAt: timestampColumn("created_at").notNull().default(sql`timezone('utc', now())`),
    updatedAt: timestampColumn("updated_at").notNull().default(sql`timezone('utc', now())`),
  }, (table): PgTableExtraConfigValue[] => [
    foreignKey({ name: "membership_partners_tribe_id_fkey", columns: [table.tribeId], foreignColumns: [parents.tribes.id] }).onDelete("cascade"),
    unique("membership_partners_slug_key").on(table.slug),
    check("membership_partners_grace_days_check", sql`${table.graceDays} between 0 and 60`),
  ]).enableRLS();

  const partnerMemberships = pgTable("partner_memberships", {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerId: uuid("partner_id").notNull(), tribeId: uuid("tribe_id").notNull(), externalId: text("external_id").notNull(),
    email: text("email").notNull(), userId: text("user_id"), paidUntil: timestampColumn("paid_until"),
    canceledAt: timestampColumn("canceled_at"), revokedAt: timestampColumn("revoked_at"), lastEventAt: timestampColumn("last_event_at").notNull(),
    createdAt: timestampColumn("created_at").notNull().default(sql`timezone('utc', now())`),
    updatedAt: timestampColumn("updated_at").notNull().default(sql`timezone('utc', now())`),
  }, (table): PgTableExtraConfigValue[] => [
    foreignKey({ name: "partner_memberships_partner_id_fkey", columns: [table.partnerId], foreignColumns: [membershipPartners.id] }).onDelete("cascade"),
    foreignKey({ name: "partner_memberships_tribe_id_fkey", columns: [table.tribeId], foreignColumns: [parents.tribes.id] }).onDelete("cascade"),
    foreignKey({ name: "partner_memberships_user_id_fkey", columns: [table.userId], foreignColumns: [parents.users.id] }).onDelete("set null"),
    unique("partner_memberships_external_key").on(table.partnerId, table.externalId),
    index("partner_memberships_unclaimed_email_idx").on(table.email).where(sql`${table.userId} is null`),
    index("partner_memberships_tribe_user_idx").on(table.tribeId, table.userId).where(sql`${table.userId} is not null`),
  ]).enableRLS();

  const partnerMembershipEvents = pgTable("partner_membership_events", {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerId: uuid("partner_id").notNull(), partnerMembershipId: uuid("partner_membership_id"), webhookId: text("webhook_id").notNull(),
    eventType: text("event_type").notNull(), occurredAt: timestampColumn("occurred_at").notNull(), paidUntil: timestampColumn("paid_until"),
    outcome: text("outcome").notNull(), receivedAt: timestampColumn("received_at").notNull().default(sql`clock_timestamp()`),
  }, (table): PgTableExtraConfigValue[] => [
    foreignKey({ name: "partner_membership_events_partner_id_fkey", columns: [table.partnerId], foreignColumns: [membershipPartners.id] }).onDelete("cascade"),
    foreignKey({ name: "partner_membership_events_partner_membership_id_fkey", columns: [table.partnerMembershipId], foreignColumns: [partnerMemberships.id] }).onDelete("set null"),
    unique("partner_membership_events_webhook_key").on(table.partnerId, table.webhookId),
    index("partner_membership_events_membership_idx").on(table.partnerMembershipId, table.occurredAt.desc()),
  ]).enableRLS();

  const partnerMembershipEffects = pgTable("partner_membership_effects", {
    id: uuid("id").defaultRandom().primaryKey(),
    partnerMembershipId: uuid("partner_membership_id"), tribeId: uuid("tribe_id").notNull(), userId: text("user_id").notNull(), memberId: uuid("member_id"),
    targetStatus: text("target_status").notNull(), createdAt: timestampColumn("created_at").notNull().default(sql`clock_timestamp()`),
    appliedAt: timestampColumn("applied_at"), revokedAt: timestampColumn("revoked_at"), revocationReason: text("revocation_reason"),
  }, (table): PgTableExtraConfigValue[] => [
    foreignKey({ name: "partner_membership_effects_partner_membership_id_fkey", columns: [table.partnerMembershipId], foreignColumns: [partnerMemberships.id] }).onDelete("set null"),
    foreignKey({ name: "partner_membership_effects_tribe_id_fkey", columns: [table.tribeId], foreignColumns: [parents.tribes.id] }).onDelete("cascade"),
    foreignKey({ name: "partner_membership_effects_user_id_fkey", columns: [table.userId], foreignColumns: [parents.users.id] }).onDelete("cascade"),
    foreignKey({ name: "partner_membership_effects_member_id_fkey", columns: [table.memberId], foreignColumns: [parents.members.id] }).onDelete("set null"),
    unique("partner_membership_effect_scope_key").on(table.id, table.tribeId, table.userId, table.memberId),
    foreignKey({ name: "partner_membership_member_scope_fkey", columns: [table.memberId, table.tribeId, table.userId], foreignColumns: [parents.members.id, parents.members.tribeId, parents.members.userId] }),
    check("partner_membership_target_check", sql`${table.targetStatus} in ('active','muted')`),
    check("partner_membership_revocation_check", sql`(${table.revokedAt} is null)=(${table.revocationReason} is null)`),
    index("partner_membership_effect_active_idx").on(table.tribeId, table.userId).where(sql`${table.appliedAt} is not null and ${table.revokedAt} is null`),
  ]).enableRLS();

  return { membershipPartners, partnerMemberships, partnerMembershipEvents, partnerMembershipEffects };
}
