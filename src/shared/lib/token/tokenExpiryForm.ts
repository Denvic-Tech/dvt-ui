import dayjs, { type Dayjs } from 'dayjs';
import utc from 'dayjs/plugin/utc';

import {
  calendarDay,
  serverNow,
  startOfCalendarDay,
  viewerZone,
  zoneParts,
} from '../time';

dayjs.extend(utc);
export type TokenExpiryMode = '30d' | '90d' | '1y' | 'never' | 'date';

export type TokenExpiryValue = {
  expiryMode: TokenExpiryMode;
  expiryZone?: string;
  chosenAt?: number;
  expiryDate: Dayjs | null;
};

export const EXPIRY_PRESETS: Array<{
  value: Exclude<TokenExpiryMode, 'date'>;
  label: string;
}> = [
  { value: '30d', label: '30 дней' },
  { value: '90d', label: '90 дней' },
  { value: '1y', label: '1 год' },
  { value: 'never', label: 'Бессрочно' },
];

export const formatTokenExpiry = (value: TokenExpiryValue): string => {
  if (value.expiryMode === 'date') {
    return `Включительно по ${value.expiryDate?.format('DD.MM.YYYY') ?? ''}`;
  }

  return (
    EXPIRY_PRESETS.find(preset => preset.value === value.expiryMode)?.label ??
    ''
  );
};

// Work on calendar labels in UTC so the device's own DST transitions cannot
// change the selected wall time during date or year arithmetic.
function wallSeconds(ms: number, zone: string) {
  const { year, month, day, hour, minute, second } = zoneParts(ms, zone);
  return Date.UTC(year, month - 1, day, hour, minute, second) / 1000;
}

function resolvePreset(target: number, zone: string) {
  // Try the offsets on either side of the target. Use the earlier instant in
  // a fold and advance by the gap for a missing time, never to a missing date.
  const candidates = [target - 36 * 3600, target + 36 * 3600]
    .map(anchor => target - (wallSeconds(anchor * 1000, zone) - anchor))
    .sort((a, b) => a - b);
  for (const instant of candidates) {
    const wall = wallSeconds(instant * 1000, zone);
    if (
      wall >= target &&
      Math.floor(wall / 86400) === Math.floor(target / 86400)
    )
      return instant;
  }
  throw new Error('Дата отсутствует в этом часовом поясе');
}

export const resolveTokenExpiresAt = (
  value: TokenExpiryValue,
  now: Dayjs = dayjs(serverNow())
): number | null => {
  if (value.expiryMode === 'never') return null;
  const zone = value.expiryZone ?? viewerZone();
  if (value.expiryMode === 'date') {
    const date = value.expiryDate;
    if (!date?.isValid()) throw new Error('Выберите дату');
    const ordinal = Date.UTC(date.year(), date.month(), date.date()) / 86400000;
    const end = startOfCalendarDay(ordinal + 1, zone);
    if (calendarDay((end - 1) * 1000, zone) !== ordinal)
      throw new Error('Дата отсутствует в этом часовом поясе');
    return end;
  }
  const base = dayjs.utc(
    wallSeconds(value.chosenAt ?? now.valueOf(), zone) * 1000
  );
  const target =
    value.expiryMode === '1y'
      ? base.add(1, 'year')
      : base.add(value.expiryMode === '30d' ? 30 : 90, 'day');
  return resolvePreset(target.unix(), zone);
};

export const isTokenExpiryValid = (
  value: TokenExpiryValue,
  now: Dayjs = dayjs(serverNow())
) => {
  try {
    const epoch = resolveTokenExpiresAt(value, now);
    return epoch === null || epoch > now.unix();
  } catch {
    return false;
  }
};
