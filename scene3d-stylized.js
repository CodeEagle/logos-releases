/**
 * 言灵大陆 · 第一性原理 PBR + 手绘矿物颜料调和着色器、双尺度三平面微凹凸与 Voronoi 焦散碧水 (`web-shell/scene3d-stylized.js`)
 *
 * V6.2 对齐 `TypewriterKeyboard/docs/IMAGE_TO_3D_MODELING_SOP.md` 光学铁律：
 * 1. `StylizedMaterialPool` 由塑料卡通 `MeshToonMaterial` 升级为 `MeshStandardMaterial` 五类物理粗糙度/金属度分级
 *    （哑光石灰岩 `0.91` / 温润胡桃木 `0.78` / 透光枝叶 `0.84 + 背光 SSS` / 陶瓦青石板 `0.82` / 锻造黄铜精铁 `0.28 + 0.78`）；
 * 2. 注入双无理数旋转世界坐标微凹凸颗粒 (`uDetailMap`)、水岸湿石毛细浸润裙边、墙根青苔泥土接触 AO 与高饱和玩具原色调和；
 * 3. `createStylizedWaterMesh` 实装浅滩水底卵石高度场、双尺度动态 Voronoi `d2 - d1` 金色阳光焦散与 Beer-Lambert 翡翠深潭吸收。
 */

const LANG_HEX = {
  en: 0xfacc15,
  yue: 0xfb923c,
  ja: 0x34d399,
  zh: 0x38bdf8,
};

