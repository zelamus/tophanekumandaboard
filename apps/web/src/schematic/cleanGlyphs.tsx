// Clean geometric schematic glyphs. Local coordinates are y-down viewBox units
// that match the measured glyph footprints. Strokes use the live wire width.
import type { ReactNode } from 'react';

const INK = '#1c1c1e';

export interface BookGlyphDef {
  W: number;
  H: number;
  draw: (sw: number) => ReactNode;
}

export interface GlyphGeom {
  bbox: [number, number, number, number];
  top: [number, number];
  bot: [number, number];
  left: [number, number];
  right: [number, number];
}

export function BookGlyph({
  def,
  x,
  y,
  scale,
  sw = 32,
}: {
  def: BookGlyphDef;
  x: number;
  y: number;
  scale: number;
  sw?: number;
  only?: number[];
}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{def.draw(sw)}</g>;
}

function stroke(sw: number, children: ReactNode) {
  return (
    <g fill="none" stroke={INK} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round">
      {children}
    </g>
  );
}

function fill(children: ReactNode) {
  return (
    <g fill={INK} stroke="none">
      {children}
    </g>
  );
}

function def(W: number, H: number, draw: (sw: number) => ReactNode): BookGlyphDef {
  return { W, H, draw };
}

function vgeom(W: number, H: number, tx: number): GlyphGeom {
  return { bbox: [0, 0, W, H], top: [tx, 0], bot: [tx, H], left: [0, H / 2], right: [W, H / 2] };
}

function hgeom(W: number, H: number, ty: number): GlyphGeom {
  return { bbox: [0, 0, W, H], top: [W / 2, 0], bot: [W / 2, H], left: [0, ty], right: [W, ty] };
}

/* ==================== IEC glyphs ==================== */

const iecAutoFuse = def(
  269.8,
  531.1,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <path d="M257.3 0 V138" />
          <path d="M181 135 L257.3 425" />
          <path d="M257.3 425 V531.1" />
          <path d="M16 296 L68 272 V220 H136 V252 L209 243" />
          <path d="M96 344 L223 295" />
        </>,
      )}
      {fill(<path d="M0 360 L80 308 L108 382 Z" />)}
    </>
  ),
);

const iecCoil = def(
  462.7,
  561.2,
  (sw) =>
    stroke(
      sw,
      <>
        <rect x={16} y={168} width={430.7} height={220} rx={10} />
        <path d="M228.1 0 V168 M228.1 388 V561.2" />
      </>,
    ),
);

const iecLamp = def(
  277.1,
  540.7,
  (sw) =>
    stroke(
      sw,
      <>
        <circle cx={138.55} cy={270.35} r={122.55} />
        <path d="M138.55 0 V147.8 M138.55 392.9 V540.7" />
        <path d="M51.9 183.7 L225.2 357 M225.2 183.7 L51.9 357" />
      </>,
    ),
);

const iecStop = def(
  197.6,
  535,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M60.15 0 V168 M60.15 168 H181.6" />
        <path d="M135 145 L60.15 430" />
        <path d="M60.15 430 V535" />
        <path d="M16 267.5 H102.9" />
      </>,
    ),
);

const iecStart = def(
  146.2,
  540.9,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M133.65 0 V150" />
        <path d="M58 150 L133.65 465 V540.9" />
        <path d="M16 270.5 H87" />
      </>,
    ),
);

const iecLimitNO = def(
  131.2,
  532.8,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <path d="M117.5 0 V150" />
          <path d="M42 150 L117.5 437 V532.8" />
        </>,
      )}
      {fill(<path d="M0 233 L54.6 198 L86.5 319 Z" />)}
    </>
  ),
);

const iecLimitNC = def(
  149.3,
  530.7,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <path d="M16 0 V165 H133.3" />
          <path d="M92 132 L16 435 V530.7" />
        </>,
      )}
      {fill(<path d="M0 206 L76 190 L44 325 Z" />)}
    </>
  ),
);

const iecThermalNO = def(
  294.8,
  541.8,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M282.1 0 V155 M217 160 L282.1 450 V541.8" />
        <path d="M16 274 H92 V221 H165 V274 H242.6" />
      </>,
    ),
);

const iecThermalNC = def(
  350.8,
  540.4,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M204.55 0 V170 M204.55 170 H334.8" />
        <path d="M280 150 L204.55 432 V540.4" />
        <path d="M16 271 H90 V222 H162 V271 H248" />
      </>,
    ),
);

