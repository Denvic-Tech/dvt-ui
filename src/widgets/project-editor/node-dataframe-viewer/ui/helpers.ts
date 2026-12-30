import { MAX_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from './styles';

let measureCanvas: HTMLCanvasElement | null = null;

function measureTextPx(text: string, font: string) {
  if (!measureCanvas) measureCanvas = document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return text.length * 8;
  ctx.font = font;
  return ctx.measureText(text).width;
}

/** Column width by header text (includes icon/gaps/padding). */
export function calcHeaderWidth(colName: string, headerFont: string) {
  const textW = measureTextPx(colName, headerFont);
  const iconW = 18;
  const gap = 8;
  const padding = 12 * 2;
  const extra = 12;
  const w = Math.ceil(textW + iconW + gap + padding + extra);
  return Math.max(MIN_COLUMN_WIDTH, Math.min(w, MAX_COLUMN_WIDTH));
}
