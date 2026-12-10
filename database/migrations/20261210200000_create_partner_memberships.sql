-- Partner memberships: an external service with its own subscriptions (for example a SaaS that
-- bundles a tribe's academy) notifies TuTribu through a signed webhook that a person stays paid
-- until a date. TuTribu keeps that notice and derives academy access from it:
--
-- - membership_partners: one row per partner, bound to the tribe it may grant. Secrets live in
--   server configuration, never here.
-- - partner_memberships: the partner's subscriber (partner, external_id) with the latest paid
--   period, cancellation and revocation. user_id stays null until a TuTribu account with the
--   same email exists; the next sign-in claims it.
-- - partner_membership_events: one row per delivered webhook id, for idempotency and audit.
--   It stores ids, types and dates; the email lives only in partner_memberships.
-- - member_access_grants gains the 'partner_subscription' source. Every applied notice writes
--   its own grant [now, paid_until + grace), so access is the existing union rule and a late,
--   older notice can never shorten it.
-- - partner_membership_effects: a third prospective membership source next to admissions and
--   membership payments, so a tribe under admission control can admit a partner subscriber as a
--   basic tribemate. guard_academy_membership_source is redefined with that branch only.
--
-- Every table is owner-only under FORCE RLS: the webhook and the sign-in claim write through
-- the runtime owner connection; no request role reads or writes them.

-- 1. Partners.
CREATE TABLE public.membership_partners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  name text NOT NULL,
  tribe_id uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  grace_days integer NOT NULL DEFAULT 10,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT membership_partners_slug_key UNIQUE (slug),
  CONSTRAINT membership_partners_slug_check CHECK (slug ~ '^[a-z0-9][a-z0-9-]{1,62}$'),
  CONSTRAINT membership_partners_name_check CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  -- Ten days matches Mercado Pago's retry window for a rejected installment.
  CONSTRAINT membership_partners_grace_days_check CHECK (grace_days BETWEEN 0 AND 60)
);

-- 2. Partner subscribers.
CREATE TABLE public.partner_memberships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.membership_partners(id) ON DELETE CASCADE,
  tribe_id uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  external_id text NOT NULL,
  email text NOT NULL,
  user_id text REFERENCES public."user"(id) ON DELETE SET NULL,
  paid_until timestamptz,
  canceled_at timestamptz,
  revoked_at timestamptz,
  last_event_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  updated_at timestamptz NOT NULL DEFAULT timezone('utc', now()),
  CONSTRAINT partner_memberships_external_key UNIQUE (partner_id, external_id),
  CONSTRAINT partner_memberships_external_id_check CHECK (char_length(btrim(external_id)) BETWEEN 1 AND 200),
  -- Claims match the account email exactly, so it is stored already normalized.
  CONSTRAINT partner_memberships_email_check CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 320)
);
CREATE INDEX partner_memberships_unclaimed_email_idx ON public.partner_memberships(email) WHERE user_id IS NULL;
CREATE INDEX partner_memberships_tribe_user_idx ON public.partner_memberships(tribe_id, user_id) WHERE user_id IS NOT NULL;

-- 3. Delivered events.
CREATE TABLE public.partner_membership_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_id uuid NOT NULL REFERENCES public.membership_partners(id) ON DELETE CASCADE,
  partner_membership_id uuid REFERENCES public.partner_memberships(id) ON DELETE SET NULL,
  webhook_id text NOT NULL,
  event_type text NOT NULL,
  occurred_at timestamptz NOT NULL,
  paid_until timestamptz,
  outcome text NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CONSTRAINT partner_membership_events_webhook_key UNIQUE (partner_id, webhook_id),
  CONSTRAINT partner_membership_events_webhook_id_check CHECK (char_length(btrim(webhook_id)) BETWEEN 1 AND 200),
  CONSTRAINT partner_membership_events_type_check
    CHECK (event_type IN ('membership.activated', 'membership.renewed', 'membership.canceled', 'membership.revoked')),
  CONSTRAINT partner_membership_events_outcome_check
    CHECK (outcome IN ('applied', 'revoked', 'pending_account', 'stale', 'expired', 'blocked', 'tribe_unavailable'))
);
CREATE INDEX partner_membership_events_membership_idx ON public.partner_membership_events(partner_membership_id, occurred_at DESC);

-- 4. Grant source.
ALTER TABLE public.member_access_grants DROP CONSTRAINT member_access_grants_source_type_check;
ALTER TABLE public.member_access_grants ADD CONSTRAINT member_access_grants_source_type_check
  CHECK (source_type IN ('subscription_payment', 'manual_bonus', 'legacy', 'partner_subscription'));

