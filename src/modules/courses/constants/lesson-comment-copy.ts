import { LESSON_COMMENT_CONTENT } from "./courses";

/** Safe text shared by the lesson discussion routes and the editor. */
export const LESSON_COMMENT_COPY = {
  forbidden: "No podés comentar en esta lección.",
  invalid: `Escribí un comentario de hasta ${LESSON_COMMENT_CONTENT.maxLength} caracteres.`,
  notFound: "No encontramos el contenido solicitado.",
  published: "Comentario publicado.",
  publishUnconfirmed: "No pudimos confirmar la publicación. Volvé a leer el hilo para comprobarla.",
  removed: "Comentario eliminado.",
  removalUnconfirmed: "No pudimos confirmar la eliminación. Volvé a leer el hilo para comprobarla.",
  unauthorized: "Iniciá sesión para acceder a los comentarios.",
  unexpectedPublish: "No pudimos publicar el comentario. Intentá de nuevo.",
  unexpectedRemoval: "No pudimos eliminar el comentario. Intentá de nuevo.",
} as const;