const iecContactNO = def(
  103.2,
  568.8,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M91.35 0 V150" />
        <path d="M16 150 L91.35 470 V568.8" />
      </>,
    ),
);

const iecContactNC = def(
  159.8,
  576.3,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M16 0 V173 H143.8" />
        <path d="M93 150 L16 450 V576.3" />
      </>,
    ),
);

const iecTimerCoilOn = def(
  576.6,
  569.3,
  (sw) =>
    stroke(
      sw,
      <>
        <rect x={16} y={176} width={544.6} height={219} rx={10} />
        <path d="M233.5 176 V395" />
        <path d="M341.8 0 V176 M341.8 395 V569.3" />
        <path d="M38 196 L212 376 M212 196 L38 376" />
      </>,
    ),
);

const iecTimerCoilOff = def(
  471.6,
  581.5,
  (sw) => (
    <>
      <rect x={16} y={176} width={174} height={226} rx={8} fill={INK} stroke="none" />
      {stroke(
        sw,
        <>
          <rect x={16} y={176} width={439.6} height={226} rx={10} />
          <path d="M237.4 0 V176 M237.4 402 V581.5" />
        </>,
      )}
    </>
  ),
);

const iecTimerNON = def(
  272.6,
  562.4,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M257.2 0 V150 M179 140 L257.2 450 V562.4" />
        <path d="M83 224 A71 71 0 0 0 83 366" />
        <path d="M15.3 273.5 H213.2" />
        <path d="M14.7 314.5 H223.7" />
      </>,
    ),
);

const iecTimerNCN = def(
  318.7,
  566.4,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M165.15 0 V177 M165.15 177 H302.7" />
        <path d="M248.5 140 L165.15 440 V566.4" />
        <path d="M100 206 A89 89 0 0 0 100 384" />
        <path d="M14.9 269 H213" />
        <path d="M12.9 313.5 H200.8" />
      </>,
    ),
);

const iecTimerNOO = def(
  279.8,
  571.8,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M267.75 0 V150 M184 140 L267.75 450 V571.8" />
        <path d="M0 216 A65 76 0 0 1 0 368" />
        <path d="M63 273 H219.9" />
        <path d="M61.8 314 H230.9" />
      </>,
    ),
);

const iecTimerNCO = def(
  328.5,
  572,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M178.7 0 V170 M178.7 170 H312.5" />
        <path d="M260 140 L178.7 440 V572" />
        <path d="M0 212 A66 76 0 0 1 0 364" />
        <path d="M61.9 261.5 H227.1" />
        <path d="M63.8 307.5 H214.6" />
      </>,
    ),
);

const iecHeater = def(
  1477.2,
  580.6,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <rect x={16} y={16} width={1445.2} height={548.6} rx={12} />
          <path d="M300 0 V120 C300 170 367 170 367 230 C367 320 233 310 233 400 C233 470 300 470 300 520 V580.6" />
          <path d="M738.6 0 V120 C738.6 170 805.6 170 805.6 230 C805.6 320 671.6 310 671.6 400 C671.6 470 738.6 470 738.6 520 V580.6" />
          <path d="M1177.2 0 V120 C1177.2 170 1244.2 170 1244.2 230 C1244.2 320 1110.2 310 1110.2 400 C1110.2 470 1177.2 470 1177.2 520 V580.6" />
        </>,
      )}
    </>
  ),
);

/* ==================== ANSI glyphs ==================== */

const ansiAutoFuse = def(
  174.4,
  537.4,
  (sw) =>
    stroke(
      sw,
      <>
        <rect x={16} y={108} width={142.4} height={318} rx={12} />
        <path d="M86.3 0 V108 M86.3 426 V537.4" />
        <path d="M16 162 H158.4 M16 378 H158.4" />
      </>,
    ),
);

const ansiCoil = def(
  680.9,
  454.2,
  (sw) =>
    stroke(
      sw,
      <>
        <circle cx={340.45} cy={227.1} r={211.1} />
        <path d="M0 227.1 H129.35 M553.55 227.1 H680.9" />
      </>,
    ),
);

const ansiLamp = def(
  538.5,
  279.8,
  (sw) =>
    stroke(
      sw,
      <>
        <circle cx={269.25} cy={139.9} r={123.9} />
        <path d="M0 139.9 H145.35 M393.15 139.9 H538.5" />
        <path d="M181.64 52.29 L356.86 227.51 M356.86 52.29 L181.64 227.51" />
      </>,
    ),
);

