/**
 * 言灵大陆 · Three.js WebGL2 吉卜力动态区块流式加载 (`1.65x ~ 2.0x`) 3D 引擎 (`web-shell/scene3d-engine.js`)
 *
 * 性能与渲染升级：
 * 1. **首屏极速启动 (`5` 个核心 `.glb`)**：启动时仅拉取主角骑士、剑盾与 2 套移动动画，
 *    世界地图由 `ChunkedWorldStreamer` 按可见范围 `1.65x` 实时按区块按需拉取、单帧限流平滑升起，超出 `2.0x` 自动渐隐卸载；
 * 2. **吉卜力流云树影斑驳光 + 空气透视远景雾 (`uMistRadius`)**：使 `1.65x~2.0x` 流式区块边界自然融于水彩青空薄雾；
 * 3. **万物真名 3D 秘境石碑 (`MysteryAltarsManager`) + 听风语灵风铃 (`WindSpiritOrbsManager`)** 全量 3D 射线交互。
 */

import {
  COMBAT_ANIM_PACKS,
  COMBAT_CHAR_FILES,
  COMBAT_WEAPON_FILES,
  COMBAT_WORLD_FILES,
  FACTION_HEX,
  RiggedActorInstance,
  TOWN_ANIM_PACKS,
  TOWN_CHAR_FILES,
  TOWN_WEAPON_FILES,
  WeaponSlashRibbon,
  addInstancedProto,
} from "./scene3d-actors.js";
import { ChunkedWorldStreamer, MysteryAltarsManager } from "./scene3d-chunks.js";
import {
  createArenaRuneTexture,
  createCobblestoneTextures,
  createSoftGlowTexture,
  createWalnutWoodTexture,
  updateOpticsDomOverlay,
} from "./scene3d-materials.js";
import {
  StylizedMaterialPool,
  WindSpiritOrbsManager,
  createGhibliSkyAndClouds,
} from "./scene3d-stylized.js";

async function loadThreeModules() {
  const [THREE, gltfMod, skelMod] = await Promise.all([
    import("three"),
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/utils/SkeletonUtils.js"),
  ]);
  return { THREE, GLTFLoader: gltfMod.GLTFLoader, SkeletonUtils: skelMod };
}

