/**
 * Only allow redirects to a path on our own site. Rejects "//evil.com", "/\evil.com",
 * "/<tab>/evil.com" and full URLs by resolving against a base and comparing origins.
 * "/.//evil.com" stays on our origin but resolves to the path "//evil.com", so the path is checked too.
 */
export function safeNext(next: string | null | undefined, base = "http://local.invalid"): string {
  if (!next) return "/";
  try {
    const u = new URL(next, base);
    return u.origin === new URL(base).origin && !u.pathname.startsWith("//") ? u.pathname + u.search : "/";
  } catch {
    return "/";
  }
}
