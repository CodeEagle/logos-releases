/**
 * 言灵大陆 · 昼夜天象平滑插值器、屋舍暖黄窗光、瑞雪飘雪、山谷白鸟、GPU 斜雨幕与草甸流萤 (`web-shell/scene3d-weather.js`)
 *
 * 核心能力：
 * 1. `DiurnalAtmosphereBlender`：帧率无关指数阻尼 (`1 - exp(-dt * 2.5)`) 平滑插值天空三段色、云层、远景雾、
 *    太阳/半球光、赛璐珞冷暖色阶、傍晚暖黄窗光 (`uWindowGlow`)、运河同心雨环 (`uRainIntensity`)、
 *    瑞雪覆檐积雪 (`uSnowAmount`) 与草甸流萤 (`uFireflyGlow`)；
 * 2. `SharedWarmWindowKit`：单张 `64×64` 手绘木棂暖琥珀窗格贴图 + 全局共享着色器；
 * 3. `SharedFireflyKit`：每 `16m×16m` 流式区块独立挂载 `28` 只 GPU 轨迹漂浮萤火虫，白昼 0 Draw Call；
 * 4. `createGpuRainCurtain` / `createGpuSnowfall` / `createSoaringBirds`：全 GPU 顶点驱动雨丝、飘雪与盘旋白鸟。
 */

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smoothRange(x, e0, e1) {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}

export function computeDiurnalTargets(hour = 16, weather = "clear") {
  const h = ((hour % 24) + 24) % 24;
  let windowGlow = 0;
  if (h >= 19 || h < 5) windowGlow = 1;
  else if (h >= 16) windowGlow = smoothRange(h, 16, 19);
  else if (h < 7.5) windowGlow = 1 - smoothRange(h, 4.8, 7.2);
  if (weather === "rain" || weather === "thunder" || weather === "snow") {
    windowGlow = Math.max(windowGlow, weather === "snow" ? 0.56 : 0.34);
  }

  const rainIntensity = weather === "thunder" ? 1.0 : weather === "rain" ? 0.78 : 0.0;
  const snowAmount = weather === "snow" ? 1.0 : 0.0;

  let nightFactor = 0;
  if (h >= 19.5 || h < 4.5) nightFactor = 1;
  else if (h >= 17.2) nightFactor = smoothRange(h, 17.2, 19.8);
  else if (h < 6.5) nightFactor = 1 - smoothRange(h, 4.3, 6.4);

  const weatherFireflyScale =
    weather === "thunder" || weather === "sandstorm" || weather === "snow"
      ? 0
      : weather === "rain"
        ? 0.18
        : weather === "fog"
          ? 0.86
          : 1.0;

  return {
    windowGlow,
    rainIntensity,
    snowAmount,
    fireflyGlow: nightFactor * weatherFireflyScale,
    isNight: h >= 19.5 || h < 5,
    isDusk: (h >= 5 && h < 8) || (h >= 16.5 && h < 19.5),
  };
}

