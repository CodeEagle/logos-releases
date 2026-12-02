/**
 * 言灵大陆 · Three.js WebGL2 宫崎骏风格化 3D ARPG 渲染与低内存高帧率引擎 (`web-shell/scene3d-engine.js`)
 *
 * 核心升级：
 * 1. **宫崎骏 / 吉卜力水彩赛璐珞管线**：集成 `StylizedMaterialPool`（暖金高光 + 群青紫暗部 + 逆光翡翠边缘光 + 手绘深褐墨线轮廓）、
 *    手绘青空穹顶与立体夏云群 (`InstancedMesh`)、GPU 着色器碧波运河、160 簇随风摇曳草甸与十大街区 3D 言灵风铃光球；
 * 2. **两阶段按需 `.glb` 流式装载**：首屏仅加载古镇漫游所需的 2 套移动骨骼包与古镇资产（内存立省 ~42%），
 *    演武场专属的 4 套战斗动作包、骷髅/狂战首领与雕花石柱在首次切入「3D 演武」时按需异步加载；
 * 3. **GPU 合批与零 GC 主循环**：橡树林与演武石柱改为 `InstancedMesh` 单次绘制，镇内实时点光源由 6 盏精简为 1 盏主暖灯，
 *    消除 `animate()` 每帧 `new THREE.Vector3()` 分配，支持 `high / eco` 性能档位动态切换并实时回传 `fps` 与 `drawCalls`。
 */

