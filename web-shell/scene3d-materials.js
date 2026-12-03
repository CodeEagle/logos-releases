/**
 * 言灵大陆 · WebGL2 手绘青空水彩繁花草甸、暖砂岩无缝石板路贴图与光学滤镜库 (`web-shell/scene3d-materials.js`)
 *
 * 画质与性能兼顾：
 * 1. `meadowMap` (`512x512`)：纯净手绘春野青草水彩晕染 + 细密草叶笔触 + 点点雏菊与金凤花，剔除旧版杂乱灰砖块；
 * 2. `pavingMap` (`512x512`)：暖米黄砂岩石板错缝铺装 + 高光倒角与苔藓砖缝，配合世界坐标 UV 杜绝长路拉伸条纹；
 * 3. `updateOpticsDomOverlay`：在移动端/省电档自动关闭 CSS `backdrop-filter` 模糊回读。
 */

export function createWalnutWoodTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 256, 256);
  grad.addColorStop(0, "#4a2e1b");
  grad.addColorStop(0.5, "#5c3a22");
  grad.addColorStop(1, "#362012");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 90; i += 1) {
    const y = (i / 90) * 256;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(28, 14, 7, 0.30)" : "rgba(146, 96, 58, 0.22)";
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
  const S = 512;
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

  // 手绘水彩草甸冷暖层叠晕染（无缝跨边界绘制）
  for (let i = 0; i < 110; i += 1) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 22 + rnd() * 48;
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

  // 细密三叶草簇与手绘草叶笔触
  for (let i = 0; i < 420; i += 1) {
    const bx = rnd() * S;
    const by = rnd() * S;
    const h = 5 + rnd() * 7;
    const lean = (rnd() - 0.5) * 4;
    mctx.strokeStyle = i % 2 === 0 ? "rgba(52, 112, 48, 0.36)" : "rgba(179, 230, 115, 0.38)";
    mctx.lineWidth = 1.4;
    mctx.beginPath();
    mctx.moveTo(bx, by);
    mctx.lineTo(bx + lean, by - h);
    mctx.stroke();
  }

  // 点缀春野细碎小雏菊与暖黄野花瓣
  const flowerColors = ["rgba(255, 251, 235, 0.85)", "rgba(253, 224, 71, 0.82)", "rgba(251, 207, 232, 0.75)"];
  for (let i = 0; i < 64; i += 1) {
    const fx = rnd() * S;
    const fy = rnd() * S;
    mctx.fillStyle = flowerColors[i % flowerColors.length];
    mctx.beginPath();
    mctx.arc(fx, fy, 1.6 + rnd() * 1.6, 0, Math.PI * 2);
    mctx.fill();
  }

  // 微缩木盒模式纹理
  const rows = 10;
  const cols = 9;
  const cellH = S / rows;
  const cellW = S / cols;
  for (let r = 0; r < rows; r += 1) {
    const rowShift = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const cx = c * cellW + rowShift + (rnd() - 0.5) * 4;
      const cy = r * cellH + (rnd() - 0.5) * 3;
      const w = cellW * (0.74 + rnd() * 0.12);
      const h = cellH * (0.70 + rnd() * 0.14);
      const shade = Math.floor(94 + rnd() * 36);
      const warm = Math.floor((rnd() - 0.4) * 16);
      cctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 4})`;
      for (const ox of [0, S, -S]) {
        if (cx + ox + w < 0 || cx + ox > S) continue;
        roundRectFill(cctx, cx + ox + 2, cy + 2, w, h, 7);
      }
    }
  }

  const meadowMap = new THREE.CanvasTexture(meadowCanvas);
  meadowMap.wrapS = meadowMap.wrapT = THREE.RepeatWrapping;
  meadowMap.repeat.set(4, 4);
  meadowMap.colorSpace = THREE.SRGBColorSpace;

  const classicMap = new THREE.CanvasTexture(classicCanvas);
  classicMap.wrapS = classicMap.wrapT = THREE.RepeatWrapping;
  classicMap.repeat.set(5, 5);
  classicMap.colorSpace = THREE.SRGBColorSpace;

  // 暖奶油砂岩错缝石板路纹理（供世界坐标 1:1 采样，彻底消除长宽不等比拉伸）
  const pavingCanvas = document.createElement("canvas");
  pavingCanvas.width = pavingCanvas.height = S;
  const pctx = pavingCanvas.getContext("2d");
  pctx.fillStyle = "#9b8b73";
  pctx.fillRect(0, 0, S, S);

  const pRows = 8;
  const pCols = 7;
  const pCellH = S / pRows;
  const pCellW = S / pCols;
  for (let r = 0; r < pRows; r += 1) {
    const shift = (r % 2) * (pCellW * 0.5);
    for (let c = -1; c <= pCols; c += 1) {
      const x = c * pCellW + shift + (rnd() - 0.5) * 4;
      const y = r * pCellH + (rnd() - 0.5) * 3;
      const w = pCellW - 7 + (rnd() - 0.5) * 4;
      const h = pCellH - 7 + (rnd() - 0.5) * 3;
      const base = Math.floor(214 + rnd() * 28);
      const warm = Math.floor(rnd() * 14);
      const rr = Math.min(255, base + warm);
      const gg = Math.min(255, base + Math.floor(warm * 0.45) - 10);
      const bb = Math.max(150, base - 34);
      for (const ox of [0, S, -S]) {
        for (const oy of [0, S, -S]) {
          if (x + ox + w < 0 || x + ox > S || y + oy + h < 0 || y + oy > S) continue;
          pctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
          roundRectFill(pctx, x + ox + 3.5, y + oy + 3.5, w, h, 9);
          pctx.strokeStyle = "rgba(255, 251, 238, 0.38)";
          pctx.lineWidth = 1.5;
          pctx.beginPath();
          pctx.moveTo(x + ox + 10, y + oy + 5.5);
          pctx.lineTo(x + ox + w - 8, y + oy + 5.5);
          pctx.stroke();
        }
      }
    }
  }
  // 砖缝微量青苔点缀
  for (let i = 0; i < 42; i += 1) {
    pctx.fillStyle = "rgba(104, 152, 78, 0.26)";
    pctx.beginPath();
    pctx.arc(rnd() * S, rnd() * S, 3 + rnd() * 5, 0, Math.PI * 2);
    pctx.fill();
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
  const key = `${label}|${lang}|${hasQuest ? "q2" : isCleared ? "c2" : "n2"}`;
  const hit = npcBillboardCache.get(key);
  if (hit) return hit;

  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 84;
  const ctx = c.getContext("2d");

  // 顶部金色菱章悬赏标识（未完成委托远看一眼可辨！）
  if (hasQuest) {
    ctx.save();
    ctx.translate(128, 13);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#facc15";
    ctx.fillRect(-8, -8, 16, 16);
    ctx.strokeStyle = "#fef9c3";
    ctx.lineWidth = 2;
    ctx.strokeRect(-8, -8, 16, 16);
    ctx.restore();
  }

  ctx.fillStyle = "rgba(18, 12, 8, 0.9)";
  roundRectFill(ctx, 8, 26, 240, 46, 23);
  ctx.strokeStyle = hasQuest ? "#fde047" : isCleared ? "#6ee7b7" : "#c89d46";
  ctx.lineWidth = hasQuest ? 3.2 : 2;
  ctx.beginPath();
  ctx.moveTo(31, 26);
  ctx.arcTo(248, 26, 248, 72, 23);
  ctx.arcTo(248, 72, 8, 72, 23);
  ctx.arcTo(8, 72, 8, 26, 23);
  ctx.arcTo(8, 26, 248, 26, 23);
  ctx.closePath();
  ctx.stroke();

  const ls = LANG_TAG_STYLE[lang] || LANG_TAG_STYLE.en;
  ctx.fillStyle = ls.bg;
  roundRectFill(ctx, 16, 34, 44, 30, 15);
  ctx.fillStyle = "#fef9c3";
  ctx.font = "bold 16px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(ls.badge, 38, 49);

  const prefix = hasQuest ? "✦ " : isCleared ? "✓ " : "";
  ctx.fillStyle = hasQuest ? "#fef08a" : isCleared ? "#d1fae5" : "#fef3c7";
  ctx.font = "bold 18px 'PingFang SC', 'Microsoft YaHei', sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${prefix}${String(label || "居民").slice(0, 7)}`, 68, 49);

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
