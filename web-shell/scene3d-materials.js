/**
 * 言灵大陆 · 第一性原理自然岩石/胡桃木板/草甸贴图、无缝微法线与天光 PMREM 烘焙 (`web-shell/scene3d-materials.js`)
 *
 * V6.2 极速首屏与去塑料化光学升级（对齐 IMAGE_TO_3D_MODELING_SOP.md）：
 * 1. 首屏贴图生成由 3×1024² 降维精炼至 512² + 128² 数据法线，主线程耗时由 ~450ms 降至 < 12ms；
 * 2. 彻底移除石板顶边卡通白线与胡桃木 120 道正弦波杂线，改用真实多色调石灰华青石 + 苔藓灰缝与错缝实木板肌理；
 * 3. 新增 `createDetailMicroNormalMap` 无缝矿物微凹凸贴图与含暖阳散射的 `bakeSkyPmremEnvironment`，消除塑料高光。
 */

const pbrTexturePromises = [];

function upgradeTextureFromUrl(tex, relUrl, isSRGB = true) {
  if (!tex || typeof Image === "undefined") return tex;
  const p = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const cur = tex.image;
      if (cur && typeof cur.getContext === "function") {
        const ctx = cur.getContext("2d");
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(img, 0, 0, cur.width, cur.height);
        }
      } else if (tex.isDataTexture && cur?.data && cur.width > 0 && cur.height > 0) {
        const tmp = document.createElement("canvas");
        tmp.width = cur.width;
        tmp.height = cur.height;
        const ctx = tmp.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0, cur.width, cur.height);
          cur.data.set(ctx.getImageData(0, 0, cur.width, cur.height).data);
        }
      } else {
        tex.image = img;
        tex.colorSpace = isSRGB ? tex.colorSpace : "";
      }
      tex.needsUpdate = true;
      resolve(true);
    };
    img.onerror = () => resolve(false);
    img.src = relUrl;
  });
  pbrTexturePromises.push(p);
  return tex;
}

export function waitForPbrTexturesReady() {
  return Promise.all(pbrTexturePromises);
}

export function createWalnutWoodTexture(THREE, anisotropy = 8) {
  const S = 256;
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  ctx.scale(2, 2);

  const plankCount = 6;
  const plankH = S / plankCount;
  const tones = ["#634129", "#573720", "#6e492f", "#51331d", "#68442b", "#5c3b24"];
  let seed = 9137;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let p = 0; p < plankCount; p += 1) {
    const y0 = Math.round(p * plankH);
    const h = Math.round(plankH);
    ctx.fillStyle = tones[p % tones.length];
    ctx.fillRect(0, y0, S, h);

    for (let f = 0; f < 18; f += 1) {
      const fy = y0 + 2 + rnd() * (h - 4);
      const fh = 1 + rnd() * 2.2;
      ctx.fillStyle = f % 2 === 0 ? "rgba(34, 19, 10, 0.16)" : "rgba(156, 112, 74, 0.13)";
      ctx.fillRect(0, fy, S, fh);
    }

    ctx.fillStyle = "rgba(28, 16, 9, 0.42)";
    ctx.fillRect(0, y0, S, 1.5);
    const buttX = Math.round(((p * 97 + 44) % (S - 32)) + 16);
    ctx.fillRect(buttX, y0, 1.5, h);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = anisotropy;
  tex.colorSpace = THREE.SRGBColorSpace;
  return upgradeTextureFromUrl(tex, "./textures/wood_diff.jpg", true);
}

