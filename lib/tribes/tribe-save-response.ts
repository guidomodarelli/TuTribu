import { z } from "zod";

/** Copy shown when the server rejects a tribe management save. */
export type TribeSaveResponseCopy = {
  fallbackSaveError: string;
};

const tribeSaveMessageSchema = z.object({ message: z.string().trim().min(1) });
const UNCONFIRMED_SAVE_MESSAGE =
  "No pudimos confirmar que se hayan guardado los cambios. Volvé a abrir esta pantalla para comprobarlo.";

/**
 * Checks the save confirmation before the UI updates its saved snapshot.
 * A malformed success may follow a committed write, so it needs a read to reconcile.
 */
export async function readTribeSaveResponseMessage(
  response: Response,
  copy: TribeSaveResponseCopy
): Promise<string> {
  const result = tribeSaveMessageSchema.safeParse(await response.json().catch(() => null));

  if (!response.ok) {
    throw new Error(result.success ? result.data.message : copy.fallbackSaveError);
  }

  if (!result.success) {
    throw new Error(UNCONFIRMED_SAVE_MESSAGE);
  }

  return result.data.message;
}
