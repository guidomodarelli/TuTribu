import { TRIBE_CHANNEL_MUTATION_STATUS, TRIBE_CHANNEL_NAME } from "./message-round";

/** Safe messages for channel management shared by the HTTP and tRPC routes. */
export const TRIBE_CHANNEL_MUTATION_MESSAGE = {
  [TRIBE_CHANNEL_MUTATION_STATUS.channelHasMessages]: "Elegí otro canal para mover los mensajes.",
  [TRIBE_CHANNEL_MUTATION_STATUS.created]: "Canal creado.",
  [TRIBE_CHANNEL_MUTATION_STATUS.deleted]: "Canal eliminado.",
  [TRIBE_CHANNEL_MUTATION_STATUS.duplicateSlug]: "Ya existe un canal con ese nombre.",
  [TRIBE_CHANNEL_MUTATION_STATUS.forbidden]: "No tenés permisos para gestionar canales.",
  [TRIBE_CHANNEL_MUTATION_STATUS.invalidChannel]: "El canal destino no pertenece a esta tribu.",
  [TRIBE_CHANNEL_MUTATION_STATUS.invalidName]: `Definí un nombre de hasta ${TRIBE_CHANNEL_NAME.maxLength} caracteres y elegí un ícono para el canal.`,
  [TRIBE_CHANNEL_MUTATION_STATUS.lastChannel]: "La tribu necesita al menos un canal.",
  [TRIBE_CHANNEL_MUTATION_STATUS.movedAndDeleted]: "Canal eliminado y mensajes movidos.",
  [TRIBE_CHANNEL_MUTATION_STATUS.notFound]: "No pudimos encontrar el canal.",
  [TRIBE_CHANNEL_MUTATION_STATUS.updated]: "Canal actualizado.",
} as const;

export const TRIBE_CHANNEL_UNAUTHORIZED_MESSAGE = "Iniciá sesión para gestionar canales.";
export const TRIBE_NOT_FOUND_FOR_CHANNEL_CREATION_MESSAGE = "No pudimos encontrar la tribu.";
