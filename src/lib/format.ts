export const esc = (t: unknown) => String(t).replace(/[&<>"]/g, (m) => '&#' + m.charCodeAt(0) + ';');

/** Number in Turkish UI style (max 2 decimals). */
export const fmNum = (v: number, digits = 2) => v.toLocaleString('tr-TR', { maximumFractionDigits: digits });

/** Number in French document style. */
export const frNum = (v: number, digits = 2) =>
  v.toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: digits });

export const money = (v: number) =>
  v.toLocaleString('fr-FR', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });

export const round2 = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const addDaysISO = (iso: string, days: number) => {
  const d = new Date(iso + 'T12:00:00');
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};

export const frDate = (iso?: string) => (iso ? new Date(iso + 'T12:00:00').toLocaleDateString('fr-FR') : '');
export const trDate = (iso?: string | number) =>
  iso === undefined || iso === '' ? '' : new Date(typeof iso === 'number' ? iso : iso + 'T12:00:00').toLocaleDateString('tr-TR');

export const uid = (prefix = '') => prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const num = (v: unknown) => {
  const n = typeof v === 'number' ? v : parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