export function createToonRampTexture(THREE) {
  const stops = [76, 94, 118, 146, 174, 198, 222, 242];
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

function createFallbackDetailMap(THREE) {
  const size = 64;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const h1 = Math.sin((x / size) * Math.PI * 16) * Math.cos((y / size) * Math.PI * 16) * 0.12;
      const h2 = Math.sin(((x * 3 + y * 5) / size) * Math.PI * 8) * 0.18;
      const g = Math.max(0, Math.min(255, Math.round((0.5 + h1 + h2) * 255)));
      const o = (y * size + x) * 4;
      data[o] = 128 + Math.round(h1 * 90);
      data[o + 1] = 128 + Math.round(h2 * 90);
      data[o + 2] = 248;
      data[o + 3] = g;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

function classifyPhysicalSurface(THREE, srcMat, windSway, isCharacter = false) {
  const explicit = srcMat.userData?.matClass || "";
  const col = srcMat.color ? srcMat.color.clone() : new THREE.Color(0xffffff);
  const hsl = { h: 0, s: 0, l: 1 };
  col.getHSL(hsl);

  if (isCharacter || explicit === "character") {
    if (typeof srcMat.metalness === "number" && srcMat.metalness > 0.35) {
      return { color: col, roughness: 0.44, metalness: 0.48, envMapIntensity: 0.42, foliageSss: 0.0, microNormalStrength: 0.0, cls: "c" };
    }
    return { color: col, roughness: 0.88, metalness: 0.0, envMapIntensity: 0.22, foliageSss: 0.0, microNormalStrength: 0.0, cls: "c" };
  }

  // 压制 KayKit 高饱和塑料原色，向自然矿物/植物颜料靠拢
  if (hsl.s > 0.56 && explicit !== "emissive") {
    const tamedS = 0.56 + (hsl.s - 0.56) * 0.35;
    const tamedL = Math.min(0.86, Math.max(0.14, hsl.l * 0.96));
    col.setHSL(hsl.h, tamedS, tamedL);
  }

  if (explicit === "metal" || (typeof srcMat.metalness === "number" && srcMat.metalness > 0.35)) {
    return { color: col, roughness: 0.30, metalness: 0.76, envMapIntensity: 0.96, foliageSss: 0.0, microNormalStrength: 0.04, cls: "m" };
  }
  if (explicit === "foliage" || windSway || (hsl.h >= 0.17 && hsl.h <= 0.45 && hsl.s > 0.16)) {
    return { color: col, roughness: 0.84, metalness: 0.0, envMapIntensity: 0.36, foliageSss: 0.32, microNormalStrength: 0.06, cls: "f" };
  }
  if (explicit === "wood" || (hsl.h >= 0.04 && hsl.h <= 0.13 && hsl.l < 0.52 && hsl.s > 0.18)) {
    return { color: col, roughness: 0.78, metalness: 0.02, envMapIntensity: 0.42, foliageSss: 0.0, microNormalStrength: 0.09, cls: "w" };
  }
  if (explicit === "roof" || (hsl.h <= 0.04 || hsl.h >= 0.94 || (hsl.h >= 0.55 && hsl.h <= 0.68 && hsl.l < 0.48))) {
    return { color: col, roughness: 0.82, metalness: 0.03, envMapIntensity: 0.44, foliageSss: 0.0, microNormalStrength: 0.12, cls: "r" };
  }
  return { color: col, roughness: 0.91, metalness: 0.0, envMapIntensity: 0.36, foliageSss: 0.0, microNormalStrength: 0.13, cls: "s" };
}

export class StylizedMaterialPool {
  constructor(THREE, maxAnisotropy = 8, detailNormalMap = null) {
    this.THREE = THREE;
    this.maxAnisotropy = maxAnisotropy;
    this.rampTex = createToonRampTexture(THREE);
    this.detailMap = detailNormalMap || createFallbackDetailMap(THREE);
    this.cache = new Map();
    this.uniforms = {
      uTime: { value: 0 },
      uPlayerPos: { value: new THREE.Vector3(0, 0, 9.5) },
      uMistRadius: { value: 32.0 },
      uMistColor: { value: new THREE.Color(0xdcecf5) },
      uSunTint: { value: new THREE.Color(0xfff5dc) },
      uShadowTint: { value: new THREE.Color(0x52658a) },
      uRimTint: { value: new THREE.Color(0xfef3c7) },
      uSaturation: { value: 1.04 },
      uStylizedMix: { value: 0.52 },
      uWindowGlow: { value: 0.0 },
      uSnowAmount: { value: 0.0 },
      uRainWetness: { value: 0.0 },
      uSkyZenithColor: { value: new THREE.Color(0x236bb8) },
      uSkyHorizonColor: { value: new THREE.Color(0xf9eed2) },
      uDetailMap: { value: this.detailMap },
    };
    this.outlineUniforms = {
      uOutlineWidth: { value: 0.0 },
      uOutlineColor: { value: new THREE.Color(0x2b1e1a) },
    };
    this.sharedOutlineMat = new THREE.MeshBasicMaterial({
      color: 0x2b1e1a,
      side: THREE.BackSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
  }

  setDetailNormalMap(tex) {
    if (!tex) return;
    this.detailMap = tex;
    this.uniforms.uDetailMap.value = tex;
  }

  getStylizedMaterial(srcMat, opts = null) {
    if (!srcMat) return srcMat;
    if (Array.isArray(srcMat)) {
      return srcMat.map((m) => this.getStylizedMaterial(m, opts));
    }
    const { THREE, uniforms } = this;
    const isCharacter = Boolean(opts?.isCharacter || srcMat.userData?.matClass === "character");
    const windSway = Boolean(opts?.windSway || srcMat.userData?.windSway);
    const polyOffset = Number(opts?.polygonOffsetFactor ?? srcMat.userData?.polygonOffsetFactor ?? 0);
    const worldMap = srcMat.userData?.worldMap || null;
    const worldNormalMap = srcMat.userData?.worldNormalMap || null;
    const worldUvScale = Number(srcMat.userData?.worldUvScale || 0.34);
    const phys = classifyPhysicalSurface(THREE, srcMat, windSway, isCharacter);
    const tintHex = typeof opts?.tintHex === "number" ? (opts.tintHex & 0xffffff) : null;
    const tintedColor = tintHex !== null ? phys.color.clone().multiply(new THREE.Color(tintHex)) : phys.color;
    const mapKey = worldMap ? `wmap_${worldMap.uuid}` : srcMat.map ? srcMat.map.uuid : "nomap";
    const wnKey = worldNormalMap ? `wn_${worldNormalMap.uuid}` : srcMat.normalMap ? `n_${srcMat.normalMap.uuid}` : "nonorm";
    const colKey = tintedColor.getHexString();
    const emKey = srcMat.emissive ? srcMat.emissive.getHexString() : "000000";
    const alphaKey = Math.round((srcMat.alphaTest || 0) * 100);
    const isDoubleSide = Boolean(opts?.doubleSide || srcMat.side === THREE.DoubleSide);
    const useVertexColors = Boolean(opts?.vertexColors || srcMat.vertexColors);
    const sideKey = isDoubleSide ? "ds" : "fs";
    const vcKey = useVertexColors ? "vc" : "nc";
    const key = `${mapKey}_${wnKey}_${colKey}_${emKey}_${phys.cls}_${srcMat.transparent ? "t" : "o"}_${alphaKey}_${sideKey}_${vcKey}_${windSway ? "w" : "s"}_${polyOffset}`;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const isCutout = (srcMat.alphaTest || 0) > 0.05;
    if (srcMat.map) {
      if (this.maxAnisotropy > 1) {
        srcMat.map.anisotropy = Math.max(srcMat.map.anisotropy || 1, this.maxAnisotropy);
      }
      if (!srcMat.map.isDataTexture && (srcMat.map.minFilter !== THREE.LinearMipmapLinearFilter || srcMat.map.magFilter !== THREE.LinearFilter)) {
        srcMat.map.minFilter = THREE.LinearMipmapLinearFilter;
        srcMat.map.magFilter = THREE.LinearFilter;
        srcMat.map.generateMipmaps = true;
        srcMat.map.needsUpdate = true;
      }
    }
    if (srcMat.normalMap && this.maxAnisotropy > 1) {
      srcMat.normalMap.anisotropy = Math.max(srcMat.normalMap.anisotropy || 1, this.maxAnisotropy);
    }

    const pbr = new THREE.MeshStandardMaterial({
      color: tintedColor,
      map: worldMap ? null : srcMat.map || null,
      normalMap: worldNormalMap ? null : srcMat.normalMap || null,
      vertexColors: useVertexColors,
      roughness: isCutout
        ? 0.78
        : isCharacter
          ? (opts?.roughness ?? srcMat.userData?.roughness ?? phys.roughness)
          : (opts?.roughness ?? srcMat.userData?.roughness ?? (srcMat.roughness != null && srcMat.roughness < 0.35 ? srcMat.roughness : phys.roughness)),
      metalness: opts?.metalness ?? srcMat.userData?.metalness ?? (typeof srcMat.metalness === "number" && srcMat.metalness > 0.15 ? srcMat.metalness : phys.metalness),
      envMapIntensity: phys.envMapIntensity,
      emissive: srcMat.emissive ? srcMat.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: srcMat.emissiveIntensity ?? 1.0,
      transparent: Boolean(srcMat.transparent),
      opacity: srcMat.opacity ?? 1,
      alphaTest: srcMat.alphaTest ?? 0,
      side: isDoubleSide ? THREE.DoubleSide : (srcMat.side ?? THREE.FrontSide),
      polygonOffset: polyOffset !== 0 || Boolean(srcMat.polygonOffset),
      polygonOffsetFactor: polyOffset !== 0 ? polyOffset : (srcMat.polygonOffsetFactor || 0),
      polygonOffsetUnits: polyOffset !== 0 ? polyOffset * 2 : (srcMat.polygonOffsetUnits || 0),
    });
    if (pbr.normalMap) {
      pbr.normalScale.set(0.76, 0.76);
    }

    const foliageSss = phys.foliageSss;
    const microNormalStrength = phys.microNormalStrength;
    const isMetalClass = phys.cls === "m" ? 1.0 : 0.0;
    const isCharCls = phys.cls === "c";
    pbr.onBeforeCompile = (shader) => {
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
      shader.uniforms.uDetailMap = uniforms.uDetailMap;
      shader.uniforms.uFoliageSss = { value: foliageSss };
      shader.uniforms.uMicroNormalStrength = { value: microNormalStrength };
      shader.uniforms.uIsMetal = { value: isMetalClass };
      if (worldMap || worldNormalMap) {
        shader.uniforms.uWorldUvScale = { value: worldUvScale };
      }
      if (worldMap) shader.uniforms.uWorldMap = { value: worldMap };
      if (worldNormalMap) shader.uniforms.uWorldNormalMap = { value: worldNormalMap };

      const windVertPatch = windSway
        ? `
          vec4 swayOrigin = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            swayOrigin = instanceMatrix * swayOrigin;
          #endif
          float swayFlex = clamp(transformed.y * 0.48, 0.0, 1.35);
          float swayPhase = uTime * 1.85 + swayOrigin.x * 0.43 + swayOrigin.z * 0.37;
          transformed.x += sin(swayPhase) * 0.042 * swayFlex;
          transformed.z += cos(swayPhase * 0.84) * 0.030 * swayFlex;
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
          vec3 logosWorldN = mat3( modelMatrix ) * logosLocalNormal;
          vLogosWorldNormal = normalize( logosWorldN + vec3( 0.0, 1e-5, 0.0 ) );
          `,
        );

      const worldHeader =
        (worldMap || worldNormalMap ? "uniform float uWorldUvScale;\n" : "") +
        (worldMap ? "uniform sampler2D uWorldMap;\n" : "") +
        (worldNormalMap ? "uniform sampler2D uWorldNormalMap;\n" : "");

      const mapFragmentPatch = worldMap
        ? `
          #include <map_fragment>
          vec4 wTile = texture2D(uWorldMap, vLogosWorldPos.xz * uWorldUvScale);
          diffuseColor.rgb *= wTile.rgb;
        `
        : "#include <map_fragment>";

      const roughnessPatch = isCharCls
        ? "#include <roughnessmap_fragment>"
        : `
            #include <roughnessmap_fragment>
            vec2 triCoordBase = vLogosWorldPos.xz + vec2(vLogosWorldPos.y * 0.67, -vLogosWorldPos.y * 0.53);
            mat2 rotA = mat2(0.9171, -0.3986, 0.3986, 0.9171);
            mat2 rotB = mat2(0.4266, 0.9044, -0.9044, 0.4266);
            vec4 detA = texture2D(uDetailMap, (rotA * triCoordBase) * 0.72);
            vec4 detB = texture2D(uDetailMap, (rotB * triCoordBase) * 0.27);
            float microHeight = detA.a * 0.62 + detB.a * 0.38;
            float canalWetSkirt = (1.0 - smoothstep(4.02, 4.95, abs(vLogosWorldPos.z))) * (1.0 - smoothstep(-0.08, 0.34, vLogosWorldPos.y));
            ${
              worldNormalMap
                ? `
            vec4 wnSample = texture2D(uWorldNormalMap, vLogosWorldPos.xz * uWorldUvScale);
            float puddleMask = wnSample.a;
            `
                : `
            float puddleMask = smoothstep(0.45, 0.86, sin(vLogosWorldPos.x * 0.85 + 0.4) * cos(vLogosWorldPos.z * 0.82 - 0.3) * 0.5 + 0.5);
            `
            }
            float facetWear = smoothstep(0.28, 0.82, microHeight);
            if (uIsMetal > 0.5) {
              roughnessFactor = clamp(roughnessFactor + (0.5 - microHeight) * 0.12, 0.18, 0.44);
            } else if (uFoliageSss > 0.01) {
              roughnessFactor = clamp(mix(0.92, 0.72, facetWear), 0.68, 0.96);
            } else {
              float seamMask = ${worldNormalMap ? "smoothstep(0.20, 0.78, 1.0 - puddleMask)" : "facetWear"};
              float dryCrevice = mix(0.94, clamp(roughnessFactor - 0.22, 0.52, 0.78), seamMask * (0.45 + 0.55 * facetWear));
              roughnessFactor = mix(roughnessFactor, dryCrevice, 0.88);
            }
            float upSurfRough = smoothstep(0.55, 0.92, vLogosWorldNormal.y * (gl_FrontFacing ? 1.0 : -1.0));
            float rainRoughPool = clamp(uRainWetness * (0.25 + 0.75 * puddleMask) * upSurfRough, 0.0, 0.88);
            float wetMod = clamp(max(canalWetSkirt * 0.68, rainRoughPool), 0.0, 0.90);
            roughnessFactor = mix(roughnessFactor, mix(0.52, 0.26, puddleMask), wetMod * 0.72);
            `;

      const normalPatch = isCharCls
        ? "#include <normal_fragment_maps>"
        : `
            #include <normal_fragment_maps>
            vec2 microN = ((detA.xy * 2.0 - 1.0) * 0.62 + (detB.xy * 2.0 - 1.0) * 0.38) * uMicroNormalStrength;
            ${worldNormalMap ? "microN += (wnSample.xy * 2.0 - 1.0) * (uMicroNormalStrength * 1.15);" : ""}
            normal = normalize(normal + vec3(microN.x, microN.y, 0.0));
            `;

      const opaquePatch = isCharCls
        ? `
            vec3 frontWorldN = normalize(vLogosWorldNormal + vec3(0.0, 1e-5, 0.0)) * (gl_FrontFacing ? 1.0 : -1.0);
            float lumaBase = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.06);
            float lumaOut = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
            float lightRatio = clamp(lumaOut / lumaBase, 0.0, 1.55);
            float celRamp = smoothstep(0.18, 0.86, lightRatio);
            vec3 shadowCel = diffuseColor.rgb * mix(vec3(1.0), uShadowTint, 0.55);
            vec3 litCel = diffuseColor.rgb * uSunTint * 1.03;
            vec3 warmCoolWash = mix(shadowCel, litCel, celRamp);
            vec3 viewDirW = normalize(cameraPosition - vLogosWorldPos);
            float fresnelSoft = pow(clamp(1.0 - max(dot(frontWorldN, viewDirW), 0.0), 0.0, 1.0), 4.0);
            warmCoolWash += uRimTint * fresnelSoft * smoothstep(0.32, 1.05, lightRatio) * 0.05;
            float skyBounce = smoothstep(0.0, 0.85, frontWorldN.y) * (1.0 - smoothstep(0.32, 0.88, lightRatio));
            warmCoolWash += uSkyHorizonColor * skyBounce * 0.04;
            vec3 blended = mix(outgoingLight, mix(outgoingLight, warmCoolWash, 0.36) + totalEmissiveRadiance * 0.35, uStylizedMix * 0.75);
            float gray = dot(blended, vec3(0.2126, 0.7152, 0.0722));
            blended = mix(vec3(gray), blended, uSaturation);
            float chunkDist = length(vLogosWorldPos.xz - uPlayerPos.xz);
            float aerialMist = smoothstep(uMistRadius * 0.88, uMistRadius * 1.62, chunkDist);
            float horizonMist = smoothstep(68.0, 142.0, chunkDist);
            outgoingLight = mix(blended, uMistColor, max(aerialMist * 0.30, horizonMist * 0.68));
            #include <opaque_fragment>
            `
        : `
            vec3 frontWorldN = normalize(vLogosWorldNormal) * (gl_FrontFacing ? 1.0 : -1.0);
            float grainA = detA.a;
            float grainB = detB.a;
            float mineralGrain = mix(0.94, 1.06, grainA * 0.62 + grainB * 0.38);
            outgoingLight *= mineralGrain;

            // 墙根接触 AO 与运河岸线毛细湿润渐变，增强微缩沙盘接地感
            float vertFace = 1.0 - smoothstep(0.35, 0.78, abs(frontWorldN.y));
            float baseContactAo = mix(0.66, 1.03, smoothstep(0.0, 2.2, vLogosWorldPos.y));
            outgoingLight *= mix(1.0, baseContactAo, vertFace * 0.88);
            outgoingLight *= mix(1.0, 0.66, clamp(canalWetSkirt, 0.0, 1.0));

            ${
              worldNormalMap
                ? `
            vec2 wnPerturb = (wnSample.xy * 2.0 - 1.0) * 0.28;
            vec3 perturbedWorldN = normalize(vec3(frontWorldN.x + wnPerturb.x, frontWorldN.y, frontWorldN.z + wnPerturb.y));
            float mortarShade = mix(0.82, 1.04, smoothstep(0.22, 0.78, 1.0 - puddleMask));
            outgoingLight *= mortarShade;
            `
                : `
            vec3 perturbedWorldN = frontWorldN;
            `
            }

            // 方向 A 清透赛璐珞二阶柔边明暗交界（暖奶油日光 × 清透冷紫蓝阴影）
            float lumaBase = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.06);
            float lumaOut = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
            float lightRatio = clamp(lumaOut / lumaBase, 0.0, 1.65);
            float celRamp = mix(smoothstep(0.22, 0.88, lightRatio), smoothstep(0.35, 0.52, lightRatio), 0.62);
            vec3 shadowCel = diffuseColor.rgb * uShadowTint * 1.02;
            vec3 litCel = diffuseColor.rgb * uSunTint * 1.06;
            vec3 warmCoolWash = mix(shadowCel, litCel, celRamp);
            vec3 viewDirW = normalize(cameraPosition - vLogosWorldPos);
            vec3 approxSunDir = normalize(vec3(-0.46, 0.64, 0.48));
            if (uFoliageSss > 0.01) {
              float backSun = pow(clamp(dot(-viewDirW, approxSunDir) * 0.5 + 0.5, 0.0, 1.0), 2.4);
              float canopyLift = smoothstep(0.3, 4.5, vLogosWorldPos.y);
              outgoingLight += diffuseColor.rgb * vec3(1.18, 1.12, 0.58) * (uFoliageSss * backSun * (0.45 + 0.55 * canopyLift));
            }

            float fresnelSoft = pow(clamp(1.0 - max(dot(perturbedWorldN, viewDirW), 0.0), 0.0, 1.0), 3.6);
            warmCoolWash += uRimTint * fresnelSoft * smoothstep(0.28, 1.05, lightRatio) * 0.16;
            float skyBounce = smoothstep(0.0, 0.85, perturbedWorldN.y) * (1.0 - smoothstep(0.32, 0.88, lightRatio));
            warmCoolWash += uSkyHorizonColor * skyBounce * 0.05;

            if (uRainWetness > 0.01 && uSnowAmount < 0.35) {
              float upSurface = smoothstep(0.55, 0.92, perturbedWorldN.y);
              float wetPool = clamp(uRainWetness * (0.25 + 0.75 * puddleMask) * upSurface, 0.0, 0.88);
              vec3 skyIbl = mix(uSkyHorizonColor, uSkyZenithColor, clamp(0.25 + fresnelSoft * 0.65, 0.0, 1.0));
              vec3 warmLampBounce = vec3(1.0, 0.76, 0.34) * (uWindowGlow * 0.45);
              outgoingLight = mix(outgoingLight * mix(1.0, 0.74, wetPool * 0.6), skyIbl * 0.82 + warmLampBounce, wetPool * (0.18 + 0.48 * fresnelSoft));
            }

            if (uSnowAmount > 0.01) {
              float snowCap = smoothstep(0.46, 0.86, perturbedWorldN.y + (grainA - 0.5) * 0.18) * uSnowAmount;
              vec3 snowCol = mix(vec3(0.76, 0.84, 0.94), vec3(0.96, 0.98, 1.0), smoothstep(0.25, 0.88, lightRatio));
              outgoingLight = mix(outgoingLight, snowCol, snowCap * 0.86);
            }

            // 傍晚屋舍窗户暖琥珀透光
            float winBlueMask = step(diffuseColor.r * 1.03, diffuseColor.b) * (1.0 - smoothstep(0.16, 0.42, lumaBase));
            float winWallMask = smoothstep(0.65, 1.15, vLogosWorldPos.y) * (1.0 - step(0.58, abs(frontWorldN.y)));
            float winFlicker = 0.94 + 0.06 * sin(uTime * 3.1 + vLogosWorldPos.x * 1.9 + vLogosWorldPos.z * 1.7);
            vec3 winRadiance = vec3(1.0, 0.76, 0.32) * (uWindowGlow * winBlueMask * winWallMask * winFlicker * 1.55);

            vec3 blended = mix(outgoingLight, mix(outgoingLight, warmCoolWash * mineralGrain, 0.48) + totalEmissiveRadiance * 0.35, uStylizedMix) + winRadiance;
            float gray = dot(blended, vec3(0.2126, 0.7152, 0.0722));
            blended = mix(vec3(gray), blended, uSaturation);

            float chunkDist = length(vLogosWorldPos.xz - uPlayerPos.xz);
            float aerialMist = smoothstep(uMistRadius * 0.88, uMistRadius * 1.62, chunkDist);
            float horizonMist = smoothstep(68.0, 142.0, chunkDist);
            outgoingLight = mix(blended, uMistColor, max(aerialMist * 0.36, horizonMist * 0.72));
            #include <opaque_fragment>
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
        uniform sampler2D uDetailMap;
        uniform float uFoliageSss;
        uniform float uMicroNormalStrength;
        uniform float uIsMetal;
        varying vec3 vLogosWorldPos;
        varying vec3 vLogosWorldNormal;
        ` +
        shader.fragmentShader
          .replace("#include <map_fragment>", mapFragmentPatch)
          .replace("#include <roughnessmap_fragment>", roughnessPatch)
          .replace("#include <normal_fragment_maps>", normalPatch)
          .replace("#include <opaque_fragment>", opaquePatch);
    };
    pbr.customProgramCacheKey = () =>
      `logos-pbr-v72-${phys.cls}-${worldMap ? 1 : 0}-${worldNormalMap ? 1 : 0}-${windSway ? 1 : 0}-${useVertexColors ? 1 : 0}`;
    this.cache.set(key, pbr);
    return pbr;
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
    uZenith: { value: new THREE.Color(0x236bb8) },
    uMid: { value: new THREE.Color(0x72c2eb) },
    uHorizon: { value: new THREE.Color(0xf9eed2) },
    uSunDir: { value: new THREE.Vector3(-0.48, 0.56, 0.46).normalize() },
    uSunGlow: { value: new THREE.Color(0xfff8e6) },
    uCloudTop: { value: new THREE.Color(0xfffdf7) },
    uCloudShade: { value: new THREE.Color(0xb8cfe8) },
    uTime: { value: 0 },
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
      uniform vec3 uCloudTop;
      uniform vec3 uCloudShade;
      uniform float uTime;
      varying vec3 vWorldDir;

      float skyHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float skyNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), u.x),
          mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float skyFbm(vec2 p) {
        float v = 0.0;
        float a = 0.54;
        for (int i = 0; i < 3; i++) {
          v += a * skyNoise(p);
          p = mat2(0.8, 0.6, -0.6, 0.8) * p * 2.04;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec3 dir = normalize(vWorldDir);
        float elev = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.0, 0.075, elev));
        col = mix(col, uZenith, smoothstep(0.065, 0.26, elev));
        float sunDot = max(dot(dir, uSunDir), 0.0);
        col += uSunGlow * (pow(sunDot, 36.0) * 0.34 + pow(sunDot, 6.0) * 0.08);

        if (dir.y > 0.03) {
          vec2 cloudUv = dir.xz / (dir.y + 0.18) * 1.42 + vec2(uTime * 0.012, -uTime * 0.006);
          float baseN = skyFbm(cloudUv);
          float detailN = skyNoise(cloudUv * 2.3 + vec2(4.2, -2.7));
          float cloudMask = smoothstep(0.49, 0.78, baseN * 0.78 + detailN * 0.26);
          float horizonFade = smoothstep(0.035, 0.19, dir.y) * smoothstep(0.92, 0.25, dir.y);
          float litShade = clamp(smoothstep(0.32, 0.72, baseN) * 0.65 + pow(sunDot, 3.0) * 0.45, 0.0, 1.0);
          vec3 cloudCol = mix(uCloudShade, uCloudTop * (1.0 + pow(sunDot, 12.0) * 0.14), litShade);
          col = mix(col, cloudCol, cloudMask * horizonFade * 0.82);
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(235, 28, 18), skyMat);
  skyDome.frustumCulled = false;

  const group = new THREE.Group();
  group.add(skyDome);

  return {
    group,
    clouds: skyDome,
    skyUniforms,
    puffUniforms: skyUniforms,
    spinClouds(_artStyle, nowSec) {
      skyUniforms.uTime.value = nowSec;
    },
  };
}

export function createStylizedWaterMesh(THREE, width = 47.6, depth = 8.6) {
  const uniforms = {
    uTime: { value: 0 },
    uRainIntensity: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x0b5856) },
    uShallowColor: { value: new THREE.Color(0x2d9486) },
    uFoamColor: { value: new THREE.Color(0xf2fbf7) },
    uSkyZenith: { value: new THREE.Color(0x236bb8) },
    uSkyHorizon: { value: new THREE.Color(0xf9eed2) },
  };
  const geo = new THREE.PlaneGeometry(width, depth, Math.max(16, Math.round(width * 0.8)), 12);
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
        p.z += sin(p.x * 0.62 + uTime * 1.85) * 0.028 + cos(p.y * 1.25 + uTime * 1.45) * 0.018;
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

      vec2 hash22(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      float waterHash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }

      float waterNoise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(waterHash(i), waterHash(i + vec2(1.0, 0.0)), u.x),
          mix(waterHash(i + vec2(0.0, 1.0)), waterHash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float organicCaustic(vec2 x, float timeShift) {
        float w1 = waterNoise(x * 1.15 + vec2(timeShift * 0.28, -timeShift * 0.19));
        float w2 = waterNoise(mat2(0.8, 0.6, -0.6, 0.8) * x * 1.75 - vec2(timeShift * 0.22, timeShift * 0.26));
        float ridge = 1.0 - abs(w1 - w2) * 2.2;
        return pow(clamp(ridge, 0.0, 1.0), 3.6);
      }

      float pebbleRelief(vec2 xz) {
        vec2 p = xz * 2.8;
        vec2 cell = floor(p);
        vec2 f = fract(p) - 0.5;
        vec2 h = hash22(cell);
        vec2 off = (h - 0.5) * 0.36;
        float r = length((f - off) * vec2(1.0, 1.25));
        float dome = clamp(1.0 - r * 2.35, 0.0, 1.0);
        return dome * dome * (0.65 + 0.35 * h.x);
      }

      void main() {
        float bankDist = clamp(abs(vWPos.z) / 4.25, 0.0, 1.0);
        float shallowFactor = smoothstep(0.32, 0.98, bankDist);
        float depthMeters = mix(2.15, 0.22, shallowFactor);

        // 有机多频自然波纹法线与真实 Schlick 菲涅尔反射
        vec2 flowA = vWPos.xz * 1.15 + vec2(-uTime * 0.28, uTime * 0.12);
        vec2 flowB = vWPos.xz * 2.35 + vec2(uTime * 0.21, uTime * 0.24);
        float wx1 = (waterNoise(flowA) - 0.5) * 0.14 + (waterNoise(flowB) - 0.5) * 0.09;
        float wz1 = (waterNoise(flowA + vec2(3.1, 7.4)) - 0.5) * 0.14 + (waterNoise(flowB - vec2(5.2, 1.8)) - 0.5) * 0.09;
        vec3 wNorm = normalize(vec3(wx1, 1.0, wz1));
        vec3 viewDir = normalize(vViewVec);
        float fresnel = 0.04 + 0.96 * pow(clamp(1.0 - max(dot(wNorm, viewDir), 0.0), 0.0, 1.0), 4.0);

        vec2 refractXz = vWPos.xz + wNorm.xz * (0.28 * depthMeters);
        float peb = pebbleRelief(refractXz);
        float pebFine = pebbleRelief(refractXz * 1.9 + vec2(3.7, 1.9));
        vec3 pebbleAlbedo = mix(vec3(0.28, 0.32, 0.22), vec3(0.62, 0.58, 0.44), peb * 0.65 + pebFine * 0.35);

        float caustics = (organicCaustic(refractXz * 0.95, uTime) * 0.65 + organicCaustic(refractXz * 1.65 + vec2(2.3, -1.7), uTime * 1.2) * 0.45) * (1.0 - uRainIntensity * 0.65);

        float underBridgeShadow = (1.0 - smoothstep(3.8, 5.8, abs(vWPos.x))) * 0.56;
        caustics *= (1.0 - underBridgeShadow * 0.80);

        vec3 beerOneWay = exp(-depthMeters * vec3(2.05, 0.32, 0.42));
        vec3 beerRoundTrip = beerOneWay * beerOneWay;
        vec3 bedLit = pebbleAlbedo * beerRoundTrip + vec3(0.42, 0.96, 0.78) * (caustics * (0.34 + 0.66 * shallowFactor));
        vec3 volumeWater = mix(uDeepColor, uShallowColor, shallowFactor * 0.68);
        vec3 subSurface = volumeWater * (vec3(1.0) - beerRoundTrip * 0.55) + bedLit * (0.38 + 0.62 * shallowFactor);
        subSurface *= (1.0 - underBridgeShadow * 0.46);

        vec3 skyRefl = mix(uSkyHorizon * 0.88, uSkyZenith, clamp(viewDir.y * 0.85 + 0.32, 0.0, 1.0));
        vec3 col = mix(subSurface, skyRefl, clamp(fresnel * 0.42, 0.0, 0.46));

        vec3 sunDir = normalize(vec3(-0.46, 0.64, 0.48));
        vec3 halfDir = normalize(sunDir + viewDir);
        float specGlint = pow(max(dot(wNorm, halfDir), 0.0), 140.0) * (1.0 - uRainIntensity * 0.7) * (1.0 - underBridgeShadow);
        float crestSparkle = pow(max(0.0, sin(vWPos.x * 2.9 - uTime * 2.4) * cos(vWPos.z * 3.1 + uTime * 1.8)), 10.0) * (1.0 - uRainIntensity * 0.75) * (1.0 - underBridgeShadow);
        col += vec3(0.95, 0.99, 0.90) * (specGlint * 1.15 + crestSparkle * 0.16);

        float shoreFoam = smoothstep(0.92, 0.995, bankDist + sin(vWPos.x * 2.6 + uTime * 2.2) * 0.02) * 0.28;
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
            rainRing += (1.0 - smoothstep(0.0, 0.036, abs(d - rad))) * (1.0 - life);
          }
        }
        float foamMix = clamp(shoreFoam + rainRing * uRainIntensity * 0.85, 0.0, 0.92);
        vec3 finalCol = mix(col, uFoamColor, foamMix);
        float alpha = mix(0.95, 0.80, shallowFactor * 0.75);
        gl_FragColor = vec4(finalCol, alpha);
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
    this.maxLabelCache = 8;
    this._cleanMode = false;
    this.sharedOrbGeo = new THREE.OctahedronGeometry(0.32, 1);
    this.sharedStripGeo = new THREE.PlaneGeometry(0.16, 0.58);
    this.sharedRingGeo = new THREE.RingGeometry(0.45, 0.62, 24);
    this.sharedProxyGeo = new THREE.CylinderGeometry(0.68, 0.68, 1.85, 8);
    this.sharedProxyMat = new THREE.MeshBasicMaterial();
    this.sharedStripMat = new THREE.MeshBasicMaterial({
      color: 0xfffbeb,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
    });
    this.orbStateMats = new Map();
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

  _getOrbStateMats(lang, collected) {
    const key = `${lang}_${collected ? 1 : 0}`;
    const hit = this.orbStateMats.get(key);
    if (hit) return hit;
    const { THREE } = this;
    const hex = LANG_HEX[lang] || 0xfacc15;
    const entry = {
      coreMat: new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: collected ? 0.32 : 0.96,
      }),
      haloMat: new THREE.SpriteMaterial({
        map: this.glowTex,
        color: hex,
        transparent: true,
        opacity: collected ? 0.22 : 0.82,
        blending: THREE.AdditiveBlending,
      }),
      ringMat: new THREE.MeshBasicMaterial({
        color: hex,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      }),
    };
    this.orbStateMats.set(key, entry);
    return entry;
  }

  _getLabelMaterial(label) {
    if (!label || typeof document === "undefined") return null;
    if (this.labelMatCache.has(label)) {
      const hit = this.labelMatCache.get(label);
      this.labelMatCache.delete(label);
      this.labelMatCache.set(label, hit);
      return hit;
    }
    const cvs = document.createElement("canvas");
    cvs.width = 768;
    cvs.height = 176;
    const ctx = cvs.getContext("2d");
    if (!ctx) return null;
    const pGrad = ctx.createLinearGradient(36, 22, 732, 154);
    pGrad.addColorStop(0, "#f5e4be");
    pGrad.addColorStop(0.5, "#fcf3dc");
    pGrad.addColorStop(1, "#e8cda0");
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = "#422512";
    ctx.lineWidth = 6;
    ctx.fillRect(40, 26, 688, 124);
    ctx.strokeRect(40, 26, 688, 124);
    ctx.strokeStyle = "#b48335";
    ctx.lineWidth = 3;
    ctx.strokeRect(50, 36, 668, 104);
    for (const rx of [14, 728]) {
      ctx.fillStyle = "#5c351c";
      ctx.fillRect(rx, 14, 26, 148);
      ctx.strokeStyle = "#29160b";
      ctx.lineWidth = 4;
      ctx.strokeRect(rx, 14, 26, 148);
      ctx.fillStyle = "#d9a84e";
      ctx.fillRect(rx - 2, 14, 30, 16);
      ctx.fillRect(rx - 2, 146, 30, 16);
    }
    ctx.beginPath();
    ctx.arc(694, 126, 14, 0, Math.PI * 2);
    ctx.fillStyle = "#b91c1c";
    ctx.fill();
    ctx.fillStyle = "#1E1008";
    ctx.font = '700 42px -apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(label).slice(0, 19), 382, 89);
    const tex = new this.THREE.CanvasTexture(cvs);
    tex.generateMipmaps = false;
    tex.minFilter = this.THREE.LinearFilter;
    tex.magFilter = this.THREE.LinearFilter;
    tex.colorSpace = this.THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    const mat = new this.THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    this.labelMatCache.set(label, mat);
    if (this.labelMatCache.size > this.maxLabelCache) {
      const oldestKey = this.labelMatCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldMat = this.labelMatCache.get(oldestKey);
        this.labelMatCache.delete(oldestKey);
        oldMat?.map?.dispose?.();
        oldMat?.dispose?.();
      }
    }
    return mat;
  }

  sync(spirits, focusX = 0, focusZ = 9.5) {
    if (!Array.isArray(spirits)) return;
    const { THREE } = this;
    const fx = Number.isFinite(focusX) ? focusX : 0;
    const fz = Number.isFinite(focusZ) ? focusZ : 9.5;
    const activeIds = new Set();
    for (const sp of spirits) {
      activeIds.add(sp.id);
      const isCollected = Boolean(sp.collected);
      const showLabel =
        !isCollected && !this._cleanMode && Math.hypot((sp.x || 0) - fx, (sp.z || 0) - fz) <= 24.0;
      const stateMats = this._getOrbStateMats(sp.lang, isCollected);
      let entry = this.nodes.get(sp.id);
      if (!entry) {
        const root = new THREE.Group();
        root.position.set(sp.x, 1.35, sp.z);

        const core = new THREE.Mesh(this.sharedOrbGeo, stateMats.coreMat);
        root.add(core);

        const strip = new THREE.Mesh(this.sharedStripGeo, this.sharedStripMat);
        strip.position.y = -0.52;
        root.add(strip);

        const proxyHit = new THREE.Mesh(this.sharedProxyGeo, this.sharedProxyMat);
        proxyHit.position.y = 0.05;
        proxyHit.layers.set(1);
        proxyHit.userData = { spiritId: sp.id };
        this.clickableTargets.push(proxyHit);
        root.add(proxyHit);

        const halo = new THREE.Sprite(stateMats.haloMat);
        halo.scale.setScalar(1.38);
        root.add(halo);

        const groundRing = new THREE.Mesh(this.sharedRingGeo, stateMats.ringMat);
        groundRing.rotation.x = -Math.PI / 2;
        groundRing.position.set(sp.x, 0.06, sp.z);
        this.parentGroup.add(groundRing);

        this.parentGroup.add(root);
        entry = {
          root,
          core,
          strip,
          halo,
          labelSprite: null,
          groundRing,
          phase: sp.x * 0.7 + sp.z * 0.5,
          collected: isCollected,
        };
        this.nodes.set(sp.id, entry);
      }
      entry.root.visible = !this._cleanMode;
      entry.collected = isCollected;
      const scale = entry.collected ? 0.45 : 1.0;
      entry.root.scale.setScalar(scale);
      entry.core.material = stateMats.coreMat;
      entry.halo.material = stateMats.haloMat;
      entry.groundRing.material = stateMats.ringMat;
      if (showLabel && sp.label) {
        const lmat = this._getLabelMaterial(sp.label);
        if (lmat) {
          if (!entry.labelSprite) {
            const labelSprite = new THREE.Sprite(lmat);
            labelSprite.position.y = 0.78;
            labelSprite.scale.set(2.35, 0.54, 1);
            labelSprite.userData = { spiritId: sp.id };
            this.clickableTargets.push(labelSprite);
            entry.root.add(labelSprite);
            entry.labelSprite = labelSprite;
          } else {
            entry.labelSprite.material = lmat;
          }
          entry.labelSprite.visible = true;
        }
      } else if (entry.labelSprite) {
        entry.labelSprite.visible = false;
      }
      entry.groundRing.visible = !this._cleanMode && !entry.collected;
    }

    for (const [id, entry] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        entry.root.visible = false;
        entry.groundRing.visible = false;
      }
    }
  }

  setDiagnosticCleanMode(clean) {
    this._cleanMode = Boolean(clean);
    for (const entry of this.nodes.values()) {
      entry.root.visible = !this._cleanMode;
      entry.groundRing.visible = !this._cleanMode && !entry.collected;
      if (entry.labelSprite && this._cleanMode) {
        entry.labelSprite.visible = false;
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
