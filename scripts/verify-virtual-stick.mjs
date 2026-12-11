#!/usr/bin/env node
/**
 * 移动端虚拟摇杆、触屏跳跃、`#stage-wrap` 捕获层零冲突及 V4.0/V3.0 全栈门禁 (`scripts/verify-virtual-stick.mjs`)
 *
 * 验证：
 * 1. `web-shell/index.html` 在 `#stage-wrap` 捕获阶段放行 `#virtual-stick-root`，绝不吞掉摇杆触控；
 * 2. `createVirtualStickController` 支持 `PointerEvent`、`TouchEvent` 与 `consumeJump()` 跳跃单脉冲；
 * 3. 左手拇指按住摇杆移动的同时，右手拇指仍可在 3D 透明视口独立旋转镜头，互不串扰；
 * 4. V4.0 空格键跳跃/金色引路光点与 V3.0 次世代光影/合批及 `<= 1000` 行上限全部通过。
 */

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const rootDir = resolve(import.meta.dirname, "..");
const indexHtml = readFileSync(`${rootDir}/web-shell/index.html`, "utf8");

assert.match(
  indexHtml,
  /closest\("#virtual-stick-root,\s*#boot-overlay"\)/,
  "index.html capture listener must bypass #virtual-stick-root so thumbstick touches are never swallowed",
);
assert.match(
  indexHtml,
  /if\s*\(isStickOrOverlayTarget\(ev\.target\)\)\s*return;/,
  "stageWrap pointerdown capture handler must guard with isStickOrOverlayTarget(ev.target)",
);
assert.doesNotMatch(
  indexHtml,
  /cameraPreset\s*!==\s*"close_duel"/,
  "index.html must not hide the mobile thumbstick merely because cameraPreset is close_duel",
);

class FakeClassList {
  constructor() {
    this.set = new Set();
  }
  add(...tokens) {
    for (const t of tokens) this.set.add(t);
  }
  remove(...tokens) {
    for (const t of tokens) this.set.delete(t);
  }
  toggle(token, force) {
    const shouldHave = force === undefined ? !this.set.has(token) : Boolean(force);
    if (shouldHave) this.set.add(token);
    else this.set.delete(token);
    return shouldHave;
  }
  contains(token) {
    return this.set.has(token);
  }
}

