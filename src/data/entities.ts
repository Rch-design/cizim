import { DEFAULT_PLAN_SETTINGS, defaultRooms, type Project, type Room, type Stroke } from '../plan/types';
import { num, uid } from '../lib/format';
import { getState, setState } from './store';
import type { Client } from './types';

export function createClient(p: Partial<Client> = {}): Client {
  const c: Client = {
    id: uid('c'),
    name: '',
    address: '',
    postalCode: '',
    city: '',
    email: '',
    phone: '',
    createdAt: Date.now(),
    ...p,
  };
  setState((s) => ({ ...s, clients: [c, ...s.clients] }));
  return c;
}

export function updateClient(id: string, patch: Partial<Client>) {
  setState((s) => ({ ...s, clients: s.clients.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
}

export function deleteClient(id: string) {
  setState((s) => ({
    ...s,
    clients: s.clients.filter((c) => c.id !== id),
    projects: s.projects.map((p) => (p.clientId === id ? { ...p, clientId: undefined } : p)),
  }));
}

export function createProject(p: Partial<Project> = {}): Project {
  const pr: Project = {
    id: uid('p'),
    name: '',
    ...DEFAULT_PLAN_SETTINGS,
    R: defaultRooms(),
    K: [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
    ...p,
  };
  setState((s) => ({ ...s, projects: [pr, ...s.projects], currentProjectId: pr.id }));
  return pr;
}

export function saveProject(pr: Project) {
  setState((s) => ({
    ...s,
    projects: s.projects.map((p) => (p.id === pr.id ? { ...pr, updatedAt: Date.now() } : p)),
  }));
}

export function deleteProject(id: string) {
  setState((s) => ({
    ...s,
    projects: s.projects.filter((p) => p.id !== id),
    currentProjectId: s.currentProjectId === id ? undefined : s.currentProjectId,
  }));
}

export function duplicateProject(id: string): Project | undefined {
  const src = getState().projects.find((p) => p.id === id);
  if (!src) return undefined;
  const copy = structuredClone(src);
  return createProject({ ...copy, id: uid('p'), name: (src.name || 'Adsız proje') + ' (kopya)', createdAt: Date.now() });
}

const SIDE_KEYS = ['A', 'B', 'C', 'D'] as const;

/** Sanitizes rooms coming from an imported file (same rules as the original prototype). */
export function cleanRooms(R: unknown[]): Room[] {
  return (R as Record<string, any>[]).map((r) => ({
    n: String(r.n ?? 'Oda'),
    x: num(r.x),
    y: num(r.y),
    w: num(r.w) || 3,
    l: num(r.l) || 3,
    ...(r.g ? { g: String(r.g) } : {}),
    pl: ['hyd', 'feu'].includes(r.pl) ? r.pl : 'std',
    ty: Object.fromEntries(SIDE_KEYS.filter((k) => ['dbl', 'clo', 'none'].includes(r.ty?.[k])).map((k) => [k, r.ty[k]])),
    th: Object.fromEntries(SIDE_KEYS.filter((k) => num(r.th?.[k]) > 0).map((k) => [k, num(r.th[k])])),
    o: (Array.isArray(r.o) ? r.o : []).map((o: Record<string, any>) => ({
      t: o.t === 'Pencere' ? 'Pencere' : 'Kapı',
      s: SIDE_KEYS.includes(o.s) ? o.s : 'A',
      w: num(o.w),
      h: num(o.h),
      r: num(o.r),
      ...(o.p === undefined ? {} : { p: num(o.p) }),
    })),
  }));
}

/** Imports a backup made with the original "Placo Plan" prototype ({pid, items:{id:{d,t}}}). */
export function importPrototypeBackup(v: any): number {
  const items = Object.values(v?.items || {}) as { d: any; t?: number }[];
  let n = 0;
  for (const it of items) {
    const d = it?.d;
    if (!d || !Array.isArray(d.R) || !d.R.length) continue;
    createProject({
      name: String(d.pn || 'İçe aktarılan proje'),
      R: cleanRooms(d.R),
      K: (Array.isArray(d.K) ? d.K : []).map((k: any[]) => k.map((q) => [num(q[0]), num(q[1])])) as Stroke[],
      h: num(d.h) || 2.5,
      pb: num(d.pb) || 2.5,
      sp: num(d.sp) || 0.6,
      f: d.f === undefined ? 10 : num(d.f),
      mur: d.mur !== false,
      pla: d.pla !== false,
      iso: d.iso !== false,
      createdAt: it.t || Date.now(),
    });
    n++;
  }
  return n;
}
