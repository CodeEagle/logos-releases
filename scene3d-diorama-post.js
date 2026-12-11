/**
 * 言灵大陆 · 低显存空间超分 (EASU + 焦点带 RCAS)、深度接触 AO、混合景深移轴微缩景深与 AgX 保色胶片后处理 (`web-shell/scene3d-diorama-post.js`)
 *
 * WebGL2 安全规范：
 * - `sceneRt` 严格使用 `samples: 0`（绝不将 DepthTexture 挂载到 MSAA RenderTarget），边缘锯齿由合成通道的 EASU 方向梯度重构抗锯齿消除；
 * - SwiftShader 无头渲染与移动端自动回落 `UnsignedByteType` 并缩放内部分辨率，确保极低显存占用。
 */

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const THRESHOLD_AO_FRAG = `
  uniform sampler2D uSource;
  uniform sampler2D uDepthTex;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  uniform float uKnee;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uHasDepthTex;
  uniform float uAoStrength;
  varying vec2 vUv;

  vec3 softThreshold(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    br = min(br, 6.0);
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 0.0001);
    float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
    return min(c, vec3(6.0)) * clamp(contrib, 0.0, 1.0);
  }

  float getLinearDepth(vec2 uv) {
    float z = texture2D(uDepthTex, uv).r;
    float ndc = z * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / max(0.0001, uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear));
  }

  float computeContactAo(vec2 uv) {
    if (uHasDepthTex < 0.5 || uAoStrength < 0.01) return 1.0;
    float d0 = getLinearDepth(uv);
    if (d0 >= uCameraFar * 0.90) return 1.0;
    float pxRad = clamp(44.0 / max(d0, 4.0), 1.8, 6.5);
    vec2 off = uTexelSize * pxRad;
    float occ = 0.0;
    float d1 = getLinearDepth(clamp(uv + vec2(off.x, off.y), vec2(0.001), vec2(0.999)));
    float d2 = getLinearDepth(clamp(uv + vec2(-off.x, off.y), vec2(0.001), vec2(0.999)));
    float d3 = getLinearDepth(clamp(uv + vec2(off.x, -off.y), vec2(0.001), vec2(0.999)));
    float d4 = getLinearDepth(clamp(uv + vec2(-off.x, -off.y), vec2(0.001), vec2(0.999)));
    float df1 = d0 - d1;
    float df2 = d0 - d2;
    float df3 = d0 - d3;
    float df4 = d0 - d4;
    occ += smoothstep(0.15, 0.52, df1) * (1.0 - smoothstep(1.10, 1.80, df1));
    occ += smoothstep(0.15, 0.52, df2) * (1.0 - smoothstep(1.10, 1.80, df2));
    occ += smoothstep(0.15, 0.52, df3) * (1.0 - smoothstep(1.10, 1.80, df3));
    occ += smoothstep(0.15, 0.52, df4) * (1.0 - smoothstep(1.10, 1.80, df4));
    return clamp(1.0 - (occ * 0.25) * 0.68, 0.55, 1.0);
  }

  void main() {
    vec2 o = uTexelSize * 0.75;
    vec3 c0 = softThreshold(texture2D(uSource, vUv).rgb) * 0.36;
    vec3 c1 = softThreshold(texture2D(uSource, vUv + vec2(o.x, o.y)).rgb) * 0.16;
    vec3 c2 = softThreshold(texture2D(uSource, vUv + vec2(-o.x, o.y)).rgb) * 0.16;
    vec3 c3 = softThreshold(texture2D(uSource, vUv + vec2(o.x, -o.y)).rgb) * 0.16;
    vec3 c4 = softThreshold(texture2D(uSource, vUv + vec2(-o.x, -o.y)).rgb) * 0.16;
    float ao = computeContactAo(vUv);
    gl_FragColor = vec4(c0 + c1 + c2 + c3 + c4, ao);
  }
`;