function resolveAtmospherePreset(artStyle, hour, weather) {
  const eco = computeDiurnalTargets(hour, weather);
  const isStorm = weather === "rain" || weather === "thunder";
  const isSnow = weather === "snow";
  const isFog = weather === "fog";

  if (artStyle === "miniature_pbr") {
    const n = eco.isNight;
    return {
      ...eco,
      skyZenith: n ? 0x090d18 : 0x162236,
      skyMid: n ? 0x111a2e : 0x243650,
      skyHorizon: n ? 0x1b2842 : 0x384d6b,
      cloudTop: 0x94a3b8,
      cloudShade: 0x334155,
      mistHex: n ? 0x0d1526 : 0x1c2d44,
      fogDensity: isFog ? 0.021 : isStorm || isSnow ? 0.015 : 0.01,
      sunHex: n ? 0x7dd3fc : 0xfff1d6,
      sunIntensity: n ? 0.82 : isStorm ? 1.55 : 2.38,
      hemiSky: n ? 0x60a5fa : 0xe2e8f0,
      hemiGround: n ? 0x1e293b : 0x3b2f26,
      hemiIntensity: n ? 0.45 : 0.82,
      toonSun: n ? 0x93c5fd : 0xffeed4,
      toonShadow: n ? 0x24344d : 0x4b3b32,
      toonRim: 0xfde68a,
      stylizedMix: 0.24,
      saturation: 1.06,
      waterDeep: n ? 0x0b3b52 : 0x0f5c6e,
      waterShallow: n ? 0x1d6b87 : 0x38bdf8,
      grassTip: isSnow ? 0xe2e8f0 : n ? 0x38bdf8 : 0x84cc16,
      grassBase: isSnow ? 0x94a3b8 : n ? 0x0f3d3e : 0x166534,
    };
  }

  if (eco.isNight) {
    return {
      ...eco,
      skyZenith: 0x09132c,
      skyMid: 0x152952,
      skyHorizon: isSnow ? 0x334e68 : isStorm ? 0x1e3354 : 0x284376,
      cloudTop: isSnow ? 0xcbd5e1 : 0x64748b,
      cloudShade: 0x1e293b,
      mistHex: isSnow ? 0x243b53 : isStorm ? 0x152542 : 0x172b56,
      fogDensity: isFog ? 0.014 : isSnow ? 0.0085 : isStorm ? 0.0085 : 0.0032,
      sunHex: 0x93c5fd,
      sunIntensity: isStorm ? 0.68 : 0.98,
      hemiSky: 0x60a5fa,
      hemiGround: isSnow ? 0x334155 : 0x17253b,
      hemiIntensity: 0.68,
      toonSun: 0xcbd5e1,
      toonShadow: 0x1e2c4a,
      toonRim: 0x93c5fd,
      stylizedMix: 0.56,
      saturation: 1.02,
      waterDeep: 0x082a3b,
      waterShallow: 0x18566e,
      grassTip: isSnow ? 0xe2e8f0 : 0x4d8b6f,
      grassBase: isSnow ? 0x64748b : 0x14332b,
    };
  }

  if (isSnow) {
    return {
      ...eco,
      skyZenith: 0x5c7ea3,
      skyMid: 0xa3c1dc,
      skyHorizon: 0xf1f5f9,
      cloudTop: 0xffffff,
      cloudShade: 0xcbd5e1,
      mistHex: 0xe2e8f0,
      fogDensity: 0.0115,
      sunHex: 0xfff8eb,
      sunIntensity: 2.05,
      hemiSky: 0xdbeafe,
      hemiGround: 0x64748b,
      hemiIntensity: 0.78,
      toonSun: 0xf8fafc,
      toonShadow: 0x5b6b82,
      toonRim: 0xe0f2fe,
      stylizedMix: 0.52,
      saturation: 0.98,
      waterDeep: 0x134e63,
      waterShallow: 0x5da9c4,
      grassTip: 0xf1f5f9,
      grassBase: 0x64748b,
    };
  }

  if (artStyle === "twilight_anime" || eco.isDusk) {
    return {
      ...eco,
      skyZenith: isStorm ? 0x27264f : 0x3a3464,
      skyMid: isStorm ? 0x5c4774 : 0x6c5a8a,
      skyHorizon: isStorm ? 0x8c7088 : 0x9c7d9a,
      cloudTop: 0xd8b8cc,
      cloudShade: 0x5a4c78,
      mistHex: isStorm ? 0x585674 : 0x54597e,
      fogDensity: isFog ? 0.0135 : isStorm ? 0.0078 : 0.0022,
      sunHex: 0xe6a06e,
      sunIntensity: isStorm ? 1.05 : 1.18,
      hemiSky: 0x7c86b8,
      hemiGround: 0x2b2932,
      hemiIntensity: 0.58,
      toonSun: 0xe2b292,
      toonShadow: 0x383e5e,
      toonRim: 0xfde68a,
      stylizedMix: 0.52,
      saturation: 1.04,
      waterDeep: 0x0e384c,
      waterShallow: isStorm ? 0x3a6e8c : 0x2c6878,
      grassTip: 0x8ea058,
      grassBase: 0x243f28,
    };
  }

  if (isStorm) {
    return {
      ...eco,
      skyZenith: weather === "thunder" ? 0x243b53 : 0x334e68,
      skyMid: weather === "thunder" ? 0x486581 : 0x627d98,
      skyHorizon: 0x9fb3c8,
      cloudTop: 0xcbd5e1,
      cloudShade: 0x475569,
      mistHex: 0x94a3b8,
      fogDensity: weather === "thunder" ? 0.014 : 0.011,
      sunHex: 0xe2e8f0,
      sunIntensity: weather === "thunder" ? 1.35 : 1.72,
      hemiSky: 0x93c5fd,
      hemiGround: 0x334155,
      hemiIntensity: 0.72,
      toonSun: 0xe2e8f0,
      toonShadow: 0x415166,
      toonRim: 0xcbd5e1,
      stylizedMix: 0.54,
      saturation: 1.0,
      waterDeep: 0x10404d,
      waterShallow: 0x367d94,
      grassTip: 0x6ca870,
      grassBase: 0x1e4628,
    };
  }

  return {
    ...eco,
    skyZenith: isFog ? 0x5b86a8 : 0x2470c6,
    skyMid: isFog ? 0x9ec1d9 : 0x5aaae6,
    skyHorizon: isFog ? 0xe2edf5 : 0xaedaf2,
    cloudTop: isFog ? 0xf8fafc : 0xfcfdff,
    cloudShade: isFog ? 0xcbd5e1 : 0xb2cee8,
    mistHex: isFog ? 0xcbd5e1 : 0x9ec6d6,
    fogDensity: isFog ? 0.0145 : 0.0016,
    sunHex: 0xfff5dc,
    sunIntensity: 2.68,
    hemiSky: 0xc4e2fa,
    hemiGround: 0x544e3c,
    hemiIntensity: 0.74,
    toonSun: 0xfff6e0,
    toonShadow: 0x52688c,
    toonRim: 0xfef3c7,
    stylizedMix: 0.50,
    saturation: 1.04,
    waterDeep: 0x054e46,
    waterShallow: 0x18887a,
    grassTip: 0x86b248,
    grassBase: 0x2a5628,
  };
}

