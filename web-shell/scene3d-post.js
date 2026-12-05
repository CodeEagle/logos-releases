/**
 * 言灵大陆 · WebGL2 原生多重采样 (MSAA)、半分辨率柔膝辉光、CAS 微对比度锐化与 AgX 保色胶片色调后处理 (`web-shell/scene3d-post.js`)
 *
 * V6.2 去塑料化光学升级：
 * 1. 以保色性远优于 ACES 的 **AgX Filmic Tone Mapping** 取代传统 ACES，根治暖黄火光与草木在高光处偏橙绿塑料荧光的问题；
 * 2. 新增 5-tap 自适应微对比度增强 (`uSharpness = 0.15`) 与极细微胶片防色带抖动，清晰呈现青石苔缝、木纹与柳叶细节。
 */

const FULLSCREEN_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const THRESHOLD_DOWNSAMPLE_FRAG = `
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uThreshold;
  uniform float uKnee;
  varying vec2 vUv;

  vec3 softThreshold(vec3 c) {
    float br = max(c.r, max(c.g, c.b));
    br = min(br, 6.0);
    float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
    soft = (soft * soft) / max(4.0 * uKnee, 0.0001);
    float contrib = max(soft, br - uThreshold) / max(br, 0.0001);
    return min(c, vec3(6.0)) * clamp(contrib, 0.0, 1.0);
  }

  void main() {
    vec2 o = uTexelSize * 0.75;
    vec3 c0 = softThreshold(texture2D(uSource, vUv).rgb) * 0.36;
    vec3 c1 = softThreshold(texture2D(uSource, vUv + vec2(o.x, o.y)).rgb) * 0.16;
    vec3 c2 = softThreshold(texture2D(uSource, vUv + vec2(-o.x, o.y)).rgb) * 0.16;
    vec3 c3 = softThreshold(texture2D(uSource, vUv + vec2(o.x, -o.y)).rgb) * 0.16;
    vec3 c4 = softThreshold(texture2D(uSource, vUv + vec2(-o.x, -o.y)).rgb) * 0.16;
    gl_FragColor = vec4(c0 + c1 + c2 + c3 + c4, 1.0);
  }
`;

const KAWASE_BLUR_FRAG = `
  uniform sampler2D uSource;
  uniform vec2 uTexelSize;
  uniform float uOffset;
  varying vec2 vUv;

  void main() {
    vec2 d = uTexelSize * uOffset;
    vec3 sum = texture2D(uSource, vUv).rgb * 0.24;
    sum += texture2D(uSource, vUv + vec2(d.x, d.y)).rgb * 0.19;
    sum += texture2D(uSource, vUv + vec2(-d.x, d.y)).rgb * 0.19;
    sum += texture2D(uSource, vUv + vec2(d.x, -d.y)).rgb * 0.19;
    sum += texture2D(uSource, vUv + vec2(-d.x, -d.y)).rgb * 0.19;
    gl_FragColor = vec4(sum, 1.0);
  }
`;

const COMPOSITE_FRAG = `
  uniform sampler2D uSceneTex;
  uniform sampler2D uBloomTex;
  uniform vec2 uTexelSize;
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  uniform float uSharpness;
  uniform float uSplitTone;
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
    return clamp(mix(vec3(luma), val, 1.08), 0.0, 1.0);
  }

  vec3 linearToSrgbExact(vec3 lin) {
    vec3 lo = lin * 12.92;
    vec3 hi = 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), lin));
  }

  void main() {
    vec3 c = texture2D(uSceneTex, vUv).rgb;
    if (uSharpness > 0.01) {
      vec3 n = texture2D(uSceneTex, vUv + vec2(0.0, uTexelSize.y)).rgb;
      vec3 s = texture2D(uSceneTex, vUv - vec2(0.0, uTexelSize.y)).rgb;
      vec3 e = texture2D(uSceneTex, vUv + vec2(uTexelSize.x, 0.0)).rgb;
      vec3 w = texture2D(uSceneTex, vUv - vec2(uTexelSize.x, 0.0)).rgb;
      vec3 minN = min(c, min(min(n, s), min(e, w)));
      vec3 maxN = max(c, max(max(n, s), max(e, w)));
      vec3 detail = c - (n + s + e + w) * 0.25;
      c = clamp(c + detail * uSharpness, minN * 0.94, maxN * 1.06);
    }

    vec3 bloomLinear = texture2D(uBloomTex, vUv).rgb;
    vec3 hdr = c + bloomLinear * uBloomStrength;

    vec2 centered = vUv - 0.5;
    float distSq = dot(centered, centered);
    float vig = 1.0 - clamp(distSq * uVignette * 1.65, 0.0, 0.24);
    hdr *= vig;

    vec3 mapped = agxToneMap(hdr * uExposure);
    if (uSplitTone > 0.001) {
      float lum = dot(mapped, vec3(0.2126, 0.7152, 0.0722));
      vec3 coolShadow = vec3(0.94, 0.97, 1.04);
      vec3 warmHigh = vec3(1.03, 1.01, 0.96);
      vec3 toned = mapped * mix(coolShadow, warmHigh, smoothstep(0.18, 0.85, lum));
      mapped = clamp(mix(mapped, toned, uSplitTone), 0.0, 1.0);
    }
    float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
    gl_FragColor = vec4(clamp(linearToSrgbExact(mapped) + dither, 0.0, 1.0), 1.0);
  }
`;

