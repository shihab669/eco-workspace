/**
 * Parses an OSC 52 payload such as `c;SGVsbG8=` and returns the text the
 * remote application wants on the clipboard. Returns null for clipboard
 * read requests and malformed data.
 */
export function decodeOsc52(data: string): string | null {
  const separator = data.indexOf(";");
  if (separator === -1) return null;
  const payload = data.slice(separator + 1);
  if (!payload || payload === "?") return null;
  try {
    const binary = atob(payload);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}
