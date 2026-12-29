export type GridMode = 'daily' | 'weekly' | 'hourly';
export type CronGrid = {
  mode: GridMode;
  minute: number;
  hour: number;
  days: string[];
};
export const weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
export const defaultGrid: CronGrid = {
  mode: 'daily',
  hour: 0,
  minute: 0,
  days: ['MON'],
};

/** Accept only the subset represented exactly by the controls. */
export function parseGrid(cron: string): CronGrid | null {
  const parts = cron.trim().split(/\s+/);
  const [m, h, d, month, dow] = parts;
  if (parts.length !== 5 || d !== '*' || month !== '*' || !/^\d{1,2}$/.test(m))
    return null;
  const minute = Number(m);
  if (h === '*')
    return dow === '*' && minute <= 55 && minute % 5 === 0
      ? { ...defaultGrid, mode: 'hourly', minute }
      : null;
  if (
    !/^\d{1,2}$/.test(h) ||
    Number(h) > 23 ||
    ![0, 15, 30, 45].includes(minute)
  )
    return null;
  if (dow === '*') return { ...defaultGrid, minute, hour: Number(h) };
  const days = dow.toUpperCase().split(',');
  if (
    !days.every(day => weekdays.includes(day)) ||
    new Set(days).size !== days.length
  )
    return null;
  return { mode: 'weekly', minute, hour: Number(h), days };
}

export function serializeGrid({ mode, minute, hour, days }: CronGrid) {
  return [
    minute,
    mode === 'hourly' ? '*' : hour,
    '*',
    '*',
    mode === 'weekly' ? days.join(',') : '*',
  ].join(' ');
}
