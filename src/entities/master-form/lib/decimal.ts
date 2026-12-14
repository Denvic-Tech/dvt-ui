interface DecimalParts {
  negative: boolean;
  whole: string;
  fraction: string;
}

const DECIMAL_TEXT = /^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/;
const MAX_DECIMAL_EXPANSION = 100_000;

export function parseDecimal(value: unknown): DecimalParts | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;

  const text = String(value)
    .trim()
    .replace(/_/g, '')
    .replace(/(?<=\d)[\u00a0\u202f]+(?=\d)/g, '');
  const match = DECIMAL_TEXT.exec(
    text.includes('.') ? text : text.replace(',', '.')
  );
  if (!match) return null;

  const [, sign, integer, fraction = '', exponent = '0'] = match;
  const digits = integer + fraction;
  if (!digits) return null;
  if (!/[1-9]/.test(digits)) {
    return { negative: false, whole: '0', fraction: '' };
  }

  const point = integer.length + Number(exponent);
  // Scientific notation can request more zero padding than the editor can render.
  if (
    !Number.isSafeInteger(point) ||
    point < -MAX_DECIMAL_EXPANSION ||
    point - digits.length > MAX_DECIMAL_EXPANSION
  ) {
    return null;
  }

  const whole = point > 0 ? digits.slice(0, point).padEnd(point, '0') : '0';
  const decimals =
    point < 0 ? '0'.repeat(-point) + digits : digits.slice(point);
  return {
    negative: sign === '-',
    whole: whole.replace(/^0+(?=\d)/, ''),
    fraction: decimals.replace(/0+$/, ''),
  };
}

export function formatDecimal(
  value: DecimalParts,
  scale?: number | null
): string {
  const width =
    scale != null && Number.isInteger(scale) && scale <= 18 ? scale : 0;
  const fraction = value.fraction.padEnd(width, '0');
  const integer = (value.negative ? '-' : '') + value.whole;
  return fraction ? `${integer}.${fraction}` : integer;
}

export function compareDecimals(
  left: DecimalParts,
  right: DecimalParts
): number {
  if (left.negative !== right.negative) return left.negative ? -1 : 1;

  // Trailing zeroes are stripped, so fractions of any length compare lexically.
  const difference =
    left.whole.length - right.whole.length ||
    compareDigits(left.whole, right.whole) ||
    compareDigits(left.fraction, right.fraction);
  return left.negative ? -difference : difference;
}

function compareDigits(left: string, right: string): number {
  if (left === right) return 0;
  return left < right ? -1 : 1;
}
