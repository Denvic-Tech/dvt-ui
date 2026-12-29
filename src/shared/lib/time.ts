/** Zone-free business dates and unclassified history are never interpreted as instants. */
export const isInstant = (value: string) =>
  /[T ]\d\d:\d\d.*(?:Z|[+-]\d\d:\d\d)$/i.test(value) &&
  Number.isFinite(Date.parse(value));

export function instantMs(value: string | number | Date | null | undefined) {
  if (typeof value === 'string')
    return isInstant(value) ? Date.parse(value) : NaN;
  return value == null ? NaN : Number(value);
}

export function currentDevice() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || null;
  } catch {
    return null;
  }
}

export const deviceZone = () => currentDevice() ?? 'UTC';

const formats = new Map<string, Intl.DateTimeFormat>();
function formatter(
  zone: string,
  options: Intl.DateTimeFormatOptions,
  locale: string
) {
  const key = JSON.stringify([zone, options, locale]);
  let fmt = formats.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, { ...options, timeZone: zone });
    if (formats.size >= 128) formats.clear();
    formats.set(key, fmt);
  }
  return fmt;
}

export function formatInstant(
  value: string | number | Date | null | undefined,
  zone: string,
  options: Intl.DateTimeFormatOptions = {
    dateStyle: 'short',
    timeStyle: 'medium',
  },
  locale = 'ru-RU'
): string {
  const ms = instantMs(value);
  if (!Number.isFinite(ms))
    return typeof value === 'string' && value
      ? value + ' (пояс неизвестен)'
      : '—';
  try {
    return formatter(zone, options, locale).format(ms);
  } catch {
    return new Date(ms).toISOString() + ' (UTC)';
  }
}

export const zoneParts = (ms: number, zone: string) => {
  const parts = formatter(
    zone,
    {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    },
    'en-GB'
  ).formatToParts(ms);
  return Object.fromEntries(
    parts.filter(p => p.type !== 'literal').map(p => [p.type, Number(p.value)])
  ) as Record<'year' | 'day' | 'month' | 'hour' | 'minute' | 'second', number>;
};

/** Synthetic calendar ordinal, never an absolute midnight. */
export function calendarDay(ms: number, zone: string) {
  const { year, month, day } = zoneParts(ms, zone);
  return Date.UTC(year, month - 1, day) / 86400000;
}

// Kept in memory for the active account only. Refresh with the authenticated profile.
const zoneListeners = new Set<() => void>();
export function subscribeViewerZone(listener: () => void) {
  zoneListeners.add(listener);
  return () => {
    zoneListeners.delete(listener);
  };
}
let activeZone: string | undefined;
let clockSample: { utc: number; monotonic: number } | null = null;
export function setViewerClock(zone?: string, serverTime?: string | null) {
  const changed = activeZone !== zone;
  activeZone = zone;
  const utc = instantMs(serverTime);
  clockSample = Number.isFinite(utc)
    ? { utc, monotonic: performance.now() }
    : null;
  if (changed) zoneListeners.forEach(listener => listener());
}
export const viewerZone = () => activeZone ?? deviceZone();
export const serverNow = () =>
  clockSample
    ? clockSample.utc + performance.now() - clockSample.monotonic
    : Date.now();
export const displayTime = (
  value: Parameters<typeof formatInstant>[0],
  options?: Intl.DateTimeFormatOptions
) => formatInstant(value, viewerZone(), options);
export function logStamp(value: string) {
  if (!isInstant(value)) return value + ' (пояс неизвестен)';
  // Date represents only milliseconds. Preserve the trailing fraction in exports.
  const extra = value.match(/\.\d{3}(\d+)(?:Z|[+-]\d\d:\d\d)$/i)?.[1] ?? '';
  return new Date(value).toISOString().slice(0, -1) + extra + 'Z';
}

/** Find the first second of a calendar day, including midnight gaps and folds.
 * Calendar ordinals are UTC date labels, not persisted timestamps.
 */
export function startOfCalendarDay(ordinal: number, zone: string): number {
  let lo = ordinal * 86400 - 36 * 3600;
  let hi = ordinal * 86400 + 36 * 3600;
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (calendarDay(mid * 1000, zone) >= ordinal) hi = mid;
    else lo = mid;
  }
  return hi;
}
