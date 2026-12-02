/**
 * 言灵大陆 · 宫崎骏吉卜力水彩赛璐珞着色器、手绘云海、GPU 碧波草甸与 3D 语灵风铃 (`web-shell/scene3d-stylized.js`)
 *
 * 视觉风格化与 GPU 零 CPU 开销优化核心模块：
 * 1. `StylizedMaterialPool`：全局材质去重缓存 + 4 阶柔边水彩 Toon 色阶 + 男鹿和雄式「暖奶油阳光 / 群青紫冷调暗部 / 逆光翡翠边缘光」
 *    自定义 GLSL 着色器，O(1) 无重编译切换 `ghibli` / `twilight_anime` / `miniature_pbr` 三大画风；
 * 2. `createGhibliSkyAndClouds`：手绘三段青空渐变穹顶 + 单次 `InstancedMesh` 绘制的 42 团蓬松积雨云海；
 * 3. `createStylizedWaterMesh`：纯 GPU 顶点/片元着色器驱动的吉卜力青碧运河水波、岸边赛璐珞白沫与阳光碎钻星芒（0ms CPU）；
 * 4. `createSwayingMeadowAndWind`：单次 `InstancedMesh` 绘制的 160 簇 GPU 随风摇曳草甸 + 3D 微风流线丝带；
 * 5. `WindSpiritOrbsManager`：十大街区 3D 言灵风铃光球与祈愿短册，支持 3D 射线点选交互与点亮花瓣绽放特效。
 */

const LANG_HEX = {
  en: 0xfacc15,
  yue: 0xfb923c,
  ja: 0x34d399,
  zh: 0x38bdf8,
};

