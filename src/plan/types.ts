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
  /** locked: cannot be moved, resized or deleted */
  lk?: boolean;
}

export type Pt = [number, number];
export type Stroke = Pt[];

/** What a free wall end is joined to: another free wall, or a room wall. */
export type JoinRef = { w: string } | { r: number; s: Side };

/** A door or window in a pen wall; `p` is measured from end a. */
export type WallOpening = Omit<Opening, 's'>;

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
  /** free angle: dragging an end may rotate the wall; otherwise it keeps its direction */
  fa?: boolean;
  o?: WallOpening[];
  /** locked: cannot be moved, resized or deleted */
  lk?: boolean;
}

/** A straight stair with its stairwell (trémie) in the ceiling above. */
export interface Stair {
  id: string;
  /** top-left corner of the footprint (plan metres) */
  x: number;
  y: number;
  /** width across the steps (m) */
  wd: number;
  /** horizontal run, first to last nosing (m) */
  rn: number;
  /** climbing direction: towards wall A (up), B (right), C (down), D (left) of the plan */
  dir: Side;
  /** floor-to-floor height (m) */
  H: number;
  /** upper floor slab thickness (cm) */
  e: number;
  /** has a stairwell opening in the ceiling */
  tr: boolean;
  /** stairwell length along the run (m); undefined = minimum for 2 m headroom */
  tl?: number;
  /** height of the plasterboard lining around the stairwell edge (cm) */
  trH: number;
  /** plasterboard under the flight (rampant) */
  soffit: boolean;
  /** number of closed triangular sides under the flight */
  side: 0 | 1 | 2;
  /** locked: cannot be moved, resized or deleted */
  lk?: boolean;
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
  S?: Stair[];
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