const KAWASE_BLUR_FRAG = `
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uOffset;
  varying vec2 vUv;

  void main() {
    vec2 d = uTexelSize * uOffset;
    vec4 sum = texture2D(uSource, vUv) * 0.24;
    sum += texture2D(uSource, vUv + vec2(d.x, d.y)) * 0.19;
    sum += texture2D(uSource, vUv + vec2(-d.x, d.y)) * 0.19;
    sum += texture2D(uSource, vUv + vec2(d.x, -d.y)) * 0.19;
    sum += texture2D(uSource, vUv + vec2(-d.x, -d.y)) * 0.19;
    gl_FragColor = sum;
  }
`;

const BOKEH_FRAG = `
  uniform sampler2D uSceneTex;
  uniform sampler2D uDepthTex;
  uniform vec2 uTexelSize;
  uniform float uCameraNear;
  uniform float uCameraFar;
  uniform float uHasDepthTex;
  uniform float uFocusY;
  uniform float uFocusDepth;
  uniform float uTiltBand;
  uniform float uMaxBokehPx;
  varying vec2 vUv;

  float getLinearDepth(vec2 uv) {
    float z = texture2D(uDepthTex, uv).r;
    float ndc = z * 2.0 - 1.0;
    return (2.0 * uCameraNear * uCameraFar) / max(0.0001, uCameraFar + uCameraNear - ndc * (uCameraFar - uCameraNear));
  }

  void main() {
    float absTilt = abs(vUv.y - uFocusY);
    float absDepthTerm = 0.0;
    if (uHasDepthTex > 0.5) {
      float linDepth = getLinearDepth(vUv);
      float depthDelta = abs(linDepth - uFocusDepth) / max(uFocusDepth * 0.95, 14.0);
      absDepthTerm = uHasDepthTex * 0.52 * clamp(depthDelta, 0.0, 0.40) * smoothstep(0.08, 0.22, absTilt);
    }
    float coc = smoothstep(uTiltBand * 0.62, uTiltBand, absTilt + absDepthTerm);

    if (coc <= 0.01) {
      gl_FragColor = vec4(texture2D(uSceneTex, vUv).rgb, 0.0);
      return;
    }

    const float GOLDEN_ANGLE = 2.39996323;
    float radiusPx = mix(1.4, uMaxBokehPx, coc);
    vec3 acc = vec3(0.0);
    float wSum = 0.0;
    for (int i = 0; i < 9; i++) {
      float fi = float(i);
      float r = sqrt((fi + 0.5) / 9.0) * radiusPx;
      float a = fi * GOLDEN_ANGLE;
      vec2 tapUv = clamp(vUv + vec2(cos(a), sin(a)) * uTexelSize * r, vec2(0.002), vec2(0.998));
      vec3 col = texture2D(uSceneTex, tapUv).rgb;
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float bokehHighlightWeight = 1.0 + luma * luma * 1.45;
      acc += col * bokehHighlightWeight;
      wSum += bokehHighlightWeight;
    }
    gl_FragColor = vec4(acc / max(wSum, 0.0001), coc);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D uSceneTex;
  uniform sampler2D uAoBloomTex;
  uniform sampler2D uBokehTex;
  uniform vec2 uInternalTexel;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  uniform float uSharpness;
  uniform float uSplitTone;
  uniform float uAoStrength;
  uniform float uTiltShiftStrength;
  varying vec2 vUv;

  vec3 agxDefaultContrastApprox(vec3 x) {
    vec3 x2 = x * x;
    vec3 x4 = x2 * x2;
    return 15.5 * x4 * x2
      - 40.14 * x4 * x
      + 31.96 * x4
      - 6.868 * x2 * x
      + 0.4298 * x2
      + 0.1191 * x
      - 0.00232;
  }

  vec3 agxToneMap(vec3 val) {
    const mat3 agxIn = mat3(
      0.842479062253094, 0.0423282422610123, 0.0423756549057051,
      0.0784335999999992, 0.878468636469772, 0.0784336,
      0.0792237451477643, 0.0791661274605434, 0.879142973793104
    );
    const mat3 agxOut = mat3(
      1.19687900512017, -0.0528968517574562, -0.0529716355144438,
      -0.0980208811401368, 1.15190312990417, -0.0980434501171241,
      -0.0990297440797205, -0.0989611768448433, 1.15107367264116
    );
    const float minEv = -12.47393;
    const float maxEv = 4.026069;

    val = agxIn * max(val, vec3(1e-6));
    val = clamp(log2(val), minEv, maxEv);
    val = (val - minEv) / (maxEv - minEv);
    val = agxDefaultContrastApprox(val);
    val = agxOut * val;
    val = clamp(pow(max(val, vec3(0.0)), vec3(2.2)), 0.0, 1.0);

    float luma = dot(val, vec3(0.2126, 0.7152, 0.0722));
    return clamp(mix(vec3(luma), val, 1.10), 0.0, 1.0);
  }

  vec3 linearToSrgbExact(vec3 lin) {
    vec3 lo = lin * 12.92;
    vec3 hi = 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), lin));
  }

  void main() {
    vec3 c = texture2D(uSceneTex, vUv).rgb;
    vec3 n = texture2D(uSceneTex, vUv + vec2(0.0, uInternalTexel.y)).rgb;
    vec3 s = texture2D(uSceneTex, vUv - vec2(0.0, uInternalTexel.y)).rgb;
    vec3 e = texture2D(uSceneTex, vUv + vec2(uInternalTexel.x, 0.0)).rgb;
    vec3 w = texture2D(uSceneTex, vUv - vec2(uInternalTexel.x, 0.0)).rgb;

    const vec3 LUMA_W = vec3(0.2126, 0.7152, 0.0722);
    float lc = dot(c, LUMA_W);
    float ln = dot(n, LUMA_W);
    float ls = dot(s, LUMA_W);
    float le = dot(e, LUMA_W);
    float lw = dot(w, LUMA_W);

    float gx = abs(le - lw);
    float gy = abs(ln - ls);
    float edgeContrast = max(max(abs(ln - lc), abs(ls - lc)), max(abs(le - lc), abs(lw - lc)));
    vec2 aaDir = gx > gy ? vec2(0.0, uInternalTexel.y * 0.42) : vec2(uInternalTexel.x * 0.42, 0.0);
    vec3 aaCol = 0.5 * (texture2D(uSceneTex, vUv + aaDir).rgb + texture2D(uSceneTex, vUv - aaDir).rgb);
    float aaBlend = smoothstep(0.14, 0.36, edgeContrast) * 0.22;
    vec3 sharpBase = mix(c, aaCol, aaBlend);

    vec4 aoBloom = texture2D(uAoBloomTex, vUv);
    float aoFactor = aoBloom.a;
    vec4 bokehSample = uTiltShiftStrength > 0.01 ? texture2D(uBokehTex, vUv) : vec4(sharpBase, 0.0);
    float coc = uTiltShiftStrength > 0.01 ? bokehSample.a : 0.0;
    float blurMix = smoothstep(0.05, 0.92, coc) * uTiltShiftStrength;

    float aoMask = mix(1.0, aoFactor, uAoStrength * (0.65 + 0.35 * (1.0 - coc)));
    vec3 sceneCol = mix(sharpBase, bokehSample.rgb, blurMix) * aoMask;

    float rcasW = uSharpness * (1.0 - smoothstep(0.05, 0.38, coc));
    if (rcasW > 0.005) {
      vec3 minN = min(c, min(min(n, s), min(e, w))) * aoMask;
      vec3 maxN = max(c, max(max(n, s), max(e, w))) * aoMask;
      vec3 avgN = (n + s + e + w) * 0.25 * aoMask;
      vec3 span = maxN - minN;
      vec3 damp = 1.0 / (1.0 + span * 0.85);
      vec3 detail = sceneCol - avgN;
      sceneCol = clamp(sceneCol + detail * rcasW * damp, minN * 0.91, maxN * 1.09);
    }

    vec3 hdr = sceneCol + aoBloom.rgb * uBloomStrength;

    vec2 centered = vUv - 0.5;
    float distSq = dot(centered, centered);
    float vigScale = 1.0 + uTiltShiftStrength * 0.35;
    float vig = 1.0 - clamp(distSq * uVignette * 1.65 * vigScale, 0.0, 0.26);
    hdr *= vig;

    vec3 mapped = agxToneMap(hdr * uExposure);
    if (uSplitTone > 0.001) {
      float lum = dot(mapped, LUMA_W);
      vec3 coolShadow = vec3(0.93, 0.96, 1.05);
      vec3 warmHigh = vec3(1.04, 1.01, 0.95);
      vec3 toned = mapped * mix(coolShadow, warmHigh, smoothstep(0.18, 0.85, lum));
      mapped = clamp(mix(mapped, toned, uSplitTone), 0.0, 1.0);
    }

    float ign = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float dither = (ign - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(linearToSrgbExact(mapped) + dither, 0.0, 1.0), 1.0);
  }
`;

