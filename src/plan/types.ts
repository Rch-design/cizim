export type Side = 'A' | 'B' | 'C' | 'D';
export type WallType = 'dbl' | 'clo' | 'none';
export type PlateType = 'std' | 'hyd' | 'feu';
export type OpeningKind = 'Kapı' | 'Pencere';

export interface Opening {
  t: OpeningKind;
  s: Side;
  /** width (m) */
  w: number;
  /** height (m) */
  h: number;
  /** door hinge on the right (1) or left (0) */
  r: number;
  /** offset from wall start (m); undefined = distributed automatically */
  p?: number;
}

export interface Room {
  n: string;
  x: number;
  y: number;
  /** width along x (m) */
  w: number;
  /** length along y (m) */
  l: number;
  o: Opening[];
  /** merge group id: rooms sharing a group form one open space */
  g?: string;
  pl?: PlateType;
  ty?: Partial<Record<Side, WallType>>;
  /** wall thickness override (cm) */
  th?: Partial<Record<Side, number>>;
}

export type Pt = [number, number];
export type Stroke = Pt[];

/** What a free wall end is joined to: another free wall, or a room wall. */
export type JoinRef = { w: string } | { r: number; s: Side };

/** A wall drawn with the pen, from point a to point b (plan metres). */
export interface FreeWall {
  id: string;
  a: Pt;
  b: Pt;
  /** thickness (cm) */
  th: number;
  /** 'clo' = partition, both faces covered; 'dbl' = lining, one face */
  ty: 'clo' | 'dbl';
  ja?: JoinRef;
  jb?: JoinRef;
}

export interface PlanSettings {
  /** ceiling height (m) */
  h: number;
  /** plate length (m) */
  pb: number;
  /** stud spacing (m) */
  sp: number;
  /** waste (%) */
  f: number;
  mur: boolean;
  pla: boolean;
  iso: boolean;
}

export interface Project extends PlanSettings {
  id: string;
  name: string;
  clientId?: string;
  address?: string;
  R: Room[];
  K: Stroke[];
  /** walls drawn with the pen */
  W?: FreeWall[];
  createdAt: number;
  updatedAt: number;
}

export const SIDES: Side[] = ['A', 'B', 'C', 'D'];

export const DEFAULT_PLAN_SETTINGS: PlanSettings = {
  h: 2.5,
  pb: 2.5,
  sp: 0.6,
  f: 10,
  mur: true,
  pla: true,
  iso: true,
};

export const defaultRooms = (): Room[] => [{ n: 'Oda 1', x: 0, y: 0, w: 4, l: 3, o: [] }];
