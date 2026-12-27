/**
 * Services pass on whatever a label typed: "us-abc-12-34567", "usabc1234567".
 * TIDAL refuses a whole request over one of those, and the others don't match
 * them. Undefined means it isn't an ISRC, so search by title instead.
 */
export function normalizeIsrc(isrc?: string | null): string | undefined {
  const plain = isrc?.replace(/[^a-z0-9]/gi, "").toUpperCase();
  return plain && /^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(plain) ? plain : undefined;
}
