/**
 * 言灵大陆 · WebGL2 微缩拟物 PBR 贴图与移轴光学滤镜库 (`web-shell/scene3d-materials.js`)
 *
 * 生成：
 * 1. 胡桃木微缩沙盘底座木纹贴图 (`createWalnutWoodTexture`)
 * 2. 雾桥青苔鹅卵石路面反照率 + 凹凸高度贴图 (`createCobblestoneTextures`)
 * 3. 演武台玄武岩烫金/秘银言灵法阵贴图 (`createArenaRuneTexture`)
 * 4. 暖色纸灯笼 / 火把柔光精灵贴图 (`createSoftGlowTexture`)
 * 5. 基于硬件合成器的移轴浅景深 (`f/1.8 · f/4.0 · f/11`) 与 IOR=1.54 水晶放大镜更新器
 */

export function createWalnutWoodTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 512, 512);
  grad.addColorStop(0, "#2b190f");
  grad.addColorStop(0.5, "#3a2214");
  grad.addColorStop(1, "#22130b");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);

  for (let i = 0; i < 180; i += 1) {
    const y = (i / 180) * 512;
    ctx.strokeStyle = i % 3 === 0 ? "rgba(18, 9, 4, 0.34)" : "rgba(92, 56, 32, 0.18)";
    ctx.lineWidth = 1 + (i % 4) * 0.7;
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const wave = Math.sin(x * 0.02 + i * 0.35) * 5;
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
  const albedo = document.createElement("canvas");
  const bump = document.createElement("canvas");
  albedo.width = bump.width = 512;
  albedo.height = bump.height = 512;
  const actx = albedo.getContext("2d");
  const bctx = bump.getContext("2d");

  // 青苔泥缝底色
  actx.fillStyle = "#2b3329";
  actx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = "#181818";
  bctx.fillRect(0, 0, 512, 512);

  let seed = 4217;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const rows = 12;
  const cols = 10;
  const cellH = 512 / rows;
  const cellW = 512 / cols;

  for (let r = 0; r < rows; r += 1) {
    const rowShift = (r % 2) * (cellW * 0.5);
    for (let c = -1; c <= cols; c += 1) {
      const cx = c * cellW + rowShift + (rnd() - 0.5) * 4;
      const cy = r * cellH + (rnd() - 0.5) * 3;
      const w = cellW * (0.82 + rnd() * 0.1);
      const h = cellH * (0.78 + rnd() * 0.12);
      const shade = Math.floor(82 + rnd() * 42);
      const warm = Math.floor((rnd() - 0.45) * 14);
      const moss = rnd() > 0.78;

      actx.fillStyle = moss
        ? `rgb(${shade - 10}, ${shade + 8}, ${shade - 12})`
        : `rgb(${shade + warm}, ${shade + Math.floor(warm * 0.5)}, ${shade - 4})`;
      bctx.fillStyle = `rgb(${185 + Math.floor(rnd() * 55)}, ${185 + Math.floor(rnd() * 55)}, ${185 + Math.floor(rnd() * 55)})`;

      for (const ox of [0, 512, -512]) {
        if (cx + ox + w < 0 || cx + ox > 512) continue;
        roundRectFill(actx, cx + ox + 2, cy + 2, w, h, 7);
        roundRectFill(bctx, cx + ox + 3, cy + 3, w - 2, h - 2, 7);
      }
    }
  }

  const map = new THREE.CanvasTexture(albedo);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(9, 9);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(9, 9);

  return { map, bumpMap };
}

export function createArenaRuneTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext("2d");

  const bg = ctx.createRadialGradient(256, 256, 24, 256, 256, 256);
  bg.addColorStop(0, "#1c2230");
  bg.addColorStop(0.65, "#121620");
  bg.addColorStop(1, "#0a0d14");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  ctx.save();
  ctx.translate(256, 256);
  for (const [r, stroke, width] of [
    [224, "rgba(180, 138, 62, 0.72)", 5],
    [206, "rgba(56, 189, 248, 0.45)", 2],
    [152, "rgba(245, 158, 11, 0.55)", 3],
    [88, "rgba(96, 165, 250, 0.5)", 2.5],
  ]) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // 16 道星盘言灵刻度线
  for (let i = 0; i < 16; i += 1) {
    const a = (i * Math.PI) / 8;
    ctx.strokeStyle = i % 4 === 0 ? "rgba(251, 191, 36, 0.75)" : "rgba(148, 163, 184, 0.28)";
    ctx.lineWidth = i % 4 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 88, Math.sin(a) * 88);
    ctx.lineTo(Math.cos(a) * 222, Math.sin(a) * 222);
    ctx.stroke();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createSoftGlowTexture(THREE) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
  g.addColorStop(0, "rgba(255, 250, 225, 1)");
  g.addColorStop(0.35, "rgba(251, 191, 36, 0.68)");
  g.addColorStop(1, "rgba(251, 191, 36, 0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createStudioEnvironmentTexture(THREE, renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x1e293b);

  const skyDome = new THREE.Mesh(
    new THREE.SphereGeometry(20, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0x3b5278, side: THREE.BackSide }),
  );
  envScene.add(skyDome);

  const warmKey = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 10),
    new THREE.MeshBasicMaterial({ color: 0xffedd5, side: THREE.DoubleSide }),
  );
  warmKey.position.set(-8, 11, 8);
  warmKey.lookAt(0, 0, 0);
  envScene.add(warmKey);

  const coolRim = new THREE.Mesh(
    new THREE.PlaneGeometry(12, 8),
    new THREE.MeshBasicMaterial({ color: 0x7dd3fc, side: THREE.DoubleSide }),
  );
  coolRim.position.set(9, 7, -9);
  coolRim.lookAt(0, 0, 0);
  envScene.add(coolRim);

  const target = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return target.texture;
}

export function updateOpticsDomOverlay(els, optics, layout) {
  if (!els?.root) return;
  if (layout === "hidden") {
    els.root.style.display = "none";
    return;
  }
  els.root.style.display = "block";
  const ap = optics?.aperture || "f1.8";
  const blurPx = ap === "f1.8" ? 9.5 : ap === "f4.0" ? 4.8 : 0;
  const bandPct = ap === "f1.8" ? 24 : ap === "f4.0" ? 16 : 0;

  if (els.topBlur && els.bottomBlur) {
    if (blurPx <= 0) {
      els.topBlur.style.opacity = "0";
      els.bottomBlur.style.opacity = "0";
    } else {
      els.topBlur.style.opacity = "1";
      els.bottomBlur.style.opacity = "1";
      els.topBlur.style.height = `${bandPct}%`;
      els.bottomBlur.style.height = `${bandPct}%`;
      const f = `blur(${blurPx}px) saturate(1.14)`;
      els.topBlur.style.backdropFilter = f;
      els.topBlur.style.webkitBackdropFilter = f;
      els.bottomBlur.style.backdropFilter = f;
      els.bottomBlur.style.webkitBackdropFilter = f;
    }
  }

  if (els.loupe) {
    if (optics?.loupeActive) {
      els.loupe.style.opacity = "1";
      const lx = Math.round((optics.loupeNormalizedX ?? 0.72) * 100);
      const ly = Math.round((optics.loupeNormalizedY ?? 0.38) * 100);
      els.loupe.style.left = `${lx}%`;
      els.loupe.style.top = `${ly}%`;
    } else {
      els.loupe.style.opacity = "0";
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
