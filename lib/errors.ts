/** Turn database errors into plain sentences (our own messages start with "CRM: "). */
export function friendlyError(err: { message: string } | null | undefined, fallback = "Something went wrong. Please try again."): string {
  if (!err) return fallback;
  const m = err.message;
  if (m.startsWith("CRM: ")) return m.slice(5).replace(/^./, (c) => c.toUpperCase()) + ".";
  if (/duplicate key/i.test(m)) return "That name is already used in this project.";
  if (/row-level security|permission denied/i.test(m)) return "You don't have permission to do that.";
  if (/violates check constraint/i.test(m)) return "Please check the values you entered.";
  if (/failed to fetch|network/i.test(m)) return "No connection. Check your internet and try again.";
  return fallback;
}
