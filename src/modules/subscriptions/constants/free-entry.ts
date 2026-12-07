/** Feedback shared by the HTTP and tRPC routes for free entry. */
export const FREE_ENTRY_COPY = {
  current: "Entrada gratis marcada como actual.",
  currentUnconfirmed: "No pudimos confirmar la entrada actual. Actualizá la pantalla para comprobarla.",
  currentUnexpected: "No pudimos marcar la entrada gratis como actual. Intentá de nuevo.",
  disabled: "La entrada abierta quedó desactivada.",
  enabled: "La entrada abierta quedó activada.",
  forbidden: "No tenés permisos para gestionar precios.",
  invalid: "Revisá la opción antes de guardar.",
  notFound: "No pudimos encontrar la tribu.",
  openJoinForbidden: "Solo el líder puede cambiar cómo se une la gente.",
  openJoinUnconfirmed: "No pudimos confirmar cómo quedó la entrada abierta. Actualizá la pantalla para comprobarla.",
  openJoinUnexpected: "No pudimos guardar el cambio. Intentá de nuevo.",
  unauthorized: "Iniciá sesión para gestionar precios.",
} as const;