class FakeElement {
  constructor(tagName = "div", id = "") {
    this.tagName = tagName.toUpperCase();
    this.id = id;
    this.parentElement = null;
    this.children = [];
    this.style = { transform: "" };
    this.classList = new FakeClassList();
    this.listeners = [];
    this._rect = { left: 14, top: 680, width: 90, height: 90 };
    this._innerHTML = "";
  }
  set innerHTML(val) {
    this._innerHTML = String(val);
    const pad = new FakeElement("div", "vstick-pad");
    const knob = new FakeElement("div", "vstick-knob");
    const jump = new FakeElement("button", "vstick-jump");
    const sprint = new FakeElement("button", "vstick-sprint");
    jump._rect = { left: 114, top: 670, width: 46, height: 46 };
    sprint._rect = { left: 114, top: 724, width: 46, height: 46 };
    pad.appendChild(knob);
    this.children = [pad, jump, sprint];
    pad.parentElement = this;
    jump.parentElement = this;
    sprint.parentElement = this;
  }
  appendChild(child) {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }
  querySelector(sel) {
    const wantId = sel.startsWith("#") ? sel.slice(1) : "";
    const visit = (node) => {
      if (wantId && node.id === wantId) return node;
      for (const c of node.children) {
        const found = visit(c);
        if (found) return found;
      }
      return null;
    };
    return visit(this);
  }
  closest(selectorList) {
    const ids = selectorList
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.startsWith("#"))
      .map((s) => s.slice(1));
    let cur = this;
    while (cur) {
      if (ids.includes(cur.id)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
  getBoundingClientRect() {
    return this._rect;
  }
  addEventListener(type, fn, opts) {
    const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
    this.listeners.push({ type, fn, capture });
  }
  dispatch(ev) {
    const path = [];
    let cur = this;
    while (cur) {
      path.push(cur);
      cur = cur.parentElement;
    }
    path.push(globalThis.window);
    ev.target = this;
    let stopped = false;
    ev.stopPropagation = () => {
      stopped = true;
    };
    ev.preventDefault = () => {
      ev.defaultPrevented = true;
    };
    for (let i = path.length - 1; i >= 1 && !stopped; i -= 1) {
      for (const l of path[i].listeners || []) {
        if (l.capture && l.type === ev.type) l.fn(ev);
      }
    }
    if (!stopped) {
      for (const l of this.listeners) {
        if (!l.capture && l.type === ev.type) l.fn(ev);
      }
    }
    for (let i = 1; i < path.length && !stopped; i += 1) {
      for (const l of path[i].listeners || []) {
        if (!l.capture && l.type === ev.type) l.fn(ev);
      }
    }
  }
}

const winListeners = [];
globalThis.window = {
  listeners: winListeners,
  addEventListener(type, fn, opts) {
    const capture = typeof opts === "boolean" ? opts : Boolean(opts?.capture);
    winListeners.push({ type, fn, capture });
  },
  dispatch(ev) {
    ev.preventDefault = () => {
      ev.defaultPrevented = true;
    };
    for (const l of winListeners) {
      if (l.type === ev.type) l.fn(ev);
    }
  },
};
globalThis.document = {
  hidden: false,
  listeners: [],
  createElement(tag) {
    return new FakeElement(tag);
  },
  addEventListener(type, fn) {
    this.listeners.push({ type, fn, capture: false });
  },
};

const { createVirtualStickController } = await import(
  pathToFileURL(resolve(rootDir, "web-shell/virtual-stick.js")).href
);

const stageWrap = new FakeElement("div", "stage-wrap");
let orbitCapturedCount = 0;
stageWrap.addEventListener(
  "pointerdown",
  (ev) => {
    if (ev.target?.closest?.("#virtual-stick-root, #boot-overlay")) return;
    orbitCapturedCount += 1;
    ev.stopPropagation();
  },
  true,
);

const controller = createVirtualStickController(stageWrap);
controller.setVisible(true);

const stickRoot = stageWrap.querySelector("#virtual-stick-root");
const pad = stageWrap.querySelector("#vstick-pad");
const sprintBtn = stageWrap.querySelector("#vstick-sprint");
const jumpBtn = stageWrap.querySelector("#vstick-jump");
assert.equal(stickRoot.classList.contains("visible"), true);

// 1. 模拟手指按下摇杆中心偏上并拖出圆盘外（PointerEvent 通道）
pad.dispatch({ type: "pointerdown", pointerId: 7, pointerType: "touch", button: 0, clientX: 59, clientY: 710 });
assert.equal(orbitCapturedCount, 0, "stageWrap capture must not hijack thumbstick pointerdown");
assert.ok(controller.readState().moveZ < -0.4, "upward touch on pad should yield negative moveZ");

globalThis.window.dispatch({ type: "pointermove", pointerId: 7, clientX: 59, clientY: 610 });
const fullUp = controller.readState();
assert.equal(fullUp.moveZ, -1, "dragging outside top of ring should clamp moveZ to -1");
assert.equal(fullUp.sprint, true, "full deflection (>0.92) should engage auto-sprint");

// 2. 左手按住摇杆同时，右手在 stageWrap 透明 3D 区域滑动镜头互不干扰
const sceneCanvas = new FakeElement("canvas", "pocket");
stageWrap.appendChild(sceneCanvas);
sceneCanvas.dispatch({ type: "pointerdown", pointerId: 8, pointerType: "touch", button: 0, clientX: 300, clientY: 400 });
assert.equal(orbitCapturedCount, 1, "right-hand touch on 3D viewport should still trigger camera orbit");
assert.equal(controller.readState().moveZ, -1, "right-hand pointer must not reset left-hand thumbstick");
globalThis.window.dispatch({ type: "pointerup", pointerId: 8, clientX: 300, clientY: 400 });
assert.equal(controller.readState().moveZ, -1, "releasing right-hand pointer must keep left-hand thumbstick active");

globalThis.window.dispatch({ type: "pointerup", pointerId: 7, clientX: 59, clientY: 610 });
assert.deepEqual(controller.readState(), { moveX: 0, moveZ: 0, sprint: false });

// 3. 模拟纯 TouchEvent 通道（旧版 WebView 兜底）、疾跑锁定与跳跃单脉冲
pad.dispatch({
  type: "touchstart",
  changedTouches: [{ identifier: 3, clientX: 91, clientY: 725 }],
});
assert.equal(controller.readState().moveX, 1, "TouchEvent fallback should drive moveX to +1");
globalThis.window.dispatch({
  type: "touchend",
  changedTouches: [{ identifier: 3, clientX: 91, clientY: 725 }],
});
assert.equal(controller.readState().moveX, 0);

sprintBtn.dispatch({ type: "pointerdown", pointerId: 9, pointerType: "touch", button: 0 });
globalThis.window.dispatch({ type: "pointerup", pointerId: 9 });
assert.equal(controller.readState().sprint, true, "tapping sprint button should latch sprint mode");

assert.equal(controller.consumeJump(), false);
jumpBtn.dispatch({ type: "pointerdown", pointerId: 10, pointerType: "touch", button: 0 });
assert.equal(controller.consumeJump(), true, "tapping jump button should queue one jump impulse");
assert.equal(controller.consumeJump(), false, "consumeJump must clear queued jump after one read");

// 4. 校验所有 web-shell 模块 <= 1000 行，含原生 Retina 超清与 V4.0/V3.0 全栈门禁
assert.match(indexHtml, /calcPinchSpan/, "index.html should support two-finger pinch-to-zoom on 3D viewport");
assert.doesNotMatch(
  indexHtml,
  /Object\.defineProperty\(window,\s*"devicePixelRatio"/,
  "index.html must never globally clobber window.devicePixelRatio and starve WebGL of Retina DPR",
);
const engineSrc = readFileSync(`${rootDir}/web-shell/scene3d-engine.js`, "utf8");
const postSrc = readFileSync(`${rootDir}/web-shell/scene3d-post.js`, "utf8");
const matSrc = readFileSync(`${rootDir}/web-shell/scene3d-materials.js`, "utf8");
const actorsSrc = readFileSync(`${rootDir}/web-shell/scene3d-actors.js`, "utf8");
const chunksSrc = readFileSync(`${rootDir}/web-shell/scene3d-chunks.js`, "utf8");
const townSrc = readFileSync(`${rootDir}/web-shell/scene3d-townscape.js`, "utf8");
const livelySrc = readFileSync(`${rootDir}/web-shell/scene3d-lively.js`, "utf8");
const parkourSrc = readFileSync(`${rootDir}/web-shell/scene3d-parkour.js`, "utf8");
const audioSrc = readFileSync(`${rootDir}/web-shell/logos-audio.js`, "utf8");

assert.match(engineSrc, /antialias:\s*true/, "scene3d-engine.js must enable MSAA antialias for crisp edges");
assert.match(engineSrc, /createParkourAndSecretChests/, "scene3d-engine.js must mount V5.2 rooftop parkour & secret chests");
assert.match(parkourSrc, /ROOFTOP_SECRET_CHESTS/, "scene3d-parkour.js must define 5 glowing rooftop secret chests");
assert.match(parkourSrc, /chest_gold\.glb/, "scene3d-parkour.js must load world/chest_gold.glb for rooftop chests");
assert.match(parkourSrc, /CANAL_FISHING_PIERS/, "scene3d-parkour.js must build 3 clickable 3D canal fishing piers");
assert.match(parkourSrc, /HEARTH_COOKING_STATIONS/, "scene3d-parkour.js must build 3 clickable 3D hearth cooking stations");
assert.match(engineSrc, /tappedFishingId/, "scene3d-engine.js must forward tappedFishingId from 3D fishing piers");
assert.match(engineSrc, /tappedCookingId/, "scene3d-engine.js must forward tappedCookingId from 3D cooking hearths");
assert.match(engineSrc, /getMaxAnisotropy/, "scene3d-engine.js must enable anisotropic texture filtering");
assert.doesNotMatch(engineSrc, /\?\s*0\.92\b/, "scene3d-engine.js must never drop DPR to blurry 0.92x");
assert.match(engineSrc, /createLogosPostProcessor/, "scene3d-engine.js must wire V3.0 post-processor");
assert.match(engineSrc, /bakeSkyPmremEnvironment/, "scene3d-engine.js must bake PMREM sky environment");
assert.match(engineSrc, /raycaster\.layers\.enable\(1\)/, "scene3d-engine.js must enable Layer-1 proxy picking");
assert.match(engineSrc, /compileAsync/, "scene3d-engine.js must prewarm shaders via compileAsync");
assert.match(engineSrc, /pendingInput\.jump\s*=\s*true/, "scene3d-engine.js must trigger town jump on Spacebar");
assert.match(engineSrc, /guideTrailDots/, "scene3d-engine.js must render 3D golden guidance trail");
assert.match(engineSrc, /createLivelyTownDetails/, "scene3d-engine.js must mount V5.1 lively town details");
assert.match(livelySrc, /triggerForgeSparkBurst/, "scene3d-lively.js must emit blacksmith forge spark bursts");
assert.match(livelySrc, /sampleWebCaravanPose/, "scene3d-lively.js must animate patrolling merchant caravan");
assert.match(livelySrc, /wagonHitProxy/, "scene3d-lively.js must mount clickable hit proxy on caravan wagon");
assert.match(livelySrc, /caravanRestHalo/, "scene3d-lively.js must show golden halo when caravan rests at silk-tea stops");
assert.match(livelySrc, /EAVE_SPECS/, "scene3d-lively.js must build 10-district semi-open eave interiors");
assert.match(audioSrc, /watermillGain/, "logos-audio.js must synthesize spatial watermill paddle splash audio");
assert.match(audioSrc, /playForgeAnvilStrike/, "logos-audio.js must synthesize spatial blacksmith anvil strikes");
assert.match(indexHtml, /consumeJump/, "index.html must forward virtual-stick jump signal");
assert.match(postSrc, /createLogosPostProcessor/, "scene3d-post.js must export createLogosPostProcessor");
assert.match(matSrc, /buildSeamlessNormalAndWetnessMap/, "scene3d-materials.js must build procedural normal+wetness map");
assert.match(actorsSrc, /bakeAndGroupGeometries/, "scene3d-actors.js must pre-merge static GLB geometries");
assert.match(chunksSrc, /createMergedStaticClone/, "scene3d-chunks.js must merge static landmark meshes");
assert.match(townSrc, /buildHorizonVistaAndTerraces/, "scene3d-townscape.js must build outer horizon vista & terraces");

const forbiddenBrandRe = new RegExp(
  [
    "\\u5409\\u535c\\u529b",
    "\\u5bab\\u5d0e\\u9a8f",
    "\\u65b0\\u6d77\\u8bda",
    "\\u7537\\u9e7f",
    "\\u4e45\\u77f3\\u8ba9",
    "ghib" + "li",
    "miya" + "zaki",
    "shin" + "kai",
  ].join("|"),
  "i",
);
for (const sf of [
  "index.html",
  "virtual-stick.js",
  "logos-audio.js",
  "logos-speech.js",
  "logos-ambient.js",
  "scene3d-engine.js",
  "scene3d-post.js",
  "scene3d-diorama-post.js",
  "scene3d-batch.js",
  "scene3d-combat-stage.js",
  "scene3d-actors.js",
  "scene3d-materials.js",
  "scene3d-stylized.js",
  "scene3d-scenic.js",
  "scene3d-townscape.js",
  "scene3d-chunks.js",
  "scene3d-camera.js",
  "scene3d-lively.js",
  "scene3d-edicts.js",
  "scene3d-parkour.js",
  "scene3d-weather.js",
]) {
  const txt = readFileSync(`${rootDir}/web-shell/${sf}`, "utf8");
  const lineCount = txt.split(/\r?\n/).length;
  assert.ok(lineCount <= 1000, `${sf} exceeds 1000-line ceiling (${lineCount})`);
  assert.doesNotMatch(txt, forbiddenBrandRe, `${sf} must not contain third-party studio/director trademarks`);
}

const southGateCandidate = resolve(process.cwd(), "models3d/world/south_gate.glb");
try {
  const gateBuf = readFileSync(southGateCandidate);
  const jlen = gateBuf.readUInt32LE(12);
  const gateGltf = JSON.parse(gateBuf.subarray(20, 20 + jlen).toString("utf8"));
  const names = (gateGltf.nodes || []).map((n) => n.name);
  assert.ok(!names.includes("wall_gated"), "south_gate.glb must never use dungeon prison-cage wall_gated");
  assert.ok(names.includes("wall_straight_gate"), "south_gate.glb must use medieval town wall_straight_gate");
} catch (err) {
  if (err?.code !== "ENOENT") throw err;
}

// 5. 校验 3D 跟随镜头五向须弹簧臂对房屋遮挡、南城门洞通行与开阔路段的准确行为
const { CHUNK_LANDMARK_SPECS: camChunks } = await import(
  pathToFileURL(resolve(rootDir, "web-shell/scene3d-chunks.js")).href
);
const { URBAN_TOWNHOUSES: camHouses } = await import(
  pathToFileURL(resolve(rootDir, "web-shell/scene3d-lively.js")).href
);
const { OUTER_CHUNK_SPECS: camOuter } = await import(
  pathToFileURL(resolve(rootDir, "web-shell/scene3d-actors.js")).href
);
const { createCameraSpringArm } = await import(
  pathToFileURL(resolve(rootDir, "web-shell/scene3d-camera.js")).href
);
const camArm = createCameraSpringArm({
  chunkBuildingSpecs: camChunks,
  outerChunkSpecs: camOuter,
  urbanTownhouses: camHouses,
});
const makeVec = () => ({ x: 0, y: 0, z: 0, set(nx, ny, nz) { this.x = nx; this.y = ny; this.z = nz; } });
const outCam = makeVec();
const outLook = makeVec();
const clearDiag = camArm.resolveFrame({
  playerX: 0, playerY: 0, playerZ: 38.0, yaw: 0, pitch: 0.34, desiredDist: 7.5,
  lookAhead: 1.45, lookYOffset: 1.48, dt: 0.016, outCamPos: outCam, outLookPos: outLook,
});
assert.equal(clearDiag.occluded, false, "open south_gate avenue must keep desired follow camera distance");
assert.ok(clearDiag.resolvedDist >= 7.4, "clear avenue camera distance should stay ~7.5m");

const blockedDiag = camArm.resolveFrame({
  playerX: -9.6, playerY: 0, playerZ: 48.8, yaw: -Math.PI / 2, pitch: 0.34, desiredDist: 7.5,
  lookAhead: 1.45, lookYOffset: 1.48, dt: 0.016, outCamPos: outCam, outLookPos: outLook,
});
assert.equal(blockedDiag.occluded, true, "camera behind townhouse wall must detect occlusion");
assert.ok(blockedDiag.resolvedDist < 3.5, `blocked townhouse camera should pull in front of wall (got ${blockedDiag.resolvedDist})`);

const archArm = createCameraSpringArm({
  chunkBuildingSpecs: camChunks, outerChunkSpecs: camOuter, urbanTownhouses: camHouses,
});
const archDiag = archArm.resolveFrame({
  playerX: 0, playerY: 0, playerZ: 51.0, yaw: 0, pitch: 0.22, desiredDist: 6.5,
  lookAhead: 1.45, lookYOffset: 1.48, dt: 0.016, outCamPos: outCam, outLookPos: outLook,
});
assert.equal(archDiag.occluded, false, "south_gate central archway (x=0,z=54) must allow camera through unobstructed");

// 6. Wave 14: 骨骼归一化、Interact 循环/单次自动回退、罗盘虚拟摇杆与多语种 TTS 引擎门禁
const vstickSrc = readFileSync(`${rootDir}/web-shell/virtual-stick.js`, "utf8");
assert.match(vstickSrc, /ui-stick-compass\.png/, "virtual-stick.js must mount painted brass compass ./ui-stick-compass.png");
assert.match(audioSrc, /setSpeechDucking/, "logos-audio.js must expose setSpeechDucking(active) for TTS BGM ducking");

const {
  CLIP_FALLBACK_ALIASES,
  TOWN_ANIM_PACKS,
  isOneShotClip,
  lerpAngle,
  normalizeClipForActor,
} = await import(pathToFileURL(resolve(rootDir, "web-shell/scene3d-actors.js")).href);
assert.ok(TOWN_ANIM_PACKS.includes("anims/anim_social.glb"), "TOWN_ANIM_PACKS must include anims/anim_social.glb");
assert.equal(isOneShotClip("Interact"), false, "Interact must loop smoothly (LoopRepeat)");
assert.equal(isOneShotClip("Cheer"), false, "Cheer must loop smoothly (LoopRepeat)");
assert.equal(isOneShotClip("Melee_Blocking"), false, "Melee_Blocking must loop smoothly");
assert.equal(isOneShotClip("Ranged_Magic_Spellcasting"), false, "Ranged_Magic_Spellcasting must loop smoothly");
assert.equal(isOneShotClip("PickUp"), true, "PickUp must be LoopOnce with auto-return");
assert.equal(isOneShotClip("Melee_1H_Attack_Chop"), true, "Melee_1H_Attack_Chop must be LoopOnce");
assert.equal(isOneShotClip("Taunt"), true, "Taunt must be LoopOnce");
assert.deepEqual(CLIP_FALLBACK_ALIASES.Cheer, ["Cheer", "Ranged_Magic_Raise", "Interact"]);

const wrappedYaw = lerpAngle(3.1, -3.1, 0.5);
assert.ok(Math.abs(Math.abs(wrappedYaw) - Math.PI) < 0.05, `lerpAngle must take shortest angular path across ±PI (got ${wrappedYaw})`);

const mockClip = {
  name: "Walk_Test",
  duration: 1.0,
  tracks: [
    { name: "hips.position", values: new Float32Array([0, 0.406, 0]) },
    { name: "hips.quaternion", values: new Float32Array([0, 0, 0, 1]) },
    { name: "hips.scale", values: new Float32Array([1, 1, 1]) },
    { name: "spine.position", values: new Float32Array([0, 0.2, 0]) },
  ],
};
const tallModel = { userData: { hipsRestY: 0.521 } };
const normTall = normalizeClipForActor(mockClip, tallModel);
assert.equal(normTall.tracks.length, 2, "normalizeClipForActor must keep .quaternion + hips.position and drop .scale / non-hips .position");
assert.ok(Math.abs(normTall.tracks[0].values[1] - 0.521) < 0.002, "hips.position must scale proportionally by hipsRestY / 0.406");
assert.equal(normalizeClipForActor(mockClip, tallModel), normTall, "normalizeClipForActor must cache per (clip.name, hipsRestY)");

const {
  VOICE_BLACKLIST,
  isBlacklistedVoice,
  normalizeSpeechLang,
  pickBestVoice,
  sanitizeSpeechText,
  splitSpeechChunks,
} = await import(pathToFileURL(resolve(rootDir, "web-shell/logos-speech.js")).href);
assert.ok(VOICE_BLACKLIST.length >= 28, "VOICE_BLACKLIST must block all 28 novelty/robotic voices");
assert.equal(isBlacklistedVoice({ name: "Zarvox", lang: "en-US" }), true);
assert.equal(normalizeSpeechLang("yue").bcp47, "zh-HK", "yue must normalize to zh-HK");
assert.equal(normalizeSpeechLang("en_GB").bcp47, "en-GB", "underscores must normalize to BCP-47 hyphens");

const sampleVoices = [
  { name: "Zarvox", lang: "en-US", localService: true },
  { name: "Samantha", lang: "en-US", localService: true },
  { name: "Tingting", lang: "zh-CN", localService: true },
  { name: "Sinji", lang: "zh-HK", localService: true },
  { name: "Kyoko", lang: "ja-JP", localService: true },
];
assert.equal(pickBestVoice(sampleVoices, "en-US")?.name, "Samantha");
assert.equal(pickBestVoice(sampleVoices, "ja")?.name, "Kyoko");
assert.equal(pickBestVoice(sampleVoices, "yue")?.name, "Sinji");
assert.equal(pickBestVoice([{ name: "Tingting", lang: "zh-CN" }], "yue"), null, "yue must never fall back to zh-CN Mandarin voice");
assert.equal(sanitizeSpeechText("「Aim for the legs!」 /eɪm/ (瞄准下盘) ✨", "en"), "Aim for the legs!");
assert.ok(splitSpeechChunks("First sentence here. Second sentence follows! Third one concludes.", 32).length >= 2);

// 7. Wave 14: 双缓冲 <video muted loop playsinline> 锁镜 WebM 动态底图与零 404 门禁
const {
  AMBIENT_SCENE_SPECS,
  createLogosAmbientController,
  normalizeAmbientPayload,
  selectPlayableAmbientUrl,
} = await import(pathToFileURL(resolve(rootDir, "web-shell/logos-ambient.js")).href);
assert.equal(Object.keys(AMBIENT_SCENE_SPECS).length, 5, "AMBIENT_SCENE_SPECS must cover lw_01..lw_05");
assert.equal(
  normalizeAmbientPayload({ type: "ambient_scene", payload: { backdropSceneId: "lw_03_edict_weaver_atelier", medallionSceneId: "lw_05_wayfarer_medallion_portrait" } }).primarySceneId,
  "lw_03_edict_weaver_atelier",
);
assert.equal(
  selectPlayableAmbientUrl("lw_01_world_law_title", {
    catalogScenes: { lw_01_world_law_title: { webm: "./ambient/lw_01.webm", available: false } },
  }),
  null,
  "unavailable catalog entries must return null so missing .webm files never trigger 404 console errors",
);

class MockVideoElement extends FakeElement {
  constructor() {
    super("video");
    this.muted = false;
    this.defaultMuted = false;
    this.loop = false;
    this.playsInline = false;
    this.preload = "none";
    this.paused = true;
    this.src = "";
    this.readyState = 0;
    this.attrs = new Map();
  }
  setAttribute(k, v) { this.attrs.set(k, String(v)); }
  removeAttribute(k) { this.attrs.delete(k); if (k === "src") this.src = ""; }
  canPlayType(mime) { return mime.includes("vp9") || mime.includes("webm") ? "probably" : ""; }
  load() {}
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  removeEventListener(type, fn) {
    this.listeners = this.listeners.filter((l) => !(l.type === type && l.fn === fn));
  }
  emitReady() {
    this.readyState = 4;
    for (const l of [...this.listeners]) {
      if (l.type === "loadeddata") l.fn({});
    }
  }
}

const timerQueue = [];
const mockAmbientDoc = {
  hidden: false,
  listeners: [],
  createElement(tag) {
    if (tag === "video") return new MockVideoElement();
    const el = new FakeElement(tag);
    el.setAttribute = () => {};
    el.removeAttribute = () => {};
    el.insertBefore = (node) => el.appendChild(node);
    return el;
  },
  addEventListener(type, fn) { this.listeners.push({ type, fn }); },
  removeEventListener(type, fn) { this.listeners = this.listeners.filter((l) => !(l.type === type && l.fn === fn)); },
};
const mockAmbientStage = mockAmbientDoc.createElement("div");
const ambientCtrl = createLogosAmbientController({
  stageWrap: mockAmbientStage,
  rev: "v1.0.test",
  doc: mockAmbientDoc,
  win: {},
  fetchImpl: async () => ({ ok: true, json: async () => ({ scenes: {} }) }),
  scheduleTimer: (fn) => { timerQueue.push(fn); return timerQueue.length; },
  clearScheduledTimer: () => {},
});

// Default catalog (available=false) -> zero src assigned, zero 404
ambientCtrl.syncFromCommand({
  type: "ambient_scene",
  payload: { seq: 1, primarySceneId: "lw_01_world_law_title", backdropSceneId: "lw_01_world_law_title", medallionSceneId: null },
});
assert.equal(ambientCtrl.getDiagnostics().backdrop.slots[0].src, "", "unbundled clip must not assign video.src");

// Enable catalog scenes -> verify slot A -> slot B double-buffered crossfade & muted/loop/playsinline contract
ambientCtrl.setCatalogScenes({
  lw_01_world_law_title: { webm: "./ambient/lw_01_world_law_title.webm", available: true },
  lw_02_mistbridge_lantern_fest: { webm: "./ambient/lw_02_mistbridge_lantern_fest.webm", available: true },
  lw_03_edict_weaver_atelier: { webm: "./ambient/lw_03_edict_weaver_atelier.webm", available: true },
  lw_04_feihualing_moon_courtyard: { webm: "./ambient/lw_04_feihualing_moon_courtyard.webm", available: true },
  lw_05_wayfarer_medallion_portrait: { webm: "./ambient/lw_05_wayfarer_medallion_portrait.webm", available: true },
});
const bStage = mockAmbientStage.querySelector("#ambient-backdrop-stage");
const mStage = mockAmbientStage.querySelector("#ambient-medallion-stage");
const [bSlotA, bSlotB] = bStage.children;
const [mSlotA] = mStage.children;
assert.equal(bSlotA.muted && bSlotA.loop && bSlotA.playsInline, true, "video slots must enforce muted + loop + playsInline");
assert.ok(bSlotA.src.includes("lw_01_world_law_title.webm?v=v1.0.test"), "slot A should preload lw_01 with cache-busting rev");
bSlotA.emitReady();
assert.equal(bSlotA.style.opacity, "1", "slot A fades in after loadeddata");

// Transition lw_01 -> lw_02 (slot B preloads while slot A stays visible until B is ready)
ambientCtrl.syncFromCommand({
  type: "ambient_scene",
  payload: { seq: 2, primarySceneId: "lw_02_mistbridge_lantern_fest", backdropSceneId: "lw_02_mistbridge_lantern_fest", medallionSceneId: null },
});
assert.equal(bSlotA.style.opacity, "1", "slot A must remain visible while slot B decodes first frame (zero black flash)");
assert.equal(bSlotB.style.opacity, "0");
bSlotB.emitReady();
assert.equal(bSlotB.style.opacity, "1", "slot B crossfades to front once ready");
assert.equal(bSlotA.style.opacity, "0", "slot A crossfades out");
while (timerQueue.length) timerQueue.shift()();
assert.equal(bSlotA.paused, true, "faded-out slot A decoder must be paused & released");
assert.equal(bSlotA.src, "");

// Simultaneous lw_03 backdrop + lw_05 circular medallion
ambientCtrl.syncFromCommand({
  type: "ambient_scene",
  payload: {
    seq: 3,
    primarySceneId: "lw_03_edict_weaver_atelier",
    backdropSceneId: "lw_03_edict_weaver_atelier",
    medallionSceneId: "lw_05_wayfarer_medallion_portrait",
  },
});
bSlotA.emitReady();
mSlotA.emitReady();
assert.equal(bSlotA.style.opacity, "1");
assert.equal(mSlotA.style.opacity, "1");
assert.equal(mStage.classList.contains("active"), true, "medallion circular stage must activate for lw_05");

// Eco quality mode suspends & clears decoders
ambientCtrl.setQualityMode("eco");
assert.equal(bSlotA.style.opacity, "0");
assert.equal(mSlotA.style.opacity, "0");
ambientCtrl.dispose();

console.log("[virtual-stick-gate] PASS: capture bypass + PointerEvent/TouchEvent + jump + dual-thumb + Wave 14 anim/TTS/compass/ambient-double-buffer verified!");
