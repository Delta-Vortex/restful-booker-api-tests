const SECRET_KEYS = new Set(['token', 'password', 'authorization', 'cookie', 'set-cookie']);
export const MASK = '***';

/** Copy of a value with every secret field masked, at any depth. */
export function redact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redact);
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, SECRET_KEYS.has(key.toLowerCase()) ? MASK : redact(v)]),
    );
  }
  return value;
}
