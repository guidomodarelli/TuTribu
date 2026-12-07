/** Safe feedback shared by the Welcome selection routes and browser hook. */
export const WELCOME_LINK_SELECTION_COPY = {
  forbidden: "No tenés acceso a esta tribu.",
  invalidLink: "Ese botón ya no está disponible. Pedile al líder que lo revise.",
  invalidPayload: "Falta el botón que querías marcar.",
  recorded: "Elección registrada.",
  unauthorized: "Iniciá sesión para registrar tu elección.",
  unconfirmed: "No pudimos confirmar tu elección. Probá de nuevo.",
  unexpected: "No pudimos registrar tu elección. Probá de nuevo en unos minutos.",
} as const;
