const rawVersion =
  typeof __APP_VERSION__ !== "undefined" && __APP_VERSION__
    ? __APP_VERSION__
    : import.meta.env.VITE_APP_VERSION || "";

const rawBuildId = typeof __APP_BUILD_ID__ !== "undefined" ? __APP_BUILD_ID__ : "";
const isCommitSha = /^[0-9a-f]{7,12}$/i.test(rawBuildId);

/** Human-readable SemVer version from package.json (e.g. "2.4.0") for Settings & MobileMenu. */
export const APP_VERSION = rawVersion;

/** SemVer + short commit SHA on production builds (e.g. "2.4.0+d594d03") for Help Center, bug reports & Admin. */
export const APP_VERSION_WITH_BUILD =
  rawVersion && isCommitSha ? `${rawVersion}+${rawBuildId.slice(0, 7)}` : rawVersion;
