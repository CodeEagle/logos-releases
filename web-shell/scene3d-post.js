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

/** 零 GC 池化言灵符文冲击波 VFX（环 + 24 粒螺旋上升星尘） */
export function createStylizedPulseVfx(THREE, glowTex, parentGroup) {
  const pulseRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pulseRingMesh = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.88, 32), pulseRingMat);
  pulseRingMesh.rotation.x = -Math.PI / 2;
  pulseRingMesh.visible = false;
  const pulseSparkCount = 24;
  const pulseSparkPos = new Float32Array(pulseSparkCount * 3);
  const pulseSparkVel = new Float32Array(pulseSparkCount * 3);
  const pulseSparkGeo = new THREE.BufferGeometry();
  const pulseSparkAttr = new THREE.BufferAttribute(pulseSparkPos, 3);
  pulseSparkGeo.setAttribute("position", pulseSparkAttr);
  const pulseSparkMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xfef08a,
    size: 0.55,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pulseSparkPoints = new THREE.Points(pulseSparkGeo, pulseSparkMat);
  pulseSparkPoints.frustumCulled = false;
  pulseSparkPoints.visible = false;
  parentGroup.add(pulseRingMesh, pulseSparkPoints);

  let timer = 0;
  return {
    trigger(px, pz, colorHex = 0xfde047) {
      timer = 0.85;
      pulseRingMat.color.setHex(colorHex);
      pulseSparkMat.color.setHex(colorHex);
      pulseRingMesh.position.set(px, 0.14, pz);
      pulseRingMesh.scale.setScalar(0.6);
      pulseRingMesh.visible = true;
      pulseSparkPoints.visible = true;
      for (let i = 0; i < pulseSparkCount; i += 1) {
        const a = (i / pulseSparkCount) * Math.PI * 2;
        const spd = 1.6 + (i % 4) * 0.65;
        pulseSparkPos[i * 3] = px + Math.cos(a) * 0.45;
        pulseSparkPos[i * 3 + 1] = 0.25 + (i % 3) * 0.18;
        pulseSparkPos[i * 3 + 2] = pz + Math.sin(a) * 0.45;
        pulseSparkVel[i * 3] = Math.cos(a) * spd;
        pulseSparkVel[i * 3 + 1] = 2.6 + (i % 5) * 0.45;
        pulseSparkVel[i * 3 + 2] = Math.sin(a) * spd;
      }
      pulseSparkAttr.needsUpdate = true;
    },
    update(dt, probeActive) {
      if (timer > 0 && !probeActive) {
        timer = Math.max(0, timer - dt);
        const prog = 1 - timer / 0.85;
        pulseRingMesh.scale.setScalar(0.6 + prog * 4.8);
        pulseRingMat.opacity = (1 - prog) * 0.88;
        pulseSparkMat.opacity = (1 - prog) * 0.95;
        for (let i = 0; i < pulseSparkCount; i += 1) {
          const o = i * 3;
          pulseSparkVel[o + 1] -= 3.2 * dt;
          pulseSparkPos[o] += pulseSparkVel[o] * dt;
          pulseSparkPos[o + 1] = Math.max(0.08, pulseSparkPos[o + 1] + pulseSparkVel[o + 1] * dt);
          pulseSparkPos[o + 2] += pulseSparkVel[o + 2] * dt;
        }
        pulseSparkAttr.needsUpdate = true;
        if (timer <= 0) {
          pulseRingMesh.visible = false;
          pulseSparkPoints.visible = false;
        }
      } else if (probeActive) {
        pulseRingMesh.visible = false;
        pulseSparkPoints.visible = false;
      }
    },
  };
}

export function updateGuideTrailDots(guideTrailDots, snapshot, px, pz, nowSec) {
  const t = snapshot?.town;
  const gx = t?.guideTargetX;
  const gz = t?.guideTargetZ;
  const showTrail =
    snapshot?.stageMode === "town" &&
    typeof gx === "number" &&
    typeof gz === "number" &&
    Math.hypot(gx - px, gz - pz) > 1.8;
  const crossRiver = showTrail && pz * gz < -16;
  const midX = (px + gx) * 0.5;
  const bridgeX = midX > 16 ? 28.0 : midX < -18 ? -32.0 : 0;
  for (let i = 0; i < guideTrailDots.length; i += 1) {
    const dot = guideTrailDots[i];
    if (!showTrail) { dot.visible = false; continue; }
    const u = (i + ((nowSec * 1.15) % 1)) / guideTrailDots.length;
    let dx = px + (gx - px) * u;
    let dz = pz + (gz - pz) * u;
    if (crossRiver) {
      if (u < 0.5) { const h = u * 2; dx = px * (1 - h) + bridgeX * h; dz = pz * (1 - h); }
      else { const h = (u - 0.5) * 2; dx = bridgeX * (1 - h) + gx * h; dz = gz * h; }
    }
    const onMainBr = Math.abs(dx) < 4.5 && Math.abs(dz) < 4.3;
    const onSideBr = (Math.abs(dx - 28.0) < 2.4 || Math.abs(dx + 32.0) < 2.4) && Math.abs(dz) < 4.3;
    const bridgeArc = onMainBr
      ? Math.cos((dz / 4.3) * (Math.PI * 0.5)) * 0.82
      : onSideBr
        ? Math.cos((dz / 4.3) * (Math.PI * 0.5)) * 0.36
        : 0;
    dot.visible = true;
    dot.position.set(dx, 0.08 + bridgeArc, dz);
    dot.scale.setScalar(0.86 + Math.sin(u * Math.PI) * 0.48);
    dot.material.opacity = Math.sin(u * Math.PI) * 0.74;
  }
}

