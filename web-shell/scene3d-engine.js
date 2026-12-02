/**
 * 言灵大陆 · Three.js WebGL2 微缩移轴 3D ARPG 渲染引擎 (`web-shell/scene3d-engine.js`)
 *
 * 路径 A Web/Pages 硬件后端：
 * 1. 装载 `./models3d/` 下 32 枚 KayKit `.glb` 角色、6 套 `Rig_Medium` 骨骼动画包、手部武器与中世纪古镇建筑；
 * 2. 构建 **雾桥古镇 3D 自由漫游沙盘 (`townGroup`)**：胡桃木黄铜微缩底座、环氧树脂动态水波运河、中央石拱桥、
 *    东侧木栈桥、水车磨坊、十座四域微缩地标建筑、昼夜纸灯笼暖光、可自由走动的黑骑士与 12 名多语种骨骼动画居民；
 * 3. 构建 **玄武岩言灵骨骼演武台 (`combatGroup`)**：雕花石柱、火把盆、动态蓄力红环、完美弹反金色六边形力场穹顶、
 *    骨骼手部插槽刀剑斧盾挂接、14 段实时 3D 刀光丝带网格、命中顿帧 (Hit-Stop) 与动态决斗推拉镜头。
 */

import { RiggedActorInstance, WeaponSlashRibbon } from "./scene3d-actors.js";
import {
  createArenaRuneTexture,
  createCobblestoneTextures,
  createSoftGlowTexture,
  createStudioEnvironmentTexture,
  createWalnutWoodTexture,
  updateOpticsDomOverlay,
} from "./scene3d-materials.js";

async function loadThreeModules() {
  const [THREE, gltfMod, skelMod] = await Promise.all([
    import("three"),
    import("three/addons/loaders/GLTFLoader.js"),
    import("three/addons/utils/SkeletonUtils.js"),
  ]);
  return { THREE, GLTFLoader: gltfMod.GLTFLoader, SkeletonUtils: skelMod };
}

const CHAR_FILES = {
  knight: "chars/knight.glb",
  mage: "chars/mage.glb",
  ranger: "chars/ranger.glb",
  rogue_hooded: "chars/rogue_hooded.glb",
  barbarian: "chars/barbarian.glb",
  skeleton_warrior: "chars/skeleton_warrior.glb",
  skeleton_mage: "chars/mage.glb",
  skeleton_rogue: "chars/rogue_hooded.glb",
};

const ANIM_PACKS = [
  "anims/anim_general.glb",
  "anims/anim_move.glb",
  "anims/anim_dodge.glb",
  "anims/anim_melee.glb",
  "anims/anim_magic.glb",
  "anims/anim_special.glb",
];

const WEAPON_FILES = {
  sword: "weapons/sword_1handed.glb",
  axe: "weapons/axe_2handed.glb",
  shield: "weapons/shield_badge_color.glb",
  skeleton_blade: "weapons/skeleton_blade.glb",
};

const WORLD_FILES = {
  well_plaza: "world/well_plaza.glb",
  market_yue: "world/market_yue.glb",
  tavern_red: "world/tavern_red.glb",
  home_wayfarer: "world/home_wayfarer.glb",
  guild_castle: "world/guild_castle.glb",
  clinic_green: "world/clinic_green.glb",
  shrine_washu: "world/shrine_washu.glb",
  temple_shenzhou: "world/temple_shenzhou.glb",
  outpost_tower: "world/outpost_tower.glb",
  watermill: "world/watermill.glb",
  south_gate: "world/south_gate.glb",
  pillar_decorated: "world/pillar_decorated.glb",
  torch_lit: "world/torch_lit.glb",
  chest_gold: "world/chest_gold.glb",
  tree_oak: "world/tree_oak.glb",
  rock_moss: "world/rock_moss.glb",
};

