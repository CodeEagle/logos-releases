/**
 * 言灵大陆 · 后处理入口委派、GPU 氛围粒子池与视觉探针接口 (`web-shell/scene3d-post.js`)
 *
 * V7.0 升级：
 * - `createLogosPostProcessor` 委派至低显存空间超分 + 深度接触 AO + 混合景深移轴微缩渲染管线 (`scene3d-diorama-post.js`)；
 * - 扩展 `createVisualProbeApi` 支持光圈档位 (`f1.8` / `f4.0` / `f11`)、帧热身与同步性能探针 `runPerfProbe`。
 */

import { createDioramaPostProcessor } from "./scene3d-diorama-post.js?v=v1.0.125-ff298d2";

export function createLogosPostProcessor(opts) {
  return createDioramaPostProcessor(opts);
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
    isReady: () =>
      Boolean(
        deps.getCoreReady() &&
          deps.getFirstFrameRendered() &&
          (deps.isBootFrameSettled ? deps.isBootFrameSettled() : true),
      ),
    setPauseAutoLoop: (v) => deps.setPauseAutoLoop?.(Boolean(v)),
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
    async advanceLiveFrames(count = 16, dt = 0.05) {
      deps.releaseWorldGate?.();
      deps.setVisualProbeOverride(null);
      const pPos = deps.getTownPlayerActor?.()?.group?.position;
      if (pPos && deps.chunkStreamer?.flushForPose) {
        await deps.chunkStreamer.flushForPose(pPos.x, pPos.z, 34);
      }
      deps.renderFrameNow(performance.now(), dt);
      await Promise.all([
        ...Array.from(deps.glbPromiseCache.values()),
        deps.waitForPbrTexturesReady ? deps.waitForPbrTexturesReady() : Promise.resolve(),
      ]);
      deps.flushStaticHeroBatch?.();
      const steps = Math.max(1, Number(count) || 16);
      for (let i = 0; i < steps; i += 1) {
        deps.renderFrameNow(performance.now(), dt);
      }
      deps.renderer.getContext?.()?.finish?.();
    },
    async captureMasterView(cfg = {}) {
      deps.releaseWorldGate?.();
      deps.setPauseAutoLoop(true);
      deps.setQualityHigh();
      const eye = cfg.eye || [-6.8, 5.8, 12.6];
      const lookAt = cfg.lookAt || [0.6, 1.15, 1.2];
      const flushR = cfg.flushRadius ?? (Math.abs(lookAt[2]) < 6 && Math.abs(eye[2]) > 20 ? 32 : 28);
      await deps.chunkStreamer.flushForPose(lookAt[0], lookAt[2], flushR);
      await Promise.all([
        ...Array.from(deps.glbPromiseCache.values()),
        deps.waitForPbrTexturesReady ? deps.waitForPbrTexturesReady() : Promise.resolve(),
      ]);
      await new Promise((r) => setTimeout(r, 35));
      deps.flushStaticHeroBatch?.();
      const probe = {
        eye,
        lookAt,
        fov: cfg.fov || 42,
        artStyle: cfg.artStyle || "watercolor",
        hour: cfg.hour ?? 15.5,
        weather: cfg.weather || "clear",
        uTime: cfg.uTime ?? 12.0,
        aperture: cfg.aperture || "f11",
        tiltShiftStrength: cfg.tiltShiftStrength,
        focusDepth: cfg.focusDepth,
      };
      deps.setVisualProbeOverride(probe);
      deps.livelyDetails.setCaravanOverride(cfg.caravanOverride || null);
      toggleCleanScene(cfg.cleanFrame !== false);
      deps.applyAtmosphereAndStyle(probe);
      deps.atmosphereBlender.initialized = false;
      deps.resize();
      deps.renderer.shadowMap.needsUpdate = true;
      const warmupFrames = Math.max(0, Math.min(8, Number(cfg.warmupFrames ?? 2)));
      for (let w = 0; w < warmupFrames; w += 1) {
        deps.renderFrameNow(probe.uTime * 1000, 0.016);
      }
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
        geometries: deps.renderer.info.memory.geometries,
        textures: deps.renderer.info.memory.textures,
        postStats: deps.getPostStats?.() || null,
        bootTelemetry: window.__logosBootTelemetry || null,
      };
    },
    runPerfProbe(frameCount = 10) {
      const count = Math.max(1, Math.min(60, Math.round(Number(frameCount) || 10)));
      const gl = deps.renderer.getContext?.();
      const times = [];
      for (let i = 0; i < count; i += 1) {
        const t0 = performance.now();
        deps.renderFrameNow(t0 + i * 16, 0.016);
        gl?.finish?.();
        times.push(performance.now() - t0);
      }
      const sorted = [...times].sort((a, b) => a - b);
      const mid = Math.floor(sorted.length / 2);
      const rawMedian = sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) * 0.5;
      const medianFrameMs = Math.round(rawMedian * 100) / 100;
      const avgFrameMs = Math.round((times.reduce((s, v) => s + v, 0) / times.length) * 100) / 100;
      const jsHeapBytes = performance?.memory?.usedJSHeapSize;
      const jsHeapMB = typeof jsHeapBytes === "number" ? Math.round((jsHeapBytes / (1024 * 1024)) * 100) / 100 : null;
      return {
        frames: count,
        medianFrameMs,
        avgFrameMs,
        drawCalls: deps.getMeasuredDrawCalls(),
        triangles: deps.renderer.info.render.triangles,
        geometries: deps.renderer.info.memory.geometries,
        textures: deps.renderer.info.memory.textures,
        ...(deps.getPostStats?.() || {}),
        jsHeapMB,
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
