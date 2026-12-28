import type { KnifeSkin, Stage } from './progression';
import type { SfxName } from './audio';

export type SushiKind =
  | 'maki_salmon' | 'maki_tuna' | 'california' | 'nigiri_salmon' | 'nigiri_tuna'
  | 'nigiri_ebi' | 'tamago' | 'golden' | 'clock' | 'frenzy';

export interface KindInfo {
  name: string;
  jp: string;
  colors: string[];
  sound: SfxName;
  special: boolean;
  r: number;
  minStage: number;
}

export const KIND_INFO: Record<SushiKind, KindInfo> = {
  maki_salmon: { name: 'Salmon Maki', jp: 'サーモン巻', colors: ['#ff9566', '#ffffff', '#182618', '#8fd14f'], sound: 'rice', special: false, r: 44, minStage: 0 },
  tamago: { name: 'Tamago Roll', jp: '玉子巻', colors: ['#ffd84a', '#ffffff', '#182618'], sound: 'rice', special: false, r: 42, minStage: 0 },
  maki_tuna: { name: 'Tekka Tuna Roll', jp: '鉄火巻', colors: ['#dc3545', '#ffffff', '#182618'], sound: 'fish', special: false, r: 44, minStage: 0 },
  nigiri_salmon: { name: 'Salmon Belly Press', jp: '炙りサーモン', colors: ['#ff8c5a', '#ffffff', '#ffd0b0'], sound: 'fish', special: false, r: 45, minStage: 1 },
  california: { name: 'California Tobiko', jp: 'カリフォルニア巻', colors: ['#ffffff', '#ff9c2e', '#8fd14f', '#ff7f6e'], sound: 'crunch', special: false, r: 46, minStage: 1 },
  nigiri_tuna: { name: 'Bluefin Otoro Log', jp: '本鮪大トロ', colors: ['#e03c50', '#ffd6dc', '#ffffff'], sound: 'fish', special: false, r: 46, minStage: 2 },
  nigiri_ebi: { name: 'Emerald Dragon Roll', jp: 'ドラゴン巻', colors: ['#8fd14f', '#ff9f43', '#ffffff', '#5a2d0c'], sound: 'crunch', special: false, r: 47, minStage: 2 },
  golden: { name: '24K Imperial Roll', jp: '黄金極上巻', colors: ['#ffe066', '#fff6c2', '#ffb703'], sound: 'golden', special: true, r: 47, minStage: 0 },
  clock: { name: 'Rush Order Roll', jp: '特急巻', colors: ['#8fd3ff', '#ffffff', '#3aa0ff'], sound: 'golden', special: true, r: 44, minStage: 0 },
  frenzy: { name: 'Sakura Fever Roll', jp: '桜フィーバー巻', colors: ['#ff5ec4', '#fff0f8', '#ffd166'], sound: 'golden', special: true, r: 46, minStage: 0 },
};

export const NORMAL_KINDS = (Object.keys(KIND_INFO) as SushiKind[]).filter((k) => !KIND_INFO[k].special);

export interface BoardLayout {
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  trayX: number;
  trayY: number;
  trayW: number;
  trayH: number;
  rollCenterX: number;
  rollY: number;
  rollLen: number;
  rollR: number;
}

export function computeBoardLayout(w: number, h: number): BoardLayout {
  const mobile = w < 640;
  const boardW = Math.min(w * 0.94, 960);
  const boardH = Math.min(Math.max(h * 0.42, 210), 360);
  const boardX = (w - boardW) / 2;
  const boardY = clamp(h * 0.43, 165, h - boardH - 115);

  const trayW = Math.min(boardW * 0.62, 460);
  const trayH = mobile ? 54 : 68;
  const trayX = (w - trayW) / 2;
  const trayY = Math.max(82, boardY - trayH - (mobile ? 14 : 22));

  const rollCenterX = w / 2 + boardW * 0.03;
  const rollY = boardY + boardH * 0.5;
  const rollLen = Math.min(boardW * 0.62, mobile ? 270 : 450);
  const rollR = clamp(Math.min(boardH * 0.21, w * 0.075), 30, 50);

  return { boardX, boardY, boardW, boardH, trayX, trayY, trayW, trayH, rollCenterX, rollY, rollLen, rollR };
}

