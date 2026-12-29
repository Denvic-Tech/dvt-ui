import { formatInstant, isInstant, viewerZone } from './time';

/** DataFrame ISO output is zone-free for civil columns. Do not reinterpret
 * dates or wall clock values, even on a device west of UTC. */
export function previewTime(
  value: unknown,
  arrow?: {
    kind: string;
    name?: string | null;
    unit?: 's' | 'ms' | 'us' | 'ns' | null;
    timezone?: string | null;
  } | null,
  zone = viewerZone()
) {
  if (typeof value === 'string' && !/^-?\d+$/.test(value)) {
    // Older clients expect the gateway to serialize DATE as a local midnight.
    if (arrow?.kind === 'scalar' && /^date(?:32|64)\[/.test(arrow.name ?? ''))
      return value.replace(/T00:00:00(?:\.0+)?$/, '');
    if (!isInstant(value)) return value;
    const remainder = /\.\d{3}(\d+)(?:Z|[+-]\d\d:\d\d)$/i.exec(value)?.[1];
    return previewTimeIso(Date.parse(value), zone, remainder);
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
  const subMs = ((ticks % divisor) + divisor) % divisor;
  const remainder = subMs
    ? String(subMs).padStart(arrow.unit === 'ns' ? 6 : 3, '0')
    : '';
  if (!arrow.timezone)
    return new Date(ms).toISOString().slice(0, -1) + remainder;
  return previewTimeIso(ms, zone, remainder);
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
function previewTimeIso(ms: number, zone: string, remainder = '') {
  // Intl formats only milliseconds. Append the remaining source digits after
  // formatting the local time, preserving the viewer's decimal separator.
  return formatInstant(ms, zone, previewOptions).replace(
    /(\d{2}:\d{2}:\d{2}[.,]\d{3})/,
    (_, time: string) => time + remainder
  );
}
