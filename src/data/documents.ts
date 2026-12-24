import { computeQuantities, type PlanQuantities } from '../plan/calc';
import type { Project } from '../plan/types';
import { addDaysISO, round2, todayISO, uid } from '../lib/format';
import { getState, setState } from './store';
import type { CatalogItem, Doc, DocLine, DocType } from './types';

export const PREFIX: Record<DocType, string> = { devis: 'D', facture: 'F' };

export const formatNumber = (type: DocType, year: number, seq: number) =>
  `${PREFIX[type]}-${year}-${String(seq).padStart(3, '0')}`;

/** Reserves the next number for a document type, e.g. D-2026-001. Numbers are never reused. */
export function nextNumber(type: DocType, date = todayISO()): string {
  const year = +date.slice(0, 4);
  const key = `${PREFIX[type]}-${year}`;
  const s = getState();
  const used = s.documents
    .filter((d) => d.type === type && d.number.startsWith(key + '-'))
    .map((d) => parseInt(d.number.slice(key.length + 1), 10) || 0);
  const seq = Math.max(s.counters[key] || 0, ...used, 0) + 1;
  setState((st) => ({ ...st, counters: { ...st.counters, [key]: seq } }));
  return formatNumber(type, year, seq);
}

export interface Totals {
  ht: number;
  tva: number;
  ttc: number;
}

export const lineTotal = (l: DocLine) => (l.kind === 'title' ? 0 : round2(l.qty * l.unitPrice));

export function computeTotals(doc: Pick<Doc, 'lines' | 'tvaRate'>): Totals {
  const ht = round2(doc.lines.reduce((t, l) => t + lineTotal(l), 0));
  const tva = round2((ht * (doc.tvaRate || 0)) / 100);
  return { ht, tva, ttc: round2(ht + tva) };
}

export const newLine = (p: Partial<DocLine> = {}): DocLine => ({
  id: uid('l'),
  kind: 'item',
  designation: '',
  unit: 'u',
  qty: 1,
  unitPrice: 0,
  ...p,
});

export const lineFromCatalog = (c: CatalogItem, qty = 1): DocLine =>
  newLine({ designation: c.designation, unit: c.unit, qty: round2(qty), unitPrice: c.price });

export interface PlanLineOptions {
  /** m² based labour+supply lines (doublage, cloison, plafond, isolation) */
  prestations: boolean;
  /** detailed material list as supply lines */
  fournitures: boolean;
}

/** Builds French document lines from a plan's computed quantities and the price catalog. */
export function linesFromPlan(project: Project, catalog: CatalogItem[], opts: PlanLineOptions): DocLine[] {
  const q: PlanQuantities = computeQuantities(project.R, project);
  const byKey = (k: string) => catalog.find((c) => c.key === k);
  const lines: DocLine[] = [];
  const push = (key: string, qty: number, fallback: Omit<CatalogItem, 'id'>) => {
    if (qty <= 0.005) return;
    lines.push(lineFromCatalog(byKey(key) || { id: key, ...fallback }, qty));
  };
  const place = project.address ? ` — ${project.address}` : '';
  lines.push(newLine({ kind: 'title', designation: `Chantier : ${project.name || 'Projet sans nom'}${place}`, qty: 0, unit: '' }));

  if (opts.prestations) {
    lines.push(newLine({ kind: 'title', designation: 'Travaux de plâtrerie (métré d’après plan)', qty: 0, unit: '' }));
    if (project.mur) {
      push('doublage', q.doublage, { designation: 'Doublage BA13 sur ossature', unit: 'm²', price: 0 });
      push('cloison', q.cloison, { designation: 'Cloison 72/48 BA13', unit: 'm²', price: 0 });
    }
    if (project.pla) push('plafond', q.ceiling, { designation: 'Plafond BA13 sur ossature', unit: 'm²', price: 0 });
    if (project.iso) push('isolation', q.isolation, { designation: 'Isolation laine minérale', unit: 'm²', price: 0 });
    push('plusvalue_hyd', q.plates.hyd, { designation: 'Plus-value plaque hydrofuge', unit: 'm²', price: 0 });
    push('plusvalue_feu', q.plates.feu, { designation: 'Plus-value plaque coupe-feu', unit: 'm²', price: 0 });
  }
  if (opts.fournitures) {
    lines.push(newLine({ kind: 'title', designation: 'Fournitures (quantités estimées, chutes comprises)', qty: 0, unit: '' }));
    for (const m of q.materials) push(m.key, m.qty, { designation: m.label, unit: m.unit, price: 0 });
  }
  return lines;
}

export function createDoc(type: DocType, p: Partial<Doc> = {}): Doc {
  const s = getState().settings;
  const date = p.date || todayISO();
  const doc: Doc = {
    id: uid(type === 'devis' ? 'd' : 'f'),
    type,
    number: nextNumber(type, date),
    date,
    dueDate: addDaysISO(date, type === 'devis' ? s.devisValidityDays : s.paymentDays),
    title: '',
    lines: [],
    tvaRate: s.defaultTva,
    status: type === 'devis' ? 'draft' : 'unpaid',
    notes: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...p,
  };
  setState((st) => ({ ...st, documents: [doc, ...st.documents] }));
  return doc;
}

export function createDevisFromPlan(project: Project, opts: PlanLineOptions, clientId?: string): Doc {
  const { catalog } = getState().settings;
  return createDoc('devis', {
    clientId: clientId ?? project.clientId,
    projectId: project.id,
    title: `Travaux de plâtrerie — ${project.name || 'Projet'}`,
    lines: linesFromPlan(project, catalog, opts),
  });
}

export function updateDoc(id: string, patch: Partial<Doc>) {
  setState((st) => ({
    ...st,
    documents: st.documents.map((d) => (d.id === id ? { ...d, ...patch, updatedAt: Date.now() } : d)),
  }));
}

export function deleteDoc(id: string) {
  setState((st) => ({
    ...st,
    documents: st.documents
      .filter((d) => d.id !== id)
      .map((d) => (d.linkedId === id ? { ...d, linkedId: undefined } : d)),
  }));
}

/** Creates the facture for a devis (once) and marks the devis as accepted. */
export function convertToFacture(devisId: string): Doc | undefined {
  const devis = getState().documents.find((d) => d.id === devisId && d.type === 'devis');
  if (!devis) return undefined;
  if (devis.linkedId) {
    const existing = getState().documents.find((d) => d.id === devis.linkedId);
    if (existing) return existing;
  }
  const facture = createDoc('facture', {
    clientId: devis.clientId,
    projectId: devis.projectId,
    title: devis.title,
    lines: devis.lines.map((l) => ({ ...l, id: uid('l') })),
    tvaRate: devis.tvaRate,
    notes: devis.notes,
    linkedId: devis.id,
  });
  updateDoc(devis.id, { status: 'accepted', linkedId: facture.id });
  return facture;
}

export function duplicateDoc(id: string): Doc | undefined {
  const src = getState().documents.find((d) => d.id === id);
  if (!src) return undefined;
  return createDoc(src.type, {
    clientId: src.clientId,
    projectId: src.projectId,
    title: src.title,
    lines: src.lines.map((l) => ({ ...l, id: uid('l') })),
    tvaRate: src.tvaRate,
    notes: src.notes,
  });
}

export const STATUS_LABEL: Record<string, string> = {
  draft: 'Taslak',
  sent: 'Gönderildi',
  accepted: 'Kabul edildi',
  refused: 'Reddedildi',
  unpaid: 'Ödenmedi',
  paid: 'Ödendi',
};
