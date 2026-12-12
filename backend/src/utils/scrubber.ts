const SENSITIVE_KEY_PATTERN =
  /pass(word)?|secret|token|api[_-]?key|auth(orization)?|cookie|session|credit[_-]?card|card[_-]?number|cvv|ssn|private[_-]?key/i;

export function scrubSensitiveData(
  input: unknown,
  depth = 0
): Record<string, unknown> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  return scrubValue(input, depth) as Record<string, unknown>;
}

function scrubValue(value: unknown, depth: number): unknown {
  if (depth > 4) {
    return "[Truncated]";
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => scrubValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[Redacted]";
      } else {
        out[key] = scrubValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}
