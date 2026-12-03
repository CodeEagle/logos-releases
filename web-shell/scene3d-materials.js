/**
 * 言灵大陆 · WebGL2 手绘青空水彩 1024 超清草甸、程序化凹凸石板法线、积水镜面遮罩、PMREM 天光烘焙与 2x 名牌库 (`web-shell/scene3d-materials.js`)
 *
 * V3.0 次世代光影与质感升级：
 * 1. `createCobblestoneTextures` 新增无缝高度场差分法线贴图 (`pavingNormalMap` / `meadowNormalMap`)，Alpha 通道编码砖缝与微凹水洼遮罩；
 * 2. `bakeSkyPmremEnvironment` 使用 `PMREMGenerator` 烘焙三段青空与草木漫反射预过滤环境贴图，赋予水面、甲胄与湿石板自然天光反射；
 * 3. `getOrCreateNpcBillboardMaterial` 保持 `512x168` (`2x` Retina 超采样) 描边汉字，远近阅读清亮锐利。
 */

export function createWalnutWoodTexture(THREE, anisotropy = 8) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#4a2e1b");
  grad.addColorStop(0.5, "#5c3a22");
  grad.addColorStop(1, "#362012");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 120; i += 1) {
    const y = (i / 120) * 512;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(28, 14, 7, 0.32)" : "rgba(146, 96, 58, 0.24)";
    ctx.lineWidth = 1.2 + (i % 3) * 0.7;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.025 + i * 0.35) * 4;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildSeamlessNormalAndWetnessMap(THREE, size, heightFn, wetFn, strength = 2.6, anisotropy = 8) {
  const heights = new Float32Array(size * size);
  const wets = new Float32Array(size * size);
  for (let y = 0; y < size; y += 1) {
    const v = y / size;
    for (let x = 0; x < size; x += 1) {
      const u = x / size;
      const idx = y * size + x;
      heights[idx] = heightFn(u, v);
      wets[idx] = wetFn(u, v, heights[idx]);
    }
  }

  const data = new Uint8Array(size * size * 4);
  const mask = size - 1;
  for (let y = 0; y < size; y += 1) {
    const ym = ((y - 1) & mask) * size;
    const yp = ((y + 1) & mask) * size;
    const y0 = y * size;
    for (let x = 0; x < size; x += 1) {
      const xm = (x - 1) & mask;
      const xp = (x + 1) & mask;
      const dx = (heights[y0 + xp] - heights[y0 + xm]) * strength;
      const dy = (heights[yp + x] - heights[ym + x]) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;
      const o = (y0 + x) * 4;
      data[o] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      data[o + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      data[o + 2] = Math.max(128, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      data[o + 3] = Math.max(0, Math.min(255, Math.round(wets[y0 + x] * 255)));
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

export function createCobblestoneTextures(THREE, anisotropy = 8) {
  const S = 1024;
  const meadowCanvas = document.createElement("canvas");
  const classicCanvas = document.createElement("canvas");
  meadowCanvas.width = classicCanvas.width = S;
  meadowCanvas.height = classicCanvas.height = S;
  const mctx = meadowCanvas.getContext("2d");
  const cctx = classicCanvas.getContext("2d");

  mctx.fillStyle = "#5b9e48";
  mctx.fillRect(0, 0, S, S);
  cctx.fillStyle = "#354231";
  cctx.fillRect(0, 0, S, S);

  let seed = 4217;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 140; i += 1) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 36 + rnd() * 78;
    mctx.fillStyle =
      i % 3 === 0
        ? "rgba(138, 204, 84, 0.28)"
        : i % 3 === 1
          ? "rgba(68, 134, 62, 0.24)"
          : "rgba(168, 218, 102, 0.20)";
    for (const ox of [0, S, -S]) {
      for (const oy of [0, S, -S]) {
        if (px + ox + pr < 0 || px + ox - pr > S || py + oy + pr < 0 || py + oy - pr > S) continue;
        mctx.beginPath();
        mctx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
        mctx.fill();
      }
    }
  }

  for (let i = 0; i < 900; i += 1) {
    const bx = rnd() * S;
    const by = rnd() * S;
    const h = 8 + rnd() * 11;
    const lean = (rnd() - 0.5) * 6;
    mctx.strokeStyle = i % 2 === 0 ? "rgba(44, 102, 42, 0.44)" : "rgba(186, 236, 122, 0.46)";
    mctx.lineWidth = 2.0;
    mctx.beginPath();
    mctx.moveTo(bx, by);
    mctx.lineTo(bx + lean, by - h);
    mctx.stroke();
  }

  const flowerColors = ["rgba(255, 251, 235, 0.9)", "rgba(253, 224, 71, 0.88)", "rgba(251, 207, 232, 0.82)"];
  for (let i = 0; i < 110; i += 1) {
    const fx = rnd() * S;
    const fy = rnd() * S;
    mctx.fillStyle = flowerColors[i % flowerColors.length];
    mctx.beginPath();
    mctx.arc(fx, fy, 2.4 + rnd() * 2.6, 0, Math.PI * 2);
    mctx.fill();
  }

  const rows = 12;
  const cols = 10;
  const cellH = S / rows;
  const cellW = S / cols;
  for (let r = 0; r < rows; r += 1) {
    const rowShift = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const cx = c * cellW + rowShift + (rnd() - 0.5) * 6;
      const cy = r * cellH + (rnd() - 0.5) * 5;
      const w = cellW * (0.76 + rnd() * 0.12);
      const h = cellH * (0.72 + rnd() * 0.14);
      const shade = Math.floor(96 + rnd() * 38);
      const warm = Math.floor((rnd() - 0.4) * 16);
      cctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 4})`;
      for (const ox of [0, S, -S]) {
        if (cx + ox + w < 0 || cx + ox > S) continue;
        roundRectFill(cctx, cx + ox + 3, cy + 3, w, h, 11);
      }
    }
  }

  const meadowMap = new THREE.CanvasTexture(meadowCanvas);
  meadowMap.wrapS = meadowMap.wrapT = THREE.RepeatWrapping;
  meadowMap.repeat.set(4, 4);
  meadowMap.anisotropy = anisotropy;
  meadowMap.colorSpace = THREE.SRGBColorSpace;

  const classicMap = new THREE.CanvasTexture(classicCanvas);
  classicMap.wrapS = classicMap.wrapT = THREE.RepeatWrapping;
  classicMap.repeat.set(5, 5);
  classicMap.anisotropy = anisotropy;
  classicMap.colorSpace = THREE.SRGBColorSpace;

  const pavingCanvas = document.createElement("canvas");
  pavingCanvas.width = pavingCanvas.height = S;
  const pctx = pavingCanvas.getContext("2d");
  pctx.fillStyle = "#8c7c65";
  pctx.fillRect(0, 0, S, S);

  const pRows = 9;
  const pCols = 8;
  const pCellH = S / pRows;
  const pCellW = S / pCols;
  for (let r = 0; r < pRows; r += 1) {
    const shift = (r % 2) * (pCellW * 0.5);
    for (let c = -1; c <= pCols; c += 1) {
      const x = c * pCellW + shift + (rnd() - 0.5) * 6;
      const y = r * pCellH + (rnd() - 0.5) * 5;
      const w = pCellW - 11 + (rnd() - 0.5) * 6;
      const h = pCellH - 11 + (rnd() - 0.5) * 5;
      const base = Math.floor(214 + rnd() * 28);
      const warm = Math.floor(rnd() * 14);
      const rr = Math.min(255, base + warm);
      const gg = Math.min(255, base + Math.floor(warm * 0.45) - 10);
      const bb = Math.max(150, base - 34);
      for (const ox of [0, S, -S]) {
        for (const oy of [0, S, -S]) {
          if (x + ox + w < 0 || x + ox > S || y + oy + h < 0 || y + oy > S) continue;
          pctx.fillStyle = "rgba(74, 60, 44, 0.42)";
          roundRectFill(pctx, x + ox + 7, y + oy + 8, w, h, 14);
          pctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
          roundRectFill(pctx, x + ox + 5, y + oy + 5, w, h, 14);
          pctx.strokeStyle = "rgba(255, 252, 240, 0.52)";
          pctx.lineWidth = 2.4;
          pctx.beginPath();
          pctx.moveTo(x + ox + 16, y + oy + 8.5);
          pctx.lineTo(x + ox + w - 12, y + oy + 8.5);
          pctx.stroke();
        }
      }
    }
  }
  for (let i = 0; i < 60; i += 1) {
    pctx.fillStyle = "rgba(96, 146, 72, 0.28)";
    pctx.beginPath();
    pctx.arc(rnd() * S, rnd() * S, 4 + rnd() * 7, 0, Math.PI * 2);
    pctx.fill();
  }

  const pavingMap = new THREE.CanvasTexture(pavingCanvas);
  pavingMap.wrapS = pavingMap.wrapT = THREE.RepeatWrapping;
  pavingMap.repeat.set(3, 3);
  pavingMap.anisotropy = anisotropy;
  pavingMap.colorSpace = THREE.SRGBColorSpace;

  const TAU = Math.PI * 2;
  const pavingNormalMap = buildSeamlessNormalAndWetnessMap(
    THREE,
    256,
    (u, v) => {
      const rowF = v * pRows;
      const rIdx = Math.floor(rowF);
      const fy = rowF - rIdx;
      const shift = (rIdx % 2) * 0.5;
      const colF = u * pCols - shift;
      const cIdx = Math.floor(colF);
      const fx = colF - cIdx;
      const edgeX = Math.min(fx, 1 - fx);
      const edgeY = Math.min(fy, 1 - fy);
      const corner = Math.min(edgeX, edgeY);
      const bevel = Math.min(1, Math.max(0, (corner - 0.045) / 0.12));
      const smoothBevel = bevel * bevel * (3 - 2 * bevel);
      const cellHash = Math.sin((cIdx * 19.7 + rIdx * 47.3) * 1.3) * 0.5 + 0.5;
      const chisel =
        Math.sin(u * TAU * 16 + cellHash * 4.0) * Math.cos(v * TAU * 16 - cellHash * 3.0) * 0.045;
      return 0.08 + smoothBevel * (0.82 + cellHash * 0.08) + chisel * smoothBevel;
    },
    (u, v, h) => {
      const puddleWave =
        Math.sin(u * TAU * 2 + 0.7) * Math.cos(v * TAU * 2 - 0.4) * 0.5 + 0.5;
      const seamWet = 1.0 - Math.min(1, Math.max(0, (h - 0.12) / 0.55));
      return Math.min(1, Math.max(0.12, seamWet * 0.78 + puddleWave * 0.34));
    },
    3.1,
    anisotropy,
  );

  const meadowNormalMap = buildSeamlessNormalAndWetnessMap(
    THREE,
    128,
    (u, v) => {
      const tuftA = Math.sin(u * TAU * 7) * Math.cos(v * TAU * 7) * 0.25;
      const tuftB = Math.sin((u + v) * TAU * 13) * 0.14;
      const mound = Math.sin(u * TAU * 2) * Math.sin(v * TAU * 2) * 0.32;
      return 0.5 + mound + tuftA + tuftB;
    },
    (u, v, h) => Math.min(0.85, Math.max(0.14, (1 - h) * 0.58 + 0.16)),
    1.65,
    anisotropy,
  );
  meadowNormalMap.repeat.set(4, 4);

  return { meadowMap, classicMap, pavingMap, pavingNormalMap, meadowNormalMap };
}

export function bakeSkyPmremEnvironment(
  THREE,
  renderer,
  { zenithHex = 0x1f6ec4, midHex = 0x6cc6f5, horizonHex = 0xfef3c7, groundHex = 0x3b5e46 } = {},
) {
  if (!THREE?.PMREMGenerator || typeof renderer?.getContext !== "function") {
    return null;
  }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileCubemapShader?.();
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(24, 20, 14);
    const domeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uZenith: { value: new THREE.Color(zenithHex) },
        uMid: { value: new THREE.Color(midHex) },
        uHorizon: { value: new THREE.Color(horizonHex) },
        uGround: { value: new THREE.Color(groundHex) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uZenith;
        uniform vec3 uMid;
        uniform vec3 uHorizon;
        uniform vec3 uGround;
        varying vec3 vDir;
        void main() {
          float y = clamp(vDir.y, -1.0, 1.0);
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.38, y));
          sky = mix(sky, uZenith, smoothstep(0.34, 0.92, y));
          vec3 col = y >= 0.0 ? sky : mix(uHorizon * 0.78, uGround, smoothstep(0.0, 0.55, -y));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(domeMesh);
    const target = pmrem.fromScene(envScene, 0.04);
    domeGeo.dispose();
    domeMat.dispose();
    pmrem.dispose();
    return target ? { target, texture: target.texture } : null;
  } catch {
    return null;
  }
}

export function createArenaRuneTexture(THREE, anisotropy = 8) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  const bg = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  bg.addColorStop(0, "#27364f");
  bg.addColorStop(0.65, "#1b2538");
  bg.addColorStop(1, "#111827");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  ctx.save();
  ctx.translate(256, 256);
  for (const [r, stroke, width] of [
    [224, "rgba(250, 204, 21, 0.78)", 5],
    [204, "rgba(56, 189, 248, 0.54)", 2.5],
    [152, "rgba(245, 158, 11, 0.62)", 3.5],
    [88, "rgba(110, 231, 183, 0.62)", 3],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(251, 191, 36, 0.76)" : "rgba(148, 163, 184, 0.34)";
    ctx.lineWidth = i % 3 === 0 ? 3.5 : 1.8;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 88, Math.sin(a) * 88);
    ctx.lineTo(Math.cos(a) * 220, Math.sin(a) * 220);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSoftGlowTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 32);
  g.addColorStop(0, "rgba(255, 252, 235, 1)");
  g.addColorStop(0.38, "rgba(251, 191, 36, 0.65)");
  g.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 31);
  g.addColorStop(0, "rgba(18, 30, 26, 0.44)");
  g.addColorStop(0.58, "rgba(22, 36, 32, 0.22)");
  g.addColorStop(1, "rgba(22, 36, 32, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let lastOpticsSig = "";

export function updateOpticsDomOverlay(els, optics, layout) {
  if (!els?.root) return;
  const eco = optics?.perfTier === "eco";
  const allowTiltBlur = !eco && optics?.artStyle === "miniature_pbr";
  const ap = allowTiltBlur ? optics?.aperture || "f11" : "f11";
  const loupe = !eco && Boolean(optics?.loupeActive);
  const lx = Math.round((optics?.loupeNormalizedX ?? 0.72) * 100);
  const ly = Math.round((optics?.loupeNormalizedY ?? 0.38) * 100);
  const sig = `${layout}|${ap}|${loupe ? 1 : 0}|${lx}|${ly}`;
  if (sig === lastOpticsSig) return;
  lastOpticsSig = sig;

  if (layout === "hidden") {
    els.root.style.display = "none";
    return;
  }
  els.root.style.display = "block";
  const blurPx = ap === "f1.8" ? 5.5 : ap === "f4.0" ? 2.5 : 0;
  const bandPct = ap === "f1.8" ? 16 : ap === "f4.0" ? 10 : 0;

  if (els.topBlur && els.bottomBlur) {
    if (blurPx <= 0) {
      els.topBlur.style.display = "none";
      els.bottomBlur.style.display = "none";
    } else {
      els.topBlur.style.display = "block";
      els.bottomBlur.style.display = "block";
      els.topBlur.style.opacity = "1";
      els.bottomBlur.style.opacity = "1";
      els.topBlur.style.height = `${bandPct}%`;
      els.bottomBlur.style.height = `${bandPct}%`;
      const f = `blur(${blurPx}px) saturate(1.12)`;
      els.topBlur.style.backdropFilter = f;
      els.topBlur.style.webkitBackdropFilter = f;
      els.bottomBlur.style.backdropFilter = f;
      els.bottomBlur.style.webkitBackdropFilter = f;
    }
  }

  if (els.loupe) {
    if (loupe) {
      els.loupe.style.display = "block";
      els.loupe.style.opacity = "1";
      els.loupe.style.left = `${lx}%`;
      els.loupe.style.top = `${ly}%`;
    } else {
      els.loupe.style.opacity = "0";
      els.loupe.style.display = "none";
    }
  }
}

function roundRectFill(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
  ctx.fill();
}

const npcBillboardCache = new Map();
const LANG_TAG_STYLE = {
  en: { badge: "EN", bg: "#854d0e" },
  yue: { badge: "粤", bg: "#9a3412" },
  ja: { badge: "日", bg: "#065f46" },
  zh: { badge: "汉", bg: "#1e40af" },
};

export function getOrCreateNpcBillboardMaterial(THREE, label, lang = "en", barkPreview = "") {
  const hasQuest = typeof barkPreview === "string" && barkPreview.startsWith("✦");
  const isCleared = typeof barkPreview === "string" && barkPreview.startsWith("✓");
  const key = `${label}|${lang}|${hasQuest ? "q3" : isCleared ? "c3" : "n3"}`;
  const hit = npcBillboardCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 168;
  const ctx = c.getContext("2d");

  if (hasQuest) {
    ctx.save();
    ctx.translate(256, 26);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-15, -15, 30, 30);
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = 4;
    ctx.strokeRect(-15, -15, 30, 30);
    ctx.restore();
  }

  const drawChamfer = (x, y, w, h, cut) => {
    ctx.beginPath();
    ctx.moveTo(x + cut, y);
    ctx.lineTo(x + w - cut, y);
    ctx.lineTo(x + w, y + cut);
    ctx.lineTo(x + w, y + h - cut);
    ctx.lineTo(x + w - cut, y + h);
    ctx.lineTo(x + cut, y + h);
    ctx.lineTo(x, y + h - cut);
    ctx.lineTo(x, y + cut);
    ctx.closePath();
  };
  const bgG = ctx.createLinearGradient(20, 52, 20, 146);
  bgG.addColorStop(0, "#3d2516");
  bgG.addColorStop(1, "#1b0f08");
  ctx.fillStyle = bgG;
  drawChamfer(20, 52, 472, 92, 18);
  ctx.fill();
  ctx.strokeStyle = hasQuest ? "#fde047" : isCleared ? "#6ee7b7" : "#d4a359";
  ctx.lineWidth = hasQuest ? 6 : 4.5;
  ctx.stroke();
  ctx.strokeStyle = "rgba(245, 208, 125, 0.36)";
  ctx.lineWidth = 2;
  drawChamfer(28, 60, 456, 76, 13);
  ctx.stroke();

  const ls = LANG_TAG_STYLE[lang] || LANG_TAG_STYLE.en;
  ctx.save();
  ctx.translate(76, 98);
  ctx.rotate(Math.PI / 4);
  ctx.fillStyle = ls.bg;
  ctx.fillRect(-23, -23, 46, 46);
  ctx.strokeStyle = "#fde68a";
  ctx.lineWidth = 3;
  ctx.strokeRect(-23, -23, 46, 46);
  ctx.restore();
  ctx.fillStyle = "#fef9c3";
  ctx.font = "bold 31px 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ls.badge, 76, 98);

  const prefix = hasQuest ? "✦ " : isCleared ? "✓ " : "";
  const titleText = `${prefix}${String(label || "居民").slice(0, 7)}`;
  ctx.font = "bold 35px 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(10, 6, 4, 0.85)";
  ctx.lineWidth = 4;
  ctx.strokeText(titleText, 136, 98);
  ctx.fillStyle = hasQuest ? "#fef08a" : isCleared ? "#d1fae5" : "#fef3c7";
  ctx.fillText(titleText, 136, 98);

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  npcBillboardCache.set(key, mat);
  return mat;
}
