/**
 * 言灵大陆 · 手绘青空水彩赛璐珞着色器、法线凹凸石缝、雨夜积水天光倒影、立体夏云海与 3D 语灵风铃 (`web-shell/scene3d-stylized.js`)
 *
 * V3.0 视觉质感与零 CPU 开销升级：
 * 1. `StylizedMaterialPool` 支持世界坐标程序化法线贴图 (`worldNormalMap`) 与雨天积水镜面反射 (`uRainWetness`)，
 *    晴天呈现温润石板砖缝浮雕，雨夜在石缝与微凹水洼中映出青空晚霞与暖黄街灯倒影；
 * 2. `createStylizedWaterMesh` 新增菲涅尔视线角度天光反射与 HDR 阳光碎钻波光，与半分辨率辉光管线自然联动；
 * 3. `WindSpiritOrbsManager` 升级为单一不可见代理柱拾取，保留流光祈愿短册与点亮花瓣绽放特效。
 */

const LANG_HEX = {
  en: 0xfacc15,
  yue: 0xfb923c,
  ja: 0x34d399,
  zh: 0x38bdf8,
};

export function createToonRampTexture(THREE) {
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
  constructor(THREE, maxAnisotropy = 8) {
    this.THREE = THREE;
    this.maxAnisotropy = maxAnisotropy;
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
      uWindowGlow: { value: 0.0 },
      uSnowAmount: { value: 0.0 },
      uRainWetness: { value: 0.0 },
      uSkyZenithColor: { value: new THREE.Color(0x1f6ec4) },
      uSkyHorizonColor: { value: new THREE.Color(0xdcf4ff) },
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
    mat.customProgramCacheKey = () => "logos-watercolor-outline-v1";
    return mat;
  }

  getStylizedMaterial(srcMat, opts = null) {
    if (!srcMat) return srcMat;
    if (Array.isArray(srcMat)) {
      return srcMat.map((m) => this.getStylizedMaterial(m, opts));
    }
    const windSway = Boolean(opts?.windSway || srcMat.userData?.windSway);
    const worldMap = srcMat.userData?.worldMap || null;
    const worldNormalMap = srcMat.userData?.worldNormalMap || null;
    const worldUvScale = Number(srcMat.userData?.worldUvScale || 0.34);
    const mapKey = worldMap ? `wmap_${worldMap.uuid}` : srcMat.map ? srcMat.map.uuid : "nomap";
    const wnKey = worldNormalMap ? `wn_${worldNormalMap.uuid}` : srcMat.normalMap ? `n_${srcMat.normalMap.uuid}` : "nonorm";
    const colKey = srcMat.color ? srcMat.color.getHexString() : "ffffff";
    const key = `${mapKey}_${wnKey}_${colKey}_${srcMat.transparent ? "t" : "o"}_${windSway ? "w" : "s"}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const { THREE, uniforms } = this;
    if (srcMat.map && this.maxAnisotropy > 1) {
      srcMat.map.anisotropy = Math.max(srcMat.map.anisotropy || 1, this.maxAnisotropy);
    }
    if (srcMat.normalMap && this.maxAnisotropy > 1) {
      srcMat.normalMap.anisotropy = Math.max(srcMat.normalMap.anisotropy || 1, this.maxAnisotropy);
    }
    const toon = new THREE.MeshToonMaterial({
      color: srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff),
      map: worldMap ? null : srcMat.map || null,
      normalMap: worldNormalMap ? null : srcMat.normalMap || null,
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
      shader.uniforms.uWindowGlow = uniforms.uWindowGlow;
      shader.uniforms.uSnowAmount = uniforms.uSnowAmount;
      shader.uniforms.uRainWetness = uniforms.uRainWetness;
      shader.uniforms.uSkyZenithColor = uniforms.uSkyZenithColor;
      shader.uniforms.uSkyHorizonColor = uniforms.uSkyHorizonColor;
      if (worldMap || worldNormalMap) {
        shader.uniforms.uWorldUvScale = { value: worldUvScale };
      }
      if (worldMap) {
        shader.uniforms.uWorldMap = { value: worldMap };
      }
      if (worldNormalMap) {
        shader.uniforms.uWorldNormalMap = { value: worldNormalMap };
      }

      const windVertPatch = windSway
        ? `
          vec4 swayOrigin = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            swayOrigin = instanceMatrix * swayOrigin;
          #endif
          float swayFlex = clamp(transformed.y * 0.55, 0.0, 1.4);
          float swayPhase = uTime * 2.15 + swayOrigin.x * 0.45 + swayOrigin.z * 0.37;
          transformed.x += sin(swayPhase) * 0.045 * swayFlex;
          transformed.z += cos(swayPhase * 0.84) * 0.032 * swayFlex;
          `
        : "";

      shader.vertexShader =
        (windSway ? "uniform float uTime;\n" : "") +
        "varying vec3 vLogosWorldPos;\nvarying vec3 vLogosWorldNormal;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          windVertPatch +
            `
          #include <project_vertex>
          vec4 logosLocalPos = vec4( transformed, 1.0 );
          vec3 logosLocalNormal = objectNormal;
          #ifdef USE_INSTANCING
            logosLocalPos = instanceMatrix * logosLocalPos;
            logosLocalNormal = mat3( instanceMatrix ) * logosLocalNormal;
          #endif
          vLogosWorldPos = ( modelMatrix * logosLocalPos ).xyz;
          vLogosWorldNormal = normalize( mat3( modelMatrix ) * logosLocalNormal );
          `,
        );

      const worldHeader =
        (worldMap || worldNormalMap ? "uniform float uWorldUvScale;\n" : "") +
        (worldMap ? "uniform sampler2D uWorldMap;\n" : "") +
        (worldNormalMap ? "uniform sampler2D uWorldNormalMap;\n" : "");
      const worldMapSample = worldMap
        ? "vec4 wTile = texture2D(uWorldMap, vLogosWorldPos.xz * uWorldUvScale);\n          diffuseColor.rgb *= wTile.rgb;\n          outgoingLight *= wTile.rgb;\n"
        : "";
      const worldNormalSample = worldNormalMap
        ? `
          vec4 wnSample = texture2D(uWorldNormalMap, vLogosWorldPos.xz * uWorldUvScale);
          vec2 wnPerturb = (wnSample.xy * 2.0 - 1.0) * 0.52;
          vec3 perturbedWorldN = normalize(vec3(vLogosWorldNormal.x + wnPerturb.x, vLogosWorldNormal.y, vLogosWorldNormal.z + wnPerturb.y));
          float bevelRelief = dot(perturbedWorldN, normalize(vec3(-0.46, 0.78, 0.42)));
          float puddleMask = wnSample.a;
        `
        : `
          vec2 wnPerturb = vec2(0.0);
          vec3 perturbedWorldN = vLogosWorldNormal;
          float bevelRelief = perturbedWorldN.y * 0.78;
          float puddleMask = smoothstep(0.45, 0.86, sin(vLogosWorldPos.x * 0.85 + 0.4) * cos(vLogosWorldPos.z * 0.82 - 0.3) * 0.5 + 0.5);
        `;

      shader.fragmentShader =
        worldHeader +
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
        uniform float uWindowGlow;
        uniform float uSnowAmount;
        uniform float uRainWetness;
        uniform vec3 uSkyZenithColor;
        uniform vec3 uSkyHorizonColor;
        varying vec3 vLogosWorldPos;
        varying vec3 vLogosWorldNormal;
        ` +
        shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          worldMapSample +
            worldNormalSample +
            `
          float lumaOut = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
          float lumaBase = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.08);
          float shadeBand = clamp(lumaOut / lumaBase, 0.0, 1.35);
          shadeBand += (bevelRelief - 0.62) * 0.24;
          float cloudDapple = sin(vLogosWorldPos.x * 0.15 + uTime * 0.32) * cos(vLogosWorldPos.z * 0.14 - uTime * 0.24) * 0.5 + 0.5;
          shadeBand *= mix(0.88, 1.12, smoothstep(0.25, 0.78, cloudDapple));
          vec3 shadowWash = diffuseColor.rgb * uShadowTint;
          vec3 sunWash = diffuseColor.rgb * uSunTint;
          vec3 watercolorRgb = mix(shadowWash, sunWash, smoothstep(0.18, 0.84, shadeBand));
          float heightLift = mix(0.92, 1.07, smoothstep(0.05, 4.2, vLogosWorldPos.y));
          watercolorRgb *= heightLift;
          vec3 vDir = normalize(vViewPosition);
          vec3 nDir = normalize(vNormal + vec3(wnPerturb.x * 0.35, 0.0, wnPerturb.y * 0.35));
          float fresnelRim = pow(clamp(1.0 - abs(dot(nDir, vDir)), 0.0, 1.0), 2.8);
          watercolorRgb += uRimTint * fresnelRim * smoothstep(0.18, 0.92, shadeBand) * 0.36;

          float upSurface = smoothstep(0.52, 0.92, perturbedWorldN.y);
          vec3 skyIbl = mix(uSkyHorizonColor, uSkyZenithColor, clamp(0.25 + fresnelRim * 0.68, 0.0, 1.0));
          watercolorRgb += skyIbl * (fresnelRim * upSurface * 0.075);

          if (uRainWetness > 0.01 && uSnowAmount < 0.35) {
            float wetPool = clamp(uRainWetness * (0.28 + 0.72 * puddleMask) * upSurface, 0.0, 0.92);
            watercolorRgb *= mix(1.0, 0.74, wetPool * 0.62);
            vec3 warmLampBounce = vec3(1.0, 0.76, 0.32) * (uWindowGlow * (0.35 + 0.35 * sin(vLogosWorldPos.x * 0.6 + vLogosWorldPos.z * 0.5)));
            vec3 puddleRefl = skyIbl * 0.88 + warmLampBounce;
            float specGlint = pow(clamp(bevelRelief, 0.0, 1.0), 14.0) * wetPool * 0.32;
            watercolorRgb = mix(watercolorRgb, puddleRefl, wetPool * (0.22 + 0.54 * fresnelRim)) + vec3(specGlint);
          }

          if (uSnowAmount > 0.01) {
            float snowNoise = sin(vLogosWorldPos.x * 1.3) * cos(vLogosWorldPos.z * 1.3) * 0.08;
            float snowCap = smoothstep(0.42, 0.84, perturbedWorldN.y + snowNoise) * uSnowAmount;
            vec3 snowCol = mix(vec3(0.78, 0.86, 0.96), vec3(0.97, 0.99, 1.0), smoothstep(0.25, 0.85, shadeBand));
            watercolorRgb = mix(watercolorRgb, snowCol, snowCap * 0.86);
          }
          float winBlueMask = step(diffuseColor.r * 1.06, diffuseColor.b) * (1.0 - smoothstep(0.13, 0.34, lumaBase));
          float winWallMask = smoothstep(0.65, 1.15, vLogosWorldPos.y) * (1.0 - step(0.58, abs(vLogosWorldNormal.y)));
          float winFlicker = 0.92 + 0.08 * sin(uTime * 3.4 + vLogosWorldPos.x * 1.9 + vLogosWorldPos.z * 1.7);
          watercolorRgb += vec3(1.0, 0.78, 0.32) * (uWindowGlow * winBlueMask * winWallMask * winFlicker * 1.65);
          float wcGray = dot(watercolorRgb, vec3(0.299, 0.587, 0.114));
          watercolorRgb = mix(vec3(wcGray), watercolorRgb, uSaturation);
          float chunkDist = length(vLogosWorldPos.xz - uPlayerPos.xz);
          float aerialMist = smoothstep(uMistRadius * 0.92, uMistRadius * 1.38, chunkDist);
          watercolorRgb = mix(watercolorRgb, uMistColor, aerialMist * 0.36);
          outgoingLight = mix(outgoingLight, watercolorRgb + totalEmissiveRadiance, uStylizedMix);
          #include <opaque_fragment>
          `,
        );
    };
    toon.customProgramCacheKey = () =>
      `logos-wc-v6-${worldMap ? 1 : 0}-${worldNormalMap ? 1 : 0}-${windSway ? 1 : 0}`;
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
}

