import { calendarDay, serverNow, viewerZone } from '@/shared/lib/time';

const DAY_MS = 24 * 60 * 60 * 1000;

export const startOfDay = (time: number): number => {
  return calendarDay(time, viewerZone()) * DAY_MS;
};

export const formatClock = (time: number): string =>
  new Intl.DateTimeFormat('ru-RU', {
    timeZone: viewerZone(),
    hour: '2-digit',
    minute: '2-digit',
  }).format(time);

/** Day label for run lists: «сегодня», «вчера», «3 дн. назад». */
export const formatRunDay = (
  time: number,
  now: number = serverNow()
): string => {
  const days = Math.round((startOfDay(now) - startOfDay(time)) / DAY_MS);

  if (days <= 0) {
    return 'сегодня';
  }

  if (days === 1) {
    return 'вчера';
  }

  return `${days} дн. назад`;
};