-- 5. Owner-only access.
DO $owner_only$
DECLARE target_table text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY['membership_partners', 'partner_memberships', 'partner_membership_events'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', target_table);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', target_table);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC', target_table);
    EXECUTE format(
      'CREATE POLICY %I ON public.%I FOR ALL USING (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = %L::regclass)) WITH CHECK (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = %L::regclass))',
      target_table || '_owner', target_table, 'public.' || target_table, 'public.' || target_table
    );
    IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
      EXECUTE format('REVOKE ALL ON public.%I FROM authenticated', target_table);
    END IF;
  END LOOP;
END $owner_only$;

-- 6. Whether a partner subscriber is still covered (paid period plus the partner's grace).
CREATE FUNCTION public.partner_membership_is_current(target_membership_id uuid, target_tribe_id uuid, target_user_id text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.partner_memberships membership
    JOIN public.membership_partners partner ON partner.id = membership.partner_id
    WHERE membership.id = target_membership_id
      AND membership.tribe_id = target_tribe_id
      AND partner.tribe_id = target_tribe_id
      AND membership.user_id = target_user_id
      AND partner.enabled
      AND membership.revoked_at IS NULL
      AND membership.paid_until IS NOT NULL
      AND now() < membership.paid_until + make_interval(days => partner.grace_days)
  );
$$;
REVOKE ALL ON FUNCTION public.partner_membership_is_current(uuid, uuid, text) FROM PUBLIC;

-- 7. Partner membership effects (third prospective membership source).
ALTER TABLE public.tribe_members ADD COLUMN partner_membership_effect_id uuid;

CREATE TABLE public.partner_membership_effects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner_membership_id uuid REFERENCES public.partner_memberships(id) ON DELETE SET NULL,
  tribe_id uuid NOT NULL REFERENCES public.tribes(id) ON DELETE CASCADE,
  user_id text NOT NULL REFERENCES public."user"(id) ON DELETE CASCADE,
  member_id uuid REFERENCES public.tribe_members(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  target_status text NOT NULL CONSTRAINT partner_membership_target_check CHECK (target_status IN ('active', 'muted')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  applied_at timestamptz,
  revoked_at timestamptz,
  revocation_reason text,
  CONSTRAINT partner_membership_effect_scope_key UNIQUE (id, tribe_id, user_id, member_id),
  CONSTRAINT partner_membership_member_scope_fkey FOREIGN KEY (member_id, tribe_id, user_id)
    REFERENCES public.tribe_members(id, tribe_id, user_id) DEFERRABLE INITIALLY DEFERRED,
  CONSTRAINT partner_membership_revocation_check CHECK ((revoked_at IS NULL) = (revocation_reason IS NULL)),
  CONSTRAINT partner_membership_time_check CHECK (
    (applied_at IS NULL OR applied_at >= created_at) AND (revoked_at IS NULL OR (applied_at IS NOT NULL AND revoked_at >= applied_at))
  )
);
ALTER TABLE public.tribe_members ADD CONSTRAINT tribe_member_partner_effect_fkey
  FOREIGN KEY (partner_membership_effect_id, tribe_id, user_id, id)
  REFERENCES public.partner_membership_effects(id, tribe_id, user_id, member_id) DEFERRABLE INITIALLY DEFERRED;
CREATE INDEX partner_membership_effect_active_idx ON public.partner_membership_effects(tribe_id, user_id)
  WHERE applied_at IS NOT NULL AND revoked_at IS NULL;
ALTER TABLE public.partner_membership_effects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_membership_effects FORCE ROW LEVEL SECURITY;
REVOKE ALL ON public.partner_membership_effects FROM PUBLIC;
CREATE POLICY partner_membership_effect_owner_writer ON public.partner_membership_effects FOR ALL
  USING (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'public.partner_membership_effects'::regclass))
  WITH CHECK (current_user = (SELECT pg_get_userbyid(relowner) FROM pg_class WHERE oid = 'public.partner_membership_effects'::regclass));
DO $effect_grants$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON public.partner_membership_effects FROM authenticated;
  END IF;
END $effect_grants$;

-- An effect may only be created prospectively for a current partner subscriber of that same tribe.
CREATE FUNCTION public.guard_partner_membership_effect_origin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM public.partner_memberships WHERE id = NEW.partner_membership_id FOR SHARE;
  IF NOT public.partner_membership_is_current(NEW.partner_membership_id, NEW.tribe_id, NEW.user_id) THEN
    RAISE EXCEPTION 'partner membership source requires a current partner subscription' USING ERRCODE = '23514';
  END IF;
  IF NEW.applied_at IS NOT NULL OR NEW.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'partner membership source must be consumed prospectively' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_partner_membership_effect_origin() FROM PUBLIC;
CREATE TRIGGER partner_membership_effect_origin_guard BEFORE INSERT ON public.partner_membership_effects
  FOR EACH ROW EXECUTE FUNCTION public.guard_partner_membership_effect_origin();

CREATE FUNCTION public.guard_partner_membership_effect_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF ROW(NEW.id, NEW.tribe_id, NEW.user_id, NEW.target_status, NEW.created_at)
     IS DISTINCT FROM ROW(OLD.id, OLD.tribe_id, OLD.user_id, OLD.target_status, OLD.created_at) THEN
    RAISE EXCEPTION 'partner membership effect origin is immutable' USING ERRCODE = '23514';
  END IF;
  IF NEW.partner_membership_id IS DISTINCT FROM OLD.partner_membership_id
     AND NOT (OLD.partner_membership_id IS NOT NULL AND NEW.partner_membership_id IS NULL
       AND NOT EXISTS (SELECT 1 FROM public.partner_memberships WHERE id = OLD.partner_membership_id)) THEN
    RAISE EXCEPTION 'partner membership origin cannot be reassigned' USING ERRCODE = '23514';
  END IF;
  IF NEW.member_id IS DISTINCT FROM OLD.member_id
     AND NOT (OLD.member_id IS NOT NULL AND NEW.member_id IS NULL AND NEW.revoked_at IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.tribe_members WHERE id = OLD.member_id)) THEN
    RAISE EXCEPTION 'partner membership instance cannot be reassigned' USING ERRCODE = '23514';
  END IF;
  IF OLD.applied_at IS NOT NULL AND NEW.applied_at IS DISTINCT FROM OLD.applied_at THEN
    RAISE EXCEPTION 'partner membership consumption is irreversible' USING ERRCODE = '23514';
  END IF;
  IF OLD.revoked_at IS NOT NULL AND ROW(NEW.revoked_at, NEW.revocation_reason) IS DISTINCT FROM ROW(OLD.revoked_at, OLD.revocation_reason) THEN
    RAISE EXCEPTION 'partner membership revocation is irreversible' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_partner_membership_effect_transition() FROM PUBLIC;