const ansiStop = def(
  487.8,
  227.8,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <path d="M179 16 H313" />
          <path d="M216 16 V200 M277 16 V200" />
          <circle cx={150} cy={161} r={32} />
          <circle cx={340} cy={161} r={32} />
          <path d="M0 161 H118 M372 161 H487.8" />
        </>,
      )}
      {fill(<rect x={106} y={180} width={280} height={47.8} rx={8} />)}
    </>
  ),
);

const ansiStart = def(
  485.9,
  341.4,
  (sw) => (
    <>
      {stroke(
        sw,
        <>
          <path d="M180 16 H306" />
          <path d="M212 16 V205 M269 16 V205" />
          <circle cx={150} cy={293} r={32} />
          <circle cx={336} cy={293} r={32} />
          <path d="M0 293 H118 M368 293 H485.9" />
        </>,
      )}
      {fill(<rect x={102} y={185} width={284} height={40} rx={20} />)}
    </>
  ),
);

const ansiLimitNO = def(
  560.7,
  413.4,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M86 86 V16 H162" />
        <path d="M398.7 16 H474.7 V86" />
        <path d="M86 325.4 V397.4 H162" />
        <path d="M398.7 397.4 H474.7 V325.4" />
        <path d="M248 16 H313 M248 397.4 H313" />
        <path d="M221 56 V360 M339 56 V360" />
        <path d="M86 174 V234 M474.7 174 V234" />
        <path d="M0 204.5 H221 M339 204.5 H560.7" />
      </>,
    ),
);

const ansiLimitNC = def(
  566.3,
  412.6,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M93 86 V16 H163" />
        <path d="M403.3 16 H480 V86" />
        <path d="M93 326.6 V396.6 H163" />
        <path d="M403.3 396.6 H480 V326.6" />
        <path d="M250 16 H316 M250 396.6 H316" />
        <path d="M228.5 56 V358 M345.5 56 V358" />
        <path d="M93 174 V234 M480 174 V234" />
        <path d="M0 204.2 H228.5 M345.5 204.2 H566.3" />
        <path d="M93 392 L423 68" />
      </>,
    ),
);

const ansiContactNO = def(
  412.5,
  460.1,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M123 16 V444.1 M289.5 16 V444.1" />
        <path d="M0 230.05 H123 M289.5 230.05 H412.5" />
      </>,
    ),
);

const ansiContactNC = def(
  411.1,
  465.3,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M123 16 V449.3 M289 16 V449.3" />
        <path d="M0 232.65 H123 M289 232.65 H411.1" />
        <path d="M20 420 L394 44" />
      </>,
    ),
);

const ansiThermalNO = def(
  384.5,
  438.7,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M115 16 V422.7 M268.5 16 V422.7" />
        <path d="M0 218.5 H115 M268.5 218.5 H384.5" />
      </>,
    ),
);

const ansiThermalNC = def(
  385.9,
  435.8,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M115 16 V419.8 M270 16 V419.8" />
        <path d="M0 219 H115 M270 219 H385.9" />
        <path d="M18 398 L367 42" />
      </>,
    ),
);

const ansiTimerNON = def(
  310.8,
  350.9,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M93 16 V334.9 M219 16 V334.9" />
        <path d="M0 178.2 H93 M219 178.2 H310.8" />
      </>,
    ),
);

const ansiTimerNCN = def(
  310.1,
  356.7,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M90.5 16 V340.7 M217 16 V340.7" />
        <path d="M0 178.7 H90.5 M217 178.7 H310.1" />
        <path d="M16 320 L291 42" />
      </>,
    ),
);

const ansiTimerNOO = def(
  310.8,
  365,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M92 16 V349 M216 16 V349" />
        <path d="M0 183.2 H92 M216 183.2 H310.8" />
      </>,
    ),
);

const ansiTimerNCO = def(
  317.8,
  354.9,
  (sw) =>
    stroke(
      sw,
      <>
        <path d="M93.5 16 V338.9 M218 16 V338.9" />
        <path d="M0 174.9 H93.5 M218 174.9 H317.8" />
        <path d="M18 318 L292 42" />
      </>,
    ),
);

const ansiTimerCoil = def(
  681.9,
  457,
  (sw) =>
    stroke(
      sw,
      <>
        <circle cx={340.95} cy={228.5} r={212.5} />
        <path d="M0 228.5 H128.45 M553.45 228.5 H681.9" />
      </>,
    ),
);

const ansiTimerCoilOff = def(
  691.4,
  465.5,
  (sw) =>
    stroke(
      sw,
      <>
        <circle cx={345.7} cy={232.75} r={216.75} />
        <path d="M0 232.75 H128.95 M562.45 232.75 H691.4" />
      </>,
    ),
);

