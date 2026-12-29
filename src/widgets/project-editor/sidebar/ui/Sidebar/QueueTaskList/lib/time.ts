import { formatInstant, instantMs, viewerZone } from '@/shared/lib/time';

export const formatDuration = (seconds: number | null): string => {
  if (seconds == null || seconds < 0) {
    return '—';
  }

  if (seconds < 60) {
    return `${seconds}с`;
  }

  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;

  if (minutes < 60) {
    return remainingSeconds > 0
      ? `${minutes}м ${remainingSeconds}с`
      : `${minutes}м`;
  }

  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;

  return remainingMinutes > 0 ? `${hours}ч ${remainingMinutes}м` : `${hours}ч`;
};

export const formatTime = (
  value: string | null | undefined,
  zone = viewerZone()
): string =>
  value
    ? formatInstant(value, zone, { hour: '2-digit', minute: '2-digit' })
    : '';

export const diffSec = (
  from: string | null | undefined,
  to: string | null | undefined
): number | null => {
  const difference = instantMs(to) - instantMs(from);
  return Number.isFinite(difference) ? Math.floor(difference / 1000) : null;
};
