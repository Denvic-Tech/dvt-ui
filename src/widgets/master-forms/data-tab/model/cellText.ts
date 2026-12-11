export function cellText(value: unknown): string {
  if (value == null) return '';
  if (value === true) return 'Да';
  if (value === false) return 'Нет';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}