const ansiHeater = def(
  1111.9,
  692.6,
  (sw) =>
    stroke(
      sw,
      <>
        <rect x={16} y={116} width={1079.9} height={469} rx={8} />
        <path d="M0 349.5 H16 M1095.9 349.5 H1111.9" />
        <path d="M179 0 V170 C179 215 246 215 246 270 C246 360 112 350 112 440 C112 510 179 510 179 550 V692.6" />
        <path d="M541 0 V170 C541 215 608 215 608 270 C608 360 474 350 474 440 C474 510 541 510 541 550 V692.6" />
        <path d="M905 0 V170 C905 215 972 215 972 270 C972 360 838 350 838 440 C838 510 905 510 905 550 V692.6" />
      </>,
    ),
);

/* ==================== Motor glyphs ==================== */

function motorDef(
  W: number,
  H: number,
  cx: number,
  cy: number,
  r: number,
  topTips: number[],
  topY: number,
  topLabels: string[],
  phaseCount: 1 | 3,
): BookGlyphDef {
  return def(W, H, (sw) => {
    const R = r - sw / 2;
    const yBend = cy - 0.96 * r;
    const attachX = 0.8 * R;
    const attachY = 0.6 * R;
    const fs = 0.72 * r;
    const labelFs = 0.49 * r;
    const centerIdx = topTips.reduce((best, tip, i) => (Math.abs(tip - cx) < Math.abs(topTips[best] - cx) ? i : best), 0);
    return (
      <>
        {stroke(
          sw,
          <>
            <circle cx={cx} cy={cy} r={R} />
            {topTips.map((tip, i) => {
              if (i === centerIdx && Math.abs(tip - cx) < 0.15 * r) {
                const dy = Math.sqrt(Math.max(0, R * R - (tip - cx) * (tip - cx)));
                return <path key={`lead-${i}`} d={`M${tip} ${topY} V${cy - dy}`} />;
              }
              const side = tip < cx ? -1 : 1;
              return (
                <path
                  key={`lead-${i}`}
                  d={`M${tip} ${topY} V${yBend} L${cx + side * attachX} ${cy - attachY}`}
                />
              );
            })}
          </>,
        )}
        <g fill={INK} stroke="none" fontFamily="system-ui, sans-serif" fontWeight={700} textAnchor="middle">
          <text x={cx} y={cy + 0.024 * r} fontSize={fs}>
            M
          </text>
          <text x={cx} y={cy + 0.665 * r} fontSize={0.6 * r}>
            {phaseCount}~
          </text>
        </g>
        <g fill={INK} stroke="none" fontFamily="system-ui, sans-serif" fontWeight={700} textAnchor="start">
          {topTips.map((tip, i) => (
            <text key={`label-${i}`} x={tip + 0.14 * r} y={topY + 0.52 * r} fontSize={labelFs}>
              {topLabels[i] ?? ''}
            </text>
          ))}
        </g>
      </>
    );
  });
}

const iecMotor = motorDef(1408, 1195, 676.5, 597, 340.5, [235, 678, 1118], 16.17, ['U1', 'V1', 'W1'], 3);
const iecMotor1 = motorDef(1366, 1196, 676, 598, 340, [235, 1116.5], 16.09, ['U1', 'U2'], 1);
const ansiMotor = motorDef(1123, 1194, 469.5, 597, 339.5, [27, 471, 910], 16.1, ['U', 'V', 'W'], 3);
const ansiMotor1 = motorDef(1289, 1195, 678, 597, 339, [237.5, 1117.5], 15.84, ['U', 'V'], 1);

/* ==================== Registries ==================== */

export const CLEAN_GLYPHS: Record<string, BookGlyphDef> = {
  iecAutoFuse,
  iecCoil,
  iecLamp,
  iecStop,
  iecStart,
  iecLimitNC,
  iecLimitNO,
  iecThermalNC,
  iecThermalNO,
  iecContactNC,
  iecContactNO,
  iecTimerCoilOn,
  iecTimerCoilOff,
  iecTimerNON,
  iecTimerNCN,
  iecTimerNOO,
  iecTimerNCO,
  iecMotor,
  iecMotor1,
  iecHeater,
  ansiAutoFuse,
  ansiCoil,
  ansiLamp,
  ansiStop,
  ansiStart,
  ansiLimitNC,
  ansiLimitNO,
  ansiThermalNC,
  ansiThermalNO,
  ansiContactNC,
  ansiContactNO,
  ansiTimerCoil,
  ansiTimerCoilOff,
  ansiTimerNO: ansiTimerNON,
  ansiTimerNC: ansiTimerNCN,
  ansiTimerNON,
  ansiTimerNCN,
  ansiTimerNOO,
  ansiTimerNCO,
  ansiMotor,
  ansiMotor1,
  ansiHeater,
  iecTimerCoil: iecTimerCoilOn,
  iecTimerNO: iecTimerNON,
  iecTimerNC: iecTimerNCN,
};