const TOWN_BUILDING_PLACEMENTS = [
  { districtId: "south_gate", key: "south_gate", x: 0, z: 21.6, scale: 1.25, yaw: 0 },
  { districtId: "well_plaza", key: "well_plaza", x: 0, z: 8.0, scale: 2.9, yaw: 0 },
  { districtId: "east_market", key: "market_yue", x: 13.8, z: 9.8, scale: 3.1, yaw: -0.45 },
  { districtId: "tavern", key: "tavern_red", x: -13.2, z: 9.6, scale: 3.3, yaw: 0.48 },
  { districtId: "home", key: "home_wayfarer", x: -17.2, z: 17.4, scale: 3.4, yaw: 0.65 },
  { districtId: "guild_hall", key: "guild_castle", x: 0, z: -12.0, scale: 2.35, yaw: 0 },
  { districtId: "herb_clinic", key: "clinic_green", x: -13.6, z: -10.2, scale: 3.25, yaw: 0.4 },
  { districtId: "washu_shrine", key: "shrine_washu", x: 13.8, z: -10.2, scale: 3.25, yaw: -0.4 },
  { districtId: "shenzhou_temple", key: "temple_shenzhou", x: 15.2, z: -19.2, scale: 3.4, yaw: -0.55 },
  { districtId: "outpost", key: "outpost_tower", x: 0, z: -21.8, scale: 2.9, yaw: 0 },
];

const FACTION_HEX = {
  en: 0x60a5fa,
  yue: 0xfbbf24,
  ja: 0xf87171,
  zh: 0x34d399,
};



