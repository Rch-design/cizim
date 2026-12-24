export const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (m) => '&#' + m.charCodeAt(0) + ';');

/** Number in Turkish UI style (max 2 decimals). */
export const fmNum = (v: number, digits = 2) => v.toLocaleString('tr-TR', { maximumFractionDigits: digits });

export const trDate = (iso?: string | number) =>
  iso === undefined || iso === '' ? '' : new Date(typeof iso === 'number' ? iso : iso + 'T12:00:00').toLocaleDateString('tr-TR');

export const uid = (prefix = '') => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