export function createLogosPostProcessor({ THREE, renderer, isMobile = false }) {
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
      dispose() {},
    };
  }

  const gl = renderer?.getContext?.();
  const dbg = gl?.getExtension?.("WEBGL_debug_renderer_info");
  const gpuStr = String((dbg && gl?.getParameter?.(dbg.UNMASKED_RENDERER_WEBGL)) || "");
  const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(gpuStr);
  const rtType = isSoftwareGl ? THREE.UnsignedByteType : (THREE.HalfFloatType || THREE.UnsignedByteType);
  const msaaSamples = isSoftwareGl ? 0 : (isMobile ? 2 : 4);
  let pixelW = 0;
  let pixelH = 0;
  let sceneRt = null;
  let bloomRtA = null;
  let bloomRtB = null;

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

  const thresholdMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uSource: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 512, 1 / 512) },
      uThreshold: { value: 0.94 },
      uKnee: { value: 0.30 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: THRESHOLD_DOWNSAMPLE_FRAG,
  });

  const kawaseMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uSource: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 256, 1 / 256) },
      uOffset: { value: 1.25 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: KAWASE_BLUR_FRAG,
  });

  const compositeMat = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    uniforms: {
      uSceneTex: { value: null },
      uBloomTex: { value: null },
      uTexelSize: { value: new THREE.Vector2(1 / 1376, 1 / 768) },
      uBloomStrength: { value: 0.24 },
      uExposure: { value: 1.04 },
      uVignette: { value: 0.08 },
      uSharpness: { value: isMobile ? 0.10 : 0.16 },
      uSplitTone: { value: 0.42 },
    },
    vertexShader: FULLSCREEN_VERT,
    fragmentShader: COMPOSITE_FRAG,
  });

  const fsQuad = new THREE.Mesh(fsGeo, thresholdMat);
  fsQuad.frustumCulled = false;
  fsScene.add(fsQuad);

  function allocateTargets(pw, ph) {
    const bw = Math.max(64, Math.round(pw * 0.5));
    const bh = Math.max(64, Math.round(ph * 0.5));
    if (!sceneRt) {
      sceneRt = new THREE.WebGLRenderTarget(pw, ph, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
        stencilBuffer: false,
        samples: msaaSamples,
      });
      bloomRtA = new THREE.WebGLRenderTarget(bw, bh, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
      bloomRtB = new THREE.WebGLRenderTarget(bw, bh, {
        type: rtType,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
      });
    } else {
      sceneRt.setSize(pw, ph);
      bloomRtA.setSize(bw, bh);
      bloomRtB.setSize(bw, bh);
    }
    thresholdMat.uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
    kawaseMat.uniforms.uTexelSize.value.set(1 / bw, 1 / bh);
    compositeMat.uniforms.uTexelSize.value.set(1 / pw, 1 / ph);
  }

  return {
    resize(cssWidth, cssHeight, dpr = 1) {
      const pw = Math.max(2, Math.round(cssWidth * dpr));
      const ph = Math.max(2, Math.round(cssHeight * dpr));
      if (pw === pixelW && ph === pixelH && sceneRt) return;
      pixelW = pw;
      pixelH = ph;
      allocateTargets(pw, ph);
    },

    render(
      scene,
      camera,
      { enabled = true, bloomStrength = 0.24, threshold = 0.94, exposure = 1.04, vignette = 0.08 } = {},
    ) {
      if (!enabled || !sceneRt || bloomStrength <= 0.01) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }

      renderer.setRenderTarget(sceneRt);
      renderer.render(scene, camera);
      const sceneDrawCalls = renderer.info.render.calls;
      const sceneTriangles = renderer.info.render.triangles;

      thresholdMat.uniforms.uSource.value = sceneRt.texture;
      thresholdMat.uniforms.uThreshold.value = threshold;
      fsQuad.material = thresholdMat;
      renderer.setRenderTarget(bloomRtA);
      renderer.render(fsScene, fsCam);

      kawaseMat.uniforms.uSource.value = bloomRtA.texture;
      kawaseMat.uniforms.uOffset.value = 1.2;
      fsQuad.material = kawaseMat;
      renderer.setRenderTarget(bloomRtB);
      renderer.render(fsScene, fsCam);

      kawaseMat.uniforms.uSource.value = bloomRtB.texture;
      kawaseMat.uniforms.uOffset.value = 2.35;
      renderer.setRenderTarget(bloomRtA);
      renderer.render(fsScene, fsCam);

      compositeMat.uniforms.uSceneTex.value = sceneRt.texture;
      compositeMat.uniforms.uBloomTex.value = bloomRtA.texture;
      compositeMat.uniforms.uBloomStrength.value = bloomStrength;
      compositeMat.uniforms.uExposure.value = exposure;
      compositeMat.uniforms.uVignette.value = vignette;
      fsQuad.material = compositeMat;
      renderer.setRenderTarget(null);
      renderer.render(fsScene, fsCam);

      renderer.info.render.calls = sceneDrawCalls;
      renderer.info.render.triangles = sceneTriangles;
    },

    dispose() {
      sceneRt?.dispose();
      bloomRtA?.dispose();
      bloomRtB?.dispose();
      fsGeo.dispose();
      thresholdMat.dispose();
      kawaseMat.dispose();
      compositeMat.dispose();
      sceneRt = null;
      bloomRtA = null;
      bloomRtB = null;
    },
  };
}
