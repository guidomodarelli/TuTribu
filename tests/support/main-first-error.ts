/**
 * Builds the failure message shared by the «Lo principal primero» checks, in
 * the `ERROR / POR QUÉ / CÓMO` shape that tells the person (or agent) who has
 * to fix it what broke, why it matters and where to act.
 */
export type MainFirstFailure = {
  /** What failed, naming the screen and the element or limit involved. */
  what: string;
  /** Why the rule matters for the person using the screen. */
  why: string;
  /** How to fix it, naming the file or registry entry to touch. */
  how: string;
};

/** Formats a failure as one line: `ERROR: … POR QUÉ: … CÓMO: …`. */
export function formatMainFirstFailure({ what, why, how }: MainFirstFailure): string {
  return `ERROR: ${what} POR QUÉ: ${why} CÓMO: ${how}`;
}