const GEOM: Record<string, GlyphGeom> = {
  iecAutoFuse: vgeom(269.8, 531.1, 257.3),
  iecCoil: vgeom(462.7, 561.2, 228.1),
  iecLamp: vgeom(277.1, 540.7, 138.55),
  iecStop: vgeom(197.6, 535, 60.15),
  iecStart: vgeom(146.2, 540.9, 133.65),
  iecLimitNC: vgeom(149.3, 530.7, 16),
  iecLimitNO: vgeom(131.2, 532.8, 117.5),
  iecThermalNC: vgeom(350.8, 540.4, 204.55),
  iecThermalNO: vgeom(294.8, 541.8, 282.1),
  iecContactNC: vgeom(159.8, 576.3, 16),
  iecContactNO: vgeom(103.2, 568.8, 91.35),
  iecTimerCoilOn: vgeom(576.6, 569.3, 341.75),
  iecTimerCoilOff: vgeom(471.6, 581.5, 237.4),
  iecTimerNON: vgeom(272.6, 562.4, 257.2),
  iecTimerNCN: vgeom(318.7, 566.4, 165.15),
  iecTimerNOO: vgeom(279.8, 571.8, 267.75),
  iecTimerNCO: vgeom(328.5, 572, 178.7),
  iecHeater: vgeom(1477.2, 580.6, 738.6),
  iecMotor: { bbox: [0, 0, 1408, 1195], top: [676.5, 16.17], bot: [676.5, 1195], left: [0, 597], right: [1408, 597] },
  iecMotor1: { bbox: [0, 0, 1366, 1196], top: [676, 16.09], bot: [676, 1196], left: [0, 598], right: [1366, 598] },
  ansiAutoFuse: { bbox: [0, 0, 174.4, 537.4], top: [86.3, 0], bot: [86.3, 537.4], left: [0, 268.7], right: [174.4, 268.7] },
  ansiCoil: hgeom(680.9, 454.2, 227.1),
  ansiLamp: hgeom(538.5, 279.8, 139.9),
  ansiStop: hgeom(487.8, 227.8, 161),
  ansiStart: hgeom(485.9, 341.4, 293),
  ansiLimitNC: hgeom(566.3, 412.6, 204.2),
  ansiLimitNO: hgeom(560.7, 413.4, 204.5),
  ansiThermalNC: hgeom(385.9, 435.8, 219),
  ansiThermalNO: hgeom(384.5, 438.7, 218.5),
  ansiContactNC: hgeom(411.1, 465.3, 232.65),
  ansiContactNO: hgeom(412.5, 460.1, 230.05),
  ansiTimerCoil: hgeom(681.9, 457, 228.5),
  ansiTimerCoilOff: hgeom(691.4, 465.5, 232.75),
  ansiTimerNO: hgeom(310.8, 350.9, 178.2),
  ansiTimerNC: hgeom(310.1, 356.7, 178.7),
  ansiTimerNON: hgeom(310.8, 350.9, 178.2),
  ansiTimerNCN: hgeom(310.1, 356.7, 178.7),
  ansiTimerNOO: hgeom(310.8, 365, 183.2),
  ansiTimerNCO: hgeom(317.8, 354.9, 174.9),
  ansiMotor: { bbox: [0, 0, 1123, 1194], top: [469.5, 16.1], bot: [469.5, 1194], left: [0, 597], right: [1123, 597] },
  ansiMotor1: { bbox: [0, 0, 1289, 1195], top: [678, 15.84], bot: [678, 1195], left: [0, 597], right: [1289, 597] },
  ansiHeater: hgeom(1111.9, 692.6, 349.5),
};

export const CLEAN_GLYPH_GEOM: Record<string, GlyphGeom> = {
  ...GEOM,
  iecTimerCoil: GEOM.iecTimerCoilOn,
  iecTimerNO: GEOM.iecTimerNON,
  iecTimerNC: GEOM.iecTimerNCN,
};
