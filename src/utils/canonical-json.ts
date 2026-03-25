function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => sortKeys(item));
  }
  if (!value || typeof value !== 'object') {
    return value;
  }

  const entries = Object.entries(value as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const sorted = Object.create(null) as Record<string, unknown>;
  for (const [key, nested] of entries) {
    sorted[key] = sortKeys(nested);
  }
  return sorted;
}

export function canonicalStringify(value: unknown, space: string | number = 0): string {
  return JSON.stringify(sortKeys(value), null, space);
}

export function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}