/** 连续指数阻尼昼夜与天象混合器（消除切换时辰/天气时的色彩阶跃） */
export class DiurnalAtmosphereBlender {
  constructor(THREE) {
    this.THREE = THREE;
    this.initialized = false;
    this.target = resolveAtmospherePreset("watercolor", 16, "clear");
    this.tmpCol = new THREE.Color();

    this.windowGlow = 0;
    this.rainIntensity = 0;
    this.snowAmount = 0;
    this.fireflyGlow = 0;
  }

  setTarget(artStyle = "watercolor", hour = 16, weather = "clear") {
    this.target = resolveAtmospherePreset(artStyle, hour, weather);
  }

  step(dt, refs) {
    const k = this.initialized ? 1 - Math.exp(-Math.min(0.1, dt) * 2.5) : 1.0;
    this.initialized = true;
    const t = this.target;
    const c = this.tmpCol;

    this.windowGlow += (t.windowGlow - this.windowGlow) * k;
    this.rainIntensity += (t.rainIntensity - this.rainIntensity) * k;
    this.snowAmount += (t.snowAmount - this.snowAmount) * k;
    this.fireflyGlow += (t.fireflyGlow - this.fireflyGlow) * k;

    if (refs.skyAndClouds) {
      refs.skyAndClouds.skyUniforms.uZenith.value.lerp(c.setHex(t.skyZenith), k);
      refs.skyAndClouds.skyUniforms.uMid.value.lerp(c.setHex(t.skyMid), k);
      refs.skyAndClouds.skyUniforms.uHorizon.value.lerp(c.setHex(t.skyHorizon), k);
      refs.skyAndClouds.puffUniforms.uCloudTop.value.lerp(c.setHex(t.cloudTop), k);
      refs.skyAndClouds.puffUniforms.uCloudShade.value.lerp(c.setHex(t.cloudShade), k);
    }

    if (refs.sceneFog) {
      refs.sceneFog.color.lerp(c.setHex(t.mistHex), k);
      refs.sceneFog.density += (t.fogDensity - refs.sceneFog.density) * k;
    }

    if (refs.sunLight) {
      refs.sunLight.color.lerp(c.setHex(t.sunHex), k);
      refs.sunLight.intensity += (t.sunIntensity - refs.sunLight.intensity) * k;
    }

    if (refs.hemiLight) {
      refs.hemiLight.color.lerp(c.setHex(t.hemiSky), k);
      refs.hemiLight.groundColor.lerp(c.setHex(t.hemiGround), k);
      refs.hemiLight.intensity += (t.hemiIntensity - refs.hemiLight.intensity) * k;
    }

    if (refs.matPool) {
      const u = refs.matPool.uniforms;
      u.uMistColor.value.lerp(c.setHex(t.mistHex), k);
      u.uSunTint.value.lerp(c.setHex(t.toonSun), k);
      u.uShadowTint.value.lerp(c.setHex(t.toonShadow), k);
      u.uRimTint.value.lerp(c.setHex(t.toonRim), k);
      u.uStylizedMix.value += (t.stylizedMix - u.uStylizedMix.value) * k;
      u.uSaturation.value += (t.saturation - u.uSaturation.value) * k;
      u.uWindowGlow.value = this.windowGlow;
      u.uSnowAmount.value = this.snowAmount;
    }

    if (refs.chunkStreamer) {
      const cs = refs.chunkStreamer;
      cs.waterProto.uniforms.uDeepColor.value.lerp(c.setHex(t.waterDeep), k);
      cs.waterProto.uniforms.uShallowColor.value.lerp(c.setHex(t.waterShallow), k);
      cs.waterProto.uniforms.uRainIntensity.value = this.rainIntensity;
      cs.grassUniforms.uTipColor.value.lerp(c.setHex(t.grassTip), k);
      cs.grassUniforms.uBaseColor.value.lerp(c.setHex(t.grassBase), k);
    }

    if (refs.bridgeWarmLight) {
      const targetBridge = 1.3 + this.windowGlow * 5.2;
      refs.bridgeWarmLight.intensity += (targetBridge - refs.bridgeWarmLight.intensity) * k;
    }
    if (refs.lanternSpriteMat) {
      refs.lanternSpriteMat.opacity = 0.28 + this.windowGlow * 0.66;
    }
  }
}