export async function createLogosScene3DEngine({ canvas, opticsEls, rev = "1" }) {
  const { THREE, GLTFLoader, SkeletonUtils } = await loadThreeModules();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(1.65, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x6ec9f7);
  scene.fog = new THREE.FogExp2(0xdbeafe, 0.0058);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 135);
  camera.position.set(0, 6.5, 17);

  const matPool = new StylizedMaterialPool(THREE);
  const skyAndClouds = createGhibliSkyAndClouds(THREE);
  scene.add(skyAndClouds.group);

  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4d7c4f, 1.08);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff6dc, 2.38);
  sunLight.position.set(-14, 24, 15);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 68;
  sunLight.shadow.camera.left = -24;
  sunLight.shadow.camera.right = 24;
  sunLight.shadow.camera.top = 24;
  sunLight.shadow.camera.bottom = -24;
  sunLight.shadow.bias = -0.0006;
  scene.add(sunLight);

  const walnutTex = createWalnutWoodTexture(THREE);
  const cobbleTex = createCobblestoneTextures(THREE);
  const runeTex = createArenaRuneTexture(THREE);
  const glowTex = createSoftGlowTexture(THREE);

  const townGroup = new THREE.Group();
  const combatGroup = new THREE.Group();
  combatGroup.visible = false;
  scene.add(townGroup);
  scene.add(combatGroup);

  const woodMaterial = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: walnutTex }));
  const bankMaterial = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: cobbleTex.ghibliMap }));
  const stoneMaterial = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xcbd5e1 }));

  const clickableTargets = [];
  const bridgeWarmLight = new THREE.PointLight(0xffb454, 4.0, 22, 1.5);
  bridgeWarmLight.position.set(0, 3.6, 0);
  townGroup.add(bridgeWarmLight);

  // 桥头暖光灯笼精灵
  const lanternSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffe096,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });
  for (const [lx, lz] of [[-3.3, 3.2], [3.3, 3.2], [-3.3, -3.2], [3.3, -3.2]]) {
    const sp = new THREE.Sprite(lanternSpriteMat);
    sp.position.set(lx, 2.55, lz);
    sp.scale.setScalar(1.3);
    townGroup.add(sp);
  }

  // 主角脚下心流风环（心流倍率升高时焕发翡翠金微光）
  const playerFlowHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.68, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.45,
      blending: THREE.AdditiveBlending,
    }),
  );
  playerFlowHalo.rotation.x = -Math.PI / 2;
  playerFlowHalo.position.set(0, 0.04, 9.5);
  townGroup.add(playerFlowHalo);

  const loader = new GLTFLoader();
  const glbPromiseCache = new Map();
  const charProtos = new Map();
  const weaponProtos = new Map();
  const worldProtos = new Map();
  const clipsByName = new Map();
  let loadedGlbCount = 0;
  let npcPackStarted = false;
  let combatPackLoading = false;
  let combatPackReady = false;

  const loadGlbCached = (relPath) => {
    if (glbPromiseCache.has(relPath)) return glbPromiseCache.get(relPath);
    const p = new Promise((resolve) => {
      loader.load(
        `./models3d/${relPath}?v=${rev}`,
        (gltf) => {
          loadedGlbCount += 1;
          resolve(gltf);
        },
        undefined,
        () => resolve(null),
      );
    });
    glbPromiseCache.set(relPath, p);
    return p;
  };

  // 动态 1.65x ~ 2.0x 区块流式地图管理器
  const chunkStreamer = new ChunkedWorldStreamer({
    THREE,
    parentGroup: townGroup,
    matPool,
    bankMaterial,
    woodMaterial,
    stoneMaterial,
    glowTex,
    clickableTargets,
    loadGlbCached,
  });
  // 首屏预激活出生点附近区块
  chunkStreamer.syncActiveWindow(null, 0, 9.5, 11.6);

  const spiritOrbs = new WindSpiritOrbsManager(THREE, townGroup, clickableTargets, glowTex);
  const mysteryAltars = new MysteryAltarsManager(THREE, townGroup, clickableTargets, glowTex);

  let townPlayerActor = null;
  const townPlayerTargetPos = new THREE.Vector3(0, 0, 9.5);
  let townPlayerTargetYaw = Math.PI;
  const townNpcActors = new Map();

  let combatPlayerActor = null;
  let combatEnemyActor = null;
  let combatEnemyModelId = "";
  let combatWeaponId = "";
  let combatTelegraphRing = null;
  let combatParryDome = null;
  let combatShockwaveRing = null;
  let combatTorchLight = null;
  const slashRibbon = new WeaponSlashRibbon(THREE, 14);
  combatGroup.add(slashRibbon.mesh);

  buildCombatDioramaBase();

  // 第一梯队极速启动：仅加载 2 套移动动画 + 主角黑骑士与剑盾（5 个小文件瞬间出画面！）
  void (async () => {
    const [animGen, animMove, knightG, swordG, shieldG] = await Promise.all([
      ...TOWN_ANIM_PACKS.map((p) => loadGlbCached(p)),
      loadGlbCached(TOWN_CHAR_FILES.knight),
      loadGlbCached(TOWN_WEAPON_FILES.sword),
      loadGlbCached(TOWN_WEAPON_FILES.shield),
    ]);
    for (const g of [animGen, animMove]) {
      if (!g?.animations) continue;
      for (const clip of g.animations) clipsByName.set(clip.name, clip);
    }
    if (knightG?.scene) charProtos.set("knight", knightG.scene);
    if (swordG?.scene) weaponProtos.set("sword", swordG.scene);
    if (shieldG?.scene) weaponProtos.set("shield", shieldG.scene);

    if (charProtos.has("knight") && !townPlayerActor) {
      townPlayerActor = new RiggedActorInstance(
        THREE,
        SkeletonUtils,
        charProtos.get("knight"),
        clipsByName,
        0.82,
        matPool,
        true,
      );
      townPlayerActor.attachHandItem("right", weaponProtos.get("sword"), 0.92);
      townPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      townPlayerActor.play("Idle_A", 0.05);
      townGroup.add(townPlayerActor.group);
    }
  })();

  function ensureNpcCharProtosLoaded() {
    if (npcPackStarted) return;
    npcPackStarted = true;
    void (async () => {
      for (const [k, p] of Object.entries(TOWN_CHAR_FILES)) {
        if (k === "knight") continue;
        const g = await loadGlbCached(p);
        if (g?.scene) charProtos.set(k, g.scene);
      }
      if (charProtos.has("mage")) charProtos.set("skeleton_mage", charProtos.get("mage"));
      if (charProtos.has("rogue_hooded")) charProtos.set("skeleton_rogue", charProtos.get("rogue_hooded"));
    })();
  }

  function ensureCombatAssetsLoaded() {
    if (combatPackReady || combatPackLoading) return;
    combatPackLoading = true;
    void (async () => {
      const animGltfs = await Promise.all(COMBAT_ANIM_PACKS.map((p) => loadGlbCached(p)));
      for (const g of animGltfs) {
        if (!g?.animations) continue;
        for (const clip of g.animations) clipsByName.set(clip.name, clip);
      }
      await Promise.all([
        ...Object.entries(COMBAT_CHAR_FILES).map(async ([k, p]) => {
          const g = await loadGlbCached(p);
          if (g?.scene) charProtos.set(k, g.scene);
        }),
        ...Object.entries(COMBAT_WEAPON_FILES).map(async ([k, p]) => {
          const g = await loadGlbCached(p);
          if (g?.scene) weaponProtos.set(k, g.scene);
        }),
        ...Object.entries(COMBAT_WORLD_FILES).map(async ([k, p]) => {
          const g = await loadGlbCached(p);
          if (g?.scene) worldProtos.set(k, g.scene);
        }),
      ]);
      combatPackReady = true;
      populateCombatGlbProps();
    })();
  }

  function buildCombatDioramaBase() {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(7.6, 8.1, 1.2, 48), woodMaterial);
    plinth.position.y = -0.62;
    plinth.receiveShadow = true;
    combatGroup.add(plinth);

    const arenaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 48),
      matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: runeTex })),
    );
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0.005;
    arenaFloor.receiveShadow = true;
    combatGroup.add(arenaFloor);

    combatTelegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.22, 40),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    combatTelegraphRing.rotation.x = -Math.PI / 2;
    combatTelegraphRing.position.set(1.75, 0.03, 0);
    combatGroup.add(combatTelegraphRing);

    combatParryDome = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.25, 1),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        wireframe: true,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    combatParryDome.position.set(-1.75, 1.05, 0);
    combatGroup.add(combatParryDome);

    combatShockwaveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.15, 40),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    combatShockwaveRing.rotation.x = -Math.PI / 2;
    combatShockwaveRing.position.set(0, 0.05, 0);
    combatGroup.add(combatShockwaveRing);

    combatTorchLight = new THREE.PointLight(0xffa94d, 8, 15, 1.5);
    combatTorchLight.position.set(0, 3.8, -3.5);
    combatGroup.add(combatTorchLight);
  }

  function populateCombatGlbProps() {
    const pillarTransforms = [];
    const torchProto = worldProtos.get("torch_lit");
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
      const px = Math.sin(a) * 6.1;
      const pz = -Math.cos(a) * 5.2 - 1.2;
      pillarTransforms.push([px, 0, pz, 1.05, -a]);
      if (torchProto && (i === 1 || i === 4)) {
        const t = torchProto.clone(true);
        t.scale.setScalar(1.2);
        t.position.set(px * 0.86, 1.6, pz * 0.86);
        matPool.applyToObjectTree(t, { castShadow: false, receiveShadow: false });
        combatGroup.add(t);
      }
    }
    addInstancedProto(THREE, combatGroup, worldProtos.get("pillar_decorated"), pillarTransforms, matPool);

    const knightProto = charProtos.get("knight");
    if (knightProto && !combatPlayerActor) {
      combatPlayerActor = new RiggedActorInstance(THREE, SkeletonUtils, knightProto, clipsByName, 0.92, matPool, true);
      combatPlayerActor.group.position.set(-1.75, 0, 0);
      combatPlayerActor.group.rotation.y = Math.PI / 2;
      combatPlayerActor.attachHandItem("right", weaponProtos.get("axe") || weaponProtos.get("sword"), 0.92);
      combatPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      combatPlayerActor.play("Idle_A", 0.05);
      combatGroup.add(combatPlayerActor.group);
      combatWeaponId = "blunt_holy";
    }
    ensureCombatEnemy(latestSnapshot?.combat?.enemyModel || "skeleton_warrior");
  }

  function ensureCombatEnemy(modelId) {
    if (combatEnemyActor && combatEnemyModelId === modelId) return;
    const proto = charProtos.get(modelId) || charProtos.get("skeleton_warrior") || charProtos.get("knight");
    if (!proto) return;
    if (combatEnemyActor) combatGroup.remove(combatEnemyActor.group);
    combatEnemyModelId = modelId;
    const scale = modelId === "barbarian" ? 1.04 : 0.94;
    combatEnemyActor = new RiggedActorInstance(THREE, SkeletonUtils, proto, clipsByName, scale, matPool, true);
    combatEnemyActor.group.position.set(1.75, 0, 0);
    combatEnemyActor.group.rotation.y = -Math.PI / 2;
    combatEnemyActor.attachHandItem(
      "right",
      weaponProtos.get(modelId === "barbarian" ? "axe" : "skeleton_blade") || weaponProtos.get("sword"),
      0.95,
    );
    combatEnemyActor.play("Idle_A", 0.05);
    combatGroup.add(combatEnemyActor.group);
  }

  const keysDown = new Set();
  const pendingInput = {
    cameraYawDelta: 0,
    cameraPitchDelta: 0,
    cameraZoomDelta: 0,
    tappedDistrictId: null,
    tappedNpcId: null,
    tappedSpiritId: null,
    tappedMysteryId: null,
    combatAction: null,
  };

  const isTypingInDomInput = () => {
    const el = document.activeElement;
    return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
  };

  window.addEventListener("keydown", (ev) => {
    if (isTypingInDomInput()) return;
    const k = ev.key.toLowerCase();
    keysDown.add(k);
    if (latestSnapshot?.stageMode === "combat") {
      if (k === "j") pendingInput.combatAction = "attack";
      else if (k === "k") pendingInput.combatAction = "parry";
      else if (k === " ") pendingInput.combatAction = "jump";
      else if (k === "l") pendingInput.combatAction = "roll";
      else if (k === "u") pendingInput.combatAction = "block";
      else if (k === "i") pendingInput.combatAction = "ultimate";
    }
  });

  window.addEventListener("keyup", (ev) => {
    keysDown.delete(ev.key.toLowerCase());
  });

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function raycastSceneClick(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(clickableTargets, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData || {};
      if (ud.mysteryId) pendingInput.tappedMysteryId = ud.mysteryId;
      else if (ud.spiritId) pendingInput.tappedSpiritId = ud.spiritId;
      else if (ud.npcId) pendingInput.tappedNpcId = ud.npcId;
      else if (ud.districtId) pendingInput.tappedDistrictId = ud.districtId;
    }
  }

  let latestSnapshot = null;
  let lastHandledCueSeq = 0;
  let parryDomeTimer = 0;
  let shockwaveTimer = 0;
  let currentArtStyle = "ghibli";
  let currentPerfTier = "";

  const smoothCamPos = new THREE.Vector3(0, 7, 17);
  const smoothCamLook = new THREE.Vector3(0, 1.1, 8);
  const tmpCamGoal = new THREE.Vector3();
  const tmpLookGoal = new THREE.Vector3();
  const tmpBase = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();

  let fpsFrameCount = 0;
  let fpsWindowStart = performance.now();
  let measuredFps = 60;
  let measuredDrawCalls = 0;

  function applyPerformanceTier(tier = "high", artStyle = "ghibli") {
    const key = `${tier}_${artStyle}`;
    if (key === currentPerfTier) return;
    currentPerfTier = key;
    const isEco = tier === "eco";
    renderer.setPixelRatio(isEco ? 1 : Math.min(1.65, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = !isEco;
    sunLight.castShadow = !isEco;
    bridgeWarmLight.visible = !isEco;
    if (combatTorchLight) combatTorchLight.visible = !isEco;
    const showOutline = !isEco && artStyle !== "miniature_pbr";
    townPlayerActor?.setOutlineVisible(showOutline);
    combatPlayerActor?.setOutlineVisible(showOutline);
    combatEnemyActor?.setOutlineVisible(showOutline);
    bankMaterial.map = artStyle === "miniature_pbr" ? cobbleTex.classicMap : cobbleTex.ghibliMap;
    bankMaterial.needsUpdate = true;
  }

  function applyAtmosphereAndStyle(optics) {
    const hour = optics?.hour ?? 16;
    const weather = optics?.weather ?? "clear";
    const artStyle = optics?.artStyle ?? "ghibli";
    const perfTier = optics?.perfTier ?? "high";
    currentArtStyle = artStyle;

    applyPerformanceTier(perfTier, artStyle);
    matPool.applyPalette(artStyle, hour);

    const isNight = hour >= 20 || hour < 5;
    const isDusk = (hour >= 5 && hour < 8) || (hour >= 17 && hour < 20);
    let mistHex = 0xe0f2fe;

    if (artStyle === "miniature_pbr") {
      mistHex = isNight ? 0x0d1526 : 0x1c2d44;
      scene.fog.density = weather === "fog" ? 0.022 : 0.01;
      sunLight.color.setHex(isNight ? 0x7dd3fc : 0xfff1d6);
      sunLight.intensity = isNight ? 0.8 : 2.4;
      hemiLight.intensity = isNight ? 0.42 : 0.8;
    } else if (isNight) {
      mistHex = 0x172b56;
      scene.fog.density = weather === "fog" ? 0.018 : 0.008;
      sunLight.color.setHex(0x93c5fd);
      sunLight.intensity = 0.95;
      hemiLight.color.setHex(0x60a5fa);
      hemiLight.groundColor.setHex(0x1e293b);
      hemiLight.intensity = 0.65;
    } else if (artStyle === "twilight_anime" || isDusk) {
      mistHex = 0xfdba74;
      scene.fog.density = weather === "fog" ? 0.015 : 0.0065;
      sunLight.color.setHex(0xffbe76);
      sunLight.intensity = 2.35;
      sunLight.position.set(-18, 13, 14);
      hemiLight.color.setHex(0xf9a8d4);
      hemiLight.groundColor.setHex(0x4c1d95);
      hemiLight.intensity = 0.92;
    } else {
      mistHex = weather === "fog" ? 0xcbd5e1 : 0xdcf4ff;
      scene.fog.density = weather === "fog" ? 0.017 : 0.0052;
      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 2.48;
      sunLight.position.set(-13, 24, 14);
      hemiLight.color.setHex(0xbae6fd);
      hemiLight.groundColor.setHex(0x4d7c4f);
      hemiLight.intensity = 1.12;
    }

    scene.fog.color.setHex(mistHex);
    matPool.uniforms.uMistColor.value.setHex(mistHex);
    bridgeWarmLight.intensity = isNight ? 6.5 : isDusk ? 4.5 : 1.4;
  }

  function syncTownActors(town) {
    if (!town) return;
    ensureNpcCharProtosLoaded();

    townPlayerTargetPos.set(town.playerX, town.playerY, town.playerZ);
    townPlayerTargetYaw = town.playerYaw;
    townPlayerActor?.play(town.playerClip || "Idle_A", 0.14);

    // 驱动动态 1.65x~2.0x 区块流式加载与着色器远景雾半径
    chunkStreamer.syncActiveWindow(
      town.activeChunkKeys,
      town.playerX,
      town.playerZ,
      town.visibleRadius || 11.6,
    );
    matPool.uniforms.uMistRadius.value = Math.max(18.0, (town.unloadRadius || 23.0) * 1.12);

    spiritOrbs.sync(town.spirits);
    mysteryAltars.sync(town.mysteries);

    const activeNpcIds = new Set();
    for (const npc of town.npcs || []) {
      activeNpcIds.add(npc.id);
      let actor = townNpcActors.get(npc.id);
      if (!actor && charProtos.size > 1) {
        const proto = charProtos.get(npc.model) || charProtos.get("ranger") || charProtos.get("knight");
        if (proto) {
          actor = new RiggedActorInstance(THREE, SkeletonUtils, proto, clipsByName, 0.78, matPool, false);
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.42, 0.56, 20),
            new THREE.MeshBasicMaterial({
              color: FACTION_HEX[npc.lang] || 0x60a5fa,
              side: THREE.DoubleSide,
              transparent: true,
              opacity: 0.72,
            }),
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = 0.03;
          actor.group.add(halo);
          actor.group.traverse((m) => {
            if (m.isMesh) {
              m.userData = { npcId: npc.id };
              clickableTargets.push(m);
            }
          });
          townGroup.add(actor.group);
          townNpcActors.set(npc.id, actor);
        }
      }
      if (actor) {
        actor.group.visible = true;
        actor.group.position.set(npc.x, npc.y || 0, npc.z);
        actor.group.rotation.y = npc.yaw;
        actor.play(npc.clip || "Idle_A", 0.18);
      }
    }

    // 超出活跃流式区块范围的居民自动隐藏，跳过骨骼与渲染遍历
    for (const [id, actor] of townNpcActors.entries()) {
      if (!activeNpcIds.has(id)) {
        actor.group.visible = false;
      }
    }
  }

  function syncCombatStage(combat) {
    if (!combat) return;
    ensureCombatAssetsLoaded();
    if (combatPackReady) {
      ensureCombatEnemy(combat.enemyModel || "skeleton_warrior");
    }

    if (combatPlayerActor && combat.weaponId && combat.weaponId !== combatWeaponId) {
      combatWeaponId = combat.weaponId;
      const wKey = combat.weaponId === "blunt_holy" ? "axe" : "sword";
      combatPlayerActor.attachHandItem("right", weaponProtos.get(wKey) || weaponProtos.get("sword"), 0.92);
    }

    if (combatPlayerActor) {
      combatPlayerActor.group.position.set(combat.playerX, combat.playerY, 0);
      combatPlayerActor.play(combat.playerClip || "Idle_A", 0.08);
    }
    if (combatEnemyActor) {
      combatEnemyActor.group.position.set(combat.enemyX, 0, 0);
      combatEnemyActor.play(combat.enemyClip || "Idle_A", 0.08);
    }

    if (combatTelegraphRing) {
      if (combat.telegraphProgress > 0.01) {
        combatTelegraphRing.position.x = combat.enemyX;
        combatTelegraphRing.material.opacity = 0.78;
        combatTelegraphRing.material.color.setHex(
          combat.perfectParryZone ? 0xfde047 : combat.parryWindowOpen ? 0xfbbf24 : 0xef4444,
        );
        combatTelegraphRing.scale.setScalar(0.65 + combat.telegraphProgress * 0.95);
      } else {
        combatTelegraphRing.material.opacity = 0;
      }
    }

    if (combat.cueSeq && combat.cueSeq !== lastHandledCueSeq) {
      lastHandledCueSeq = combat.cueSeq;
      const k = combat.cueKind;
      if (k === "slash_holy") slashRibbon.pulse(0xfde047, 0.36);
      else if (k === "slash_flame") slashRibbon.pulse(0xf97316, 0.36);
      else if (k === "slash_wind") slashRibbon.pulse(0x34d399, 0.38);
      else if (k === "slash_frost") slashRibbon.pulse(0x38bdf8, 0.36);
      else if (k === "parry_gold" || k === "parry_perfect") {
        parryDomeTimer = k === "parry_perfect" ? 0.52 : 0.35;
        slashRibbon.pulse(0xfef08a, 0.32);
      } else if (k === "execution_burst" || k === "ultimate_cast") {
        shockwaveTimer = 0.68;
        slashRibbon.pulse(0x38bdf8, 0.55);
      }
    }
  }

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  let prevNow = performance.now();
  function animate(now) {
    requestAnimationFrame(animate);
    const rawDt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
    prevNow = now;
    const nowSec = now * 0.001;

    if (latestSnapshot?.layout === "hidden") return;

    const optics = latestSnapshot?.optics;
    const isEco = optics?.perfTier === "eco";
    const hour = optics?.hour ?? 16;
    const weather = optics?.weather ?? "clear";

    matPool.uniforms.uTime.value = nowSec;
    skyAndClouds.updateStyleAndTime(currentArtStyle, hour, weather, nowSec);

    const isCombat = latestSnapshot?.stageMode === "combat";
    townGroup.visible = !isCombat;
    combatGroup.visible = isCombat;

    if (isCombat) {
      matPool.uniforms.uPlayerPos.value.set(0, 0, 0);
      matPool.uniforms.uMistRadius.value = 38.0;
      ensureCombatAssetsLoaded();
      const hitStop = latestSnapshot?.combat?.hitStopStrength || 0;
      const visualDt = rawDt * (1 - hitStop * 0.88);
      combatPlayerActor?.update(visualDt);
      combatEnemyActor?.update(visualDt);
      slashRibbon.update(visualDt, combatPlayerActor, tmpBase, tmpTip);

      if (parryDomeTimer > 0 && combatParryDome && combatPlayerActor) {
        parryDomeTimer = Math.max(0, parryDomeTimer - rawDt);
        combatParryDome.position.x = combatPlayerActor.group.position.x + 0.35;
        combatParryDome.rotation.y += rawDt * 5.5;
        combatParryDome.scale.setScalar(1.3 - parryDomeTimer * 0.6);
        combatParryDome.material.opacity = Math.min(0.88, parryDomeTimer * 2.2);
      } else if (combatParryDome) {
        combatParryDome.material.opacity = 0;
      }

      if (shockwaveTimer > 0 && combatShockwaveRing) {
        shockwaveTimer = Math.max(0, shockwaveTimer - rawDt);
        const p = 1 - shockwaveTimer / 0.68;
        combatShockwaveRing.scale.setScalar(0.8 + p * 5.4);
        combatShockwaveRing.material.opacity = (1 - p) * 0.85;
      } else if (combatShockwaveRing) {
        combatShockwaveRing.material.opacity = 0;
      }

      const c = latestSnapshot?.combat;
      const midX = c ? (c.playerX + c.enemyX) * 0.5 : 0;
      const distZ = c?.phase === "broken" || c?.phase === "chant" ? 5.6 : 7.2;
      const shake = (c?.shakeAmplitude || 0) * 0.015;
      tmpCamGoal.set(midX + Math.sin(now * 0.06) * shake, 2.55 + Math.cos(now * 0.075) * shake, distZ);
      tmpLookGoal.set(midX, 1.18, 0);
      smoothCamPos.lerp(tmpCamGoal, 0.14);
      smoothCamLook.lerp(tmpLookGoal, 0.18);
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);
    } else {
      chunkStreamer.step(rawDt, nowSec, optics?.perfTier || "high", currentArtStyle, hour);
      spiritOrbs.update(nowSec, rawDt);
      mysteryAltars.update(nowSec, rawDt);

      if (townPlayerActor) {
        townPlayerActor.group.position.lerp(townPlayerTargetPos, 0.25);
        townPlayerActor.group.rotation.y = townPlayerTargetYaw;
        townPlayerActor.update(rawDt);
        matPool.uniforms.uPlayerPos.value.copy(townPlayerActor.group.position);
        playerFlowHalo.position.set(
          townPlayerActor.group.position.x,
          townPlayerActor.group.position.y + 0.04,
          townPlayerActor.group.position.z,
        );
      } else {
        matPool.uniforms.uPlayerPos.value.copy(townPlayerTargetPos);
      }
      playerFlowHalo.rotation.z = nowSec * 1.2;

      // 太阳阴影相机跟随主角平移，确保 64m×64m 全谷任意区块均有锐利柔和树影
      sunLight.target.position.set(townPlayerTargetPos.x, 0, townPlayerTargetPos.z);
      sunLight.target.updateMatrixWorld();
      sunLight.position.set(townPlayerTargetPos.x - 13, 24, townPlayerTargetPos.z + 14);

      const px = townPlayerTargetPos.x;
      const pz = townPlayerTargetPos.z;
      for (const npcActor of townNpcActors.values()) {
        if (!npcActor.group.visible) continue;
        const dx = npcActor.group.position.x - px;
        const dz = npcActor.group.position.z - pz;
        npcActor.updateWithLod(rawDt, dx * dx + dz * dz, isEco);
      }

      const t = latestSnapshot?.town;
      if (latestSnapshot?.stageMode === "diorama") {
        const orbit = now * 0.00018;
        tmpCamGoal.set(Math.sin(orbit) * 16, 11.5, Math.cos(orbit) * 16);
        tmpLookGoal.set(0, 0.8, 0);
        smoothCamPos.lerp(tmpCamGoal, 0.06);
        smoothCamLook.lerp(tmpLookGoal, 0.08);
      } else if (t) {
        const dist = t.cameraDistance || 8.6;
        const pitch = t.cameraPitch || 0.42;
        const yaw = t.cameraYaw || 0;
        const horiz = Math.cos(pitch) * dist;
        tmpCamGoal.set(
          t.playerX + Math.sin(yaw) * horiz,
          t.playerY + 1.45 + Math.sin(pitch) * dist,
          t.playerZ + Math.cos(yaw) * horiz,
        );
        tmpLookGoal.set(t.playerX, t.playerY + 1.25, t.playerZ);
        smoothCamPos.lerp(tmpCamGoal, 0.16);
        smoothCamLook.lerp(tmpLookGoal, 0.22);
      }
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);
    }

    renderer.render(scene, camera);
    measuredDrawCalls = renderer.info.render.calls;

    fpsFrameCount += 1;
    const elapsedMs = now - fpsWindowStart;
    if (elapsedMs >= 500) {
      measuredFps = Math.min(120, Math.max(1, Math.round((fpsFrameCount * 1000) / elapsedMs)));
      fpsFrameCount = 0;
      fpsWindowStart = now;
    }
  }
  requestAnimationFrame(animate);

  return {
    resize,
    addOrbitDelta(dyaw, dpitch, dzoom) {
      pendingInput.cameraYawDelta += dyaw;
      pendingInput.cameraPitchDelta += dpitch;
      pendingInput.cameraZoomDelta += dzoom;
    },
    handleTap(clientX, clientY) {
      raycastSceneClick(clientX, clientY);
    },
    handleCommand(cmd) {
      if (!cmd) return { ok: true };
      if (cmd.type === "teleport_district" && townPlayerActor) {
        townPlayerActor.group.position.set(cmd.x || 0, 0, cmd.z || 0);
      } else if (cmd.type === "pulse_vfx") {
        if (cmd.cue === "spirit_bloom") spiritOrbs.triggerBloom(cmd.x || 0, cmd.z || 0);
        else if (cmd.cue === "mystery_awaken") mysteryAltars.triggerAwaken(cmd.x || 0, cmd.z || 0);
      }
      return { ok: true };
    },
    syncFromGuest(snapshot) {
      latestSnapshot = snapshot;
      if (snapshot?.optics) {
        applyAtmosphereAndStyle(snapshot.optics);
        updateOpticsDomOverlay(opticsEls, snapshot.optics, snapshot.layout);
      }
      if (snapshot?.town) syncTownActors(snapshot.town);
      if (snapshot?.combat && snapshot.stageMode === "combat") syncCombatStage(snapshot.combat);

      let moveX = 0;
      let moveZ = 0;
      if (keysDown.has("a") || keysDown.has("arrowleft")) moveX -= 1;
      if (keysDown.has("d") || keysDown.has("arrowright")) moveX += 1;
      if (keysDown.has("w") || keysDown.has("arrowup")) moveZ -= 1;
      if (keysDown.has("s") || keysDown.has("arrowdown")) moveZ += 1;

      const styleTag =
        currentArtStyle === "ghibli"
          ? "吉卜力流式3D"
          : currentArtStyle === "twilight_anime"
            ? "暮色流式3D"
            : "微缩流式3D";

      const out = {
        moveX,
        moveZ,
        sprint: keysDown.has("shift"),
        cameraYawDelta: pendingInput.cameraYawDelta,
        cameraPitchDelta: pendingInput.cameraPitchDelta,
        cameraZoomDelta: pendingInput.cameraZoomDelta,
        tappedDistrictId: pendingInput.tappedDistrictId,
        tappedNpcId: pendingInput.tappedNpcId,
        tappedSpiritId: pendingInput.tappedSpiritId,
        tappedMysteryId: pendingInput.tappedMysteryId,
        combatAction: pendingInput.combatAction,
        backend: styleTag,
        loadedGlbCount,
        loadedChunks: chunkStreamer.countMountedChunks(),
        fps: measuredFps,
        drawCalls: measuredDrawCalls,
      };
      pendingInput.cameraYawDelta = 0;
      pendingInput.cameraPitchDelta = 0;
      pendingInput.cameraZoomDelta = 0;
      pendingInput.tappedDistrictId = null;
      pendingInput.tappedNpcId = null;
      pendingInput.tappedSpiritId = null;
      pendingInput.tappedMysteryId = null;
      pendingInput.combatAction = null;
      return out;
    },
  };
}