export function createVisualProbeApi(deps) {
  const toggleCleanScene = (clean) => {
    deps.playerFlowHalo.visible = !clean;
    deps.walkTargetRing.visible = !clean;
    const player = deps.getTownPlayerActor();
    if (player) player.group.visible = !clean;
    deps.spiritOrbs.setDiagnosticCleanMode(clean);
    deps.edictVisuals.setDiagnosticCleanMode(clean);
    for (const npc of deps.townNpcActors.values()) {
      if (npc.tagSprite) npc.tagSprite.visible = !clean;
      if (npc.halo) npc.halo.visible = !clean;
      npc.group.visible = !clean;
    }
    for (const sel of ["#pocket", "#satchel-root", "#boot-overlay", "#virtual-stick-root"]) {
      const el = document.querySelector(sel);
      if (el) el.style.visibility = clean ? "hidden" : "";
    }
  };

  return {
    isReady: () => Boolean(deps.getCoreReady() && deps.getFirstFrameRendered()),
    captureHudComposite() {
      deps.renderFrameNow(performance.now(), 0.016);
      deps.renderer.getContext?.()?.finish?.();
      const comp = document.createElement("canvas");
      comp.width = deps.canvas.width || 1376;
      comp.height = deps.canvas.height || 768;
      const ctx = comp.getContext("2d");
      ctx.drawImage(deps.canvas, 0, 0, comp.width, comp.height);
      const hud = document.getElementById("pocket");
      if (hud && hud.width > 0) ctx.drawImage(hud, 0, 0, comp.width, comp.height);
      return comp.toDataURL("image/png");
    },
    async captureMasterView(cfg = {}) {
      deps.setPauseAutoLoop(true);
      deps.setQualityHigh();
      const eye = cfg.eye || [-6.8, 5.8, 12.6];
      const lookAt = cfg.lookAt || [0.6, 1.15, 1.2];
      await deps.chunkStreamer.flushForPose(lookAt[0], lookAt[2], 46);
      await Promise.all(Array.from(deps.glbPromiseCache.values()));
      const probe = {
        eye,
        lookAt,
        fov: cfg.fov || 42,
        artStyle: cfg.artStyle || "watercolor",
        hour: cfg.hour ?? 15.5,
        weather: cfg.weather || "clear",
        uTime: cfg.uTime ?? 12.0,
      };
      deps.setVisualProbeOverride(probe);
      deps.livelyDetails.setCaravanOverride(cfg.caravanOverride || null);
      toggleCleanScene(cfg.cleanFrame !== false);
      deps.applyAtmosphereAndStyle(probe);
      deps.atmosphereBlender.initialized = false;
      deps.resize();
      deps.renderFrameNow(probe.uTime * 1000, 0.016);
      deps.renderer.getContext?.()?.finish?.();
      const dataUrl = deps.canvas.toDataURL("image/png");
      return {
        ok: true,
        dataUrl,
        loadedGlbCount: deps.getLoadedGlbCount(),
        loadedChunks: deps.chunkStreamer.countMountedChunks(),
        drawCalls: deps.getMeasuredDrawCalls(),
        triangles: deps.renderer.info.render.triangles,
        bootTelemetry: window.__logosBootTelemetry || null,
      };
    },
    clearView() {
      deps.setPauseAutoLoop(false);
      deps.setVisualProbeOverride(null);
      deps.livelyDetails.setCaravanOverride(null);
      toggleCleanScene(false);
    },
    getMetrics: () => ({
      loadedGlbCount: deps.getLoadedGlbCount(),
      loadedChunks: deps.chunkStreamer.countMountedChunks(),
      drawCalls: deps.getMeasuredDrawCalls(),
      fps: deps.getMeasuredFps(),
      memory: {
        geometries: deps.renderer.info.memory.geometries,
        textures: deps.renderer.info.memory.textures,
      },
      bootTelemetry: window.__logosBootTelemetry || null,
    }),
  };
}