/** 傍晚屋舍手绘十字木棂暖黄窗格与屋檐暖金光晕套件（全场景共享单一材质与纹理） */
export class SharedWarmWindowKit {
  constructor(THREE, glowTex) {
    this.THREE = THREE;
    this.glowTex = glowTex;
    this.paneGeo = new THREE.PlaneGeometry(0.62, 0.76);
    this.uniforms = {
      uTime: { value: 0 },
      uWindowGlow: { value: 0 },
      uPaneMap: { value: this._buildMullionTexture(THREE) },
    };
    this.paneMat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
      side: THREE.DoubleSide,
      blending: THREE.NormalBlending,
      vertexShader: `
        varying vec2 vUv;
        varying float vPhase;
        void main() {
          vUv = uv;
          vec4 localPos = vec4(position, 1.0);
          #ifdef USE_INSTANCING
            localPos = instanceMatrix * localPos;
          #endif
          vec4 wp = modelMatrix * localPos;
          vPhase = wp.x * 1.7 + wp.z * 2.3;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform float uWindowGlow;
        uniform sampler2D uPaneMap;
        varying vec2 vUv;
        varying float vPhase;
        void main() {
          if (uWindowGlow < 0.04) discard;
          vec4 tex = texture2D(uPaneMap, vUv);
          float candle = 0.94 + 0.06 * sin(uTime * 3.2 + vPhase);
          vec3 warmCol = tex.rgb * candle * (0.88 + uWindowGlow * 0.42);
          gl_FragColor = vec4(warmCol, tex.a * uWindowGlow * 0.92);
        }
      `,
    });

    this.eavesHaloMat = new THREE.PointsMaterial({
      map: glowTex,
      color: 0xffb84d,
      size: 2.35,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
  }

  _buildMullionTexture(THREE) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 28, 4, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 252, 232, 0.98)");
    g.addColorStop(0.55, "rgba(255, 204, 102, 0.88)");
    g.addColorStop(1, "rgba(245, 158, 11, 0.0)");
    ctx.fillStyle = g;
    ctx.fillRect(2, 2, 60, 60);

    ctx.strokeStyle = "rgba(92, 54, 28, 0.45)";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(32, 8);
    ctx.lineTo(32, 56);
    ctx.moveTo(8, 32);
    ctx.lineTo(56, 32);
    ctx.stroke();

    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  createForChunkBuildings(buildings) {
    if (!Array.isArray(buildings) || buildings.length === 0) return null;
    const winBuildings = buildings.filter((b) => Boolean(b[5]));
    if (winBuildings.length === 0) return null;

    const { THREE } = this;
    const root = new THREE.Group();
    const dummy = new THREE.Object3D();
    const pivot = new THREE.Object3D();
    const localPane = new THREE.Object3D();
    pivot.add(localPane);

    const paneMatrices = [];
    const haloPos = new Float32Array(winBuildings.length * 3);

    winBuildings.forEach(([, bx, bz, bScale, bYaw], idx) => {
      const r = Math.max(1.25, Math.min(2.15, (bScale || 2.8) * 0.56));
      pivot.position.set(bx, 0, bz);
      pivot.rotation.set(0, bYaw || 0, 0);
      pivot.updateMatrixWorld(true);

      for (const [lx, ly, lz, ry] of [
        [-0.68, 1.48, r, 0],
        [0.68, 1.48, r, 0],
        [0, 2.32, r * 0.92, 0],
        [r * 0.92, 1.48, 0, Math.PI * 0.5],
      ]) {
        localPane.position.set(lx, ly, lz);
        localPane.rotation.set(0, ry, 0);
        localPane.updateMatrixWorld(true);
        paneMatrices.push(localPane.matrixWorld.clone());
      }

      dummy.position.set(0, 1.75, r * 1.1).applyMatrix4(pivot.matrixWorld);
      haloPos[idx * 3] = dummy.position.x;
      haloPos[idx * 3 + 1] = dummy.position.y;
      haloPos[idx * 3 + 2] = dummy.position.z;
    });

    const paneInst = new THREE.InstancedMesh(this.paneGeo, this.paneMat, paneMatrices.length);
    paneMatrices.forEach((m, i) => paneInst.setMatrixAt(i, m));
    paneInst.instanceMatrix.needsUpdate = true;
    paneInst.frustumCulled = false;
    root.add(paneInst);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    const haloPts = new THREE.Points(haloGeo, this.eavesHaloMat);
    haloPts.frustumCulled = false;
    root.add(haloPts);

    root.visible = false;
    return root;
  }

  update(nowSec, windowGlow) {
    this.uniforms.uTime.value = nowSec;
    this.uniforms.uWindowGlow.value = windowGlow;
    this.eavesHaloMat.opacity = windowGlow * 0.62;
  }
}

