// Analog current solver — resistive phasor nodal analysis.
// Known nodes are fixed. The solver solves unknown node voltages.
// It uses one real conductance matrix with two right-hand sides.

import type { AnalogOutput, AnalogReading, DeviceRuntime, MotorFaz } from './model';

export const CURRENT_MAX_AMPS = 20;

export function pairKey(a: string, b: string): string {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

export function currentShade(amps: number): string {
  if (amps < 0.005) return '#000000';
  const clamped = Math.min(Math.max(amps, 0), CURRENT_MAX_AMPS);
  // Fourth-root scale: control currents (0.09-0.35 A) land in visible dark
  // purple instead of near-black, while ordering by absolute amps holds.
  const t = Math.pow(clamped / CURRENT_MAX_AMPS, 0.25);
  const r = Math.round(0x7b * t);
  const g = Math.round(0x2f * t);
  const b = Math.round(0xf7 * t);
  const hex = (v: number): string => v.toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export interface AnalogInput {
  cables: { id: string; a: string; b: string; güç?: boolean }[];
  pressed: { b1: boolean; b2: boolean; b3: boolean; b4: boolean };
  breakers: { motor: boolean; control: boolean };
  paket: boolean;
  estop: boolean;
  termikArmed: boolean;
  dev: DeviceRuntime;
  motorMode?: MotorFaz;
}

interface Cx {
  re: number;
  im: number;
}

interface Edge {
  a: string;
  b: string;
  r: number;
  net: boolean;
}

let cacheKey = '';
let cacheOut: AnalogOutput | null = null;

const CONTACT_R = 0.15;
const LAMP_R = 882;
const COIL_R = 2645;
const SMALL_COIL_R = 5290;
const MOTOR_R = 28.85;
const GND = '__gnd';
const MOTOR_STAR = '__motorStar';
const BUTTONS = ['b1', 'b2', 'b3', 'b4'] as const;
const CONTACTORS = ['c1', 'c2', 'c3', 'c4'] as const;

export function solveAnalog(input: AnalogInput): AnalogOutput {
  const key = JSON.stringify(input);
  if (cacheOut !== null && key === cacheKey) return cacheOut;
  const out = computeAnalog(input);
  cacheKey = key;
  cacheOut = out;
  return out;
}

function computeAnalog(input: AnalogInput): AnalogOutput {
  const { dev } = input;

  // Known-voltage nodes. The solver excludes these nodes from unknowns.
  const known = new Map<string, Cx>();
  const polar230 = (deg: number): Cx => {
    const rad = (deg * Math.PI) / 180;
    return { re: 230 * Math.cos(rad), im: 230 * Math.sin(rad) };
  };
  if (input.paket && !input.estop && input.breakers.motor) {
    known.set('sup.R', polar230(0));
    known.set('sup.S', polar230(-120));
    known.set('sup.T', polar230(120));
  }
  if (!input.estop) {
    known.set('sup.Mp', { re: 0, im: 0 });
    known.set('sup.X', polar230(0));
    known.set('sup.X2', { re: 0, im: 0 });
  }
  if (!input.estop && input.breakers.control) {
    known.set('sup.Rc', polar230(0));
  }
  known.set(GND, { re: 0, im: 0 });

  const edges: Edge[] = [];
  const addEdge = (a: string, b: string, r: number, closed = true): Edge => {
    const e: Edge = { a, b, r, net: closed };
    edges.push(e);
    return e;
  };

  // Cables. When the motor breaker is off, cables touching sup.R/S/T
  // conduct nothing. This filter mirrors the upstream binary solve filter.
  const isRstNode = (n: string): boolean => n === 'sup.R' || n === 'sup.S' || n === 'sup.T';
  const cableEdges = new Map<string, Edge>();
  for (const c of input.cables) {
    if (!input.breakers.motor && (isRstNode(c.a) || isRstNode(c.b))) continue;
    cableEdges.set(c.id, addEdge(c.a, c.b, c.güç ? 0.1 : 0.2, true));
  }

  // Buttons. The rules mirror useSim deviceContacts exactly.
  const buttonEdges = new Map<string, Edge[]>();
  for (const b of BUTTONS) {
    const pressed = input.pressed[b];
    buttonEdges.set(b, [
      addEdge(`${b}.c1`, `${b}.c2`, CONTACT_R, !pressed),
      addEdge(`${b}.nc`, `${b}.no`, CONTACT_R, pressed),
    ]);
  }

  // Thermal relay contacts
  const termikEdges: Edge[] = [
    addEdge('e.tn.a', 'e.tn.b', CONTACT_R, input.termikArmed),
    addEdge('e.tc.a', 'e.tc.b', CONTACT_R, input.termikArmed),
  ];
  for (const m of ['m1', 'm2', 'm3'] as const) {
    termikEdges.push(addEdge(`e.${m}.a`, `e.${m}.b`, CONTACT_R, true));
  }

  // d1 relay contacts
  const d1Edges: Edge[] = [
    addEdge('d1.com', 'd1.nc', CONTACT_R, !dev.d1),
    addEdge('d1.com', 'd1.no', CONTACT_R, dev.d1),
  ];

  // d2 timer relay contacts
  const d2Edges: Edge[] = [
    addEdge('d2.no.a', 'd2.no.b', CONTACT_R, dev.zr.closed),
  ];
  for (const row of ['c1', 'c2'] as const) {
    d2Edges.push(addEdge(`d2.${row}.com`, `d2.${row}.no`, CONTACT_R, dev.zr.closed));
    d2Edges.push(addEdge(`d2.${row}.com`, `d2.${row}.nc`, CONTACT_R, !dev.zr.closed));
  }

  // Contactor poles. Socket prefix is the contactor key itself.
  const contactorEdges = new Map<string, Edge[]>();
  for (const k of CONTACTORS) {
    const on = dev.contactors[k];
    const list: Edge[] = [];
    for (const p of ['m1', 'm2', 'x1', 'x2', 'x3'] as const) {
      list.push(addEdge(`${k}.${p}.a`, `${k}.${p}.b`, CONTACT_R, on));
    }
    for (const p of ['k1', 'k2'] as const) {
      list.push(addEdge(`${k}.${p}.a`, `${k}.${p}.b`, CONTACT_R, !on));
    }
    contactorEdges.set(k, list);
  }

  // No internal F3 edges exist upstream. The RST supply reaches e.m*.a
  // only through student cables. The motor breaker reading uses those
  // cable edges. See the breakerMotor reading below.

  // Always-present loads
  const loadEdges = new Map<string, Edge>();
  const addLoad = (keyName: string, a: string, b: string, r: number): void => {
    loadEdges.set(keyName, addEdge(a, b, r, true));
  };
  addLoad('extYellow', 'ext.fazY', 'ext.gnd', LAMP_R);
  addLoad('extRed', 'ext.fazR', 'ext.gnd', LAMP_R);
  addLoad('extGreen', 'ext.fazG', 'ext.gnd', LAMP_R);
  addLoad('lampWhite', 'sup.X', 'sup.X2', LAMP_R);
  addLoad('lampRed', 'sup.R', GND, LAMP_R);
  addLoad('lampGreen', 'sup.S', GND, LAMP_R);
  addLoad('lampYellow', 'sup.T', GND, LAMP_R);
  addLoad('lampCtrl', 'sup.Rc', GND, LAMP_R);
  for (const k of CONTACTORS) {
    const keyName = `coil${k.toUpperCase()}`;
    addLoad(keyName, `${k}.a1`, `${k}.a2`, COIL_R);
  }
  addLoad('coilD1', 'd1.a1', 'd1.a2', SMALL_COIL_R);
  addLoad('coilZR', 'd2.a1', 'd2.a2', SMALL_COIL_R);

  const motorEdges: Edge[] = [];
  if (input.motorMode === 1) {
    motorEdges.push(addEdge('sup.U', 'sup.W', 70, true));
    motorEdges.push(addEdge('sup.V', 'sup.W', 100, true));
  } else {
    for (const node of ['sup.U', 'sup.V', 'sup.W']) {
      motorEdges.push(addEdge(node, MOTOR_STAR, MOTOR_R, true));
    }
  }

  // Unknown nodes are all non-known nodes in a network edge.
  const indexOf = new Map<string, number>();
  for (const e of edges) {
    if (!e.net) continue;
    for (const node of [e.a, e.b]) {
      if (!known.has(node) && !indexOf.has(node)) indexOf.set(node, indexOf.size);
    }
  }
  const n = indexOf.size;

  // Augmented matrix: conductance columns, then real and imaginary RHS.
  const aug: number[][] = [];
  for (let i = 0; i < n; i++) aug.push(new Array<number>(n + 2).fill(0));

  for (const e of edges) {
    if (!e.net || e.a === e.b) continue;
    const g = 1 / e.r;
    const ia = indexOf.get(e.a);
    const ib = indexOf.get(e.b);
    const ka = known.get(e.a);
    const kb = known.get(e.b);
    if (ia !== undefined && ib !== undefined) {
      const rowA = aug[ia]!;
      const rowB = aug[ib]!;
      rowA[ia] = rowA[ia]! + g;
      rowB[ib] = rowB[ib]! + g;
      rowA[ib] = rowA[ib]! - g;
      rowB[ia] = rowB[ia]! - g;
    } else if (ia !== undefined && kb !== undefined) {
      const rowA = aug[ia]!;
      rowA[ia] = rowA[ia]! + g;
      rowA[n] = rowA[n]! + g * kb.re;
      rowA[n + 1] = rowA[n + 1]! + g * kb.im;
    } else if (ib !== undefined && ka !== undefined) {
      const rowB = aug[ib]!;
      rowB[ib] = rowB[ib]! + g;
      rowB[n] = rowB[n]! + g * ka.re;
      rowB[n + 1] = rowB[n + 1]! + g * ka.im;
    }
  }
  // Leakage conductance keeps isolated nodes regular.
  for (let i = 0; i < n; i++) {
    const row = aug[i]!;
    row[i] = row[i]! + 1e-6;
  }

  // Gaussian elimination with partial pivoting. One pass solves both RHS values.
  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let pivotAbs = Math.abs(aug[col]![col]!);
    for (let r = col + 1; r < n; r++) {
      const v = Math.abs(aug[r]![col]!);
      if (v > pivotAbs) {
        pivotAbs = v;
        pivotRow = r;
      }
    }
    if (pivotAbs < 1e-12) continue;
    if (pivotRow !== col) {
      const tmp = aug[col]!;
      aug[col] = aug[pivotRow]!;
      aug[pivotRow] = tmp;
    }
    const pivotRowArr = aug[col]!;
    const pivot = pivotRowArr[col]!;
    for (let r = col + 1; r < n; r++) {
      const row = aug[r]!;
      const factor = row[col]! / pivot;
      if (factor === 0) continue;
      for (let c = col; c < n + 2; c++) {
        row[c] = row[c]! - factor * pivotRowArr[c]!;
      }
    }
  }

  const solRe = new Array<number>(n).fill(0);
  const solIm = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    const row = aug[i]!;
    const diag = row[i]!;
    if (Math.abs(diag) < 1e-12) continue;
    let sumRe = row[n]!;
    let sumIm = row[n + 1]!;
    for (let j = i + 1; j < n; j++) {
      sumRe -= row[j]! * solRe[j]!;
      sumIm -= row[j]! * solIm[j]!;
    }
    solRe[i] = sumRe / diag;
    solIm[i] = sumIm / diag;
  }

  const voltage = (node: string): Cx => {
    const k = known.get(node);
    if (k !== undefined) return k;
    const i = indexOf.get(node);
    if (i === undefined) return { re: 0, im: 0 };
    return { re: solRe[i] ?? 0, im: solIm[i] ?? 0 };
  };
  const vMag = (node: string): number => {
    const v = voltage(node);
    return Math.hypot(v.re, v.im);
  };
  const diffMag = (e: Edge): number => {
    const va = voltage(e.a);
    const vb = voltage(e.b);
    return Math.hypot(va.re - vb.re, va.im - vb.im);
  };
  const currentCx = (e: Edge): Cx => {
    if (!e.net) return { re: 0, im: 0 };
    const va = voltage(e.a);
    const vb = voltage(e.b);
    return { re: (va.re - vb.re) / e.r, im: (va.im - vb.im) / e.r };
  };
  const currentMag = (e: Edge): number => {
    const i = currentCx(e);
    return Math.hypot(i.re, i.im);
  };
  const maxCurrent = (list: readonly Edge[]): number =>
    list.reduce((m, e) => Math.max(m, currentMag(e)), 0);
  const maxDrop = (list: readonly Edge[]): number =>
    list.reduce((m, e) => Math.max(m, diffMag(e)), 0);
  const maxNodeVolts = (nodes: readonly string[]): number =>
    nodes.reduce((m, node) => Math.max(m, vMag(node)), 0);

  // Cable readings
  const cables: Record<string, AnalogReading> = {};
  for (const c of input.cables) {
    const e = cableEdges.get(c.id);
    if (e === undefined) continue;
    const va = voltage(c.a);
    const vb = voltage(c.b);
    const cur = currentCx(e);
    const amps = Math.hypot(cur.re, cur.im);
    const drop = Math.hypot(va.re - vb.re, va.im - vb.im);
    const volts = Math.max(Math.hypot(va.re, va.im), Math.hypot(vb.re, vb.im));
    const dirRe = va.re * cur.re + va.im * cur.im;
    let dir: 1 | -1 = 1;
    if (Math.abs(dirRe) >= 1e-9) {
      dir = dirRe >= 0 ? 1 : -1;
    } else {
      // a sits at the zero reference. Energy flows b to a when the b end
      // delivers power into the cable, i.e. Re(Vb * conj(I)) is negative.
      const fb = vb.re * cur.re + vb.im * cur.im;
      if (Math.abs(fb) >= 1e-9) dir = fb >= 0 ? 1 : -1;
      else dir = 1;
    }
    cables[c.id] = {
      volts,
      amps,
      watts: volts * amps,
      drop,
      dir,
    };
  }

  const byPair: Record<string, number> = {};
  for (const e of edges) {
    if (e.a.startsWith('__') || e.b.startsWith('__')) continue;
    const cur = currentCx(e);
    const amps = Math.hypot(cur.re, cur.im);
    const key = pairKey(e.a, e.b);
    byPair[key] = (byPair[key] ?? 0) + amps;
  }

  const components: Record<string, AnalogReading> = {};

  const loadReading = (e: Edge): AnalogReading => {
    const volts = diffMag(e);
    const amps = currentMag(e);
    return { volts, amps, watts: volts * amps, drop: volts, dir: 1 };
  };

  const loadKeys = [
    'extRed',
    'extGreen',
    'extYellow',
    'lampWhite',
    'lampRed',
    'lampGreen',
    'lampYellow',
    'lampCtrl',
    'coilC1',
    'coilC2',
    'coilC3',
    'coilC4',
    'coilD1',
    'coilZR',
  ];
  for (const keyName of loadKeys) {
    const e = loadEdges.get(keyName);
    if (e !== undefined) components[keyName] = loadReading(e);
  }

  // Motor windings
  {
    const amps = maxCurrent(motorEdges);
    const volts = maxDrop(motorEdges);
    let watts = 0;
    for (const e of motorEdges) {
      const d = diffMag(e);
      watts += (d * d) / e.r;
    }
    components.motor = { volts, amps, watts, drop: volts, dir: 1 };
  }

  // Buttons
  for (const b of BUTTONS) {
    const list = buttonEdges.get(b) ?? [];
    const amps = maxCurrent(list);
    const volts = maxNodeVolts([`${b}.c1`, `${b}.c2`, `${b}.nc`, `${b}.no`]);
    components[`btn${b.toUpperCase()}`] = {
      volts,
      amps,
      watts: volts * amps,
      drop: maxDrop(list),
      dir: 1,
    };
  }

  // Devices that combine a coil load with contact edges
  const deviceReading = (coil: Edge, contactEdges: readonly Edge[]): AnalogReading => {
    const coilVolts = diffMag(coil);
    const coilAmps = currentMag(coil);
    const contactAmps = maxCurrent(contactEdges);
    const amps = Math.max(coilAmps, contactAmps);
    const sockets = [...new Set(contactEdges.flatMap((e) => [e.a, e.b]))];
    const volts = contactAmps > 0.001 ? maxNodeVolts(sockets) : coilVolts;
    const drop = Math.max(coilVolts, maxDrop(contactEdges));
    return { volts, amps, watts: volts * amps, drop, dir: 1 };
  };

  for (const k of CONTACTORS) {
    const coil = loadEdges.get(`coil${k.toUpperCase()}`);
    if (coil !== undefined) {
      components[`dev${k.toUpperCase()}`] = deviceReading(coil, contactorEdges.get(k) ?? []);
    }
  }
  {
    const coil = loadEdges.get('coilD1');
    if (coil !== undefined) components.devD1 = deviceReading(coil, d1Edges);
  }
  {
    const coil = loadEdges.get('coilZR');
    if (coil !== undefined) components.devD2 = deviceReading(coil, d2Edges);
  }

  // Thermal relay
  {
    const amps = maxCurrent(termikEdges);
    const volts = maxNodeVolts([
      'e.tn.a', 'e.tn.b', 'e.tc.a', 'e.tc.b',
      'e.m1.a', 'e.m1.b', 'e.m2.a', 'e.m2.b', 'e.m3.a', 'e.m3.b',
    ]);
    components.termik = {
      volts,
      amps,
      watts: volts * amps,
      drop: maxDrop(termikEdges),
      dir: 1,
    };
  }

  // Cable edges incident to a node set
  const incidentCables = (nodes: readonly string[]): Edge[] => {
    const outList: Edge[] = [];
    for (const c of input.cables) {
      if (nodes.includes(c.a) || nodes.includes(c.b)) {
        const e = cableEdges.get(c.id);
        if (e !== undefined) outList.push(e);
      }
    }
    return outList;
  };

  // All edges (cables, contacts, loads) incident to a node set
  const incidentAll = (nodes: readonly string[]): Edge[] =>
    edges.filter((e) => nodes.includes(e.a) || nodes.includes(e.b));

  // Motor breaker (F3). No internal edges exist. The reading covers every
  // edge at sup.R/S/T, so panel probe lamps count while the motor is off.
  {
    const amps = input.breakers.motor ? maxCurrent(incidentAll(['sup.R', 'sup.S', 'sup.T'])) : 0;
    const volts = maxNodeVolts(['sup.R', 'sup.S', 'sup.T', 'e.m1.a', 'e.m2.a', 'e.m3.a']);
    components.breakerMotor = {
      volts,
      amps,
      watts: volts * amps,
      drop: volts,
      dir: 1,
    };
  }

  // Control breaker
  {
    const amps = input.breakers.control ? maxCurrent(incidentAll(['sup.Rc'])) : 0;
    const volts = vMag('sup.Rc');
    components.breakerControl = {
      volts,
      amps,
      watts: volts * amps,
      drop: volts,
      dir: 1,
    };
  }

  // Main switch (paket)
  {
    const nodes = ['sup.R', 'sup.S', 'sup.T'];
    const amps = maxCurrent(incidentAll(nodes));
    const volts = maxNodeVolts(nodes);
    components.paket = {
      volts,
      amps,
      watts: volts * amps,
      drop: volts,
      dir: 1,
    };
  }

  // Emergency stop
  {
    const amps = maxCurrent(incidentAll(['sup.Rc', 'sup.Mp', 'sup.R', 'sup.S', 'sup.T', 'sup.X', 'sup.X2']));
    const volts = maxNodeVolts(['sup.Rc', 'sup.Mp', 'sup.R', 'sup.S', 'sup.T', 'sup.X', 'sup.X2']);
    components.estop = {
      volts,
      amps,
      watts: volts * amps,
      drop: volts,
      dir: 1,
    };
  }

  return { cables, components, byPair };
}