CREATE TRIGGER partner_membership_effect_transition_guard BEFORE UPDATE ON public.partner_membership_effects
  FOR EACH ROW EXECUTE FUNCTION public.guard_partner_membership_effect_transition();

-- An effect that is not consumed by its membership row in the same commit is rejected.
CREATE FUNCTION public.guard_partner_membership_effect_commit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE effect public.partner_membership_effects%ROWTYPE;
BEGIN
  SELECT * INTO effect FROM public.partner_membership_effects WHERE id = NEW.id;
  IF effect.applied_at IS NULL OR effect.revoked_at IS NOT NULL OR NOT EXISTS (
    SELECT 1 FROM public.tribe_members member
    WHERE member.id = effect.member_id AND member.tribe_id = effect.tribe_id AND member.user_id = effect.user_id
      AND member.partner_membership_effect_id = effect.id AND member.status = effect.target_status
  ) THEN RAISE EXCEPTION 'partner membership requires consumption in the same commit' USING ERRCODE = '23514'; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.guard_partner_membership_effect_commit() FROM PUBLIC;
CREATE CONSTRAINT TRIGGER partner_membership_effect_commit_guard AFTER INSERT ON public.partner_membership_effects
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION public.guard_partner_membership_effect_commit();

CREATE FUNCTION public.revoke_deleted_partner_membership_source() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE public.partner_membership_effects SET revoked_at = clock_timestamp(), revocation_reason = 'membership_deleted'
    WHERE member_id = OLD.id AND tribe_id = OLD.tribe_id AND user_id = OLD.user_id AND revoked_at IS NULL;
  RETURN OLD;
END;
$$;
REVOKE ALL ON FUNCTION public.revoke_deleted_partner_membership_source() FROM PUBLIC;
CREATE TRIGGER partner_membership_source_delete_guard BEFORE DELETE ON public.tribe_members
  FOR EACH ROW EXECUTE FUNCTION public.revoke_deleted_partner_membership_source();