/** 流式区块夜间草甸萤火虫 GPU 粒子群套件（每区块 28 只，零 CPU 顶点遍历） */
export class SharedFireflyKit {
  constructor(THREE) {
    this.THREE = THREE;
    this.sharedTime = { value: 0 };
    this.sharedGlow = { value: 0 };
    this.vertexShader = `
      attribute float aSeed;
      uniform float uTime;
      uniform float uFireflyGlow;
      uniform float uChunkFade;
      varying float vSeed;
      varying float vAlpha;
      void main() {
        vSeed = aSeed;
        float spd = 0.65 + fract(aSeed * 13.7) * 0.75;
        float ph = aSeed * 62.8318;
        vec3 p = position;
        p.x += sin(uTime * spd + ph) * 1.15 + cos(uTime * 0.42 + ph * 0.7) * 0.45;
        p.y += sin(uTime * (spd * 1.35) + ph * 1.3) * 0.46;
        p.z += cos(uTime * (spd * 0.92) + ph * 0.9) * 1.15;
        float blink = 0.5 + 0.5 * sin(uTime * (2.2 + fract(aSeed * 29.3) * 2.4) + ph);
        vAlpha = pow(blink, 2.1) * uFireflyGlow * uChunkFade;
        vec4 mvPos = modelViewMatrix * vec4(p, 1.0);
        gl_PointSize = clamp((19.0 + fract(aSeed * 7.1) * 9.0) / max(1.2, -mvPos.z), 2.5, 22.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `;
    this.fragmentShader = `
      varying float vSeed;
      varying float vAlpha;
      void main() {
        if (vAlpha < 0.015) discard;
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float halo = pow(1.0 - r, 2.2);
        float core = smoothstep(0.45, 0.0, r);
        vec3 lime = vec3(0.68, 0.98, 0.32);
        vec3 amber = vec3(1.0, 0.90, 0.36);
        vec3 col = mix(lime, amber, fract(vSeed * 19.1) * 0.55 + core * 0.45);
        gl_FragColor = vec4(col * (0.75 + core * 0.65), halo * vAlpha);
      }
    `;
  }

  createChunkSwarm(entry, count = 28) {
    const { THREE } = this;
    const positions = new Float32Array(count * 3);
    const seeds = new Float32Array(count);
    let rngState = ((entry.cx + 7) * 3571 + (entry.cz + 7) * 1879) >>> 0;
    const rnd = () => {
      rngState = (rngState * 1664525 + 1013904223) >>> 0;
      return rngState / 4294967296;
    };

    let placed = 0;
    let guard = 0;
    while (placed < count && guard < count * 5) {
      guard += 1;
      const fx = entry.minX + 1.4 + rnd() * 13.2;
      const fz = entry.minZ + 1.4 + rnd() * 13.2;
      if (Math.abs(fz) < 3.4) continue;
      const fy = 0.58 + rnd() * 1.45;
      const o = placed * 3;
      positions[o] = fx;
      positions[o + 1] = fy;
      positions[o + 2] = fz;
      seeds[placed] = rnd();
      placed += 1;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions.subarray(0, placed * 3), 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds.subarray(0, placed), 1));

    const chunkFadeUniform = { value: 0 };
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uTime: this.sharedTime,
        uFireflyGlow: this.sharedGlow,
        uChunkFade: chunkFadeUniform,
      },
      vertexShader: this.vertexShader,
      fragmentShader: this.fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return { points, chunkFadeUniform };
  }

  update(nowSec, fireflyGlow) {
    this.sharedTime.value = nowSec;
    this.sharedGlow.value = fireflyGlow;
  }
}

