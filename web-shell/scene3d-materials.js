/**
 * 言灵大陆 · WebGL2 手绘青空水彩草甸石径贴图与低开销移轴光学滤镜库 (`web-shell/scene3d-materials.js`)
 *
 * 优化要点：
 * 1. `createCobblestoneTextures`：手绘青翠苔草与暖米色石板交织的水彩地面贴图 (`meadowMap` / `classicMap`)；
 * 2. 将程序化贴图分辨率精简至 256x256（显存占用立降 75%，配合赛璐珞着色器更具手绘柔和笔触）；
 * 3. `updateOpticsDomOverlay`：在 `perfTier === "eco"` 或 `f/11` 时彻底关闭 CSS `backdrop-filter`，避免移动端双层高斯模糊合成开销。
 */

export function createWalnutWoodTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#3b2416");
  grad.addColorStop(0.5, "#4d2f1c");
  grad.addColorStop(1, "#2b190f");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i += 1) {
    const y = (i / 90) * 256;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(24, 12, 6, 0.32)" : "rgba(120, 76, 44, 0.2)";
    ctx.lineWidth = 1 + (i % 3) * 0.6;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 24) {
      const wave = Math.sin(x * 0.04 + i * 0.35) * 3;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createCobblestoneTextures(THREE) {
  const meadowCanvas = document.createElement("canvas");
  const classicCanvas = document.createElement("canvas");
  meadowCanvas.width = classicCanvas.width = 256;
  meadowCanvas.height = classicCanvas.height = 256;
  const mctx = meadowCanvas.getContext("2d");
  const cctx = classicCanvas.getContext("2d");

  mctx.fillStyle = "#4d8b46";
  mctx.fillRect(0, 0, 256, 256);
  cctx.fillStyle = "#2b3329";
  cctx.fillRect(0, 0, 256, 256);

  let seed = 4217;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 48; i += 1) {
    const px = rnd() * 256;
    const py = rnd() * 256;
    const pr = 16 + rnd() * 28;
    mctx.fillStyle = i % 2 === 0 ? "rgba(116, 184, 76, 0.36)" : "rgba(52, 118, 58, 0.30)";
    mctx.beginPath();
    mctx.arc(px, py, pr, 0, Math.PI * 2);
    mctx.fill();
  }

  const rows = 8;
  const cols = 7;
  const cellH = 256 / rows;
  const cellW = 256 / cols;

  for (let r = 0; r < rows; r += 1) {
    const rowShift = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const cx = c * cellW + rowShift + (rnd() - 0.5) * 3;
      const cy = r * cellH + (rnd() - 0.5) * 2;
      const w = cellW * (0.72 + rnd() * 0.12);
      const h = cellH * (0.68 + rnd() * 0.14);
      const shade = Math.floor(86 + rnd() * 38);
      const warm = Math.floor((rnd() - 0.4) * 16);

      cctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 4})`;
      const mStone = rnd() > 0.28;
      const gs = Math.floor(178 + rnd() * 36);
      mctx.fillStyle = `rgb(${gs + 10}, ${gs + 6}, ${gs - 10})`;

      for (const ox of [0, 256, -256]) {
        if (cx + ox + w < 0 || cx + ox > 256) continue;
        roundRectFill(cctx, cx + ox + 2, cy + 2, w, h, 5);
        if (mStone) {
          roundRectFill(mctx, cx + ox + 4, cy + 4, w * 0.84, h * 0.82, 6);
        }
      }
    }
  }

  const meadowMap = new THREE.CanvasTexture(meadowCanvas);
  meadowMap.wrapS = meadowMap.wrapT = THREE.RepeatWrapping;
  meadowMap.repeat.set(8, 8);
  meadowMap.colorSpace = THREE.SRGBColorSpace;

  const classicMap = new THREE.CanvasTexture(classicCanvas);
  classicMap.wrapS = classicMap.wrapT = THREE.RepeatWrapping;
  classicMap.repeat.set(8, 8);
  classicMap.colorSpace = THREE.SRGBColorSpace;

  const pavingCanvas = document.createElement("canvas");
  pavingCanvas.width = pavingCanvas.height = 256;
  const pctx = pavingCanvas.getContext("2d");
  pctx.fillStyle = "#9c947d";
  pctx.fillRect(0, 0, 256, 256);

  for (let r = 0; r < 8; r += 1) {
    const shift = (r % 2) * 18;
    for (let c = -1; c <= 7; c += 1) {
      const x = c * 36 + shift + (rnd() - 0.5) * 2.5;
      const y = r * 32 + (rnd() - 0.5) * 2.0;
      const w = 31 + rnd() * 3;
      const h = 27 + rnd() * 3;
      const base = Math.floor(206 + rnd() * 32);
      const warm = Math.floor(rnd() * 14);
      pctx.fillStyle = `rgb(${base + warm}, ${base + Math.floor(warm * 0.4) - 6}, ${base - 24})`;
      for (const ox of [0, 256, -256]) {
        if (x + ox + w < 0 || x + ox > 256) continue;
        roundRectFill(pctx, x + ox + 2, y + 2, w, h, 5);
      }
    }
  }

  const pavingMap = new THREE.CanvasTexture(pavingCanvas);
  pavingMap.wrapS = pavingMap.wrapT = THREE.RepeatWrapping;
  pavingMap.repeat.set(3, 3);
  pavingMap.colorSpace = THREE.SRGBColorSpace;

  return { meadowMap, classicMap, pavingMap };
}

export function createArenaRuneTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  const bg = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  bg.addColorStop(0, "#27364f");
  bg.addColorStop(0.65, "#1b2538");
  bg.addColorStop(1, "#111827");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.translate(128, 128);
  for (const [r, stroke, width] of [
    [112, "rgba(250, 204, 21, 0.72)", 3],
    [102, "rgba(56, 189, 248, 0.48)", 1.5],
    [76, "rgba(245, 158, 11, 0.55)", 2],
    [44, "rgba(110, 231, 183, 0.55)", 1.8],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let i = 0; i < 12; i += 1) {
    const a = (i * Math.PI) / 6;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(251, 191, 36, 0.72)" : "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = i % 3 === 0 ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 44, Math.sin(a) * 44);
    ctx.lineTo(Math.cos(a) * 110, Math.sin(a) * 110);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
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

let lastOpticsSig = "";

export function updateOpticsDomOverlay(els, optics, layout) {
  if (!els?.root) return;
  const eco = optics?.perfTier === "eco";
  const ap = eco ? "f11" : optics?.aperture || "f4.0";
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
  const blurPx = ap === "f1.8" ? 7.5 : ap === "f4.0" ? 3.5 : 0;
  const bandPct = ap === "f1.8" ? 20 : ap === "f4.0" ? 13 : 0;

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
  const key = `${label}|${lang}|${hasQuest ? "q" : isCleared ? "c" : "n"}`;
  const hit = npcBillboardCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 72;
  const ctx = c.getContext("2d");

  ctx.fillStyle = "rgba(20, 14, 10, 0.88)";
  roundRectFill(ctx, 8, 16, 240, 44, 22);
  ctx.strokeStyle = hasQuest ? "#fde047" : isCleared ? "#6ee7b7" : "#c89d46";
  ctx.lineWidth = hasQuest ? 3 : 2;
  ctx.beginPath();
  ctx.moveTo(30, 16);
  ctx.arcTo(248, 16, 248, 60, 22);
  ctx.arcTo(248, 60, 8, 60, 22);
  ctx.arcTo(8, 60, 8, 16, 22);
  ctx.arcTo(8, 16, 248, 16, 22);
  ctx.closePath();
  ctx.stroke();

  const ls = LANG_TAG_STYLE[lang] || LANG_TAG_STYLE.en;
  ctx.fillStyle = ls.bg;
  roundRectFill(ctx, 16, 23, 44, 30, 15);
  ctx.fillStyle = "#fef9c3";
  ctx.font = "bold 16px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ls.badge, 38, 38);

  const prefix = hasQuest ? "💬! " : isCleared ? "✓ " : "";
  ctx.fillStyle = hasQuest ? "#fef08a" : "#fef3c7";
  ctx.font = "bold 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${prefix}${String(label || "居民").slice(0, 7)}`, 68, 38);

  const tex = new THREE.CanvasTexture(c);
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
