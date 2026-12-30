export type Flat = number[];
/** Outer ring followed by holes, each a flat x,z list in centimetres. */
export type Poly = Flat[];
export type Rect = [number, number, number, number];

export interface Building {
  /** h house, g garage, m apartments or townhomes, c place of worship, f everything else */
  k: 'h' | 'g' | 'm' | 'c' | 'f';
  x: number; z: number; r: number; h: number; a: number;
  n?: string; t?: string; w?: Rect[]; p?: Flat;
  /** attached garage door: centre x, wall z, width */
  g?: [number, number, number];
  /** front door: x, wall z */
  d?: [number, number];
  /** roof of each wing in w, measured by laser scan: eave and ridge height, ridge along x (0) or z (1), gable (0), hip (1) or flat (2) */
  o?: ([eave: number, top: number, axis: number, kind: number] | 0)[];
  /** county assessor records */
  f?: Facts;
  /** recorded sales, newest first: date, price */
  s?: [string, number][];
}

/** Cook County Assessor: year built, building and lot sq ft, bedrooms, full and half baths, fireplaces, storeys, walls, garage, basement, basement finish, central air. */
export interface Facts { y?: number; sf?: number; lot?: number; bd?: number; ba?: number; hb?: number; fp?: number; st?: string; wall?: string; gar?: string; bs?: string; bf?: string; ac?: 1 }

/**
 * One home for sale. This is the shape an IDX feed would be mapped to:
 * match the feed's address to a building, then fill in the rest.
 */
export interface Listing {
  b: number; street: string; price: number; beds: number; baths: number; sqft: number;
  near: [string, string, number][];
  photos?: string[];
}

export type Line = [name: string, cls: string, pts: Flat];

export interface PlaceData {
  id: string; x: number; z: number; half: number;
  road: Poly[]; walk: Poly[]; drive: Poly[]; lawn: Poly[]; pitch: Poly[]; water: Poly[]; ballast: Poly[];
  curb: Flat[]; rail: Flat[]; lines: Line[]; buildings: Building[];
  trees: [number, number, number, number][];
  signs: [number, number, string, number, string, number][];
  lamps: [number, number, number][]; signals: [number, number][]; cross: [number, number, number, number][];
  labels: [string, string, number, number][]; listings: Listing[];
  /** yard pieces: index into YARD in props.ts, x, z, turn, width; and rows of utility poles (x, z, turn) that wires join */
  yard?: [number, number, number, number, number][]; wires?: [number, number, number][][];
}

export interface PlaceInfo { id: string; name: string; town: string; blurb: string; x: number; z: number; half: number }

export interface RegionData {
  towns: { name: string; shape: Poly[]; x: number; z: number; homes: number }[];
  places: PlaceInfo[]; lines: Record<string, Flat[]>; green: Poly[]; water: Poly[];
  origin: [number, number]; span: number; count: number; buildings: string;
}

export interface Quality { mobile: boolean; shadow: number; ao: boolean; grass: number; ratio: number; treeNear: number }
export type Season = 'summer' | 'fall' | 'winter';