export async function createLogosScene3DEngine({ canvas, opticsEls, rev = "1" }) {
  const { THREE, GLTFLoader, SkeletonUtils } = await loadThreeModules();

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x101726);
  scene.fog = new THREE.FogExp2(0x162032, 0.014);
  scene.environment = createStudioEnvironmentTexture(THREE, renderer);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.25, 130);
  camera.position.set(0, 6.5, 17);

  // 照明系统：主太阳暖色平行光 + 半球天空漫反射 + 夜间火把暖光组
  const hemiLight = new THREE.HemisphereLight(0x93c5fd, 0x3b2818, 0.72);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff1d6, 2.5);
  sunLight.position.set(-14, 22, 14);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(1024, 1024);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 68;
  sunLight.shadow.camera.left = -26;
  sunLight.shadow.camera.right = 26;
  sunLight.shadow.camera.top = 26;
  sunLight.shadow.camera.bottom = -26;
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

  const lanternLights = [];
  const clickableTargets = [];
  let canalWaterMesh = null;
  let activeDistrictRing = null;
  let townPlayerActor = null;
  let townPlayerTargetPos = new THREE.Vector3(0, 0, 9.5);
  let townPlayerTargetYaw = Math.PI;
  const townNpcActors = new Map();

  // 战斗舞台句柄
  let combatPlayerActor = null;
  let combatEnemyActor = null;
  let combatEnemyModelId = "";
  let combatWeaponId = "";
  let combatTelegraphRing = null;
  let combatParryDome = null;
  let combatShockwaveRing = null;
  const slashRibbon = new WeaponSlashRibbon(THREE, 14);
  combatGroup.add(slashRibbon.mesh);

  // 构建雾桥镇微缩木盒底座、鹅卵石河岸、环氧树脂运河与中央石拱桥（零等待立即可见，GLB 异步填充细节）
  buildTownDioramaBase();
  buildCombatDioramaBase();

  // 加载 GLB 资产池
  const loader = new GLTFLoader();
  const charProtos = new Map();
  const weaponProtos = new Map();
  const worldProtos = new Map();
  const clipsByName = new Map();
  let loadedGlbCount = 0;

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

  void (async () => {
    const animGltfs = await Promise.all(ANIM_PACKS.map((p) => loadGlb(p)));
    for (const g of animGltfs) {
      if (!g?.animations) continue;
      for (const clip of g.animations) {
        clipsByName.set(clip.name, clip);
      }
    }

    await Promise.all([
      ...Object.entries(CHAR_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) charProtos.set(k, g.scene);
      }),
      ...Object.entries(WEAPON_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) weaponProtos.set(k, g.scene);
      }),
      ...Object.entries(WORLD_FILES).map(async ([k, p]) => {
        const g = await loadGlb(p);
        if (g?.scene) worldProtos.set(k, g.scene);
      }),
    ]);

    populateTownGlbProps();
    populateCombatGlbProps();
  })();

  function buildTownDioramaBase() {
    // 1. 胡桃木微缩沙盘外框底座
    const frameMesh = new THREE.Mesh(
      new THREE.BoxGeometry(52, 2.2, 52),
      new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.42, metalness: 0.08 }),
    );
    frameMesh.position.y = -1.32;
    frameMesh.receiveShadow = true;
    townGroup.add(frameMesh);

    const brassRim = new THREE.Mesh(
      new THREE.BoxGeometry(49.2, 0.25, 49.2),
      new THREE.MeshStandardMaterial({ color: 0xb48a3e, roughness: 0.28, metalness: 0.84 }),
    );
    brassRim.position.y = -0.2;
    townGroup.add(brassRim);

    const cobbleMat = new THREE.MeshStandardMaterial({
      map: cobbleTex.map,
      bumpMap: cobbleTex.bumpMap,
      bumpScale: 0.06,
      roughness: 0.82,
      metalness: 0.04,
    });

    // 南北两岸鹅卵石台地 (留出中央 Z ∈ [-3.0, 3.0] 运河水道)
    for (const zCenter of [-14.2, 14.2]) {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(47.6, 0.8, 22.4), cobbleMat);
      bank.position.set(0, -0.4, zCenter);
      bank.receiveShadow = true;
      townGroup.add(bank);
    }

    // 运河石砌河床与透明翡翠环氧树脂水面
    const canalBed = new THREE.Mesh(
      new THREE.PlaneGeometry(47.6, 6.4),
      new THREE.MeshStandardMaterial({ color: 0x0b2528, roughness: 0.9 }),
    );
    canalBed.rotation.x = -Math.PI / 2;
    canalBed.position.y = -0.76;
    townGroup.add(canalBed);

    const waterGeo = new THREE.PlaneGeometry(47.6, 6.2, 48, 12);
    const waterMat = new THREE.MeshPhysicalMaterial({
      color: 0x0f766e,
      emissive: 0x042f2e,
      emissiveIntensity: 0.35,
      roughness: 0.09,
      metalness: 0.06,
      transmission: 0.55,
      transparent: true,
      opacity: 0.86,
      ior: 1.333,
    });
    canalWaterMesh = new THREE.Mesh(waterGeo, waterMat);
    canalWaterMesh.rotation.x = -Math.PI / 2;
    canalWaterMesh.position.y = -0.22;
    canalWaterMesh.receiveShadow = true;
    townGroup.add(canalWaterMesh);

    // 中央石拱桥 (X ∈ [-3.5, 3.5], Z ∈ [-3.2, 3.2]，高度与 TownArpgController 严格一致)
    const bridgeGroup = new THREE.Group();
    const segCount = 11;
    for (let i = 0; i < segCount; i += 1) {
      const u = i / (segCount - 1);
      const z = -3.1 + u * 6.2;
      const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
      const y = Math.sin(archT * Math.PI * 0.5) * 0.68;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.32, 0.72), cobbleMat);
      deck.position.set(0, y - 0.14, z);
      deck.castShadow = true;
      deck.receiveShadow = true;
      bridgeGroup.add(deck);

      for (const sideX of [-3.25, 3.25]) {
        const parapet = new THREE.Mesh(
          new THREE.BoxGeometry(0.32, 0.58, 0.68),
          new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.78 }),
        );
        parapet.position.set(sideX, y + 0.28, z);
        parapet.castShadow = true;
        bridgeGroup.add(parapet);
      }
    }
    townGroup.add(bridgeGroup);

    // 东市集木栈桥 (X = 12.5)
    const eastBridge = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.22, 6.3),
      new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.65 }),
    );
    eastBridge.position.set(12.5, 0.14, 0);
    eastBridge.castShadow = true;
    eastBridge.receiveShadow = true;
    townGroup.add(eastBridge);

    // 桥头暖色纸灯笼点光源
    for (const [lx, lz] of [
      [-3.3, 3.2],
      [3.3, 3.2],
      [-3.3, -3.2],
      [3.3, -3.2],
      [0, 8.2],
      [0, -8.5],
    ]) {
      const pl = new THREE.PointLight(0xffb454, 4.5, 13, 1.7);
      pl.position.set(lx, 2.6, lz);
      townGroup.add(pl);
      lanternLights.push(pl);

      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffd180,
          transparent: true,
          opacity: 0.85,
          blending: THREE.AdditiveBlending,
        }),
      );
      sp.position.set(lx, 2.6, lz);
      sp.scale.setScalar(1.35);
      townGroup.add(sp);
    }

    // 当前选中街区地面星盘光环
    activeDistrictRing = new THREE.Mesh(
      new THREE.RingGeometry(2.4, 2.75, 48),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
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
      inst.userData = { districtId: b.districtId };
      inst.traverse((m) => {
        if (m.isMesh) {
          m.castShadow = true;
          m.receiveShadow = true;
          m.userData = { districtId: b.districtId };
          clickableTargets.push(m);
        }
      });
      townGroup.add(inst);
    }

    // 运河水车磨坊
    const mill = worldProtos.get("watermill");
    if (mill) {
      const m = mill.clone(true);
      m.scale.setScalar(3.0);
      m.position.set(-8.2, -0.1, -2.4);
      m.traverse((n) => {
        if (n.isMesh) {
          n.castShadow = true;
          n.receiveShadow = true;
        }
      });
      townGroup.add(m);
    }

    // 森林橡树、青苔巨石与宝箱点缀
    const treeProto = worldProtos.get("tree_oak");
    if (treeProto) {
      for (const [tx, tz, ts] of [
        [-19, 6, 1.15],
        [-19.5, -5.5, 1.25],
        [19.5, 5.5, 1.1],
        [19.2, -5.2, 1.3],
        [-8.5, 18.5, 1.05],
        [9.2, 18.2, 1.15],
        [-8.5, -18.5, 1.2],
        [8.5, -18.5, 1.1],
      ]) {
        const t = treeProto.clone(true);
        t.scale.setScalar(ts);
        t.position.set(tx, 0, tz);
        t.rotation.y = tx * 0.7;
        t.traverse((n) => {
          if (n.isMesh) {
            n.castShadow = true;
            n.receiveShadow = true;
          }
        });
        townGroup.add(t);
      }
    }

    const chestProto = worldProtos.get("chest_gold");
    if (chestProto) {
      const c = chestProto.clone(true);
      c.scale.setScalar(0.85);
      c.position.set(2.4, 0, 7.6);
      c.rotation.y = -0.6;
      townGroup.add(c);
    }

    // 初始化雾桥镇黑骑士主角
    const knightProto = charProtos.get("knight");
    if (knightProto && !townPlayerActor) {
      townPlayerActor = new RiggedActorInstance(THREE, SkeletonUtils, knightProto, clipsByName, 0.82);
      townPlayerActor.attachHandItem("right", weaponProtos.get("sword"), 0.92);
      townPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      townPlayerActor.play("Idle_A", 0.05);
      townGroup.add(townPlayerActor.group);
    }
  }

  function buildCombatDioramaBase() {
    // 圆形胡桃木与黄铜演武沙盘座
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(7.6, 8.1, 1.2, 64),
      new THREE.MeshStandardMaterial({ map: walnutTex, roughness: 0.38, metalness: 0.1 }),
    );
    plinth.position.y = -0.62;
    plinth.receiveShadow = true;
    combatGroup.add(plinth);

    const brassBand = new THREE.Mesh(
      new THREE.TorusGeometry(7.62, 0.09, 12, 64),
      new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.88 }),
    );
    brassBand.rotation.x = Math.PI / 2;
    brassBand.position.y = -0.02;
    combatGroup.add(brassBand);

    const arenaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(7.5, 64),
      new THREE.MeshStandardMaterial({ map: runeTex, roughness: 0.58, metalness: 0.22 }),
    );
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0.005;
    arenaFloor.receiveShadow = true;
    combatGroup.add(arenaFloor);

    // 敌人招式前摇蓄力红金圆环
    combatTelegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.22, 48),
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

    // 旅人弹反金色六边形护盾力场穹顶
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

    // 破韧处决 / 终极真言法阵冲击环
    combatShockwaveRing = new THREE.Mesh(
      new THREE.RingGeometry(0.6, 1.15, 48),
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

    // 决斗冷色背光轮廓灯
    const rim = new THREE.PointLight(0x60a5fa, 12, 14, 1.5);
    rim.position.set(0, 4.2, -4.8);
    combatGroup.add(rim);
  }

  function populateCombatGlbProps() {
    const pillarProto = worldProtos.get("pillar_decorated");
    const torchProto = worldProtos.get("torch_lit");
    for (let i = 0; i < 6; i += 1) {
      const a = -Math.PI * 0.85 + (i / 5) * Math.PI * 0.7;
      const px = Math.sin(a) * 6.1;
      const pz = -Math.cos(a) * 5.2 - 1.2;
      if (pillarProto) {
        const p = pillarProto.clone(true);
        p.scale.setScalar(1.05);
        p.position.set(px, 0, pz);
        p.traverse((m) => {
          if (m.isMesh) {
            m.castShadow = true;
            m.receiveShadow = true;
          }
        });
        combatGroup.add(p);
      }
      if (torchProto && (i === 1 || i === 4)) {
        const t = torchProto.clone(true);
        t.scale.setScalar(1.2);
        t.position.set(px * 0.86, 1.6, pz * 0.86);
        combatGroup.add(t);
        const fire = new THREE.PointLight(0xff9e44, 6.5, 11, 1.6);
        fire.position.set(px * 0.86, 2.2, pz * 0.86);
        combatGroup.add(fire);
      }
    }

    const knightProto = charProtos.get("knight");
    if (knightProto && !combatPlayerActor) {
      combatPlayerActor = new RiggedActorInstance(THREE, SkeletonUtils, knightProto, clipsByName, 0.92);
      combatPlayerActor.group.position.set(-1.75, 0, 0);
      combatPlayerActor.group.rotation.y = Math.PI / 2;
      combatPlayerActor.attachHandItem("right", weaponProtos.get("axe"), 0.92);
      combatPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      combatPlayerActor.play("Idle_A", 0.05);
      combatGroup.add(combatPlayerActor.group);
      combatWeaponId = "blunt_holy";
    }
    ensureCombatEnemy("skeleton_warrior");
  }

  function ensureCombatEnemy(modelId) {
    if (combatEnemyActor && combatEnemyModelId === modelId) return;
    const proto = charProtos.get(modelId) || charProtos.get("skeleton_warrior");
    if (!proto) return;
    if (combatEnemyActor) {
      combatGroup.remove(combatEnemyActor.group);
    }
    combatEnemyModelId = modelId;
    const scale = modelId === "barbarian" ? 1.04 : 0.94;
    combatEnemyActor = new RiggedActorInstance(THREE, SkeletonUtils, proto, clipsByName, scale);
    combatEnemyActor.group.position.set(1.75, 0, 0);
    combatEnemyActor.group.rotation.y = -Math.PI / 2;
    combatEnemyActor.attachHandItem(
      "right",
      weaponProtos.get(modelId === "barbarian" ? "axe" : "skeleton_blade"),
      0.95,
    );
    combatEnemyActor.play("Idle_A", 0.05);
    combatGroup.add(combatEnemyActor.group);
  }

  // 输入采集：键盘 WASD + 战斗快捷键 + 3D 视口鼠标拖拽旋转与滚轮缩放
  const keysDown = new Set();
  const pendingInput = {
    cameraYawDelta: 0,
    cameraPitchDelta: 0,
    cameraZoomDelta: 0,
    tappedDistrictId: null,
    tappedNpcId: null,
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
      if (ud.npcId) pendingInput.tappedNpcId = ud.npcId;
      else if (ud.districtId) pendingInput.tappedDistrictId = ud.districtId;
    }
  }

  // 最新同步状态与特效计时器
  let latestSnapshot = null;
  let lastHandledCueSeq = 0;
  let parryDomeTimer = 0;
  let shockwaveTimer = 0;
  const smoothCamPos = new THREE.Vector3(0, 7, 17);
  const smoothCamLook = new THREE.Vector3(0, 1.1, 8);
  const tmpBase = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();

  function applyDayNightAtmosphere(hour = 16, weather = "clear") {
    const isNight = hour >= 20 || hour < 5;
    const isDuskOrDawn = (hour >= 5 && hour < 8) || (hour >= 17 && hour < 20);
    if (isNight) {
      scene.background.setHex(0x090e1a);
      scene.fog.color.setHex(0x0d1526);
      sunLight.color.setHex(0x7dd3fc);
      sunLight.intensity = 0.72;
      sunLight.position.set(10, 18, -12);
      hemiLight.intensity = 0.38;
    } else if (isDuskOrDawn) {
      scene.background.setHex(0x1f1624);
      scene.fog.color.setHex(0x2b1d28);
      sunLight.color.setHex(0xffb067);
      sunLight.intensity = 2.35;
      sunLight.position.set(-18, 12, 14);
      hemiLight.intensity = 0.62;
    } else {
      scene.background.setHex(weather === "fog" ? 0x1e293b : 0x162438);
      scene.fog.color.setHex(weather === "fog" ? 0x334155 : 0x1c2d44);
      sunLight.color.setHex(0xfff4dc);
      sunLight.intensity = 2.65;
      sunLight.position.set(-12, 24, 13);
      hemiLight.intensity = 0.82;
    }
    scene.fog.density = weather === "fog" ? 0.028 : 0.012;
    const lanternPower = isNight ? 7.5 : isDuskOrDawn ? 5.2 : 1.6;
    for (const pl of lanternLights) {
      pl.intensity = lanternPower;
    }
  }

  function syncTownActors(town) {
    if (!town) return;
    townPlayerTargetPos.set(town.playerX, town.playerY, town.playerZ);
    townPlayerTargetYaw = town.playerYaw;
    if (townPlayerActor) {
      townPlayerActor.play(town.playerClip || "Idle_A", 0.14);
    }

    const landmark = TOWN_BUILDING_PLACEMENTS.find((b) => b.districtId === town.activeDistrictId);
    if (landmark && activeDistrictRing) {
      activeDistrictRing.position.set(landmark.x * 0.82, 0.03, landmark.z * 0.82);
    }

    const seenIds = new Set();
    for (const npc of town.npcs || []) {
      seenIds.add(npc.id);
      let actor = townNpcActors.get(npc.id);
      if (!actor && charProtos.size > 0) {
        const proto = charProtos.get(npc.model) || charProtos.get("ranger");
        if (proto) {
          actor = new RiggedActorInstance(THREE, SkeletonUtils, proto, clipsByName, 0.78);
          const halo = new THREE.Mesh(
            new THREE.RingGeometry(0.42, 0.56, 24),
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
    ensureCombatEnemy(combat.enemyModel || "skeleton_warrior");

    if (combatPlayerActor && combat.weaponId && combat.weaponId !== combatWeaponId) {
      combatWeaponId = combat.weaponId;
      const wKey = combat.weaponId === "blunt_holy" ? "axe" : "sword";
      combatPlayerActor.attachHandItem("right", weaponProtos.get(wKey), 0.92);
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
        combatTelegraphRing.material.opacity = 0.75;
        combatTelegraphRing.material.color.setHex(
          combat.perfectParryZone ? 0xfde047 : combat.parryWindowOpen ? 0xfbbf24 : 0xef4444,
        );
        const s = 0.65 + combat.telegraphProgress * 0.95;
        combatTelegraphRing.scale.setScalar(s);
      } else {
        combatTelegraphRing.material.opacity = 0;
      }
    }

    if (combat.cueSeq && combat.cueSeq !== lastHandledCueSeq) {
      lastHandledCueSeq = combat.cueSeq;
      const k = combat.cueKind;
      if (k === "slash_holy") slashRibbon.pulse(0xfde047, 0.36);
      else if (k === "slash_flame") slashRibbon.pulse(0xf97316, 0.36);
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

    if (latestSnapshot?.layout === "hidden") return;

    const isCombat = latestSnapshot?.stageMode === "combat";
    townGroup.visible = !isCombat;
    combatGroup.visible = isCombat;

    if (isCombat) {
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
      const sx = Math.sin(now * 0.06) * shake;
      const sy = Math.cos(now * 0.075) * shake;
      smoothCamPos.lerp(new THREE.Vector3(midX + sx, 2.55 + sy, distZ), 0.14);
      smoothCamLook.lerp(new THREE.Vector3(midX, 1.18, 0), 0.18);
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);
    } else {
      // 运河水波微澜
      if (canalWaterMesh) {
        const pos = canalWaterMesh.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 1) {
          const vx = pos.getX(i);
          const vy = pos.getY(i);
          pos.setZ(i, Math.sin(vx * 0.55 + now * 0.0024) * 0.045 + Math.cos(vy * 0.9 + now * 0.0019) * 0.03);
        }
        pos.needsUpdate = true;
      }

      if (activeDistrictRing) {
        activeDistrictRing.rotation.z = now * 0.0006;
      }

      if (townPlayerActor) {
        townPlayerActor.group.position.lerp(townPlayerTargetPos, 0.25);
        townPlayerActor.group.rotation.y = townPlayerTargetYaw;
        townPlayerActor.update(rawDt);
      }
      for (const npcActor of townNpcActors.values()) {
        npcActor.update(rawDt);
      }

      const t = latestSnapshot?.town;
      const isDioramaTab = latestSnapshot?.stageMode === "diorama";
      if (isDioramaTab) {
        const orbit = now * 0.00018;
        smoothCamPos.lerp(new THREE.Vector3(Math.sin(orbit) * 18, 12.5, Math.cos(orbit) * 18), 0.06);
        smoothCamLook.lerp(new THREE.Vector3(0, 0.8, 0), 0.08);
      } else if (t) {
        const dist = t.cameraDistance || 8.6;
        const pitch = t.cameraPitch || 0.42;
        const yaw = t.cameraYaw || 0;
        const horiz = Math.cos(pitch) * dist;
        const eyeX = t.playerX + Math.sin(yaw) * horiz;
        const eyeY = t.playerY + 1.45 + Math.sin(pitch) * dist;
        const eyeZ = t.playerZ + Math.cos(yaw) * horiz;
        smoothCamPos.lerp(new THREE.Vector3(eyeX, eyeY, eyeZ), 0.16);
        smoothCamLook.lerp(new THREE.Vector3(t.playerX, t.playerY + 1.25, t.playerZ), 0.22);
      }
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);
    }

    renderer.render(scene, camera);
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
      }
      return { ok: true };
    },
    syncFromGuest(snapshot) {
      latestSnapshot = snapshot;
      if (snapshot?.optics) {
        applyDayNightAtmosphere(snapshot.optics.hour, snapshot.optics.weather);
        updateOpticsDomOverlay(opticsEls, snapshot.optics, snapshot.layout);
      }
      if (snapshot?.town) syncTownActors(snapshot.town);
      if (snapshot?.combat) syncCombatStage(snapshot.combat);

      let moveX = 0;
      let moveZ = 0;
      if (keysDown.has("a") || keysDown.has("arrowleft")) moveX -= 1;
      if (keysDown.has("d") || keysDown.has("arrowright")) moveX += 1;
      if (keysDown.has("w") || keysDown.has("arrowup")) moveZ -= 1;
      if (keysDown.has("s") || keysDown.has("arrowdown")) moveZ += 1;

      const out = {
        moveX,
        moveZ,
        sprint: keysDown.has("shift"),
        cameraYawDelta: pendingInput.cameraYawDelta,
        cameraPitchDelta: pendingInput.cameraPitchDelta,
        cameraZoomDelta: pendingInput.cameraZoomDelta,
        tappedDistrictId: pendingInput.tappedDistrictId,
        tappedNpcId: pendingInput.tappedNpcId,
        combatAction: pendingInput.combatAction,
        backend: "WebGL2 Three.js",
        loadedGlbCount,
      };
      pendingInput.cameraYawDelta = 0;
      pendingInput.cameraPitchDelta = 0;
      pendingInput.cameraZoomDelta = 0;
      pendingInput.tappedDistrictId = null;
      pendingInput.tappedNpcId = null;
      pendingInput.combatAction = null;
      return out;
    },
  };
}
