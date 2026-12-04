/** Validates that a relative redirect path cannot escape to an external origin. */
export function isSafeRelativePath(path: string | null): path is string {
  return Boolean(path && path.startsWith("/") && !path.startsWith("//") && !path.startsWith("/\\"));
}

/** Resolves the target path on the standalone Sphera app while blocking open redirects. */
export function resolveSpheraTargetPath(
  pathname: string,
  search: string,
  sessionId?: string,
): string {
  if (pathname.startsWith("/study-sessions/") && sessionId) {
    return `/sessions/${encodeURIComponent(sessionId)}`;
  }

  if (pathname === "/sphera/sso" || pathname === "/sphera" || pathname === "/study-sessions") {
    const nextParam = new URLSearchParams(search).get("next");
    return isSafeRelativePath(nextParam) ? nextParam : "/app";
  }

  if (pathname.startsWith("/sphera/")) {
    const subpath = pathname.slice("/sphera".length);
    if (!subpath || subpath === "/" || subpath === "/sso" || !isSafeRelativePath(subpath)) {
      return "/app";
    }
    return `${subpath}${search}`;
  }

  return "/app";
}