function clamp(v: number, a: number, b: number) {
  return v < a ? a : v > b ? b : v;
}

export function rr(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawRiceGrains(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, seed: number, count: number) {
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.strokeStyle = 'rgba(195,190,175,0.45)';
  ctx.lineWidth = 0.7;
  for (let i = 0; i < count; i++) {
    const a = (i * 2.39996 + seed) % (Math.PI * 2);
    const d = Math.sqrt(((i * 7919 + Math.floor(seed * 97)) % 1000) / 1000) * 0.85;
    const x = cx + Math.cos(a) * d * rx;
    const y = cy + Math.sin(a) * d * ry;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a * 2.1);
    ctx.beginPath();
    ctx.ellipse(0, 0, Math.max(1.8, rx * 0.11), Math.max(1.2, ry * 0.055), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

/** Draws the detailed interior sushi cross-section ellipse centered at (cx, cy) with radii (rx, ry). */
export function drawCrossSection(
  ctx: CanvasRenderingContext2D,
  kind: SushiKind,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  seed: number,
  t: number
) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer rim
  const isUramaki = kind === 'california' || kind === 'nigiri_ebi' || kind === 'frenzy';
  const isPressed = kind === 'nigiri_salmon' || kind === 'nigiri_tuna';

  if (kind === 'golden') {
    ctx.fillStyle = '#d49b00';
  } else if (kind === 'clock') {
    ctx.fillStyle = '#1b4d7a';
  } else if (isUramaki || isPressed) {
    ctx.fillStyle = '#f3efe4';
  } else if (kind === 'tamago') {
    ctx.fillStyle = '#e6a820';
  } else {
    ctx.fillStyle = '#142016';
  }
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rice ring
  const riceRx = isUramaki || isPressed ? rx * 0.94 : rx * 0.87;
  const riceRy = isUramaki || isPressed ? ry * 0.94 : ry * 0.88;
  if (kind === 'tamago') {
    // Rolled golden omelette spiral
    const tg = ctx.createRadialGradient(-rx * 0.15, -ry * 0.15, 2, 0, 0, ry);
    tg.addColorStop(0, '#fff099');
    tg.addColorStop(0.7, '#ffd24c');
    tg.addColorStop(1, '#eaa61b');
    ctx.fillStyle = tg;
    ctx.beginPath();
    ctx.ellipse(0, 0, riceRx, riceRy, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180,110,10,0.45)';
    ctx.lineWidth = 1.6;
    for (let k = 0.28; k <= 0.78; k += 0.24) {
      ctx.beginPath();
      ctx.ellipse(0, 0, rx * k, ry * k, 0, 0, Math.PI * 1.75);
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  const rg = ctx.createRadialGradient(-rx * 0.2, -ry * 0.25, 2, 0, 0, Math.max(rx, ry));
  rg.addColorStop(0, '#ffffff');
  rg.addColorStop(1, '#e6e1d3');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.ellipse(0, isPressed ? ry * 0.14 : 0, riceRx, isPressed ? riceRy * 0.78 : riceRy, 0, 0, Math.PI * 2);
  ctx.fill();
  drawRiceGrains(ctx, 0, isPressed ? ry * 0.14 : 0, riceRx, isPressed ? riceRy * 0.75 : riceRy, seed, 16);

  // Inner nori ring for uramaki
  if (isUramaki) {
    ctx.strokeStyle = '#172619';
    ctx.lineWidth = Math.max(2, rx * 0.1);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx * 0.58, ry * 0.58, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Top fish cap for pressed/nigiri logs
  if (isPressed) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.15, rx * 0.98, ry * 0.78, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(rx * 0.5, -ry * 0.02, 0, -ry * 0.06);
    ctx.quadraticCurveTo(-rx * 0.5, -ry * 0.02, -rx * 0.98, -ry * 0.15);
    ctx.closePath();
    const fg = ctx.createLinearGradient(-rx, -ry, rx, 0);
    if (kind === 'nigiri_salmon') {
      fg.addColorStop(0, '#ffa070');
      fg.addColorStop(1, '#ff6938');
    } else {
      fg.addColorStop(0, '#f05468');
      fg.addColorStop(1, '#b5192d');
    }
    ctx.fillStyle = fg;
    ctx.fill();
    ctx.clip();
    ctx.strokeStyle = kind === 'nigiri_salmon' ? 'rgba(255,245,235,0.6)' : 'rgba(255,215,225,0.42)';
    ctx.lineWidth = 1.8;
    for (let i = -3; i <= 3; i++) {
      ctx.beginPath();
      ctx.moveTo(i * rx * 0.35 - rx * 0.3, -ry);
      ctx.lineTo(i * rx * 0.35 + rx * 0.3, 0);
      ctx.stroke();
    }
    ctx.restore();
    ctx.restore();
    return;
  }

  // Center core fillings
  let c0 = '#ff9868', c1 = '#ff6b39';
  if (kind === 'maki_tuna') { c0 = '#e83e4e'; c1 = '#a91624'; }
  else if (kind === 'california') { c0 = '#ff8b78'; c1 = '#ffd8cc'; }
  else if (kind === 'nigiri_ebi') { c0 = '#ffb347'; c1 = '#ff7733'; }
  else if (kind === 'golden') { c0 = '#ffe680'; c1 = '#ff9900'; }
  else if (kind === 'clock') { c0 = '#63c5ff'; c1 = '#1f7ae0'; }
  else if (kind === 'frenzy') { c0 = '#ff6ec7'; c1 = '#ff2a85'; }

  const fg = ctx.createRadialGradient(-rx * 0.08, -ry * 0.08, 1, 0, 0, ry * 0.45);
  fg.addColorStop(0, c0);
  fg.addColorStop(1, c1);
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.ellipse(rx * 0.04, -ry * 0.04, rx * 0.4, ry * 0.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Avocado & cucumber accents
  ctx.fillStyle = '#8ad34b';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.22, ry * 0.22, rx * 0.2, ry * 0.18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#c8eb78';
  ctx.beginPath();
  ctx.ellipse(-rx * 0.24, -ry * 0.2, rx * 0.14, ry * 0.14, 0, 0, Math.PI * 2);
  ctx.fill();

  // Salmon marbling lines on core
  if (kind === 'maki_salmon' || kind === 'golden') {
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.2, -ry * 0.16);
    ctx.lineTo(rx * 0.28, -ry * 0.02);
    ctx.moveTo(-rx * 0.16, ry * 0.04);
    ctx.lineTo(rx * 0.24, ry * 0.14);
    ctx.stroke();
  }

  // Tobiko outer dots on California
  if (kind === 'california') {
    ctx.fillStyle = '#ff8c1a';
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (t * 0.2);
      ctx.beginPath();
      ctx.arc(Math.cos(a) * rx * 0.96, Math.sin(a) * ry * 0.96, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();
}

export interface CutGuide {
  x: number;
  wasabi?: boolean;
  sweet?: boolean;
}

/**
 * Draws a 2.5D horizontal cylindrical sushi roll segment spanning [x0, x1] centered vertically at y.
 * Left cross-section sits at x0; rounded cylinder end sits at x1.
 */
export function drawRollSegment(
  ctx: CanvasRenderingContext2D,
  kind: SushiKind,
  x0: number,
  x1: number,
  y: number,
  r: number,
  seed: number,
  t: number,
  persp = 0.44,
  guides?: CutGuide[]
) {
  const w = Math.max(3, x1 - x0);
  const rx = r * persp;
  const ry = r;

  ctx.save();

  // Warm contact shadow on the hinoki cutting board
  ctx.fillStyle = 'rgba(42, 22, 6, 0.28)';
  ctx.beginPath();
  ctx.ellipse((x0 + x1) / 2 + 4, y + ry * 0.94, w / 2 + rx * 0.95, ry * 0.34, 0, 0, Math.PI * 2);
  ctx.fill();

  // Special roll glow
  if (kind === 'golden' || kind === 'frenzy' || kind === 'clock') {
    ctx.save();
    ctx.shadowColor = kind === 'golden' ? '#ffd700' : kind === 'frenzy' ? '#ff4fd8' : '#5ac8fa';
    ctx.shadowBlur = 22 + Math.sin(t * 6) * 6;
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.ellipse((x0 + x1) / 2, y, w / 2 + rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Cylinder silhouette path (from x0 top -> x1 top -> right half-ellipse -> x0 bottom -> left half-ellipse)
  const bodyPath = () => {
    ctx.beginPath();
    ctx.moveTo(x0, y - ry);
    ctx.lineTo(x1, y - ry);
    ctx.ellipse(x1, y, rx, ry, 0, -Math.PI / 2, Math.PI / 2);
    ctx.lineTo(x0, y + ry);
    ctx.ellipse(x0, y, rx, ry, 0, Math.PI / 2, -Math.PI / 2, true);
    ctx.closePath();
  };

  bodyPath();
  const bg = ctx.createLinearGradient(0, y - ry, 0, y + ry);
  switch (kind) {
    case 'maki_salmon':
    case 'maki_tuna':
      bg.addColorStop(0, '#2a3d2d');
      bg.addColorStop(0.22, '#1a291c');
      bg.addColorStop(0.75, '#101a12');
      bg.addColorStop(1, '#080e09');
      break;
    case 'california':
      bg.addColorStop(0, '#fffdf7');
      bg.addColorStop(0.55, '#f4ede0');
      bg.addColorStop(1, '#d7cebe');
      break;
    case 'tamago':
      bg.addColorStop(0, '#fff099');
      bg.addColorStop(0.45, '#ffd449');
      bg.addColorStop(1, '#d99316');
      break;
    case 'nigiri_salmon':
      bg.addColorStop(0, '#ffa375');
      bg.addColorStop(0.48, '#ff7442');
      bg.addColorStop(0.54, '#f8f4ea');
      bg.addColorStop(1, '#dcd5c5');
      break;
    case 'nigiri_tuna':
      bg.addColorStop(0, '#f2576b');
      bg.addColorStop(0.48, '#c21d33');
      bg.addColorStop(0.54, '#f8f4ea');
      bg.addColorStop(1, '#dcd5c5');
      break;
    case 'nigiri_ebi':
      bg.addColorStop(0, '#a8e867');
      bg.addColorStop(0.42, '#62b330');
      bg.addColorStop(0.52, '#f6f2e7');
      bg.addColorStop(1, '#dad2c2');
      break;
    case 'golden':
      bg.addColorStop(0, '#fff9cc');
      bg.addColorStop(0.35, '#ffd740');
      bg.addColorStop(0.75, '#e09f00');
      bg.addColorStop(1, '#996500');
      break;
    case 'clock':
      bg.addColorStop(0, '#b5e6ff');
      bg.addColorStop(0.45, '#3aa0ff');
      bg.addColorStop(1, '#15467a');
      break;
    case 'frenzy':
      bg.addColorStop(0, '#ffc4ec');
      bg.addColorStop(0.45, '#ff4db8');
      bg.addColorStop(1, '#8f1257');
      break;
  }
  ctx.fillStyle = bg;
  ctx.fill();

  // Surface details clipped to cylinder body
  ctx.save();
  bodyPath();
  ctx.clip();

  if (kind === 'maki_salmon' || kind === 'maki_tuna') {
    // Subtle roasted nori sheen & texture lines
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x0 - rx, y - ry * 0.72, w + rx * 2, ry * 0.26);
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 1;
    for (let sx = x0; sx < x1 + rx; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, y - ry);
      ctx.lineTo(sx, y + ry);
      ctx.stroke();
    }
  } else if (kind === 'california') {
    // Tobiko orange roe & black sesame seeds across the rice exterior
    for (let i = 0; i < Math.ceil(w / 5); i++) {
      const px = x0 + ((i * 37 + Math.floor(seed * 19)) % Math.max(8, Math.floor(w)));
      const py = y - ry * 0.85 + (((i * 53 + Math.floor(seed * 31)) % 100) / 100) * ry * 1.7;
      ctx.fillStyle = i % 5 === 0 ? '#231f20' : '#ff8c1a';
      ctx.beginPath();
      ctx.arc(px, py, i % 5 === 0 ? 1.5 : 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'nigiri_salmon' || kind === 'nigiri_tuna') {
    // Diagonal marbling stripes across the top fish drape
    ctx.strokeStyle = kind === 'nigiri_salmon' ? 'rgba(255,245,235,0.52)' : 'rgba(255,215,225,0.35)';
    ctx.lineWidth = 2.4;
    for (let sx = x0 - 30; sx < x1 + 40; sx += 18) {
      ctx.beginPath();
      ctx.moveTo(sx, y - ry);
      ctx.lineTo(sx + 24, y + 2);
      ctx.stroke();
    }
  } else if (kind === 'nigiri_ebi') {
    // Avocado scales + glossy sweet eel sauce drizzle
    ctx.strokeStyle = 'rgba(40,95,18,0.45)';
    ctx.lineWidth = 1.6;
    for (let sx = x0; sx < x1 + 20; sx += 16) {
      ctx.beginPath();
      ctx.arc(sx, y - ry * 0.35, ry * 0.55, -Math.PI * 0.7, Math.PI * 0.25);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(72, 30, 6, 0.72)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let sx = x0; sx <= x1 + rx; sx += 14) {
      const sy = y - ry * 0.45 + Math.sin(sx * 0.14) * ry * 0.26;
      if (sx === x0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.stroke();
  } else if (kind === 'tamago') {
    // Classic dark nori obi bands
    ctx.fillStyle = '#152217';
    for (let sx = x0 + 28; sx < x1 - 10; sx += 68) {
      ctx.fillRect(sx - 6, y - ry, 12, ry * 2);
    }
  } else if (kind === 'golden') {
    // Animated gold shimmer sweep
    const sweep = ((t * 140) % (w + 160)) - 80;
    const sg = ctx.createLinearGradient(x0 + sweep - 35, y - ry, x0 + sweep + 35, y + ry);
    sg.addColorStop(0, 'rgba(255,255,255,0)');
    sg.addColorStop(0.5, 'rgba(255,255,240,0.55)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sg;
    ctx.fillRect(x0 - rx, y - ry, w + rx * 2, ry * 2);
  }

  // Chef cut-guide seams along the uncut roll
  if (guides && guides.length > 0) {
    for (const g of guides) {
      if (g.x <= x0 + 2 || g.x >= x1 - 2) continue;
      ctx.save();
      if (g.wasabi) {
        // Green spicy wasabi knot band (Precision mode hazard)
        ctx.strokeStyle = '#7ae538';
        ctx.lineWidth = 6;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.ellipse(g.x, y, rx, ry * 0.98, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      } else if (g.sweet) {
        // Golden Precision sweet-spot seam
        ctx.strokeStyle = '#ffe066';
        ctx.shadowColor = '#ffd700';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 3;
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.ellipse(g.x, y, rx, ry * 0.99, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,255,255,0.34)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.ellipse(g.x, y, rx, ry * 0.98, 0, -Math.PI / 2, Math.PI / 2);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Top specular rim highlight
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x0 - rx, y - ry * 0.88, w + rx * 2, ry * 0.16);
  ctx.restore();

  // Outline around cylinder
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';
  ctx.lineWidth = 1.4;
  bodyPath();
  ctx.stroke();

  // Left circular/elliptical sushi cross-section face
  drawCrossSection(ctx, kind, x0, y, rx, ry, seed, t);

  // Crisp rim around the cross-section
  ctx.strokeStyle = 'rgba(0,0,0,0.32)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(x0, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.restore();
}

/**
 * Draws an authentic Japanese Wa-Bocho Chef Knife positioned so its cutting edge slices vertically at (cutX, bladeY).
 * `chopProgress` in [0..1] drives tilt & steel glint (0 = lifted ready, 1 = touching hinoki cutting board).
 */
export function drawChefKnife(
  ctx: CanvasRenderingContext2D,
  skin: KnifeSkin,
  cutX: number,
  bladeY: number,
  chopProgress: number,
  scale = 1,
  alpha = 1,
  speedEcho = 0
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(cutX, bladeY);
  // Chef push-cut angle: lifted tip-down (-0.28 rad), levels to nearly horizontal (-0.07 rad) as edge meets the board
  const tilt = -0.28 + chopProgress * 0.21;
  ctx.rotate(tilt);
  ctx.scale(scale, scale);

  const drawSingleBlade = (glowAmt: number) => {
    // Coordinate space: (0, 0) is the active cutting belly right over cutX!
    // Tip extends left to x = -95, heel extends right to x = +95, octagonal wa-handle extends right to x = +205.
    const tipX = -96;
    const heelX = 96;
    const spineY = -40;

    if (glowAmt > 0) {
      ctx.shadowColor = skin.glow;
      ctx.shadowBlur = 14 + glowAmt * 14;
    }

    // Clean Japanese Gyuto / Yanagiba blade geometry (cutting edge along y = 0):
    ctx.beginPath();
    ctx.moveTo(tipX, -5); // pointed tip
    ctx.quadraticCurveTo(-36, spineY + 3, heelX, spineY); // sleek spine along top
    ctx.lineTo(heelX, 2); // choil / heel corner at bottom
    ctx.quadraticCurveTo(-15, 3, tipX, -5); // gently curved razor cutting edge along y ≈ 0
    ctx.closePath();

    const bg = ctx.createLinearGradient(0, spineY, 0, 4);
    bg.addColorStop(0, skin.blade);
    bg.addColorStop(0.52, skin.bladeHi);
    bg.addColorStop(0.78, skin.blade);
    bg.addColorStop(1, '#ffffff');
    ctx.fillStyle = bg;
    ctx.fill();
    ctx.shadowBlur = 0;

    // Damascus / Hamon wave pattern inside blade
    ctx.save();
    ctx.clip();
    if (skin.damascus) {
      ctx.strokeStyle = 'rgba(40,55,80,0.22)';
      ctx.lineWidth = 1.2;
      for (let r = 0; r < 4; r++) {
        ctx.beginPath();
        for (let bx = tipX; bx <= heelX; bx += 10) {
          const by = -10 - r * 6 + Math.sin(bx * 0.14 + r * 1.4) * 2.6;
          if (bx === tipX) ctx.moveTo(bx, by);
          else ctx.lineTo(bx, by);
        }
        ctx.stroke();
      }
    }
    // Shinogi / Kasumi bevel line
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fillRect(tipX, -11, heelX - tipX, 5);

    // Specular glint sweeping across steel during chop
    const glintX = -60 + chopProgress * 120;
    const gg = ctx.createLinearGradient(glintX - 24, spineY, glintX + 24, 4);
    gg.addColorStop(0, 'rgba(255,255,255,0)');
    gg.addColorStop(0.5, 'rgba(255,255,255,0.65)');
    gg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gg;
    ctx.fillRect(tipX, spineY, heelX - tipX, 46);
    ctx.restore();

    // Crisp spine & razor edge highlight
    ctx.strokeStyle = 'rgba(20,28,38,0.45)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(tipX, -5);
    ctx.quadraticCurveTo(-36, spineY + 3, heelX, spineY);
    ctx.lineTo(heelX, 2);
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(heelX, 2);
    ctx.quadraticCurveTo(-15, 3, tipX, -5);
    ctx.stroke();

    // Machi neck + Ferrule (horn bolster) + Octagonal Wa-Handle
    ctx.fillStyle = skin.blade;
    ctx.fillRect(heelX - 1, spineY + 6, 12, 16);

    const handleY = spineY + 3;
    const handleH = 21;
    // Horn ferrule
    rr(ctx, heelX + 9, handleY, 22, handleH, 3);
    ctx.fillStyle = skin.ferrule;
    ctx.fill();

    // Wooden octagonal handle
    const hg = ctx.createLinearGradient(0, handleY, 0, handleY + handleH);
    hg.addColorStop(0, lighten(skin.handle, 32));
    hg.addColorStop(0.45, skin.handle);
    hg.addColorStop(1, darken(skin.handle, 26));
    rr(ctx, heelX + 28, handleY, 82, handleH, 4);
    ctx.fillStyle = hg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.38)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Octagonal ridge highlight along handle
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    ctx.fillRect(heelX + 31, handleY + 4, 76, 3);
  };

  // Motion-blur upward afterimages on fast chops
  const echoes = Math.min(3, Math.floor(speedEcho));
  for (let i = echoes; i >= 1; i--) {
    ctx.save();
    ctx.globalAlpha = alpha * (0.14 / i);
    ctx.translate(i * 4, -i * 14);
    drawSingleBlade(0);
    ctx.restore();
  }

  drawSingleBlade(chopProgress);
  ctx.restore();
}

function lighten(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, ((n >> 16) & 255) + amt);
  const g = Math.min(255, ((n >> 8) & 255) + amt);
  const b = Math.min(255, (n & 255) + amt);
  return `rgb(${r},${g},${b})`;
}

function darken(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.max(0, ((n >> 16) & 255) - amt);
  const g = Math.max(0, ((n >> 8) & 255) - amt);
  const b = Math.max(0, (n & 255) - amt);
  return `rgb(${r},${g},${b})`;
}

/**
 * Renders the Japanese Omakase sushi counter, condiments, lacquered serving geta tray,
 * and thick Hinoki cypress cutting board into a cached offscreen canvas.
 */
export function renderBackground(c: HTMLCanvasElement, w: number, h: number, dpr: number, stage: Stage) {
  c.width = Math.floor(w * dpr);
  c.height = Math.floor(h * dpr);
  const ctx = c.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const L = computeBoardLayout(w, h);

  // Deep Japanese restaurant ambience gradient
  const g = ctx.createLinearGradient(0, 0, 0, h);
  g.addColorStop(0, stage.bg[0]);
  g.addColorStop(1, stage.bg[1]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);

  // Subtle Seigaiha wave wallpaper in upper background
  ctx.save();
  ctx.globalAlpha = 0.045;
  ctx.strokeStyle = stage.accent;
  ctx.lineWidth = 1;
  const R = 32;
  for (let row = 0; row * R * 0.5 < L.boardY + 40; row++) {
    for (let col = -1; col * R * 2 < w + R * 2; col++) {
      const cx = col * R * 2 + (row % 2 ? R : 0);
      const cy = row * R * 0.5 + 16;
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.arc(cx, cy, (R * k) / 3, Math.PI, 0);
        ctx.stroke();
      }
    }
  }
  ctx.restore();

  // Dark walnut omakase counter surface
  const counterTop = Math.max(68, L.trayY - 14);
  const cg = ctx.createLinearGradient(0, counterTop, 0, h);
  cg.addColorStop(0, '#1c1512');
  cg.addColorStop(0.3, '#15100d');
  cg.addColorStop(1, '#0b0807');
  ctx.fillStyle = cg;
  ctx.fillRect(0, counterTop, w, h - counterTop);
  ctx.fillStyle = 'rgba(255,215,165,0.12)';
  ctx.fillRect(0, counterTop, w, 2);

  // Warm overhead pendant lantern pools
  const lamps = [
    [w * 0.5, L.boardY + L.boardH * 0.4, Math.max(w, h) * 0.52],
    [w * 0.2, L.trayY, 240],
    [w * 0.8, L.trayY, 240],
  ];
  for (const [lx, ly, lr] of lamps) {
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
    lg.addColorStop(0, 'rgba(255, 198, 125, 0.14)');
    lg.addColorStop(1, 'rgba(255, 198, 125, 0)');
    ctx.fillStyle = lg;
    ctx.fillRect(0, 0, w, h);
  }

  // ---------- Lacquered Sushi Geta Serving Platter (above cutting board) ----------
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 8;
  rr(ctx, L.trayX, L.trayY, L.trayW, L.trayH, 10);
  const tg = ctx.createLinearGradient(L.trayX, L.trayY, L.trayX, L.trayY + L.trayH);
  tg.addColorStop(0, '#241c1c');
  tg.addColorStop(1, '#120d0d');
  ctx.fillStyle = tg;
  ctx.fill();
  ctx.restore();

  // Vermilion inner lacquer rim
  rr(ctx, L.trayX + 4, L.trayY + 4, L.trayW - 8, L.trayH - 8, 7);
  ctx.strokeStyle = '#9e2a2b';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Green bamboo sasa leaf on the serving tray
  ctx.save();
  ctx.fillStyle = '#2d5a27';
  ctx.beginPath();
  ctx.ellipse(L.trayX + L.trayW * 0.5, L.trayY + L.trayH * 0.54, L.trayW * 0.38, L.trayH * 0.3, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,220,130,0.25)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(L.trayX + L.trayW * 0.14, L.trayY + L.trayH * 0.56);
  ctx.lineTo(L.trayX + L.trayW * 0.86, L.trayY + L.trayH * 0.52);
  ctx.stroke();
  ctx.restore();

  // Small soy sauce dish (shoyu) & ginger/wasabi beside the tray on wide screens
  if (w > 520) {
    const dishX = L.boardX + 46;
    const dishY = L.trayY + L.trayH * 0.52;
    ctx.save();
    ctx.fillStyle = '#2b2927';
    ctx.beginPath();
    ctx.arc(dishX, dishY, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#220b04';
    ctx.beginPath();
    ctx.arc(dishX, dishY, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,200,150,0.28)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(dishX - 3, dishY - 3, 10, Math.PI * 1.1, Math.PI * 1.65);
    ctx.stroke();

    // Pickled pink gari & fresh wasabi on the right side
    const gwX = L.boardX + L.boardW - 52;
    ctx.fillStyle = '#f6c2c8';
    ctx.beginPath();
    ctx.ellipse(gwX - 10, dishY + 3, 11, 7, 0.4, 0, Math.PI * 2);
    ctx.ellipse(gwX - 4, dishY - 3, 10, 6, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#7ec850';
    ctx.beginPath();
    ctx.arc(gwX + 14, dishY + 2, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------- Thick Hinoki Cypress Cutting Board (まな板) ----------
  const lipH = 18;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.72)';
  ctx.shadowBlur = 45;
  ctx.shadowOffsetY = 24;
  rr(ctx, L.boardX, L.boardY, L.boardW, L.boardH + lipH, 20);
  ctx.fillStyle = '#8b6239';
  ctx.fill();
  ctx.restore();

  // 3D front end-grain lip of the hinoki butcher block
  ctx.save();
  rr(ctx, L.boardX, L.boardY + L.boardH - 12, L.boardW, lipH + 12, 18);
  const lipG = ctx.createLinearGradient(L.boardX, 0, L.boardX + L.boardW, 0);
  lipG.addColorStop(0, '#8d6339');
  lipG.addColorStop(0.5, '#a47749');
  lipG.addColorStop(1, '#7f5730');
  ctx.fillStyle = lipG;
  ctx.fill();
  ctx.restore();

  // Top blonde hinoki surface
  ctx.save();
  rr(ctx, L.boardX, L.boardY, L.boardW, L.boardH, 18);
  const wg = ctx.createLinearGradient(L.boardX, L.boardY, L.boardX, L.boardY + L.boardH);
  wg.addColorStop(0, '#e3be8d');
  wg.addColorStop(0.5, '#d3ab78');
  wg.addColorStop(1, '#c39763');
  ctx.fillStyle = wg;
  ctx.fill();
  ctx.clip();

  // Subtle horizontal hinoki cypress wood grain
  ctx.strokeStyle = 'rgba(120, 74, 32, 0.16)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 34; i++) {
    const yy = L.boardY + (i / 34) * L.boardH;
    ctx.beginPath();
    ctx.moveTo(L.boardX, yy);
    for (let x = L.boardX; x <= L.boardX + L.boardW; x += 48) {
      ctx.lineTo(x, yy + Math.sin(x * 0.008 + i * 1.4) * 3.5);
    }
    ctx.stroke();
  }

  // Subtle seasoned chef score marks in center work zone
  ctx.strokeStyle = 'rgba(95, 55, 20, 0.11)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 36; i++) {
    const sx = L.rollCenterX - L.rollLen * 0.55 + ((i * 73) % Math.max(40, Math.floor(L.rollLen * 1.1)));
    const sy = L.rollY - L.rollR * 0.9 + ((i * 41) % Math.max(20, Math.floor(L.rollR * 1.8)));
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + 1, sy + 28);
    ctx.stroke();
  }

  // Warm center sheen on hinoki board
  const bs = ctx.createRadialGradient(L.rollCenterX, L.rollY, 10, L.rollCenterX, L.rollY, L.boardW * 0.55);
  bs.addColorStop(0, 'rgba(255,248,230,0.18)');
  bs.addColorStop(1, 'rgba(110,65,25,0.12)');
  ctx.fillStyle = bs;
  ctx.fillRect(L.boardX, L.boardY, L.boardW, L.boardH);

  // Chamfered top highlight border
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.42)';
  ctx.lineWidth = 2.5;
  rr(ctx, L.boardX + 1.5, L.boardY + 1.5, L.boardW - 3, L.boardH - 3, 17);
  ctx.stroke();
  ctx.restore();

  // Soft outer vignette
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.34, w / 2, h / 2, Math.max(w, h) * 0.8);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.58)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
}
