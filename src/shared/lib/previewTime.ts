import { displayTime, isInstant } from './time';

/** DataFrame ISO output is zone-free for civil columns. Do not reinterpret
 * dates or wall clock values, even on a device west of UTC. */
export function previewTime(
  value: unknown,
  arrow?: {
    kind: string;
    unit?: 's' | 'ms' | 'us' | 'ns' | null;
    timezone?: string | null;
  } | null
) {
  if (typeof value === 'string' && !/^-?\d+$/.test(value)) {
    if (!isInstant(value)) return value;
    return previewTimeIso(Date.parse(value));
  }
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  // Never infer a unit by magnitude. Early millisecond values look like seconds.
  if (arrow?.kind !== 'timestamp' || !arrow.unit) return String(value);
  if (typeof value === 'number' && !Number.isSafeInteger(value))
    return String(value);
  const ticks = BigInt(value);
  const divisor = { s: 1n, ms: 1n, us: 1000n, ns: 1000000n }[arrow.unit];
  const ms = Number(
    arrow.unit === 's'
      ? ticks * 1000n
      : ticks / divisor - (ticks % divisor < 0n ? 1n : 0n)
  );
  if (!Number.isFinite(new Date(ms).getTime())) return String(value);
  if (!arrow.timezone) return new Date(ms).toISOString().slice(0, -1);
  return previewTimeIso(ms);
}
const previewOptions: Intl.DateTimeFormatOptions & {
  fractionalSecondDigits: 3;
} = {
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  fractionalSecondDigits: 3,
  timeZoneName: 'shortOffset',
};
const previewTimeIso = (ms: number): string => displayTime(ms, previewOptions);
