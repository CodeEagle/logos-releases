/**
 * 言灵大陆 · WebGL2 原生多重采样 (MSAA) 半分辨率高光辉光 (Dual-Kawase Bloom) 与 ACES 电影色调后处理 (`web-shell/scene3d-post.js`)
 *
 * V3.0 零外部依赖超轻量后处理管线：
 * 1. 主离屏缓冲启用 WebGL2 硬件多重采样 (`samples = 4/2`) + `HalfFloatType`，100% 保留原生 Retina 抗锯齿锐度；
 * 2. 半分辨率膝部阈值高光提取 + 双迭代 Kawase 柔光晕染，仅为灯笼、暖窗、语灵光球、祭坛水晶与剑气火花赋予自然空气溢光；
 * 3. 单全屏大三角形 (`[-1,-1, 3,-1, -1,3]`) 终极合成 ACES Filmic 色调映射、柔和暗角与精确 sRGB 输出，Eco 模式自动零开销直出。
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
  uniform float uBloomStrength;
  uniform float uExposure;
  uniform float uVignette;
  varying vec2 vUv;

  vec3 acesFilmic(vec3 x) {
    const float a = 2.51;
    const float b = 0.03;
    const float c = 2.43;
    const float d = 0.59;
    const float e = 0.14;
    return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
  }

  vec3 linearToSrgbExact(vec3 lin) {
    vec3 lo = lin * 12.92;
    vec3 hi = 1.055 * pow(max(lin, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055;
    return mix(lo, hi, step(vec3(0.0031308), lin));
  }

  void main() {
    vec3 sceneLinear = texture2D(uSceneTex, vUv).rgb;
    vec3 bloomLinear = texture2D(uBloomTex, vUv).rgb;
    vec3 hdr = sceneLinear + bloomLinear * uBloomStrength;

    vec2 centered = vUv - 0.5;
    float distSq = dot(centered, centered);
    float vig = 1.0 - clamp(distSq * uVignette * 1.85, 0.0, 0.28);
    hdr *= vig;

    vec3 mapped = acesFilmic(hdr * uExposure);
    gl_FragColor = vec4(linearToSrgbExact(mapped), 1.0);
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

  const rtType = THREE.HalfFloatType || THREE.UnsignedByteType;
  const msaaSamples = isMobile ? 2 : 4;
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
      uThreshold: { value: 0.9 },
      uKnee: { value: 0.28 },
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
      uBloomStrength: { value: 0.34 },
      uExposure: { value: 1.08 },
      uVignette: { value: 0.12 },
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
      { enabled = true, bloomStrength = 0.34, threshold = 0.9, exposure = 1.08, vignette = 0.12 } = {},
    ) {
      if (!enabled || !sceneRt || bloomStrength <= 0.01) {
        renderer.setRenderTarget(null);
        renderer.render(scene, camera);
        return;
      }

      renderer.setRenderTarget(sceneRt);
      renderer.render(scene, camera);
      const sceneDrawCalls = renderer.info.render.calls;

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