/** 跟随主角的零 CPU 开销 GPU 斜雨丝幕 (`280` 缕线段, 1 Draw Call) */
export function createGpuRainCurtain(THREE, dropCount = 280) {
  const positions = new Float32Array(dropCount * 2 * 3);
  const ends = new Float32Array(dropCount * 2);
  const seeds = new Float32Array(dropCount * 2);

  let rng = 20261202;
  const rnd = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };

  for (let i = 0; i < dropCount; i += 1) {
    const ox = (rnd() - 0.5) * 28.0;
    const oy = rnd() * 14.5;
    const oz = (rnd() - 0.5) * 28.0;
    const sd = rnd();
    const b = i * 6;
    positions[b] = ox;
    positions[b + 1] = oy;
    positions[b + 2] = oz;
    positions[b + 3] = ox;
    positions[b + 4] = oy;
    positions[b + 5] = oz;
    ends[i * 2] = 0.0;
    ends[i * 2 + 1] = 1.0;
    seeds[i * 2] = sd;
    seeds[i * 2 + 1] = sd;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aEnd", new THREE.BufferAttribute(ends, 1));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uRainIntensity: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 0, 9.5) },
  };

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aEnd;
      attribute float aSeed;
      uniform float uTime;
      uniform float uRainIntensity;
      uniform vec3 uFocusPos;
      varying float vEnd;
      void main() {
        vEnd = aEnd;
        float speed = 13.5 + aSeed * 5.0;
        float fall = fract((position.y - uTime * speed) / 14.5) * 14.5;
        float streakLen = (0.48 + uRainIntensity * 0.38) * aEnd;
        vec3 wp = vec3(
          uFocusPos.x + position.x - fall * 0.14 - streakLen * 0.14,
          fall + streakLen,
          uFocusPos.z + position.z
        );
        gl_Position = projectionMatrix * modelViewMatrix * vec4(wp, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uRainIntensity;
      varying float vEnd;
      void main() {
        float alpha = (1.0 - vEnd * 0.65) * uRainIntensity * 0.46;
        gl_FragColor = vec4(0.82, 0.93, 1.0, alpha);
      }
    `,
  });

  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.visible = false;

  return {
    mesh: lines,
    update(nowSec, rainIntensity, focusX, focusZ, isEco) {
      const active = !isEco && rainIntensity > 0.02;
      lines.visible = active;
      if (!active) return;
      uniforms.uTime.value = nowSec;
      uniforms.uRainIntensity.value = rainIntensity;
      uniforms.uFocusPos.value.set(focusX, 0, focusZ);
    },
  };
}

/** 跟随主角的 GPU 瑞雪纷飞粒子群 (`240` 朵柔白雪花, 1 Draw Call, 非雪天 0 Draw Call) */
export function createGpuSnowfall(THREE, flakeCount = 240) {
  const positions = new Float32Array(flakeCount * 3);
  const seeds = new Float32Array(flakeCount);
  let rng = 20261209;
  const rnd = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 0; i < flakeCount; i += 1) {
    positions[i * 3] = (rnd() - 0.5) * 28.0;
    positions[i * 3 + 1] = rnd() * 14.0;
    positions[i * 3 + 2] = (rnd() - 0.5) * 28.0;
    seeds[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uSnowAmount: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 0, 9.5) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform float uSnowAmount;
      uniform vec3 uFocusPos;
      varying float vAlpha;
      void main() {
        float spd = 1.65 + aSeed * 1.15;
        float ph = aSeed * 62.83;
        float fall = fract((position.y - uTime * spd) / 14.0) * 14.0;
        vec3 wp = vec3(
          uFocusPos.x + position.x + sin(uTime * 1.1 + ph) * 0.85,
          fall,
          uFocusPos.z + position.z + cos(uTime * 0.95 + ph) * 0.85
        );
        vAlpha = uSnowAmount * (0.65 + 0.35 * sin(ph));
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_PointSize = clamp((24.0 + aSeed * 14.0) / max(1.2, -mv.z), 3.0, 16.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying float vAlpha;
      void main() {
        vec2 d = gl_PointCoord - vec2(0.5);
        float r = length(d) * 2.0;
        if (r > 1.0) discard;
        float soft = pow(1.0 - r, 1.6);
        gl_FragColor = vec4(0.96, 0.99, 1.0, soft * vAlpha * 0.88);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;

  return {
    mesh: points,
    update(nowSec, snowAmount, focusX, focusZ, isEco) {
      const active = !isEco && snowAmount > 0.02;
      points.visible = active;
      if (!active) return;
      uniforms.uTime.value = nowSec;
      uniforms.uSnowAmount.value = snowAmount;
      uniforms.uFocusPos.value.set(focusX, 0, focusZ);
    },
  };
}

/** 雾桥山谷上空盘旋白鸟群 (`InstancedMesh`, GPU 振翅, 1 Draw Call) */
export function createSoaringBirds(THREE, count = 7) {
  const geo = new THREE.BufferGeometry();
  const verts = new Float32Array([
    0, 0, 0.22, -0.48, 0.05, -0.1, 0, 0, -0.16,
    0, 0, 0.22, 0, 0, -0.16, 0.48, 0.05, -0.1,
  ]);
  geo.setAttribute("position", new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();

  const uniforms = { uTime: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: `
      uniform float uTime;
      void main() {
        vec3 p = position;
        float wing = abs(p.x);
        float phase = float(gl_InstanceID) * 1.9;
        p.y += sin(uTime * 5.6 + phase) * wing * 0.36;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      void main() {
        gl_FragColor = vec4(0.98, 0.99, 1.0, 0.95);
      }
    `,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();

  return {
    mesh,
    update(nowSec, visible) {
      mesh.visible = visible;
      if (!visible) return;
      uniforms.uTime.value = nowSec;
      for (let i = 0; i < count; i += 1) {
        const ang = nowSec * (0.14 + (i % 3) * 0.025) + i * 0.92;
        const rad = 16.5 + (i % 4) * 4.2;
        const bx = Math.cos(ang) * rad;
        const bz = Math.sin(ang) * rad - 2.0;
        const by = 9.2 + (i % 3) * 1.8 + Math.sin(nowSec * 0.7 + i) * 0.6;
        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, -ang, Math.sin(ang * 2.0) * 0.16);
        dummy.scale.setScalar(0.85 + (i % 2) * 0.22);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

const DISTRICT_PETAL_HEX = {
  apothecary: 0xfbcfe8,
  cathedral: 0xf9a8d4,
  camp: 0xfde047,
  outpost: 0xfef08a,
  east_market: 0xfdba74,
  tavern: 0xfcd34d,
};

/** 四域微风落花与银杏飞叶 (`1` Draw Call, 纯 GPU 轨迹，随街区自动变换樱粉/银杏金/木棉暖橙/蒲公英绒白) */
export function createGpuPetalBreeze(THREE, petalCount = 96) {
  const positions = new Float32Array(petalCount * 3);
  const seeds = new Float32Array(petalCount);
  let rng = 20261218;
  const rnd = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 0; i < petalCount; i += 1) {
    positions[i * 3] = (rnd() - 0.5) * 26.0;
    positions[i * 3 + 1] = rnd() * 9.5;
    positions[i * 3 + 2] = (rnd() - 0.5) * 26.0;
    seeds[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 0, 9.5) },
    uTint: { value: new THREE.Color(0xfef9c3) },
  };
  const tmpTint = new THREE.Color();

  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uFocusPos;
      varying float vSpin;
      void main() {
        float ph = aSeed * 62.8318;
        float spd = 0.62 + aSeed * 0.52;
        float fall = fract((position.y - uTime * spd) / 9.5) * 9.5;
        vec3 wp = vec3(
          uFocusPos.x + position.x + sin(uTime * 0.85 + ph) * 1.45,
          0.35 + fall,
          uFocusPos.z + position.z + cos(uTime * 0.72 + ph) * 1.25
        );
        vSpin = uTime * (2.2 + aSeed * 2.0) + ph;
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_PointSize = clamp((22.0 + aSeed * 12.0) / max(1.2, -mv.z), 2.5, 13.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform vec3 uTint;
      uniform float uOpacity;
      varying float vSpin;
      void main() {
        vec2 uv = gl_PointCoord - vec2(0.5);
        float c = cos(vSpin);
        float s = sin(vSpin);
        vec2 rUv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);
        float ellipse = length(vec2(rUv.x * 1.65, rUv.y * 2.6));
        if (ellipse > 0.5) discard;
        float soft = smoothstep(0.5, 0.12, ellipse);
        gl_FragColor = vec4(uTint, soft * uOpacity);
      }
    `,
  });

  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;

  return {
    mesh: points,
    update(nowSec, dt, active, districtId, focusX, focusZ) {
      points.visible = active;
      if (!active) return;
      uniforms.uTime.value = nowSec;
      uniforms.uOpacity.value = 0.76;
      uniforms.uFocusPos.value.set(focusX, 0, focusZ);
      const hex = DISTRICT_PETAL_HEX[districtId] || 0xfef9c3;
      uniforms.uTint.value.lerp(tmpTint.setHex(hex), Math.min(1, dt * 3.2));
    },
  };
}

