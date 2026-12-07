/** Maximum length of a Mercado Pago account alias accepted by the use case. */
export const PAYMENT_INTEGRATION_ACCOUNT_LABEL_MAX_LENGTH = 80;

/** Feedback shared by the account alias editor and its routes. */
export const MERCADO_PAGO_ACCOUNT_LABEL_COPY = {
  forbidden: "No tenés permisos para gestionar cuentas de Mercado Pago.",
  invalidInput: "Definí un alias de cuenta válido.",
  notFound: "No pudimos encontrar la cuenta de Mercado Pago.",
  unauthorized: "Iniciá sesión para gestionar cuentas de Mercado Pago.",
  unconfirmed: "No pudimos confirmar el alias. Actualizá la pantalla para comprobarlo.",
  unexpected: "No pudimos actualizar el alias. Intentá de nuevo.",
  updated: "Alias actualizado.",
} as const;