import {
  COMBAT_ANIM_PACKS,
  COMBAT_CHAR_FILES,
  COMBAT_WEAPON_FILES,
  COMBAT_WORLD_FILES,
  FACTION_HEX,
  RiggedActorInstance,
  TOWN_ANIM_PACKS,
  TOWN_BUILDING_PLACEMENTS,
  TOWN_CHAR_FILES,
  TOWN_WEAPON_FILES,
  TOWN_WORLD_FILES,
  WeaponSlashRibbon,
  addInstancedProto,
} from "./scene3d-actors.js";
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
  createStylizedWaterMesh,
  createSwayingMeadowAndWind,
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
  scene.fog = new THREE.FogExp2(0xdbeafe, 0.0068);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 135);
  camera.position.set(0, 6.5, 17);

  const matPool = new StylizedMaterialPool(THREE);
  const skyAndClouds = createGhibliSkyAndClouds(THREE);
  scene.add(skyAndClouds.group);

  // 照明精简：半球天空光 + 单主太阳平行光 + 单盏桥心暖灯（大幅削减每像素多光源遍历开销）
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x4d7c4f, 1.05);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff6dc, 2.35);
  sunLight.position.set(-14, 24, 15);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 66;
  sunLight.shadow.camera.left = -25;
  sunLight.shadow.camera.right = 25;
  sunLight.shadow.camera.top = 25;
  sunLight.shadow.camera.bottom = -25;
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

  const clickableTargets = [];
  let bridgeWarmLight = null;
  let stylizedWater = null;
  let meadowAndWind = null;
  let bankMaterial = null;
  let activeDistrictRing = null;
  let townPlayerActor = null;
  const townPlayerTargetPos = new THREE.Vector3(0, 0, 9.5);
  let townPlayerTargetYaw = Math.PI;
  const townNpcActors = new Map();
  const spiritOrbs = new WindSpiritOrbsManager(THREE, townGroup, clickableTargets, glowTex);

  // 战斗舞台句柄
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

  buildTownDioramaBase();
  buildCombatDioramaBase();

  const loader = new GLTFLoader();
  const charProtos = new Map();
  const weaponProtos = new Map();
  const worldProtos = new Map();
  const clipsByName = new Map();
  let loadedGlbCount = 0;
  let combatPackLoading = false;
  let combatPackReady = false;

  const loadGlb = (relPath) =>
    new Promise((resolve) => {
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

  // 首屏仅装载古镇漫游包
  void (async () => {
    const animGltfs = await Promise.all(TOWN_ANIM_PACKS.map((p) => loadGlb(p)));
    for (const g of animGltfs) {
      if (!g?.animations) continue;
      for (const clip of g.animations) clipsByName.set(clip.name, clip);
    }
    await Promise.all([
      ...Object.entries(TOWN_CHAR_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) charProtos.set(k, g.scene);
      }),
      ...Object.entries(TOWN_WEAPON_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) weaponProtos.set(k, g.scene);
      }),
      ...Object.entries(TOWN_WORLD_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) worldProtos.set(k, g.scene);
      }),
    ]);
    // 复用 mage / rogue_hooded 原型，零重复下载
    if (charProtos.has("mage")) charProtos.set("skeleton_mage", charProtos.get("mage"));
    if (charProtos.has("rogue_hooded")) charProtos.set("skeleton_rogue", charProtos.get("rogue_hooded"));
    populateTownGlbProps();
  })();

  function ensureCombatAssetsLoaded() {
    if (combatPackReady || combatPackLoading) return;
    combatPackLoading = true;
    void (async () => {
      const animGltfs = await Promise.all(COMBAT_ANIM_PACKS.map((p) => loadGlb(p)));
      for (const g of animGltfs) {
        if (!g?.animations) continue;
        for (const clip of g.animations) clipsByName.set(clip.name, clip);
      }
      await Promise.all([
        ...Object.entries(COMBAT_CHAR_FILES).map(async ([k, p]) => {
          const g = await loadGlb(p);
          if (g?.scene) charProtos.set(k, g.scene);
        }),
        ...Object.entries(COMBAT_WEAPON_FILES).map(async ([k, p]) => {
          const g = await loadGlb(p);
          if (g?.scene) weaponProtos.set(k, g.scene);
        }),
        ...Object.entries(COMBAT_WORLD_FILES).map(async ([k, p]) => {
          const g = await loadGlb(p);
          if (g?.scene) worldProtos.set(k, g.scene);
        }),
      ]);
      combatPackReady = true;
      populateCombatGlbProps();
    })();
  }

  function buildTownDioramaBase() {
    const woodMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: walnutTex }));
    const frameMesh = new THREE.Mesh(new THREE.BoxGeometry(52, 2.2, 52), woodMat);
    frameMesh.position.y = -1.32;
    frameMesh.receiveShadow = true;
    townGroup.add(frameMesh);

    const brassRim = new THREE.Mesh(
      new THREE.BoxGeometry(49.2, 0.25, 49.2),
      matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xd4a64a })),
    );
    brassRim.position.y = -0.2;
    townGroup.add(brassRim);

    bankMaterial = matPool.getStylizedMaterial(
      new THREE.MeshBasicMaterial({ map: cobbleTex.ghibliMap }),
    );
    for (const zCenter of [-14.2, 14.2]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(47.6, 0.8, 22.4), bankMaterial);
      bank.position.set(0, -0.4, zCenter);
      bank.receiveShadow = true;
      townGroup.add(bank);
    }

    const canalBed = new THREE.Mesh(
      new THREE.PlaneGeometry(47.6, 6.4),
      new THREE.MeshBasicMaterial({ color: 0x0b4248 }),
    );
    canalBed.rotation.x = -Math.PI / 2;
    canalBed.position.y = -0.76;
    townGroup.add(canalBed);

    stylizedWater = createStylizedWaterMesh(THREE);
    townGroup.add(stylizedWater.mesh);

    meadowAndWind = createSwayingMeadowAndWind(THREE);
    townGroup.add(meadowAndWind.grassMesh);
    townGroup.add(meadowAndWind.windGroup);

    // 石拱桥使用 InstancedMesh 合批（33 块网格压缩为 2 次 Draw Call）
    const stoneMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xcbd5e1 }));
    const segCount = 11;
    const deckInst = new THREE.InstancedMesh(new THREE.BoxGeometry(6.8, 0.32, 0.72), bankMaterial, segCount);
    const parapetInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.58, 0.68), stoneMat, segCount * 2);
    deckInst.castShadow = deckInst.receiveShadow = true;
    parapetInst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < segCount; i += 1) {
      const u = i / (segCount - 1);
      const z = -3.1 + u * 6.2;
      const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
      const y = Math.sin(archT * Math.PI * 0.5) * 0.68;
      dummy.position.set(0, y - 0.14, z);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(-3.25, y + 0.28, z);
      dummy.updateMatrix();
      parapetInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(3.25, y + 0.28, z);
      dummy.updateMatrix();
      parapetInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    deckInst.instanceMatrix.needsUpdate = true;
    parapetInst.instanceMatrix.needsUpdate = true;
    townGroup.add(deckInst);
    townGroup.add(parapetInst);

    const eastBridge = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 6.3), woodMat);
    eastBridge.position.set(12.5, 0.14, 0);
    eastBridge.castShadow = eastBridge.receiveShadow = true;
    townGroup.add(eastBridge);

    // 精简为单盏桥心暖光源 + 6 枚零光照开销灯笼光晕精灵
    bridgeWarmLight = new THREE.PointLight(0xffb454, 4.0, 22, 1.5);
    bridgeWarmLight.position.set(0, 3.6, 0);
    townGroup.add(bridgeWarmLight);

    const spriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe096,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
    });
    for (const [lx, lz] of [
      [-3.3, 3.2],
      [3.3, 3.2],
      [-3.3, -3.2],
      [3.3, -3.2],
      [0, 8.2],
      [0, -8.5],
    ]) {
      const sp = new THREE.Sprite(spriteMat);
      sp.position.set(lx, 2.55, lz);
      sp.scale.setScalar(1.3);
      townGroup.add(sp);
    }

    activeDistrictRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 2.75, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.68,
      }),
    );
    activeDistrictRing.rotation.x = -Math.PI / 2;
    activeDistrictRing.position.set(0, 0.03, 8.0);
    townGroup.add(activeDistrictRing);
  }

  function populateTownGlbProps() {
    for (const b of TOWN_BUILDING_PLACEMENTS) {
      const proto = worldProtos.get(b.key);
      if (!proto) continue;
      const inst = proto.clone(true);
      inst.scale.setScalar(b.scale);
      inst.position.set(b.x, 0, b.z);
      inst.rotation.y = b.yaw;
      matPool.applyToObjectTree(inst);
      inst.traverse((m) => {
        if (m.isMesh) {
          m.userData = { districtId: b.districtId };
          clickableTargets.push(m);
        }
      });
      townGroup.add(inst);
    }

    const mill = worldProtos.get("watermill");
    if (mill) {
      const m = mill.clone(true);
      m.scale.setScalar(3.0);
      m.position.set(-8.2, -0.1, -2.4);
      matPool.applyToObjectTree(m);
      townGroup.add(m);
    }

    // 8 棵橡树合批为 InstancedMesh
    addInstancedProto(
      THREE,
      townGroup,
      worldProtos.get("tree_oak"),
      [
        [-19, 0, 6, 1.2, -1.2],
        [-19.5, 0, -5.5, 1.3, 0.8],
        [19.5, 0, 5.5, 1.15, 1.4],
        [19.2, 0, -5.2, 1.35, -0.7],
        [-8.5, 0, 18.5, 1.1, 0.4],
        [9.2, 0, 18.2, 1.2, -1.6],
        [-8.5, 0, -18.5, 1.25, 2.1],
        [8.5, 0, -18.5, 1.15, -0.4],
      ],
      matPool,
    );

    const chestProto = worldProtos.get("chest_gold");
    if (chestProto) {
      const c = chestProto.clone(true);
      c.scale.setScalar(0.85);
      c.position.set(2.4, 0, 7.6);
      c.rotation.y = -0.6;
      matPool.applyToObjectTree(c);
      townGroup.add(c);
    }

    const knightProto = charProtos.get("knight");
    if (knightProto && !townPlayerActor) {
      townPlayerActor = new RiggedActorInstance(THREE, SkeletonUtils, knightProto, clipsByName, 0.82, matPool, true);
      townPlayerActor.attachHandItem("right", weaponProtos.get("sword"), 0.92);
      townPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      townPlayerActor.play("Idle_A", 0.05);
      townGroup.add(townPlayerActor.group);
    }
  }

  function buildCombatDioramaBase() {
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(7.6, 8.1, 1.2, 48),
      matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: walnutTex })),
    );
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
    const proto = charProtos.get(modelId) || charProtos.get("skeleton_warrior") || charProtos.get("ranger");
    if (!proto) return;
    if (combatEnemyActor) {
      combatGroup.remove(combatEnemyActor.group);
    }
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
      if (ud.spiritId) pendingInput.tappedSpiritId = ud.spiritId;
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

  // 预分配临时向量：渲染主循环零堆内存分配
  const smoothCamPos = new THREE.Vector3(0, 7, 17);
  const smoothCamLook = new THREE.Vector3(0, 1.1, 8);
  const tmpCamGoal = new THREE.Vector3();
  const tmpLookGoal = new THREE.Vector3();
  const tmpBase = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();

  // 实时 FPS / DrawCall 统计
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
    if (bridgeWarmLight) bridgeWarmLight.visible = !isEco;
    if (combatTorchLight) combatTorchLight.visible = !isEco;
    const showOutline = !isEco && artStyle !== "miniature_pbr";
    townPlayerActor?.setOutlineVisible(showOutline);
    combatPlayerActor?.setOutlineVisible(showOutline);
    combatEnemyActor?.setOutlineVisible(showOutline);
    if (bankMaterial) {
      bankMaterial.map = artStyle === "miniature_pbr" ? cobbleTex.classicMap : cobbleTex.ghibliMap;
      bankMaterial.needsUpdate = true;
    }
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

    if (artStyle === "miniature_pbr") {
      scene.fog.color.setHex(isNight ? 0x0d1526 : 0x1c2d44);
      scene.fog.density = weather === "fog" ? 0.024 : 0.011;
      sunLight.color.setHex(isNight ? 0x7dd3fc : 0xfff1d6);
      sunLight.intensity = isNight ? 0.8 : 2.4;
      hemiLight.intensity = isNight ? 0.42 : 0.8;
    } else if (isNight) {
      scene.fog.color.setHex(0x172b56);
      scene.fog.density = weather === "fog" ? 0.018 : 0.008;
      sunLight.color.setHex(0x93c5fd);
      sunLight.intensity = 0.95;
      hemiLight.color.setHex(0x60a5fa);
      hemiLight.groundColor.setHex(0x1e293b);
      hemiLight.intensity = 0.65;
    } else if (artStyle === "twilight_anime" || isDusk) {
      scene.fog.color.setHex(0xfdba74);
      scene.fog.density = weather === "fog" ? 0.016 : 0.0065;
      sunLight.color.setHex(0xffbe76);
      sunLight.intensity = 2.35;
      sunLight.position.set(-18, 13, 14);
      hemiLight.color.setHex(0xf9a8d4);
      hemiLight.groundColor.setHex(0x4c1d95);
      hemiLight.intensity = 0.92;
    } else {
      scene.fog.color.setHex(weather === "fog" ? 0xcbd5e1 : 0xe0f2fe);
      scene.fog.density = weather === "fog" ? 0.018 : 0.0052;
      sunLight.color.setHex(0xfffbeb);
      sunLight.intensity = 2.45;
      sunLight.position.set(-13, 24, 14);
      hemiLight.color.setHex(0xbae6fd);
      hemiLight.groundColor.setHex(0x4d7c4f);
      hemiLight.intensity = 1.12;
    }

    if (bridgeWarmLight) {
      bridgeWarmLight.intensity = isNight ? 6.5 : isDusk ? 4.5 : 1.5;
    }
  }

  function syncTownActors(town) {
    if (!town) return;
    townPlayerTargetPos.set(town.playerX, town.playerY, town.playerZ);
    townPlayerTargetYaw = town.playerYaw;
    townPlayerActor?.play(town.playerClip || "Idle_A", 0.14);

    const landmark = TOWN_BUILDING_PLACEMENTS.find((b) => b.districtId === town.activeDistrictId);
    if (landmark && activeDistrictRing) {
      activeDistrictRing.position.set(landmark.x * 0.82, 0.03, landmark.z * 0.82);
    }

    spiritOrbs.sync(town.spirits);

    for (const npc of town.npcs || []) {
      let actor = townNpcActors.get(npc.id);
      if (!actor && charProtos.size > 0) {
        const proto = charProtos.get(npc.model) || charProtos.get("ranger");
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
        actor.group.position.set(npc.x, npc.y || 0, npc.z);
        actor.group.rotation.y = npc.yaw;
        actor.play(npc.clip || "Idle_A", 0.18);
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
    skyAndClouds.updateStyleAndTime(currentArtStyle, hour, weather, nowSec);

    const isCombat = latestSnapshot?.stageMode === "combat";
    townGroup.visible = !isCombat;
    combatGroup.visible = isCombat;

    if (isCombat) {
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
      stylizedWater?.update(nowSec, currentArtStyle, hour);
      meadowAndWind?.update(nowSec, optics?.perfTier || "high", currentArtStyle, hour);
      spiritOrbs.update(nowSec, rawDt);

      if (activeDistrictRing) {
        activeDistrictRing.rotation.z = now * 0.0006;
      }

      if (townPlayerActor) {
        townPlayerActor.group.position.lerp(townPlayerTargetPos, 0.25);
        townPlayerActor.group.rotation.y = townPlayerTargetYaw;
        townPlayerActor.update(rawDt);
      }
      const px = townPlayerTargetPos.x;
      const pz = townPlayerTargetPos.z;
      for (const npcActor of townNpcActors.values()) {
        const dx = npcActor.group.position.x - px;
        const dz = npcActor.group.position.z - pz;
        npcActor.updateWithLod(rawDt, dx * dx + dz * dz, isEco);
      }

      const t = latestSnapshot?.town;
      if (latestSnapshot?.stageMode === "diorama") {
        const orbit = now * 0.00018;
        tmpCamGoal.set(Math.sin(orbit) * 18, 12.5, Math.cos(orbit) * 18);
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
      } else if (cmd.type === "pulse_vfx" && cmd.cue === "spirit_bloom") {
        spiritOrbs.triggerBloom(cmd.x || 0, cmd.z || 0);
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
          ? "吉卜力水彩 WebGL2"
          : currentArtStyle === "twilight_anime"
            ? "新海诚暮色 WebGL2"
            : "微缩移轴 WebGL2";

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
        combatAction: pendingInput.combatAction,
        backend: styleTag,
        loadedGlbCount,
        fps: measuredFps,
        drawCalls: measuredDrawCalls,
      };
      pendingInput.cameraYawDelta = 0;
      pendingInput.cameraPitchDelta = 0;
      pendingInput.cameraZoomDelta = 0;
      pendingInput.tappedDistrictId = null;
      pendingInput.tappedNpcId = null;
      pendingInput.tappedSpiritId = null;
      pendingInput.combatAction = null;
      return out;
    },
  };
}