/** 晴昼/暮色丁达尔体积斜射暖阳束 (`6` 道柔边光柱合批 `1` Draw Call，阴雨雪夜自动隐去) */
export function createSunbeamShafts(THREE) {
  const beamSpots = [
    [0, 5.4, 0, 3.6, 11.5],
    [-1.4, 5.2, 8.0, 3.2, 11.0],
    [0, 5.5, 19.2, 3.5, 11.4],
    [0, 5.6, -9.6, 3.4, 11.6],
    [12.5, 5.1, 8.5, 2.9, 10.6],
    [12.5, 5.1, -6.2, 2.8, 10.6],
  ];
  const geo = new THREE.PlaneGeometry(1, 1);
  const uniforms = {
    uTime: { value: 0 },
    uStrength: { value: 0 },
    uBeamColor: { value: new THREE.Color(0xfff4cc) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        vUv = uv;
        vPhase = float(gl_InstanceID) * 1.37;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uStrength;
      uniform vec3 uBeamColor;
      varying vec2 vUv;
      varying float vPhase;
      void main() {
        float across = sin(vUv.x * 3.14159265);
        float along = smoothstep(0.0, 0.28, vUv.y) * smoothstep(1.0, 0.14, vUv.y);
        float shimmer = 0.86 + 0.14 * sin(uTime * 0.9 + vPhase);
        float alpha = pow(across, 2.2) * along * uStrength * shimmer;
        if (alpha < 0.004) discard;
        gl_FragColor = vec4(uBeamColor, alpha);
      }
    `,
  });

  const inst = new THREE.InstancedMesh(geo, mat, beamSpots.length);
  inst.frustumCulled = false;
  const dummy = new THREE.Object3D();
  beamSpots.forEach(([bx, by, bz, bw, bh], i) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(-0.18, 0.42, -0.34);
    dummy.scale.set(bw, bh, 1);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;

  return {
    mesh: inst,
    update(nowSec, visible, strength = 0.11, isDusk = false) {
      inst.visible = visible && strength > 0.01;
      if (!inst.visible) return;
      uniforms.uTime.value = nowSec;
      uniforms.uStrength.value = strength;
      uniforms.uBeamColor.value.setHex(isDusk ? 0xffcf87 : 0xfff6d6);
    },
  };
}

/** 晴昼金色言灵灵尘浮光 (`1` Draw Call, 纯 GPU 轨迹，围绕角色轻缓上升闪耀) */
export function createAmbientPollenMotes(THREE, count = 64) {
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  let rng = 918731;
  const rnd = () => {
    rng = (rng * 1664525 + 1013904223) >>> 0;
    return rng / 4294967296;
  };
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rnd() - 0.5) * 20.0;
    positions[i * 3 + 1] = rnd() * 5.2;
    positions[i * 3 + 2] = (rnd() - 0.5) * 20.0;
    seeds[i] = rnd();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  const uniforms = {
    uTime: { value: 0 },
    uOpacity: { value: 0 },
    uFocusPos: { value: new THREE.Vector3(0, 0, 9.5) },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float aSeed;
      uniform float uTime;
      uniform vec3 uFocusPos;
      varying float vTwinkle;
      void main() {
        float ph = aSeed * 62.8318;
        float rise = fract((position.y + uTime * (0.22 + aSeed * 0.25)) / 5.2) * 5.2;
        vec3 wp = vec3(
          uFocusPos.x + position.x + sin(uTime * 0.6 + ph) * 0.85,
          0.35 + rise,
          uFocusPos.z + position.z + cos(uTime * 0.55 + ph) * 0.85
        );
        vTwinkle = 0.35 + 0.65 * sin(uTime * (1.8 + aSeed * 2.2) + ph);
        vec4 mv = modelViewMatrix * vec4(wp, 1.0);
        gl_PointSize = clamp((14.0 + aSeed * 10.0) / max(1.0, -mv.z), 2.0, 9.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      uniform float uOpacity;
      varying float vTwinkle;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        if (d > 0.5) discard;
        float soft = smoothstep(0.5, 0.05, d);
        gl_FragColor = vec4(1.0, 0.94, 0.68, soft * vTwinkle * uOpacity);
      }
    `,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  return {
    mesh: points,
    update(nowSec, active, focusX, focusZ) {
      points.visible = active;
      if (!active) return;
      uniforms.uTime.value = nowSec;
      uniforms.uOpacity.value = 0.58;
      uniforms.uFocusPos.value.set(focusX, 0, focusZ);
    },
  };
}