export function createToonRampTexture(THREE) {
  // 16x1 柔边 4 阶水彩明暗色阶（保留手绘水粉笔触过渡，拒绝生硬塑料断层）
  const stops = [68, 72, 78, 96, 134, 140, 146, 168, 208, 214, 220, 236, 250, 253, 255, 255];
  const data = new Uint8Array(stops.length * 4);
  for (let i = 0; i < stops.length; i += 1) {
    const v = stops[i];
    const o = i * 4;
    data[o] = v;
    data[o + 1] = v;
    data[o + 2] = v;
    data[o + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, stops.length, 1, THREE.RGBAFormat);
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export class StylizedMaterialPool {
  constructor(THREE) {
    this.THREE = THREE;
    this.rampTex = createToonRampTexture(THREE);
    this.cache = new Map();
    this.uniforms = {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3(0, 0, 9.5) },
      uMistRadius: { value: 22.0 },
      uMistColor: { value: new THREE.Color(0xdbeafe) },
      uSunTint: { value: new THREE.Color(0xfff6dc) },
      uShadowTint: { value: new THREE.Color(0x5e7bb0) },
      uRimTint: { value: new THREE.Color(0xbef5d0) },
      uSaturation: { value: 1.24 },
      uStylizedMix: { value: 0.92 },
    };
    this.outlineUniforms = {
      uOutlineWidth: { value: 0.017 },
      uOutlineColor: { value: new THREE.Color(0x2b1e1a) },
    };
    this.sharedOutlineMat = this._buildOutlineMaterial();
  }

  _buildOutlineMaterial() {
    const { THREE, outlineUniforms } = this;
    const mat = new THREE.MeshBasicMaterial({
      color: 0x2b1e1a,
      side: THREE.BackSide,
    });
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uOutlineWidth = outlineUniforms.uOutlineWidth;
      shader.uniforms.uOutlineColor = outlineUniforms.uOutlineColor;
      shader.vertexShader =
        "uniform float uOutlineWidth;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "vec3 transformed = vec3( position ) + normal * uOutlineWidth;",
        );
      shader.fragmentShader =
        "uniform vec3 uOutlineColor;\n" +
        shader.fragmentShader.replace(
          "vec4 diffuseColor = vec4( diffuse, opacity );",
          "vec4 diffuseColor = vec4( uOutlineColor, opacity );",
        );
    };
    mat.customProgramCacheKey = () => "logos-ghibli-outline-v1";
    return mat;
  }

  getStylizedMaterial(srcMat) {
    if (!srcMat) return srcMat;
    if (Array.isArray(srcMat)) {
      return srcMat.map((m) => this.getStylizedMaterial(m));
    }
    const mapKey = srcMat.map ? srcMat.map.uuid : "nomap";
    const colKey = srcMat.color ? srcMat.color.getHexString() : "ffffff";
    const key = `${mapKey}_${colKey}_${srcMat.transparent ? "t" : "o"}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const { THREE, uniforms } = this;
    const toon = new THREE.MeshToonMaterial({
      color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
      map: srcMat.map || null,
      gradientMap: this.rampTex,
      transparent: Boolean(srcMat.transparent),
      opacity: srcMat.opacity ?? 1,
      alphaTest: srcMat.alphaTest ?? 0,
      side: srcMat.side ?? THREE.FrontSide,
    });

    toon.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = uniforms.uTime;
      shader.uniforms.uPlayerPos = uniforms.uPlayerPos;
      shader.uniforms.uMistRadius = uniforms.uMistRadius;
      shader.uniforms.uMistColor = uniforms.uMistColor;
      shader.uniforms.uSunTint = uniforms.uSunTint;
      shader.uniforms.uShadowTint = uniforms.uShadowTint;
      shader.uniforms.uRimTint = uniforms.uRimTint;
      shader.uniforms.uSaturation = uniforms.uSaturation;
      shader.uniforms.uStylizedMix = uniforms.uStylizedMix;

      shader.vertexShader =
        "varying vec3 vLogosWorldPos;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
          #include <project_vertex>
          vec4 logosLocalPos = vec4( transformed, 1.0 );
          #ifdef USE_INSTANCING
            logosLocalPos = instanceMatrix * logosLocalPos;
          #endif
          vLogosWorldPos = ( modelMatrix * logosLocalPos ).xyz;
          `,
        );

      shader.fragmentShader =
        `
        uniform float uTime;
        uniform vec3 uPlayerPos;
        uniform float uMistRadius;
        uniform vec3 uMistColor;
        uniform vec3 uSunTint;
        uniform vec3 uShadowTint;
        uniform vec3 uRimTint;
        uniform float uSaturation;
        uniform float uStylizedMix;
        varying vec3 vLogosWorldPos;
        ` +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
          float lumaOut = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          float lumaBase = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.08);
          float shadeBand = clamp(lumaOut / lumaBase, 0.0, 1.35);
          float cloudDapple = sin(vLogosWorldPos.x * 0.15 + uTime * 0.32) * cos(vLogosWorldPos.z * 0.14 - uTime * 0.24) * 0.5 + 0.5;
          shadeBand *= mix(0.86, 1.10, smoothstep(0.25, 0.78, cloudDapple));
          vec3 shadowWash = diffuseColor.rgb * uShadowTint;
          vec3 sunWash = diffuseColor.rgb * uSunTint;
          vec3 watercolorRgb = mix(shadowWash, sunWash, smoothstep(0.20, 0.85, shadeBand));
          vec3 vDir = normalize(vViewPosition);
          vec3 nDir = normalize(vNormal);
          float fresnelRim = pow(clamp(1.0 - abs(dot(nDir, vDir)), 0.0, 1.0), 2.8);
          watercolorRgb += uRimTint * fresnelRim * smoothstep(0.18, 0.92, shadeBand) * 0.38;
          float wcGray = dot(watercolorRgb, vec3(0.299, 0.587, 0.114));
          watercolorRgb = mix(vec3(wcGray), watercolorRgb, uSaturation);
          float chunkDist = length(vLogosWorldPos.xz - uPlayerPos.xz);
          float aerialMist = smoothstep(uMistRadius * 0.72, uMistRadius * 1.04, chunkDist);
          watercolorRgb = mix(watercolorRgb, uMistColor, aerialMist * 0.78);
          outgoingLight = mix(outgoingLight, watercolorRgb + totalEmissiveRadiance, uStylizedMix);
          #include <opaque_fragment>
          `,
        );
    };
    toon.customProgramCacheKey = () => "logos-ghibli-toon-v1";
    this.cache.set(key, toon);
    return toon;
  }

  applyToObjectTree(root, { castShadow = true, receiveShadow = true } = {}) {
    root.traverse((n) => {
      if (n.isMesh && !n.userData?.isOutlineShell) {
        n.castShadow = castShadow;
        n.receiveShadow = receiveShadow;
        n.material = this.getStylizedMaterial(n.material);
      }
    });
  }

  applyPalette(artStyle = "ghibli", hour = 16) {
    const isNight = hour >= 20 || hour < 5;
    const isDusk = (hour >= 5 && hour < 8) || (hour >= 17 && hour < 20);

    if (artStyle === "miniature_pbr") {
      this.uniforms.uStylizedMix.value = 0.24;
      this.uniforms.uSaturation.value = 1.06;
      this.uniforms.uSunTint.value.setHex(isNight ? 0x93c5fd : 0xffeed4);
      this.uniforms.uShadowTint.value.setHex(isNight ? 0x24344d : 0x4b3b32);
      this.uniforms.uRimTint.value.setHex(0xfde68a);
      return;
    }

    if (artStyle === "twilight_anime" || isDusk) {
      this.uniforms.uStylizedMix.value = 0.90;
      this.uniforms.uSaturation.value = 1.26;
      this.uniforms.uSunTint.value.setHex(isNight ? 0xa5b4fc : 0xffcf91);
      this.uniforms.uShadowTint.value.setHex(isNight ? 0x2e2a5e : 0x57418a);
      this.uniforms.uRimTint.value.setHex(0x67e8f9);
      return;
    }

    // 默认宫崎骏 / 吉卜力水彩晴空模式
    this.uniforms.uStylizedMix.value = 0.93;
    this.uniforms.uSaturation.value = 1.24;
    if (isNight) {
      this.uniforms.uSunTint.value.setHex(0xbae6fd);
      this.uniforms.uShadowTint.value.setHex(0x283e68);
      this.uniforms.uRimTint.value.setHex(0x7dd3fc);
    } else {
      this.uniforms.uSunTint.value.setHex(0xfff7df);
      this.uniforms.uShadowTint.value.setHex(0x607db3);
      this.uniforms.uRimTint.value.setHex(0xbef5d0);
    }
  }
}

export function createGhibliSkyAndClouds(THREE) {
  const skyUniforms = {
    uZenith: { value: new THREE.Color(0x1f6ec4) },
    uMid: { value: new THREE.Color(0x6cc6f5) },
    uHorizon: { value: new THREE.Color(0xfef3c7) },
    uSunDir: { value: new THREE.Vector3(-0.48, 0.55, 0.45).normalize() },
    uSunGlow: { value: new THREE.Color(0xfffbeb) },
  };

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDir;
      void main() {
        vWorldDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunDir;
      uniform vec3 uSunGlow;
      varying vec3 vWorldDir;
      void main() {
        float h = clamp(vWorldDir.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.46, 0.66, h));
        col = mix(col, uZenith, smoothstep(0.64, 0.96, h));
        float sunDot = max(dot(normalize(vWorldDir), uSunDir), 0.0);
        col += uSunGlow * pow(sunDot, 28.0) * 0.48;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(96, 24, 16), skyMat);
  skyDome.frustumCulled = false;

  // 42 团手绘感立体夏云（合并为 1 个 InstancedMesh，仅 1 次 Draw Call）
  const puffCount = 42;
  const puffGeo = new THREE.IcosahedronGeometry(1, 1);
  const puffUniforms = {
    uCloudTop: { value: new THREE.Color(0xffffff) },
    uCloudShade: { value: new THREE.Color(0xbfdbfe) },
  };
  const puffMat = new THREE.ShaderMaterial({
    uniforms: puffUniforms,
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying float vUp;
      void main() {
        vUp = clamp(normal.y * 0.5 + 0.5, 0.0, 1.0);
        vec4 mvPos = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uCloudTop;
      uniform vec3 uCloudShade;
      varying float vUp;
      void main() {
        float stepBand = smoothstep(0.32, 0.68, vUp);
        vec3 c = mix(uCloudShade, uCloudTop, stepBand);
        gl_FragColor = vec4(c, 0.92);
      }
    `,
  });

  const clouds = new THREE.InstancedMesh(puffGeo, puffMat, puffCount);
  clouds.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const clusters = 7;
  let idx = 0;
  for (let c = 0; c < clusters; c += 1) {
    const baseAngle = (c / clusters) * Math.PI * 2 + 0.35;
    const radius = 58 + (c % 3) * 5;
    const baseY = 11.5 + (c % 2) * 3.5;
    for (let p = 0; p < 6 && idx < puffCount; p += 1) {
      const ang = baseAngle + (p - 2.5) * 0.048;
      const py = baseY + (p === 2 || p === 3 ? 2.6 : p === 1 || p === 4 ? 1.1 : -0.4);
      const sx = 5.4 - Math.abs(p - 2.5) * 0.7;
      const sy = 3.2 + (p === 2 ? 1.4 : 0.3);
      dummy.position.set(Math.cos(ang) * radius, py, Math.sin(ang) * radius);
      dummy.scale.set(sx, sy, sx * 0.75);
      dummy.lookAt(0, py, 0);
      dummy.updateMatrix();
      clouds.setMatrixAt(idx, dummy.matrix);
      idx += 1;
    }
  }
  clouds.instanceMatrix.needsUpdate = true;

  const group = new THREE.Group();
  group.add(skyDome);
  group.add(clouds);

  return {
    group,
    clouds,
    updateStyleAndTime(artStyle, hour, weather, nowSec) {
      clouds.rotation.y = nowSec * 0.008;
      const isNight = hour >= 20 || hour < 5;
      const isDusk = (hour >= 5 && hour < 8) || (hour >= 17 && hour < 20);
      clouds.visible = artStyle !== "miniature_pbr";

      if (artStyle === "miniature_pbr") {
        skyUniforms.uZenith.value.setHex(isNight ? 0x090d18 : 0x162236);
        skyUniforms.uMid.value.setHex(isNight ? 0x111a2e : 0x243650);
        skyUniforms.uHorizon.value.setHex(isNight ? 0x1b2842 : 0x384d6b);
        return;
      }
      if (isNight) {
        skyUniforms.uZenith.value.setHex(0x0b1530);
        skyUniforms.uMid.value.setHex(0x172b56);
        skyUniforms.uHorizon.value.setHex(0x2b4578);
        puffUniforms.uCloudTop.value.setHex(0x64748b);
        puffUniforms.uCloudShade.value.setHex(0x1e293b);
      } else if (artStyle === "twilight_anime" || isDusk) {
        skyUniforms.uZenith.value.setHex(0x2d2463);
        skyUniforms.uMid.value.setHex(0xb84a7c);
        skyUniforms.uHorizon.value.setHex(0xffbe76);
        puffUniforms.uCloudTop.value.setHex(0xffe4c4);
        puffUniforms.uCloudShade.value.setHex(0x7c5295);
      } else if (weather === "fog") {
        skyUniforms.uZenith.value.setHex(0x5b86a8);
        skyUniforms.uMid.value.setHex(0x9ec1d9);
        skyUniforms.uHorizon.value.setHex(0xe2edf5);
        puffUniforms.uCloudTop.value.setHex(0xf8fafc);
        puffUniforms.uCloudShade.value.setHex(0xcbd5e1);
      } else {
        skyUniforms.uZenith.value.setHex(0x1d72c9);
        skyUniforms.uMid.value.setHex(0x6ec9f7);
        skyUniforms.uHorizon.value.setHex(0xfef5d4);
        puffUniforms.uCloudTop.value.setHex(0xffffff);
        puffUniforms.uCloudShade.value.setHex(0xbfdbfe);
      }
    },
  };
}

