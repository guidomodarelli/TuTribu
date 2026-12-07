export const TRIBE_INVITATION_STATUS = {
  admissionRequired: "admission_required",
  /** An academy that has not activated admission control: its own academy home offers the basic entry. */
  academyJoinAvailable: "academy_join_available",
  accepted: "accepted",
  active: "active",
  blocked: "blocked",
  created: "created",
  forbidden: "forbidden",
  invalid: "invalid",
  invalidAssociation: "invalid_association",
  invalidReferralMetadata: "invalid_referral_metadata",
  notFound: "not_found",
  planUnavailable: "plan_unavailable",
  revoked: "revoked",
  setupRequired: "setup_required",
  subscriptionRequired: "subscription_required",
  updated: "updated",
} as const;

export const TRIBE_INVITATION_SUBSCRIPTION_OFFER_STATUS = {
  available: "available",
  unavailable: "unavailable",
} as const;

export const TRIBE_INVITATION_SUBSCRIPTION_ASSOCIATION_TYPE = {
  current: "current",
  free: "free",
  specific: "specific",
} as const;

export const TRIBE_INVITATION_CHANNEL = {
  direct: "direct",
  instagram: "instagram",
  other: "other",
  tiktok: "tiktok",
  whatsapp: "whatsapp",
  youtube: "youtube",
} as const;


/** Safe feedback shared by both invitation creation transports. */
export const TRIBE_INVITATION_CREATION_COPY = {
  created: "Link de invitación creado.",
  forbidden: "No tenés permisos para gestionar invitaciones.",
  notFound: "No pudimos encontrar la tribu.",
  planUnavailable: "Este plan ya no está disponible para invitaciones. Elegí otro plan asociado.",
  unauthorized: "Iniciá sesión para gestionar invitaciones.",
} as const;

/** Feedback shared by the HTTP and tRPC revocation routes. */
export const TRIBE_INVITATION_REVOCATION_COPY = {
  notFound: "No pudimos encontrar la invitación.",
  revoked: "Invitación revocada.",
} as const;

/** Feedback shared by the HTTP and tRPC invitation editing routes. */
export const TRIBE_INVITATION_EDIT_COPY = {
  invalidPlan: "El plan elegido no es válido para esta invitación. Refrescá y volvé a intentar.",
  invalidReferral: "Revisá el canal, la campaña y el referente antes de guardar.",
  planUpdated: "Plan asociado actualizado.",
  referralUpdated: "Canal de referido actualizado.",
} as const;
