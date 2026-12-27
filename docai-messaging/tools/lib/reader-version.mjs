export const FORMAT_VERSION = /^(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)\.(?:0|[1-9][0-9]*)$/;

// A declared-version validator has no permission to skip unknown standard structures.
export function readerCompatibility(documentVersion, readerVersion) {
  if (typeof documentVersion !== "string" || !FORMAT_VERSION.test(documentVersion)) return "unsupported";
  if (readerVersion === undefined) return "known";
  if (typeof readerVersion !== "string" || !FORMAT_VERSION.test(readerVersion)) {
    throw new TypeError("Reader version must be major.minor.patch.");
  }
  const [major, minor] = documentVersion.split(".").map(BigInt);
  const [supportedMajor, supportedMinor] = readerVersion.split(".").map(BigInt);
  if (major !== supportedMajor || (major === 0n && minor !== supportedMinor)) return "unsupported";
  return minor > supportedMinor ? "future" : "known";
}