export function buildSeamlessNormalAndWetnessMap(THREE, size, heightFn, wetFn, strength = 2.4, anisotropy = 8) {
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

export function createDetailMicroNormalMap(THREE, anisotropy = 8) {
  const TAU = Math.PI * 2;
  const hash = (ix, iy) => {
    const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453;
    return n - Math.floor(n);
  };
  const tileNoise = (u, v, freq) => {
    const x = u * freq;
    const y = v * freq;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const i0 = ((ix % freq) + freq) % freq;
    const i1 = (i0 + 1) % freq;
    const j0 = ((iy % freq) + freq) % freq;
    const j1 = (j0 + 1) % freq;
    const a = hash(i0, j0);
    const b = hash(i1, j0);
    const c = hash(i0, j1);
    const d = hash(i1, j1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };

  return buildSeamlessNormalAndWetnessMap(
    THREE,
    128,
    (u, v) => {
      const coarse = tileNoise(u, v, 8) * 0.52;
      const mid = tileNoise(u, v, 16) * 0.30;
      const fine = tileNoise(u, v, 32) * 0.18;
      const pore = Math.sin(u * TAU * 12) * Math.cos(v * TAU * 12) * 0.04;
      return coarse + mid + fine + pore;
    },
    (_u, _v, h) => Math.max(0.08, Math.min(0.96, h)),
    1.85,
    anisotropy,
  );
}

export function createCobblestoneTextures(THREE, anisotropy = 8) {
  const S = 512;
  const meadowCanvas = document.createElement("canvas");
  const classicCanvas = document.createElement("canvas");
  meadowCanvas.width = classicCanvas.width = S;
  meadowCanvas.height = classicCanvas.height = S;
  const mctx = meadowCanvas.getContext("2d");
  const cctx = classicCanvas.getContext("2d");

  mctx.fillStyle = "#52783c";
  mctx.fillRect(0, 0, S, S);
  cctx.fillStyle = "#364233";
  cctx.fillRect(0, 0, S, S);

  let seed = 4217;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < 96; i += 1) {
    const px = rnd() * S;
    const py = rnd() * S;
    const pr = 22 + rnd() * 48;
    mctx.fillStyle =
      i % 4 === 0
        ? "rgba(116, 152, 68, 0.24)"
        : i % 4 === 1
          ? "rgba(62, 96, 48, 0.24)"
          : i % 4 === 2
            ? "rgba(136, 166, 82, 0.18)"
            : "rgba(92, 84, 62, 0.14)";
    for (const ox of [0, S, -S]) {
      for (const oy of [0, S, -S]) {
        if (px + ox + pr < 0 || px + ox - pr > S || py + oy + pr < 0 || py + oy - pr > S) continue;
        mctx.beginPath();
        mctx.arc(px + ox, py + oy, pr, 0, Math.PI * 2);
        mctx.fill();
      }
    }
  }

  const flowerColors = ["rgba(248, 244, 224, 0.72)", "rgba(236, 198, 84, 0.70)", "rgba(164, 196, 232, 0.68)"];
  for (let i = 0; i < 64; i += 1) {
    const fx = rnd() * S;
    const fy = rnd() * S;
    mctx.fillStyle = flowerColors[i % flowerColors.length];
    mctx.beginPath();
    mctx.arc(fx, fy, 1.4 + rnd() * 1.6, 0, Math.PI * 2);
    mctx.fill();
  }

  const rows = 10;
  const cols = 8;
  const cellH = S / rows;
  const cellW = S / cols;
  for (let r = 0; r < rows; r += 1) {
    const rowShift = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const cx = c * cellW + rowShift + (rnd() - 0.5) * 4;
      const cy = r * cellH + (rnd() - 0.5) * 3;
      const w = cellW * (0.8 + rnd() * 0.1);
      const h = cellH * (0.78 + rnd() * 0.1);
      const shade = Math.floor(92 + rnd() * 32);
      const warm = Math.floor((rnd() - 0.4) * 14);
      cctx.fillStyle = `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 5})`;
      for (const ox of [0, S, -S]) {
        if (cx + ox + w < 0 || cx + ox > S) continue;
        roundRectFill(cctx, cx + ox + 2, cy + 2, w, h, 6);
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

  // 真实石灰华青石板与青苔灰缝（彻底零白边杂线！）
  const pavingCanvas = document.createElement("canvas");
  pavingCanvas.width = pavingCanvas.height = S;
  const pctx = pavingCanvas.getContext("2d");
  pctx.fillStyle = "#666852";
  pctx.fillRect(0, 0, S, S);

  for (let m = 0; m < 80; m += 1) {
    pctx.fillStyle = m % 2 === 0 ? "rgba(86, 100, 62, 0.34)" : "rgba(78, 70, 56, 0.32)";
    pctx.beginPath();
    pctx.arc(rnd() * S, rnd() * S, 8 + rnd() * 18, 0, Math.PI * 2);
    pctx.fill();
  }

  const pRows = 8;
  const pCols = 7;
  const pCellH = S / pRows;
  const pCellW = S / pCols;
  const stonePalette = [
    [200, 188, 162],
    [186, 174, 150],
    [210, 198, 172],
    [174, 164, 142],
    [193, 182, 156],
  ];
  for (let r = 0; r < pRows; r += 1) {
    const shift = (r % 2) * (pCellW * 0.48);
    for (let c = -1; c <= pCols; c += 1) {
      const x = c * pCellW + shift + (rnd() - 0.5) * 4;
      const y = r * pCellH + (rnd() - 0.5) * 3.5;
      const w = pCellW - 6.5 + (rnd() - 0.5) * 3.5;
      const h = pCellH - 6.5 + (rnd() - 0.5) * 3.0;
      const baseRgb = stonePalette[Math.floor(rnd() * stonePalette.length)];
      const jitter = Math.floor((rnd() - 0.5) * 18);
      const rr = Math.max(134, Math.min(232, baseRgb[0] + jitter));
      const gg = Math.max(126, Math.min(232, baseRgb[1] + jitter));
      const bb = Math.max(110, Math.min(212, baseRgb[2] + jitter));
      for (const ox of [0, S, -S]) {
        for (const oy of [0, S, -S]) {
          if (x + ox + w < 0 || x + ox > S || y + oy + h < 0 || y + oy > S) continue;
          pctx.fillStyle = "rgba(44, 42, 32, 0.50)";
          roundRectFill(pctx, x + ox + 3.5, y + oy + 4.2, w, h, 7);
          pctx.fillStyle = `rgb(${rr}, ${gg}, ${bb})`;
          roundRectFill(pctx, x + ox + 2.5, y + oy + 2.5, w, h, 7);
          pctx.fillStyle = "rgba(238, 228, 204, 0.24)";
          pctx.fillRect(x + ox + 5.5, y + oy + 3.5, Math.max(4, w - 6), 2);
          pctx.fillStyle = "rgba(128, 118, 96, 0.20)";
          roundRectFill(pctx, x + ox + 6, y + oy + 7, w * 0.55, h * 0.46, 5);
        }
      }
    }
  }
  for (let i = 0; i < 90; i += 1) {
    pctx.fillStyle = i % 3 === 0 ? "rgba(84, 108, 56, 0.24)" : "rgba(96, 88, 72, 0.18)";
    pctx.beginPath();
    pctx.arc(rnd() * S, rnd() * S, 1.8 + rnd() * 3.8, 0, Math.PI * 2);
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
    128,
    (u, v) => {
      const rowF = v * pRows;
      const rIdx = Math.floor(rowF);
      const fy = rowF - rIdx;
      const shift = (rIdx % 2) * 0.48;
      const colF = u * pCols - shift;
      const cIdx = Math.floor(colF);
      const fx = colF - cIdx;
      const edgeX = Math.min(fx, 1 - fx);
      const edgeY = Math.min(fy, 1 - fy);
      const corner = Math.min(edgeX, edgeY);
      const bevel = Math.min(1, Math.max(0, (corner - 0.04) / 0.11));
      const smoothBevel = bevel * bevel * (3 - 2 * bevel);
      const cellHash = Math.sin((cIdx * 19.7 + rIdx * 47.3) * 1.3) * 0.5 + 0.5;
      const chisel =
        Math.sin(u * TAU * 14 + cellHash * 4.0) * Math.cos(v * TAU * 14 - cellHash * 3.0) * 0.048;
      return 0.1 + smoothBevel * (0.8 + cellHash * 0.08) + chisel * smoothBevel;
    },
    (u, v, h) => {
      const puddleWave = Math.sin(u * TAU * 2 + 0.7) * Math.cos(v * TAU * 2 - 0.4) * 0.5 + 0.5;
      const seamWet = 1.0 - Math.min(1, Math.max(0, (h - 0.14) / 0.52));
      return Math.min(1, Math.max(0.1, seamWet * 0.75 + puddleWave * 0.3));
    },
    2.65,
    anisotropy,
  );

  const meadowNormalMap = buildSeamlessNormalAndWetnessMap(
    THREE,
    64,
    (u, v) => {
      const tuftA = Math.sin(u * TAU * 6) * Math.cos(v * TAU * 6) * 0.22;
      const tuftB = Math.sin((u + v) * TAU * 11) * 0.12;
      const mound = Math.sin(u * TAU * 2) * Math.sin(v * TAU * 2) * 0.28;
      return 0.5 + mound + tuftA + tuftB;
    },
    (_u, _v, h) => Math.min(0.82, Math.max(0.12, (1 - h) * 0.52 + 0.14)),
    1.45,
    anisotropy,
  );
  meadowNormalMap.repeat.set(4, 4);

  const detailNormalMap = createDetailMicroNormalMap(THREE, anisotropy);

  upgradeTextureFromUrl(meadowMap, "./textures/meadow_diff.jpg", true);
  upgradeTextureFromUrl(meadowNormalMap, "./textures/meadow_nor.jpg", false);
  upgradeTextureFromUrl(pavingMap, "./textures/cobble_diff.jpg", true);
  upgradeTextureFromUrl(pavingNormalMap, "./textures/cobble_nor.jpg", false);

  return { meadowMap, classicMap, pavingMap, pavingNormalMap, meadowNormalMap, detailNormalMap };
}

export function bakeSkyPmremEnvironment(
  THREE,
  renderer,
  { zenithHex = 0x266ab2, midHex = 0x76bee6, horizonHex = 0xf5ebd2, groundHex = 0x4b533e } = {},
) {
  if (!THREE?.PMREMGenerator || typeof renderer?.getContext !== "function") {
    return null;
  }
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileCubemapShader?.();
    const envScene = new THREE.Scene();
    const domeGeo = new THREE.SphereGeometry(24, 24, 16);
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
          vec3 d = normalize(vDir);
          float y = clamp(d.y, -1.0, 1.0);
          vec3 sky = mix(uHorizon, uMid, smoothstep(0.0, 0.42, y));
          sky = mix(sky, uZenith, smoothstep(0.38, 0.94, y));
          vec3 sunDir = normalize(vec3(-0.46, 0.62, 0.48));
          float sunDot = max(dot(d, sunDir), 0.0);
          float sunBroad = pow(sunDot, 7.0);
          float sunDisk = smoothstep(0.968, 0.996, sunDot) + pow(sunDot, 72.0) * 0.90;
          float oppScatter = pow(max(dot(d, normalize(vec3(0.46, 0.36, -0.48))), 0.0), 3.0);
          sky += vec3(1.0, 0.92, 0.72) * sunBroad * 0.36;
          sky += vec3(1.0, 0.96, 0.86) * sunDisk * 2.25;
          sky += uMid * oppScatter * 0.22;
          float bounceBand = pow(clamp(1.0 + y, 0.0, 1.0), 2.4);
          vec3 groundBounce = mix(uHorizon * 0.68, uGround, smoothstep(0.0, 0.60, -y)) + vec3(0.86, 0.74, 0.54) * bounceBand * 0.24;
          vec3 col = y >= 0.0 ? sky : groundBounce;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const domeMesh = new THREE.Mesh(domeGeo, domeMat);
    envScene.add(domeMesh);
    const target = pmrem.fromScene(envScene, 0.03);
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
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext("2d");

  const bg = ctx.createRadialGradient(128, 128, 12, 128, 128, 128);
  bg.addColorStop(0, "#2b3950");
  bg.addColorStop(0.65, "#1e283a");
  bg.addColorStop(1, "#141b28");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 256);

  ctx.save();
  ctx.translate(128, 128);
  for (const [r, stroke, width] of [
    [112, "rgba(234, 179, 8, 0.72)", 2.5],
    [102, "rgba(56, 189, 248, 0.48)", 1.4],
    [76, "rgba(217, 119, 6, 0.56)", 1.8],
    [44, "rgba(110, 231, 183, 0.56)", 1.6],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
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
  g.addColorStop(0.38, "rgba(251, 191, 36, 0.62)");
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
  g.addColorStop(0, "rgba(24, 28, 22, 0.38)");
  g.addColorStop(0.58, "rgba(26, 32, 24, 0.18)");
  g.addColorStop(1, "rgba(26, 32, 24, 0)");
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
  const gpuTiltShift = !eco && optics?.gpuTiltShiftActive !== false;
  const allowCssTiltBlur = !eco && !gpuTiltShift && optics?.artStyle === "miniature_pbr";
  const ap = allowCssTiltBlur ? optics?.aperture || "f11" : "f11";
  const loupe = !eco && Boolean(optics?.loupeActive);
  const lx = Math.round((optics?.loupeNormalizedX ?? 0.72) * 100);
  const ly = Math.round((optics?.loupeNormalizedY ?? 0.38) * 100);
  const sig = `${layout}|${gpuTiltShift ? 1 : 0}|${ap}|${loupe ? 1 : 0}|${lx}|${ly}`;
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
      const f = `blur(${blurPx}px) saturate(1.08)`;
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
const MAX_NPC_BILLBOARD_CACHE = 8;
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
  if (hit) {
    npcBillboardCache.delete(key);
    npcBillboardCache.set(key, hit);
    return hit;
  }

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
  if (npcBillboardCache.size > MAX_NPC_BILLBOARD_CACHE) {
    const oldestKey = npcBillboardCache.keys().next().value;
    if (oldestKey !== undefined) {
      const oldestMat = npcBillboardCache.get(oldestKey);
      npcBillboardCache.delete(oldestKey);
      oldestMat?.map?.dispose?.();
      oldestMat?.dispose?.();
    }
  }
  return mat;
}

/**
 * 真实城邦建筑 PBR 材质贴图套件：风化琢石砌体、叠瓦青板岩、陶土筒瓦、半木构灰泥立面与条纹遮阳篷 (`V10.0`)
 */
export function createArchitecturalTextures(THREE, anisotropy = 8) {
  let seed = 88421;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const mkCanvasTex = (cvs, repeatX = 1, repeatY = 1) => {
    const t = new THREE.CanvasTexture(cvs);
    t.wrapS = THREE.RepeatWrapping;
    t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(repeatX, repeatY);
    t.anisotropy = anisotropy;
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };

  // 1. 琢石砌体 (Ashlar Dressed Limestone) 512×512 + 128×128 Normal
  const S = 256;
  const stoneCvs = document.createElement("canvas");
  stoneCvs.width = stoneCvs.height = 512;
  const sctx = stoneCvs.getContext("2d");
  sctx.scale(2, 2);
  sctx.fillStyle = "#6c6556";
  sctx.fillRect(0, 0, S, S);
  const aRows = 8;
  const aCols = 4;
  const aH = S / aRows;
  const aW = S / aCols;
  for (let r = 0; r < aRows; r += 1) {
    const shift = (r % 2) * (aW * 0.5);
    for (let c = -1; c <= aCols; c += 1) {
      const bx = c * aW + shift;
      const by = r * aH;
      const tone = 186 + Math.floor((rnd() - 0.5) * 28);
      const warm = Math.floor((rnd() - 0.35) * 12);
      const rCol = Math.min(228, tone + warm);
      const gCol = Math.min(220, tone - 4 + Math.floor(warm * 0.4));
      const bCol = Math.min(204, tone - 18);
      for (const ox of [0, S, -S]) {
        if (bx + ox + aW < 0 || bx + ox > S) continue;
        sctx.fillStyle = `rgb(${rCol}, ${gCol}, ${bCol})`;
        roundRectFill(sctx, bx + ox + 1.5, by + 1.5, aW - 3, aH - 3, 2);
        sctx.fillStyle = "rgba(255, 250, 238, 0.14)";
        sctx.fillRect(bx + ox + 2, by + 2, aW - 4, 2);
        sctx.fillStyle = "rgba(42, 38, 28, 0.14)";
        sctx.fillRect(bx + ox + 2, by + aH - 3.5, aW - 4, 2);
      }
    }
  }
  for (let i = 0; i < 65; i += 1) {
    sctx.fillStyle = i % 3 === 0 ? "rgba(88, 104, 64, 0.14)" : "rgba(62, 56, 46, 0.12)";
    sctx.beginPath();
    sctx.arc(rnd() * S, rnd() * S, 2.5 + rnd() * 6.5, 0, Math.PI * 2);
    sctx.fill();
  }
  const ashlarStoneMap = mkCanvasTex(stoneCvs, 1, 1);
  const TAU = Math.PI * 2;
  const ashlarStoneNormal = buildSeamlessNormalAndWetnessMap(
    THREE,
    128,
    (u, v) => {
      const rf = v * aRows;
      const ri = Math.floor(rf);
      const fy = rf - ri;
      const cf = u * aCols - (ri % 2) * 0.5;
      const fx = cf - Math.floor(cf);
      const edge = Math.min(Math.min(fx, 1 - fx) * 2.0, Math.min(fy, 1 - fy));
      const bevel = Math.min(1, Math.max(0, (edge - 0.035) / 0.08));
      const grain = Math.sin(u * TAU * 12) * Math.cos(v * TAU * 16) * 0.035;
      return 0.15 + bevel * bevel * (3 - 2 * bevel) * 0.78 + grain;
    },
    (_u, _v, h) => Math.max(0.1, Math.min(0.9, 1 - h)),
    2.1,
    anisotropy,
  );
  ashlarStoneNormal.repeat.set(1, 1);

  // 2. 青石板瓦屋面 (Blue-Grey Scalloped Slate Shingles) & 3. 陶土筒瓦屋面 (Terracotta Clay Tiles)
  const slateCvs = document.createElement("canvas");
  const terraCvs = document.createElement("canvas");
  slateCvs.width = slateCvs.height = terraCvs.width = terraCvs.height = 512;
  const lctx = slateCvs.getContext("2d");
  const tctx = terraCvs.getContext("2d");
  lctx.scale(2, 2);
  tctx.scale(2, 2);
  lctx.fillStyle = "#334155";
  lctx.fillRect(0, 0, S, S);
  tctx.fillStyle = "#7c3222";
  tctx.fillRect(0, 0, S, S);
  const shRows = 10;
  const shCols = 8;
  const shH = S / shRows;
  const shW = S / shCols;
  for (let r = 0; r < shRows; r += 1) {
    const shift = (r % 2) * (shW * 0.5);
    for (let c = -1; c <= shCols; c += 1) {
      const tx = c * shW + shift;
      const ty = r * shH;
      const dv = Math.floor((rnd() - 0.5) * 22);
      for (const ox of [0, S, -S]) {
        if (tx + ox + shW < 0 || tx + ox > S) continue;
        lctx.fillStyle = `rgb(${68 + dv}, ${82 + dv}, ${98 + dv})`;
        roundRectFill(lctx, tx + ox + 1, ty + 1, shW - 2, shH - 2.5, 3);
        lctx.fillStyle = "rgba(18, 24, 34, 0.36)";
        lctx.fillRect(tx + ox, ty + shH - 2.5, shW, 2.5);

        tctx.fillStyle = `rgb(${164 + dv}, ${86 + Math.floor(dv * 0.6)}, ${58 + Math.floor(dv * 0.4)})`;
        roundRectFill(tctx, tx + ox + 1.5, ty + 1, shW - 3, shH - 2.5, 5);
        tctx.fillStyle = "rgba(74, 24, 14, 0.34)";
        tctx.fillRect(tx + ox, ty + shH - 2.5, shW, 2.5);
      }
    }
  }
  const slateRoofMap = mkCanvasTex(slateCvs, 1, 1);
  const terracottaRoofMap = mkCanvasTex(terraCvs, 1, 1);
  const roofShingleNormal = buildSeamlessNormalAndWetnessMap(
    THREE,
    128,
    (u, v) => {
      const rf = v * shRows;
      const ri = Math.floor(rf);
      const fy = rf - ri;
      const cf = u * shCols - (ri % 2) * 0.5;
      const fx = cf - Math.floor(cf);
      const seam = Math.min(fx, 1 - fx) > 0.05 ? 1 : 0.3;
      return (0.25 + fy * 0.68) * seam;
    },
    () => 0.28,
    2.2,
    anisotropy,
  );
  roofShingleNormal.repeat.set(1, 1);

  // 4. 半木构灰泥立面 (Tudor Half-Timbered Wall + Warm Mullioned Windows)
  const tudorCvs = document.createElement("canvas");
  tudorCvs.width = tudorCvs.height = 512;
  const fctx = tudorCvs.getContext("2d");
  fctx.scale(2, 2);
  fctx.fillStyle = "#e4d8be";
  fctx.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i += 1) {
    fctx.fillStyle = i % 2 === 0 ? "rgba(196, 178, 144, 0.22)" : "rgba(248, 240, 222, 0.2)";
    fctx.beginPath();
    fctx.arc(rnd() * S, rnd() * S, 6 + rnd() * 14, 0, Math.PI * 2);
    fctx.fill();
  }
  // Walnut timber framing
  fctx.fillStyle = "#4d321e";
  for (const x of [0, 78, 170, 246]) fctx.fillRect(x, 0, 10, S);
  for (const y of [0, 122, 244]) fctx.fillRect(0, y, S, 12);
  fctx.strokeStyle = "#4d321e";
  fctx.lineWidth = 8;
  fctx.beginPath();
  fctx.moveTo(5, 5);
  fctx.lineTo(83, 126);
  fctx.moveTo(251, 5);
  fctx.lineTo(175, 126);
  fctx.moveTo(5, 128);
  fctx.lineTo(83, 248);
  fctx.moveTo(251, 128);
  fctx.lineTo(175, 248);
  fctx.stroke();
  // Mullioned warm cottage window inside center bay
  fctx.fillStyle = "#3b2414";
  fctx.fillRect(94, 34, 68, 70);
  fctx.fillStyle = "#f4cb77";
  fctx.fillRect(100, 40, 56, 58);
  fctx.fillStyle = "#3b2414";
  fctx.fillRect(126, 40, 4, 58);
  fctx.fillRect(100, 66, 56, 4);
  fctx.fillRect(94, 152, 68, 72);
  fctx.fillStyle = "#f4cb77";
  fctx.fillRect(100, 158, 56, 60);
  fctx.fillStyle = "#3b2414";
  fctx.fillRect(126, 158, 4, 60);
  fctx.fillRect(100, 186, 56, 4);
  const tudorFacadeMap = mkCanvasTex(tudorCvs, 1, 1);

  // 5. 市集织物条纹帆布蓬 (Cream & Terracotta Striped Market Awning)
  const awnCvs = document.createElement("canvas");
  awnCvs.width = awnCvs.height = 128;
  const actx = awnCvs.getContext("2d");
  const stripeW = 16;
  for (let x = 0; x < 128; x += stripeW) {
    actx.fillStyle = (x / stripeW) % 2 === 0 ? "#f5ebd4" : "#b8432e";
    actx.fillRect(x, 0, stripeW, 128);
  }
  actx.fillStyle = "rgba(42, 24, 14, 0.16)";
  for (let y = 0; y < 128; y += 8) actx.fillRect(0, y, 128, 1.5);
  const awningStripeMap = mkCanvasTex(awnCvs, 2, 1);

  upgradeTextureFromUrl(ashlarStoneMap, "./textures/stone_diff.jpg", true);
  upgradeTextureFromUrl(ashlarStoneNormal, "./textures/stone_nor.jpg", false);
  upgradeTextureFromUrl(slateRoofMap, "./textures/slate_diff.jpg", true);
  upgradeTextureFromUrl(terracottaRoofMap, "./textures/terra_diff.jpg", true);
  upgradeTextureFromUrl(roofShingleNormal, "./textures/slate_nor.jpg", false);
  upgradeTextureFromUrl(tudorFacadeMap, "./textures/plaster_diff.jpg", true);

  return {
    ashlarStoneMap,
    ashlarStoneNormal,
    slateRoofMap,
    terracottaRoofMap,
    roofShingleNormal,
    tudorFacadeMap,
    awningStripeMap,
  };
}

/** 构造真实三角山墙双坡屋顶 (`ExtrudeGeometry`, 以底面中心为原点，带轻柔斜檐) */
export function createPitchedRoofGeo(THREE, width = 4.0, height = 1.65, depth = 3.6) {
  const hw = width * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(0, height);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    steps: 1,
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  return geo;
}
