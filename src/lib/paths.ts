/**
 * Format dropped/pasted filesystem paths for insertion into a terminal, the way
 * a normal terminal does it: quote any path containing whitespace, separate
 * multiple paths with spaces. No trailing newline — paths are inserted at the
 * cursor, not submitted.
 */
export function quotePaths(paths: string[]): string {
  return paths
    .filter(Boolean)
    .map((p) => (/\s/.test(p) ? `"${p}"` : p))
    .join(" ");
}