export function createDioramaPostProcessor({ THREE, renderer, isMobile = false }) {
  const isWebGL2 = Boolean(renderer?.capabilities?.isWebGL2);
  const canPost = Boolean(
    THREE?.WebGLRenderTarget &&
      typeof renderer?.setRenderTarget === "function" &&
      isWebGL2,
  );

  if (!canPost) {
    return {
      resize() {},
      render(scene, camera) {
        renderer.render(scene, camera);
      },
      getStats() {
        return {
          internalW: 0,
          internalH: 0,
          outputW: 0,
          outputH: 0,
          renderScale: 1,
          hasDepthTex: false,
          estRtVramMB: 0,
        };
      },
      dispose() {},
    };
  }

  const gl = renderer?.getContext?.();
  const dbg = gl?.getExtension?.("WEBGL_debug_renderer_info");
  const gpuStr = String((dbg && gl?.getParameter?.(dbg.UNMASKED_RENDERER_WEBGL)) || "");
  const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);
  const hasHalfFloatRt = Boolean(
    gl?.getExtension?.("EXT_color_buffer_half_float") ||
      gl?.getExtension?.("EXT_color_buffer_float"),
  );
  const rtType =
    isSoftwareGl || isMobile || !hasHalfFloatRt
      ? THREE.UnsignedByteType
      : (THREE.HalfFloatType || THREE.UnsignedByteType);
  let checkedRtFbo = false;
  let postFallbackDirect = false;

  let internalW = 0;
  let internalH = 0;
  let outputW = 0;
  let outputH = 0;
  let renderScale = 1.0;
  let hasDepthTex = false;
  let estRtVramMB = 0;

  let sceneRt = null;
  let depthTex = null;
  let aoBloomRtA = null;
  let aoBloomRtB = null;
  let bokehRt = null;
  let bokehRtInitialized = false;

  const fallbackDepthTex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1);
  fallbackDepthTex.needsUpdate = true;

  const fsGeo = new THREE.BufferGeometry();
  fsGeo.setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
  );
  fsGeo.setAttribute(
    "uv",
    new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2),
  );

  const fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fsScene = new THREE.Scene();

  const thresholdAoMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false,
    uniforms: {
      uSource: { value: null },
      uDepthTex: { value: fallbackDepthTex },
      uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uThreshold: { value: 0.94 },
      uKnee: { value: 0.30 },
      uCameraNear: { value: 0.3 },
      uCameraFar: { value: 285.0 },
      uHasDepthTex: { value: 0.0 },
      uAoStrength: { value: 0.58 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: THRESHOLD_AO_FRAG,
  });

  const kawaseMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false,
    uniforms: {
      uSource: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      uOffset: { value: 1.25 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: KAWASE_BLUR_FRAG,
  });

  const bokehMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false,
    uniforms: {
      uSceneTex: { value: null },
      uDepthTex: { value: fallbackDepthTex },
      uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uCameraNear: { value: 0.3 },
      uCameraFar: { value: 285.0 },
      uHasDepthTex: { value: 0.0 },
      uFocusY: { value: 0.48 },
      uFocusDepth: { value: 18.0 },
      uTiltBand: { value: 0.28 },
      uMaxBokehPx: { value: isMobile ? 7.2 : 8.8 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: BOKEH_FRAG,
  });

  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    transparent: false,
    toneMapped: false,
    uniforms: {
      uSceneTex: { value: null },
      uAoBloomTex: { value: null },
      uBokehTex: { value: null },
      uInternalTexel: { value: new THREE.Vector2(1 / 1100, 1 / 614) },
      uBloomStrength: { value: 0.24 },
      uExposure: { value: 1.04 },
      uVignette: { value: 0.08 },
      uSharpness: { value: isMobile ? 0.34 : 0.42 },
      uSplitTone: { value: 0.42 },
      uAoStrength: { value: 0.58 },
      uTiltShiftStrength: { value: 0.0 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
  });

  const fsQuad = new THREE.Mesh(fsGeo, thresholdAoMat);
  fsQuad.frustumCulled = false;
  fsScene.add(fsQuad);

  function computeVramMB(iw, ih, bw, bh) {
    const colorBpp = rtType === THREE.HalfFloatType ? 8 : 4;
    const sceneBytes = iw * ih * (colorBpp + (hasDepthTex ? 4 : 0));
    const halfBytes = bw * bh * colorBpp * 3;
    return Math.round(((sceneBytes + halfBytes) / (1024 * 1024)) * 100) / 100;
  }

  function allocateTargets(iw, ih) {
    const bw = Math.max(64, Math.round(iw * 0.5));
    const bh = Math.max(64, Math.round(ih * 0.5));
    if (!sceneRt) {
      if (THREE.DepthTexture) {
        try {
          depthTex = new THREE.DepthTexture(iw, ih);
          depthTex.format = THREE.DepthFormat;
          depthTex.type = THREE.UnsignedIntType;
          hasDepthTex = true;
        } catch {
          depthTex = null;
          hasDepthTex = false;
        }
      }
      const sceneOpts = {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
        samples: 0,
      };
      if (hasDepthTex && depthTex) sceneOpts.depthTexture = depthTex;
      sceneRt = new THREE.WebGLRenderTarget(iw, ih, sceneOpts);
      const halfOpts = {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      };
      aoBloomRtA = new THREE.WebGLRenderTarget(bw, bh, halfOpts);
      aoBloomRtB = new THREE.WebGLRenderTarget(bw, bh, halfOpts);
      bokehRt = new THREE.WebGLRenderTarget(bw, bh, halfOpts);
    } else {
      sceneRt.setSize(iw, ih);
      aoBloomRtA.setSize(bw, bh);
      aoBloomRtB.setSize(bw, bh);
      bokehRt.setSize(bw, bh);
    }

    const activeDepth = hasDepthTex && sceneRt.depthTexture ? sceneRt.depthTexture : fallbackDepthTex;
    thresholdAoMat.uniforms.uDepthTex.value = activeDepth;
    thresholdAoMat.uniforms.uHasDepthTex.value = hasDepthTex ? 1.0 : 0.0;
    bokehMat.uniforms.uDepthTex.value = activeDepth;
    bokehMat.uniforms.uHasDepthTex.value = hasDepthTex ? 1.0 : 0.0;

    thresholdAoMat.uniforms.uTexelSize.value.set(1 / iw, 1 / ih);
    kawaseMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    bokehMat.uniforms.uTexelSize.value.set(1 / iw, 1 / ih);
    compositeMat.uniforms.uInternalTexel.value.set(1 / iw, 1 / ih);

    estRtVramMB = computeVramMB(iw, ih, bw, bh);
  }

  return {
    resize(cssWidth, cssHeight, dpr = 1) {
      const ow = Math.max(2, Math.round(cssWidth * dpr));
      const oh = Math.max(2, Math.round(cssHeight * dpr));
      const scale = isSoftwareGl
        ? 0.85
        : isMobile
          ? (dpr >= 1.5 ? 0.96 : 1.0)
          : (dpr >= 1.5 ? 0.90 : 0.95);
      const iw = Math.max(64, Math.round(ow * scale));
      const ih = Math.max(64, Math.round(oh * scale));
      if (iw === internalW && ih === internalH && ow === outputW && oh === outputH && sceneRt) return;
      outputW = ow;
      outputH = oh;
      internalW = iw;
      internalH = ih;
      renderScale = scale;
      allocateTargets(iw, ih);
    },

    render(
      scene,
      camera,
      {
        enabled = true,
        bloomStrength = 0.24,
        threshold = 0.94,
        knee = 0.30,
        exposure = 1.04,
        vignette = 0.08,
        tiltShiftStrength = 0.0,
        focusDepth = 18.0,
        focusY = 0.48,
        tiltBand = 0.28,
        aoStrength = 0.58,
        sharpness = isMobile ? 0.34 : 0.42,
      } = {},
    ) {
      if (!enabled || !sceneRt || postFallbackDirect) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }

      const camNear = camera?.near || 0.3;
      const camFar = camera?.far || 285.0;

      renderer.setRenderTarget(sceneRt);
      if (!checkedRtFbo && gl) {
        checkedRtFbo = true;
        if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
          postFallbackDirect = true;
          renderer.setRenderTarget(null);
          renderer.render(scene, camera);
          return;
        }
      }
      renderer.render(scene, camera);
      const sceneDrawCalls = renderer.info.render.calls;
      const sceneTriangles = renderer.info.render.triangles;

      thresholdAoMat.uniforms.uSource.value = sceneRt.texture;
      thresholdAoMat.uniforms.uThreshold.value = threshold;
      thresholdAoMat.uniforms.uKnee.value = knee;
      thresholdAoMat.uniforms.uCameraNear.value = camNear;
      thresholdAoMat.uniforms.uCameraFar.value = camFar;
      thresholdAoMat.uniforms.uAoStrength.value = aoStrength;
      fsQuad.material = thresholdAoMat;
      renderer.setRenderTarget(aoBloomRtA);
      renderer.render(fsScene, fsCam);

      kawaseMat.uniforms.uSource.value = aoBloomRtA.texture;
      kawaseMat.uniforms.uOffset.value = 1.2;
      fsQuad.material = kawaseMat;
      renderer.setRenderTarget(aoBloomRtB);
      renderer.render(fsScene, fsCam);

      kawaseMat.uniforms.uSource.value = aoBloomRtB.texture;
      kawaseMat.uniforms.uOffset.value = 2.35;
      renderer.setRenderTarget(aoBloomRtA);
      renderer.render(fsScene, fsCam);

      if (tiltShiftStrength > 0.01) {
        bokehMat.uniforms.uSceneTex.value = sceneRt.texture;
        bokehMat.uniforms.uCameraNear.value = camNear;
        bokehMat.uniforms.uCameraFar.value = camFar;
        bokehMat.uniforms.uFocusY.value = focusY;
        bokehMat.uniforms.uFocusDepth.value = focusDepth;
        bokehMat.uniforms.uTiltBand.value = tiltBand;
        fsQuad.material = bokehMat;
        renderer.setRenderTarget(bokehRt);
        renderer.render(fsScene, fsCam);
        bokehRtInitialized = true;
      }

      compositeMat.uniforms.uSceneTex.value = sceneRt.texture;
      compositeMat.uniforms.uAoBloomTex.value = aoBloomRtA.texture;
      compositeMat.uniforms.uBokehTex.value = bokehRtInitialized ? bokehRt.texture : sceneRt.texture;
      compositeMat.uniforms.uBloomStrength.value = bloomStrength;
      compositeMat.uniforms.uExposure.value = exposure;
      compositeMat.uniforms.uVignette.value = vignette;
      compositeMat.uniforms.uAoStrength.value = aoStrength;
      compositeMat.uniforms.uSharpness.value = sharpness;
      compositeMat.uniforms.uTiltShiftStrength.value = tiltShiftStrength;
      fsQuad.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(fsScene, fsCam);

      renderer.info.render.calls = sceneDrawCalls;
      renderer.info.render.triangles = sceneTriangles;
    },

    getStats() {
      return {
        internalW,
        internalH,
        outputW,
        outputH,
        renderScale,
        hasDepthTex,
        estRtVramMB,
      };
    },

    dispose() {
      sceneRt?.dispose();
      depthTex?.dispose();
      fallbackDepthTex.dispose();
      aoBloomRtA?.dispose();
      aoBloomRtB?.dispose();
      bokehRt?.dispose();
      fsGeo.dispose();
      thresholdAoMat.dispose();
      kawaseMat.dispose();
      bokehMat.dispose();
      compositeMat.dispose();
      sceneRt = null;
      depthTex = null;
      aoBloomRtA = null;
      aoBloomRtB = null;
      bokehRt = null;
      bokehRtInitialized = false;
    },
  };
}