export function createSkyAndClouds(THREE) {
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
        col += uSunGlow * pow(sunDot, 28.0) * 0.52;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(225, 24, 16), skyMat);
  skyDome.frustumCulled = false;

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
    const radius = 128 + (c % 3) * 12;
    const baseY = 22.0 + (c % 2) * 5.8;
    for (let p = 0; p < 6 && idx < puffCount; p += 1) {
      const ang = baseAngle + (p - 2.5) * 0.048;
      const py = baseY + (p === 2 || p === 3 ? 4.2 : p === 1 || p === 4 ? 1.8 : -0.6);
      const sx = 9.6 - Math.abs(p - 2.5) * 1.1;
      const sy = 5.4 + (p === 2 ? 2.2 : 0.6);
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
    skyUniforms,
    puffUniforms,
    spinClouds(artStyle, nowSec) {
      clouds.rotation.y = nowSec * 0.008;
      clouds.visible = artStyle !== "miniature_pbr";
    },
  };
}

export function createStylizedWaterMesh(THREE, width = 47.6, depth = 6.2) {
  const uniforms = {
    uTime: { value: 0 },
    uRainIntensity: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x0d8a8a) },
    uShallowColor: { value: new THREE.Color(0x38bdf8) },
    uFoamColor: { value: new THREE.Color(0xf0fdfa) },
    uSkyZenith: { value: new THREE.Color(0x1f6ec4) },
    uSkyHorizon: { value: new THREE.Color(0xdcf4ff) },
  };
  const geo = new THREE.PlaneGeometry(width, depth, Math.max(8, Math.round(width * 0.5)), 4);
  const mat = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
      uniform float uTime;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vViewVec;
      void main() {
        vUv = uv;
        vec3 p = position;
        p.z += sin(p.x * 0.55 + uTime * 2.1) * 0.042 + cos(p.y * 1.1 + uTime * 1.6) * 0.025;
        vec4 wp = modelMatrix * vec4(p, 1.0);
        vWPos = wp.xyz;
        vViewVec = cameraPosition - wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uRainIntensity;
      uniform vec3 uDeepColor;
      uniform vec3 uShallowColor;
      uniform vec3 uFoamColor;
      uniform vec3 uSkyZenith;
      uniform vec3 uSkyHorizon;
      varying vec2 vUv;
      varying vec3 vWPos;
      varying vec3 vViewVec;
      void main() {
        float bankDist = abs(vUv.y - 0.5) * 2.0;
        vec3 base = mix(uDeepColor, uShallowColor, smoothstep(0.12, 0.92, bankDist));
        float waveNx = cos(vWPos.x * 1.85 - uTime * 2.4) * 0.09;
        float waveNz = sin(vWPos.z * 2.2 + uTime * 1.9) * 0.08;
        vec3 wNorm = normalize(vec3(waveNx, 1.0, waveNz));
        vec3 viewDir = normalize(vViewVec);
        float fresnel = 0.06 + 0.94 * pow(clamp(1.0 - max(dot(wNorm, viewDir), 0.0), 0.0, 1.0), 3.6);
        vec3 skyRefl = mix(uSkyHorizon, uSkyZenith, clamp(viewDir.y * 0.8 + 0.25, 0.0, 1.0));
        base = mix(base, skyRefl, fresnel * 0.48);

        float ripple = sin(vWPos.x * 1.7 - uTime * 2.6 + sin(vWPos.z * 2.2 + uTime)) * 0.5 + 0.5;
        float celBand = step(0.74, ripple);
        base = mix(base, uShallowColor * 1.22, celBand * 0.30);

        vec3 sunDir = normalize(vec3(-0.45, 0.62, 0.48));
        vec3 halfDir = normalize(sunDir + viewDir);
        float specGlitter = pow(max(dot(wNorm, halfDir), 0.0), 76.0) * (1.0 - uRainIntensity * 0.65);
        float sunBand = exp(-pow((vWPos.x + sin(vWPos.z * 1.6 + uTime * 1.4) * 1.1) * 0.14, 2.0));
        base += vec3(1.0, 0.95, 0.76) * (sunBand * (0.12 + 0.10 * ripple) + specGlitter * 1.35) * (1.0 - uRainIntensity * 0.6);

        float foamWave = bankDist + sin(vWPos.x * 2.4 + uTime * 3.0) * 0.045;
        float foam = step(0.84, foamWave);
        float sparkle = step(0.968, sin(vWPos.x * 5.3 + uTime * 3.8) * cos(vWPos.z * 6.1 - uTime * 2.9)) * (1.0 - uRainIntensity * 0.82);

        float rainRing = 0.0;
        if (uRainIntensity > 0.01) {
          for (int layer = 0; layer < 2; layer++) {
            float fl = float(layer);
            vec2 uvCell = vWPos.xz * (1.35 + fl * 0.55) + vec2(fl * 7.3, fl * 4.1);
            vec2 cellId = floor(uvCell);
            vec2 cellUv = fract(uvCell) - 0.5;
            float h = fract(sin(dot(cellId, vec2(127.1, 311.7))) * 43758.5453);
            vec2 jitter = (vec2(h, fract(h * 17.3)) - 0.5) * 0.42;
            float life = fract(uTime * (1.15 + fl * 0.28) + h);
            float rad = life * 0.44;
            float d = length(cellUv - jitter);
            float rOuter = (1.0 - smoothstep(0.0, 0.038, abs(d - rad))) * (1.0 - life);
            float rInner = (1.0 - smoothstep(0.0, 0.028, abs(d - rad * 0.56))) * (1.0 - life) * 0.68;
            rainRing += rOuter + rInner;
          }
        }
        float whiteMix = clamp(foam * 0.88 + sparkle * 1.15 + rainRing * uRainIntensity * 0.92, 0.0, 1.25);
        vec3 finalCol = mix(base, uFoamColor * 1.15, clamp(whiteMix, 0.0, 1.0));
        gl_FragColor = vec4(finalCol, 0.92);
      }
    `,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = -0.22;
  return { mesh, uniforms };
}

export class WindSpiritOrbsManager {
  constructor(THREE, parentGroup, clickableTargets, glowTex) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.clickableTargets = clickableTargets;
    this.glowTex = glowTex;
    this.nodes = new Map();
    this.labelMatCache = new Map();
    this.sharedOrbGeo = new THREE.OctahedronGeometry(0.32, 1);
    this.sharedStripGeo = new THREE.PlaneGeometry(0.16, 0.58);
    this.sharedRingGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    this.sharedProxyGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.85, 8);
    this.sharedProxyMat = new THREE.MeshBasicMaterial();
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

  _getLabelMaterial(label) {
    if (!label || typeof document === "undefined") return null;
    if (this.labelMatCache.has(label)) return this.labelMatCache.get(label);
    const cvs = document.createElement("canvas");
    cvs.width = 416;
    cvs.height = 96;
    const ctx = cvs.getContext("2d");
    if (!ctx) return null;
    const pGrad = ctx.createLinearGradient(20, 12, 396, 84);
    pGrad.addColorStop(0, "#f5e4be");
    pGrad.addColorStop(0.5, "#fcf3dc");
    pGrad.addColorStop(1, "#e8cda0");
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = "#422512";
    ctx.lineWidth = 4;
    ctx.fillRect(22, 14, 372, 68);
    ctx.strokeRect(22, 14, 372, 68);
    ctx.strokeStyle = "#b48335";
    ctx.lineWidth = 2;
    ctx.strokeRect(28, 20, 360, 56);
    for (const rx of [8, 394]) {
      ctx.fillStyle = "#5c351c";
      ctx.fillRect(rx, 8, 14, 80);
      ctx.strokeStyle = "#29160b";
      ctx.lineWidth = 2.5;
      ctx.strokeRect(rx, 8, 14, 80);
      ctx.fillStyle = "#d9a84e";
      ctx.fillRect(rx - 1, 8, 16, 9);
      ctx.fillRect(rx - 1, 79, 16, 9);
    }
    ctx.beginPath();
    ctx.arc(374, 68, 9, 0, Math.PI * 2);
    ctx.fillStyle = "#b91c1c";
    ctx.fill();
    ctx.fillStyle = "#2c1608";
    ctx.font = 'bold 26px "STKaiti", "Kaiti SC", "PingFang SC", serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(label).slice(0, 19), 206, 49);
    const tex = new this.THREE.CanvasTexture(cvs);
    tex.colorSpace = this.THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new this.THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    this.labelMatCache.set(label, mat);
    return mat;
  }

  sync(spirits) {
    if (!Array.isArray(spirits)) return;
    const { THREE } = this;
    const activeIds = new Set();
    for (const sp of spirits) {
      activeIds.add(sp.id);
      let entry = this.nodes.get(sp.id);
      if (!entry) {
        const hex = LANG_HEX[sp.lang] || 0xfacc15;
        const root = new THREE.Group();
        root.position.set(sp.x, 1.35, sp.z);

        const coreMat = new THREE.MeshBasicMaterial({
          color: hex,
          transparent: true,
          opacity: 0.95,
        });
        const core = new THREE.Mesh(this.sharedOrbGeo, coreMat);
        root.add(core);

        const strip = new THREE.Mesh(
          this.sharedStripGeo,
          new THREE.MeshBasicMaterial({ color: 0xfffbeb, side: THREE.DoubleSide, transparent: true, opacity: 0.88 }),
        );
        strip.position.y = -0.52;
        root.add(strip);

        const proxyHit = new THREE.Mesh(this.sharedProxyGeo, this.sharedProxyMat);
        proxyHit.position.y = 0.05;
        proxyHit.layers.set(1);
        proxyHit.userData = { spiritId: sp.id };
        this.clickableTargets.push(proxyHit);
        root.add(proxyHit);

        let labelSprite = null;
        const lmat = this._getLabelMaterial(sp.label);
        if (lmat) {
          labelSprite = new THREE.Sprite(lmat);
          labelSprite.position.y = 0.78;
          labelSprite.scale.set(2.35, 0.54, 1);
          labelSprite.userData = { spiritId: sp.id };
          this.clickableTargets.push(labelSprite);
          root.add(labelSprite);
        }

        const halo = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: hex,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
          }),
        );
        halo.scale.setScalar(1.38);
        root.add(halo);

        const groundRing = new THREE.Mesh(
          this.sharedRingGeo,
          new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
        );
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.set(sp.x, 0.04, sp.z);
        this.parentGroup.add(groundRing);

        this.parentGroup.add(root);
        entry = { root, core, strip, halo, labelSprite, groundRing, phase: sp.x * 0.7 + sp.z * 0.5, collected: false };
        this.nodes.set(sp.id, entry);
      }
      entry.root.visible = true;
      entry.collected = Boolean(sp.collected);
      const scale = entry.collected ? 0.45 : 1.0;
      entry.root.scale.setScalar(scale);
      entry.core.material.opacity = entry.collected ? 0.32 : 0.96;
      entry.halo.material.opacity = entry.collected ? 0.22 : 0.82;
      if (entry.labelSprite) {
        if (sp.label) {
          const lmat = this._getLabelMaterial(sp.label);
          if (lmat) entry.labelSprite.material = lmat;
        }
        entry.labelSprite.visible = !entry.collected;
      }
      entry.groundRing.visible = !entry.collected;
    }

    for (const [id, entry] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        entry.root.visible = false;
        entry.groundRing.visible = false;
      }
    }
  }

  triggerBloom(x, z) {
    this.bloomRing.position.set(x, 0.08, z);
    this.bloomTimer = 0.75;
  }

  update(nowSec, dt) {
    for (const entry of this.nodes.values()) {
      if (!entry.root.visible) continue;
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
