import type { HealthcheckOverrides } from "./index.js";

const MAX_DURATION_NANOSECONDS = 9223372036854775807n;
// BuildKit parses retries as a signed 32-bit integer.
const MAX_RETRIES = 2147483647;
const DURATION_UNITS: Record<string, bigint> = {
  ns: 1n,
  us: 1000n,
  // Go's time.ParseDuration accepts both the micro sign and Greek small mu.
  // https://github.com/golang/go/blob/2361e8b98fe2a9b661d5bb79e2732f125ffd02af/src/time/format.go#L1661-L1662
  "\u00B5s": 1000n,
  "\u03BCs": 1000n,
  ms: 1000000n,
  s: 1000000000n,
  m: 60000000000n,
  h: 3600000000000n,
};

export function isDockerDuration(value: string): boolean {
  const duration = parseDockerDuration(value);
  return duration === 0n || (duration !== null && duration >= DURATION_UNITS.ms);
}

function parseDockerDuration(value: string): bigint | null {
  if (typeof value !== "string") return null;

  if (value.startsWith("+")) value = value.slice(1);

  const durationPart = /(\d+(?:\.\d*)?|\.\d+)(ns|[u\u00B5\u03BC]s|ms|s|m|h)/g;
  let nanoseconds = 0n;
  let position = 0;
  let match: RegExpExecArray | null;

  while ((match = durationPart.exec(value)) !== null) {
    if (match.index !== position) return null;

    const [number, unit] = match.slice(1);
    const [whole, fraction = ""] = number.split(".");
    const denominator = 10n ** BigInt(fraction.length);
    const numerator = BigInt(`${whole || "0"}${fraction}`) * DURATION_UNITS[unit];

    // Docker's duration parser drops fractional nanoseconds per component.
    nanoseconds += numerator / denominator;
    if (nanoseconds > MAX_DURATION_NANOSECONDS) return null;
    position = durationPart.lastIndex;
  }

  return position > 0 && position === value.length ? nanoseconds : null;
}

export function isPositiveDockerDuration(value: string): boolean {
  const duration = parseDockerDuration(value);
  return duration !== null && duration >= DURATION_UNITS.ms;
}

export function isValidRetryCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 1 && value <= MAX_RETRIES;
}

export function validateHealthcheckOverrides(
  overrides: HealthcheckOverrides
): void {
  if (
    overrides === null ||
    typeof overrides !== "object" ||
    Array.isArray(overrides)
  ) {
    throw new TypeError("healthcheck overrides must be an object");
  }

  const durations: Array<[string, string | undefined]> = [
    ["interval", overrides.interval],
    ["timeout", overrides.timeout],
    ["start-period", overrides.startPeriod],
  ];

  for (const [name, value] of durations) {
    const valid = name === "start-period" ? isDockerDuration : isPositiveDockerDuration;
    if (value !== undefined && !valid(value)) {
      throw new Error(`${name} must be a valid Docker duration`);
    }
  }

  if (overrides.retries !== undefined && !isValidRetryCount(overrides.retries)) {
    throw new Error("retries must be a positive integer no greater than 2147483647");
  }

  if (overrides.useNone !== undefined && typeof overrides.useNone !== "boolean") {
    throw new Error("useNone must be a boolean");
  }
}