export function createStylizedWaterMesh(THREE, width = 47.6, depth = 6.2) {
  const uniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x0d8a8a) },
    uShallowColor: { value: new THREE.Color(0x38bdf8) },
    uFoamColor: { value: new THREE.Color(0xf0fdfa) },
  };
  const geo = new THREE.PlaneGeometry(width, depth, Math.max(8, Math.round(width * 0.5)), 4);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.55 + uTime * 2.1) * 0.042 + cos(p.y * 1.1 + uTime * 1.6) * 0.025;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      varying vec2 vUv;
      varying vec3 vWPos;
      void main() {
        float bankDist = abs(vUv.y - 0.5) * 2.0;
        vec3 base = mix(uDeepColor, uShallowColor, smoothstep(0.15, 0.92, bankDist));
        float ripple = sin(vWPos.x * 1.7 - uTime * 2.6 + sin(vWPos.z * 2.2 + uTime)) * 0.5 + 0.5;
        float celBand = step(0.76, ripple);
        base = mix(base, uShallowColor * 1.18, celBand * 0.35);
        // 河岸手绘赛璐珞白沫线
        float foamWave = bankDist + sin(vWPos.x * 2.4 + uTime * 3.0) * 0.045;
        float foam = step(0.84, foamWave);
        // 阳光水面碎钻星芒
        float sparkle = step(0.965, sin(vWPos.x * 5.3 + uTime * 3.8) * cos(vWPos.z * 6.1 - uTime * 2.9));
        vec3 finalCol = mix(base, uFoamColor, clamp(foam * 0.88 + sparkle * 0.95, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 0.90);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.22;
  return {
    mesh,
    update(nowSec, artStyle, hour) {
      uniforms.uTime.value = nowSec;
      const isNight = hour >= 20 || hour < 5;
      if (isNight) {
        uniforms.uDeepColor.value.setHex(0x0b3b52);
        uniforms.uShallowColor.value.setHex(0x1d6b87);
      } else if (artStyle === "twilight_anime") {
        uniforms.uDeepColor.value.setHex(0x1e4e79);
        uniforms.uShallowColor.value.setHex(0xf59e0b);
      } else {
        uniforms.uDeepColor.value.setHex(0x0d8a8a);
        uniforms.uShallowColor.value.setHex(0x38d9d6);
      }
    },
  };
}

export function createSwayingMeadowAndWind(THREE) {
  // 160 簇吉卜力翠绿草叶（GPU 顶点风摆，1 次 Draw Call）
  const bladeGeo = new THREE.ConeGeometry(0.14, 0.62, 3);
  bladeGeo.translate(0, 0.31, 0);
  const grassUniforms = {
    uTime: { value: 0 },
    uTipColor: { value: new THREE.Color(0xa3e635) },
    uBaseColor: { value: new THREE.Color(0x15803d) },
  };
  const grassMat = new THREE.ShaderMaterial({
    uniforms: grassUniforms,
    vertexShader: `
      uniform float uTime;
      varying float vH;
      void main() {
        vH = clamp(position.y / 0.62, 0.0, 1.0);
        vec4 worldBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec3 p = position;
        float gust = sin(uTime * 2.4 + worldBase.x * 0.35 + worldBase.z * 0.28) * 0.16;
        p.x += gust * vH * vH;
        gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 uTipColor;
      uniform vec3 uBaseColor;
      varying float vH;
      void main() {
        gl_FragColor = vec4(mix(uBaseColor, uTipColor, vH), 1.0);
      }
    `,
  });

  const count = 160;
  const grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, count);
  const dummy = new THREE.Object3D();
  let seed = 9137;
  const rnd = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  let placed = 0;
  while (placed < count) {
    const gx = (rnd() - 0.5) * 43;
    const gz = (rnd() - 0.5) * 43;
    // 避开中央水道与石桥主路
    if (Math.abs(gz) < 3.6 || (Math.abs(gx) < 3.2 && Math.abs(gz) < 22)) continue;
    dummy.position.set(gx, 0.0, gz);
    dummy.rotation.y = rnd() * Math.PI * 2;
    const sc = 0.75 + rnd() * 0.75;
    dummy.scale.set(sc, sc * (0.85 + rnd() * 0.5), sc);
    dummy.updateMatrix();
    grassMesh.setMatrixAt(placed, dummy.matrix);
    placed += 1;
  }
  grassMesh.instanceMatrix.needsUpdate = true;

  // 3D 微风流线丝带（空中轻盈掠过的白色微风弧）
  const windUniforms = { uTime: { value: 0 } };
  const windGroup = new THREE.Group();
  const ribbonMat = new THREE.ShaderMaterial({
    uniforms: windUniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      varying vec2 vUv;
      void main() {
        float pulse = fract(vUv.x * 1.4 - uTime * 0.42);
        float streak = smoothstep(0.0, 0.18, pulse) * (1.0 - smoothstep(0.22, 0.62, pulse));
        float edge = sin(vUv.y * 3.14159);
        gl_FragColor = vec4(vec3(0.95, 1.0, 0.96), streak * edge * 0.48);
      }
    `,
  });
  for (const [wx, wy, wz, wyaw] of [
    [-2, 2.4, 2.0, 0.2],
    [8.5, 3.1, 6.5, -0.35],
    [-9.5, 2.9, -6.2, 0.4],
    [7.2, 3.4, -8.8, -0.2],
  ]) {
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 0.22, 12, 1), ribbonMat);
    plane.position.set(wx, wy, wz);
    plane.rotation.y = wyaw;
    plane.rotation.x = 0.18;
    windGroup.add(plane);
  }

  return {
    grassMesh,
    windGroup,
    update(nowSec, perfTier, artStyle, hour) {
      grassUniforms.uTime.value = nowSec;
      windUniforms.uTime.value = nowSec;
      const showNature = perfTier !== "eco" && artStyle !== "miniature_pbr";
      grassMesh.visible = showNature;
      windGroup.visible = showNature;
      const isNight = hour >= 20 || hour < 5;
      grassUniforms.uTipColor.value.setHex(isNight ? 0x38bdf8 : artStyle === "twilight_anime" ? 0xfbbf24 : 0xa3e635);
      grassUniforms.uBaseColor.value.setHex(isNight ? 0x0f3d3e : 0x15803d);
    },
  };
}

export class WindSpiritOrbsManager {
  constructor(THREE, parentGroup, clickableTargets, glowTex) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.clickableTargets = clickableTargets;
    this.glowTex = glowTex;
    this.nodes = new Map();
    this.sharedOrbGeo = new THREE.OctahedronGeometry(0.32, 1);
    this.sharedStripGeo = new THREE.PlaneGeometry(0.16, 0.58);
    this.sharedRingGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    this.bloomRing = new THREE.Mesh(
      new THREE.RingGeometry(0.4, 0.9, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.bloomRing.rotation.x = -Math.PI / 2;
    this.bloomTimer = 0;
    parentGroup.add(this.bloomRing);
  }

  sync(spirits) {
    if (!Array.isArray(spirits)) return;
    const { THREE } = this;
    for (const sp of spirits) {
      let entry = this.nodes.get(sp.id);
      if (!entry) {
        const hex = LANG_HEX[sp.lang] || 0xfacc15;
        const root = new THREE.Group();
        root.position.set(sp.x, 1.35, sp.z);

        const coreMat = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.92,
        });
        const core = new THREE.Mesh(this.sharedOrbGeo, coreMat);
        core.userData = { spiritId: sp.id };
        this.clickableTargets.push(core);
        root.add(core);

        const strip = new THREE.Mesh(
          this.sharedStripGeo,
          new THREE.MeshBasicMaterial({ color: 0xfffbeb, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
        );
        strip.position.y = -0.52;
        strip.userData = { spiritId: sp.id };
        this.clickableTargets.push(strip);
        root.add(strip);

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: hex,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
          }),
        );
        halo.scale.setScalar(1.45);
        root.add(halo);

        const groundRing = new THREE.Mesh(
          this.sharedRingGeo,
          new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
        );
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.set(sp.x, 0.04, sp.z);
        this.parentGroup.add(groundRing);

        this.parentGroup.add(root);
        entry = { root, core, strip, halo, groundRing, phase: sp.x * 0.7 + sp.z * 0.5, collected: false };
        this.nodes.set(sp.id, entry);
      }
      entry.collected = Boolean(sp.collected);
      const scale = entry.collected ? 0.45 : 1.0;
      entry.root.scale.setScalar(scale);
      entry.core.material.opacity = entry.collected ? 0.32 : 0.95;
      entry.halo.material.opacity = entry.collected ? 0.22 : 0.82;
      entry.groundRing.visible = !entry.collected;
    }
  }

  triggerBloom(x, z) {
    this.bloomRing.position.set(x, 0.08, z);
    this.bloomTimer = 0.75;
  }

  update(nowSec, dt) {
    for (const entry of this.nodes.values()) {
      entry.root.position.y = 1.32 + Math.sin(nowSec * 2.4 + entry.phase) * 0.16;
      entry.core.rotation.y = nowSec * 1.4 + entry.phase;
      entry.strip.rotation.z = Math.sin(nowSec * 3.1 + entry.phase) * 0.22;
      if (entry.groundRing.visible) {
        const pulse = 0.92 + Math.sin(nowSec * 3.0 + entry.phase) * 0.12;
        entry.groundRing.scale.setScalar(pulse);
      }
    }
    if (this.bloomTimer > 0) {
      this.bloomTimer = Math.max(0, this.bloomTimer - dt);
      const p = 1 - this.bloomTimer / 0.75;
      this.bloomRing.scale.setScalar(0.8 + p * 4.5);
      this.bloomRing.material.opacity = (1 - p) * 0.9;
    } else {
      this.bloomRing.material.opacity = 0;
    }
  }
}
