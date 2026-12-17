// Path and reference normalization shared by links, images, and asset reads.

const PROTOCOL_PATTERN = /^[a-z][a-z\d+.-]*:/i;

export const dirnameOf = (filePath: string): string => {
  const index = filePath.lastIndexOf('/');
  return index === -1 ? '' : filePath.slice(0, index);
};

export const basenameOf = (filePath: string): string => filePath.slice(filePath.lastIndexOf('/') + 1);

/**
 * Resolve a relative reference against a directory relative to the opened root.
 * Returns the normalized root-relative path, or null when the reference must be
 * rejected: empty path, query/hash-only, bad percent encoding, NUL, backslash,
 * leading slash, a protocol, protocol-relative prefixes, or a path that escapes
 * the root (including resolving to the root directory itself).
 */
export function resolveRelativePath(fromDir: string, raw: string): string | null {
  if (!raw) return null;
  if (raw.startsWith('//') || raw.startsWith('/\\')) return null;
  const cut = raw.search(/[?#]/);
  const pathPart = cut === -1 ? raw : raw.slice(0, cut);
  if (!pathPart) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(pathPart);
  } catch {
    return null;
  }
  if (!decoded) return null;
  if (decoded.includes('\0') || decoded.includes('\\') || decoded.startsWith('/')) return null;
  if (PROTOCOL_PATTERN.test(decoded)) return null;

  const base = fromDir.split('/').filter((segment) => segment.length > 0 && segment !== '.');
  const segments = [...base];
  for (const segment of decoded.split('/')) {
    if (segment === '' || segment === '.') continue;
    if (segment === '..') {
      if (segments.length === 0) return null;
      segments.pop();
      continue;
    }
    segments.push(segment);
  }
  // Empty (the root) or the current file's own directory is not a file reference.
  if (segments.length === 0 || (segments.length === base.length && segments.every((segment, index) => segment === base[index]))) {
    return null;
  }
  return segments.join('/');
}

/** Resolve a relative reference found in the file at `filePath`. */
export function resolveFromFile(filePath: string, raw: string): string | null {
  return resolveRelativePath(dirnameOf(filePath), raw);
}