-- 8. Membership guard: same definition as 20261019120000, plus the partner source branch, its
-- revocation when the membership is removed, and the rule that a readable membership never
-- consumes another source.
CREATE OR REPLACE FUNCTION public.guard_academy_membership_source() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE protected boolean; protected_before boolean=false; effect public.academy_admission_membership_effects%ROWTYPE;
  paid_effect public.subscription_membership_effects%ROWTYPE; partner_effect public.partner_membership_effects%ROWTYPE; readable_before boolean=false; needs_source boolean;
  commercial_after boolean; active_basic_basis boolean=false;
BEGIN
  IF TG_OP='UPDATE' AND OLD.tribe_id IS DISTINCT FROM NEW.tribe_id THEN
    IF OLD.tribe_id<NEW.tribe_id THEN
      SELECT public.tribe_admission_control_is_active(OLD.tribe_id) INTO protected_before;
      SELECT public.tribe_admission_control_is_active(NEW.tribe_id) INTO protected;
    ELSE
      SELECT public.tribe_admission_control_is_active(NEW.tribe_id) INTO protected;
      SELECT public.tribe_admission_control_is_active(OLD.tribe_id) INTO protected_before;
    END IF;
  ELSE
    SELECT public.tribe_admission_control_is_active(NEW.tribe_id) INTO protected;
    protected_before=protected;
  END IF;
  commercial_after=(NEW.status='blocked' AND NEW.status_reason='payment_blocked') OR (NEW.status='removed' AND NEW.status_reason='subscription_inactive');
  IF TG_OP='UPDATE' THEN
    readable_before=OLD.status IN ('active','muted');
    IF ROW(NEW.id,NEW.tribe_id,NEW.user_id,NEW.created_at) IS DISTINCT FROM ROW(OLD.id,OLD.tribe_id,OLD.user_id,OLD.created_at) AND (protected OR protected_before) THEN
      RAISE EXCEPTION 'protected membership identity and joining date are immutable' USING ERRCODE='23514';
    END IF;
    IF readable_before AND commercial_after THEN NEW.commercial_recovery_status=OLD.status;
    ELSIF NOT readable_before AND NOT (
      NEW.commercial_recovery_status IS DISTINCT FROM OLD.commercial_recovery_status
      AND EXISTS(SELECT 1 FROM public.tribe_member_commercial_resolutions resolution
        WHERE resolution.member_id=OLD.id AND resolution.tribe_id=OLD.tribe_id AND resolution.member_user_id=OLD.user_id
          AND resolution.decision IN ('recover_active','recover_muted')
          AND resolution.resulting_recovery_status=NEW.commercial_recovery_status
          AND resolution.resolution_transaction_id=pg_current_xact_id())
    ) THEN NEW.commercial_recovery_status=OLD.commercial_recovery_status; END IF;
    IF OLD.admission_membership_effect_id IS NOT NULL THEN
      SELECT EXISTS(SELECT 1 FROM public.academy_admission_membership_effects source WHERE source.id=OLD.admission_membership_effect_id
        AND source.tribe_id=OLD.tribe_id AND source.user_id=OLD.user_id AND source.member_id=OLD.id AND source.applied_at IS NOT NULL AND source.revoked_at IS NULL) INTO active_basic_basis;
    END IF;
    IF active_basic_basis AND commercial_after THEN
      NEW.status=OLD.status; NEW.status_reason=OLD.status_reason; NEW.admission_membership_effect_id=OLD.admission_membership_effect_id;
      RETURN NEW;
    END IF;
    IF readable_before AND NEW.status NOT IN ('active','muted') AND NOT commercial_after THEN
      IF active_basic_basis THEN UPDATE public.academy_admission_membership_effects SET revoked_at=clock_timestamp(),revocation_reason='membership_removed' WHERE id=OLD.admission_membership_effect_id AND revoked_at IS NULL; END IF;
      UPDATE public.subscription_membership_effects SET revoked_at=clock_timestamp(),revocation_reason='membership_removed'
        WHERE member_id=OLD.id AND tribe_id=OLD.tribe_id AND user_id=OLD.user_id AND revoked_at IS NULL;
      UPDATE public.partner_membership_effects SET revoked_at=clock_timestamp(),revocation_reason='membership_removed'
        WHERE member_id=OLD.id AND tribe_id=OLD.tribe_id AND user_id=OLD.user_id AND revoked_at IS NULL;
    END IF;
    IF readable_before AND (NEW.admission_membership_effect_id IS DISTINCT FROM OLD.admission_membership_effect_id OR NEW.subscription_membership_effect_id IS DISTINCT FROM OLD.subscription_membership_effect_id OR NEW.partner_membership_effect_id IS DISTINCT FROM OLD.partner_membership_effect_id) THEN
      RAISE EXCEPTION 'existing readable membership does not consume another source' USING ERRCODE='23514';
    END IF;
  END IF;
  needs_source=coalesce(protected,false) AND NEW.status IN ('active','muted') AND (TG_OP='INSERT' OR NOT readable_before);
  IF NOT needs_source THEN RETURN NEW; END IF;
  IF NEW.role<>'tribemate' OR NEW.status_reason<>'none' THEN RAISE EXCEPTION 'protected membership requires a basic source' USING ERRCODE='23514'; END IF;
  IF TG_OP='UPDATE' AND (OLD.role<>'tribemate' OR NOT((OLD.status='blocked' AND OLD.status_reason='payment_blocked') OR (OLD.status='removed' AND OLD.status_reason='subscription_inactive'))
      OR OLD.commercial_recovery_status IS NULL OR NEW.status IS DISTINCT FROM OLD.commercial_recovery_status) THEN
    RAISE EXCEPTION 'protected recovery requires known readable commercial state' USING ERRCODE='23514';
  END IF;
  IF NEW.subscription_membership_effect_id IS NOT NULL THEN
    SELECT * INTO paid_effect FROM public.subscription_membership_effects WHERE id=NEW.subscription_membership_effect_id FOR UPDATE;
    IF FOUND AND paid_effect.applied_at IS NULL AND paid_effect.revoked_at IS NULL THEN
      IF ROW(paid_effect.tribe_id,paid_effect.user_id,paid_effect.member_id,paid_effect.target_status) IS DISTINCT FROM ROW(NEW.tribe_id,NEW.user_id,NEW.id,NEW.status)
        OR NOT EXISTS(SELECT 1 FROM public.tribe_member_subscriptions subscription WHERE subscription.id=paid_effect.subscription_id AND subscription.tribe_id=NEW.tribe_id AND subscription.user_id=NEW.user_id AND subscription.product_key='membership' AND subscription.status='active' AND subscription.updated_at=paid_effect.source_updated_at AND subscription.mercado_pago_preapproval_id=paid_effect.provider_subscription_ref) THEN
        RAISE EXCEPTION 'paid membership source is absent, crossed or stale' USING ERRCODE='23514';
      END IF;
      UPDATE public.subscription_membership_effects SET applied_at=clock_timestamp() WHERE id=paid_effect.id;
      RETURN NEW;
    END IF;
  END IF;
  -- A current partner subscription is a third prospective source, consumed exactly once like a paid one.
  IF NEW.partner_membership_effect_id IS NOT NULL THEN
    SELECT * INTO partner_effect FROM public.partner_membership_effects WHERE id=NEW.partner_membership_effect_id FOR UPDATE;
    IF FOUND AND partner_effect.applied_at IS NULL AND partner_effect.revoked_at IS NULL THEN
      IF ROW(partner_effect.tribe_id,partner_effect.user_id,partner_effect.member_id,partner_effect.target_status) IS DISTINCT FROM ROW(NEW.tribe_id,NEW.user_id,NEW.id,NEW.status)
        OR NOT public.partner_membership_is_current(partner_effect.partner_membership_id,NEW.tribe_id,NEW.user_id) THEN
        RAISE EXCEPTION 'partner membership source is absent, crossed or expired' USING ERRCODE='23514';
      END IF;
      UPDATE public.partner_membership_effects SET applied_at=clock_timestamp() WHERE id=partner_effect.id;
      RETURN NEW;
    END IF;
  END IF;
  IF NEW.admission_membership_effect_id IS NULL THEN RAISE EXCEPTION 'protected membership requires a prospective source' USING ERRCODE='23514'; END IF;
  SELECT * INTO effect FROM public.academy_admission_membership_effects WHERE id=NEW.admission_membership_effect_id FOR UPDATE;
  IF NOT FOUND OR ROW(effect.tribe_id,effect.user_id,effect.member_id,effect.target_status) IS DISTINCT FROM ROW(NEW.tribe_id,NEW.user_id,NEW.id,NEW.status) OR effect.applied_at IS NOT NULL OR effect.revoked_at IS NOT NULL THEN
    RAISE EXCEPTION 'protected membership source is absent, crossed or already consumed' USING ERRCODE='23514';
  END IF;
  UPDATE public.academy_admission_membership_effects SET applied_at=clock_timestamp() WHERE id=effect.id;
  RETURN NEW;
END;
$$;
