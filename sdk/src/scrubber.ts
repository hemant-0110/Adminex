const SENSITIVE_PATTERN =
  /pass(word)?|secret|token|api[_-]?key|auth(orization)?|cookie|session|credit[_-]?card|card[_-]?number|cvv|ssn|private[_-]?key/i;

export function scrubRecord(
  input: Record<string, unknown> | undefined,
  depth = 0
): Record<string, unknown> | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return undefined;
  }
  return scrubObject(input, depth);
}

function scrubObject(obj: Record<string, unknown>, depth: number): Record<string, unknown> {
  if (depth > 4) {
    return { _truncated: true };
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (SENSITIVE_PATTERN.test(key)) {
      result[key] = "[Redacted]";
    } else {
      result[key] = scrubValue(value, depth + 1);
    }
  }
  return result;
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
    return scrubObject(value as Record<string, unknown>, depth);
  }
  return String(value);
}
