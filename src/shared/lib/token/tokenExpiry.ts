import dayjs, { type Dayjs } from 'dayjs';

import { pluralizeRu } from '@/shared/lib/string/pluralizeRu';

import { calendarDay, displayTime, serverNow, viewerZone } from '../time';

const EXPIRING_SOON_DAYS = 14;

export type TokenExpiryTone = 'normal' | 'soon' | 'expired';

export type TokenExpiry = {
  tone: TokenExpiryTone;
  label: string;
};

export const getTokenExpiry = (
  expiresAt: number | null | undefined,
  now: Dayjs = dayjs(serverNow())
): TokenExpiry => {
  if (!expiresAt) {
    return { tone: 'normal', label: 'Бессрочный' };
  }

  const expiration = dayjs.unix(expiresAt);
  if (!expiration.isAfter(now)) {
    return { tone: 'expired', label: 'Истёк' };
  }

  const daysLeft = Math.max(
    1,
    calendarDay(expiration.valueOf(), viewerZone()) -
      calendarDay(now.valueOf(), viewerZone())
  );
  if (daysLeft <= EXPIRING_SOON_DAYS) {
    return {
      tone: 'soon',
      label: `Истекает через ${pluralizeRu(daysLeft, ['день', 'дня', 'дней'])}`,
    };
  }

  return {
    tone: 'normal',
    label: `Истекает ${displayTime(expiration.valueOf(), { day: '2-digit', month: '2-digit', year: 'numeric' })}`,
  };
};
