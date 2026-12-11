/**
 * 言灵大陆 · Three.js WebGL2 光影后处理、36 区块流式山谷、1:1 主视觉景观与视觉探针主引擎 (`web-shell/scene3d-engine.js`)
 */
import { OUTER_CHUNK_SPECS, RiggedActorInstance, TOWN_ANIM_PACKS, TOWN_CHAR_FILES, TOWN_EXTRA_ANIM_PACKS, TOWN_WEAPON_FILES, lerpAngle, syncTownNpcActorEntry } from "./scene3d-actors.js?v=v1.0.125-ff298d2";
import { buildMergedHemisphereBatch } from "./scene3d-batch.js?v=v1.0.125-ff298d2";
import { createCameraSpringArm } from "./scene3d-camera.js?v=v1.0.125-ff298d2";
import { CHUNK_LANDMARK_SPECS, ChunkedWorldStreamer } from "./scene3d-chunks.js?v=v1.0.125-ff298d2";
import { createCombatStageController } from "./scene3d-combat-stage.js?v=v1.0.125-ff298d2";
import { createLogosEdictVisuals } from "./scene3d-edicts.js?v=v1.0.125-ff298d2";
import { URBAN_TOWNHOUSES, createLivelyTownDetails } from "./scene3d-lively.js?v=v1.0.125-ff298d2";
import {
  bakeSkyPmremEnvironment, createArchitecturalTextures, createArenaRuneTexture,
  createCobblestoneTextures, createContactShadowTexture, createSoftGlowTexture,
  createWalnutWoodTexture, getOrCreateNpcBillboardMaterial, updateOpticsDomOverlay,
  waitForPbrTexturesReady,
} from "./scene3d-materials.js?v=v1.0.125-ff298d2";
import { createParkourAndSecretChests } from "./scene3d-parkour.js?v=v1.0.125-ff298d2";
import {
  createLogosPostProcessor, createStylizedPulseVfx, createVisualProbeApi, updateGuideTrailDots,
} from "./scene3d-post.js?v=v1.0.125-ff298d2";
import { createScenicMasterpieces } from "./scene3d-scenic.js?v=v1.0.125-ff298d2";
import { StylizedMaterialPool, WindSpiritOrbsManager, createSkyAndClouds } from "./scene3d-stylized.js?v=v1.0.125-ff298d2";
import { createTownscapeInfrastructure } from "./scene3d-townscape.js?v=v1.0.125-ff298d2";
import {
  DiurnalAtmosphereBlender, SharedFireflyKit, SharedWarmWindowKit,
  createAmbientPollenMotes, createGpuPetalBreeze, createGpuRainCurtain,
  createGpuSnowfall, createSoaringBirds, createSunbeamShafts,
} from "./scene3d-weather.js?v=v1.0.125-ff298d2";

async function loadThreeModules(rev = "1") {
  const [THREE, gltfMod, skelMod] = await Promise.all([
    import(`./vendor/three/build/three.module.min.js?v=${rev}`),
    import(`./vendor/three/examples/jsm/loaders/GLTFLoader.js?v=${rev}`),
    import(`./vendor/three/examples/jsm/utils/SkeletonUtils.js?v=${rev}`),
  ]);
  return { THREE, GLTFLoader: gltfMod.GLTFLoader, SkeletonUtils: skelMod };
}

export async function createLogosScene3DEngine({ canvas, opticsEls, audioEngine = null, rev = "1" }) {
  const { THREE, GLTFLoader, SkeletonUtils } = await loadThreeModules(rev);
  const isMobile = Boolean(
    window.matchMedia?.("(pointer: coarse)")?.matches ||
      /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent || ""),
  );
  const rawDeviceDpr = Math.max(1, Number(window.__logosRawDeviceDpr || window.devicePixelRatio || 1));
  let maxNativeDpr = Math.min(2.0, rawDeviceDpr);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, preserveDrawingBuffer: Boolean(window.__logosEnableVisualCapture), powerPreference: "high-performance" });
  renderer.setPixelRatio(maxNativeDpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping || THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const maxAniso = Math.min(16, renderer.capabilities?.getMaxAnisotropy?.() || 8);
  const postProcessor = createLogosPostProcessor({ THREE, renderer, isMobile });

  const glCtx = renderer.getContext?.();
  const dbgExt = glCtx?.getExtension?.("WEBGL_debug_renderer_info");
  const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(String((dbgExt && glCtx?.getParameter?.(dbgExt.UNMASKED_RENDERER_WEBGL)) || ""));
  if (isSoftwareGl && isMobile) {
    maxNativeDpr = Math.min(1.5, rawDeviceDpr);
    renderer.setPixelRatio(maxNativeDpr);
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x72c2eb);
  scene.fog = new THREE.FogExp2(0xdcecf5, 0.0016);
  let skyPmrem = null, skyPmremReady = false;
  const ensureSkyPmrem = () => {
    if (skyPmremReady) return;
    skyPmremReady = true;
    skyPmrem = bakeSkyPmremEnvironment(THREE, renderer);
    if (skyPmrem?.texture) { scene.environment = skyPmrem.texture; if ("environmentIntensity" in scene) scene.environmentIntensity = 0.44; }
  };
  if (!isSoftwareGl) ensureSkyPmrem();

  const camera = new THREE.PerspectiveCamera(42, 1, 0.3, 285);
  camera.position.set(0, 8.5, 29);

  const walnutTex = createWalnutWoodTexture(THREE, maxAniso);
  const cobbleTex = createCobblestoneTextures(THREE, maxAniso);
  const archTex = createArchitecturalTextures(THREE, maxAniso);
  const runeTex = createArenaRuneTexture(THREE, maxAniso);
  const glowTex = createSoftGlowTexture(THREE);
  const contactShadowTex = createContactShadowTexture(THREE);

  const matPool = new StylizedMaterialPool(THREE, maxAniso, cobbleTex.detailNormalMap);
  const skyAndClouds = createSkyAndClouds(THREE);
  scene.add(skyAndClouds.group);

  const hemiLight = new THREE.HemisphereLight(0xc8e4fa, 0x524c3a, 0.76);
  scene.add(hemiLight);

  const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.75);
  sunLight.position.set(-14, 24, 15);
  sunLight.castShadow = true;
  const shadowRes = isSoftwareGl ? 1024 : (isMobile ? 768 : 1536);
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  Object.assign(sunLight.shadow.camera, { near: 2, far: 90, left: -22, right: 22, top: 22, bottom: -22 });
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.032;
  scene.add(sunLight);

  const townGroup = new THREE.Group();
  const combatGroup = new THREE.Group();
  combatGroup.visible = false;
  scene.add(townGroup, combatGroup);

  const woodMaterial = matPool.getStylizedMaterial(Object.assign(new THREE.MeshBasicMaterial({ map: walnutTex }), { userData: { matClass: "wood" } }));
  const bankMaterial = matPool.getStylizedMaterial(Object.assign(new THREE.MeshBasicMaterial({ map: cobbleTex.meadowMap }), { normalMap: cobbleTex.meadowNormalMap, userData: { matClass: "foliage", roughness: 0.92 } }));
  const pavingMaterial = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ color: 0xffffff }), { userData: { matClass: "stone", worldMap: cobbleTex.pavingMap, worldNormalMap: cobbleTex.pavingNormalMap, worldUvScale: 0.34, polygonOffsetFactor: -1 } }),
    { polygonOffsetFactor: -1 },
  );
  const stoneMaterial = matPool.getStylizedMaterial(Object.assign(new THREE.MeshBasicMaterial({ color: 0xeae2d2, map: archTex.ashlarStoneMap }), { normalMap: archTex.ashlarStoneNormal, userData: { matClass: "stone" } }));

  const clickableTargets = [];
  const walkableMeshes = [];
  const npcProxyHitGeo = new THREE.CylinderGeometry(0.54, 0.54, 2.15, 8);
  const npcProxyHitMat = new THREE.MeshBasicMaterial();
  const charShadowGeo = new THREE.PlaneGeometry(1.45, 1.45); charShadowGeo.rotateX(-Math.PI / 2);
  const charShadowMat = new THREE.MeshBasicMaterial({ map: contactShadowTex, transparent: true, opacity: 0.56, depthWrite: false });

  const bridgeWarmLight = new THREE.PointLight(0xffb454, 3.6, 22, 1.5);
  bridgeWarmLight.position.set(0, 3.4, 0);
  townGroup.add(bridgeWarmLight);

  const lanternSpriteMat = new THREE.SpriteMaterial({ map: glowTex, color: 0xffe8a3, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending });

  const playerFlowHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.68, 28),
    new THREE.MeshBasicMaterial({ color: 0xfef08a, side: THREE.DoubleSide, transparent: true, opacity: 0.42, blending: THREE.AdditiveBlending }),
  );
  playerFlowHalo.rotation.x = -Math.PI / 2;
  playerFlowHalo.position.set(0, 0.06, 9.5);
  townGroup.add(playerFlowHalo);

  const walkTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.56, 32),
    new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }),
  );
  walkTargetRing.rotation.x = -Math.PI / 2;
  townGroup.add(walkTargetRing);
  let walkTargetTimer = 0;

  const guideDotGeo = new THREE.RingGeometry(0.16, 0.34, 16);
  const guideTrailDots = Array.from({ length: 11 }, () => {
    const dot = new THREE.Mesh(
      guideDotGeo,
      new THREE.MeshBasicMaterial({ color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0, blending: THREE.AdditiveBlending }),
    );
    dot.rotation.x = -Math.PI / 2;
    dot.visible = false;
    townGroup.add(dot);
    return dot;
  });

  const loader = new GLTFLoader();
  const glbPromiseCache = new Map();
  const charProtos = new Map();
  const weaponProtos = new Map();
  const worldProtos = new Map();
  const clipsByName = new Map();
  let loadedGlbCount = 0;
  let coreHeroReady = false;
  let npcPackStarted = false;
  let shadersPrewarmed = false;

  const glbTexDedupCache = new Map();
  let dedupCtx = null;
  const fingerprintTex = (tex) => {
    const img = tex?.image || tex?.source?.data;
    const w = img?.width || img?.naturalWidth || img?.videoWidth || 0;
    const h = img?.height || img?.naturalHeight || img?.videoHeight || 0;
    if (!img || w <= 0 || h <= 0) return null;
    try {
      if (!dedupCtx) {
        const c = document.createElement("canvas");
        c.width = 8;
        c.height = 8;
        dedupCtx = c.getContext("2d", { willReadFrequently: true });
      }
      if (!dedupCtx) return null;
      dedupCtx.clearRect(0, 0, 8, 8);
      dedupCtx.drawImage(img, 0, 0, 8, 8);
      const data = dedupCtx.getImageData(0, 0, 8, 8).data;
      let hash = 0x811c9dc5;
      for (let i = 0; i < data.length; i += 1) {
        hash ^= data[i];
        hash = Math.imul(hash, 0x01000193);
      }
      return `${tex.colorSpace || ""}:${w}x${h}:${(hash >>> 0).toString(16)}`;
    } catch {
      return null;
    }
  };
  const sharedWorldDiffuseByName = {
    stone_diff: archTex.ashlarStoneMap, wood_diff: walnutTex,
    slate_diff: archTex.slateRoofMap, terra_diff: archTex.terracottaRoofMap,
    plaster_diff: archTex.tudorFacadeMap, cobble_diff: cobbleTex.pavingMap,
    meadow_diff: cobbleTex.meadowMap,
    stone_fire_pit_diff_1k: archTex.ashlarStoneMap, rock_moss_set_01_diff_1k: archTex.ashlarStoneMap,
    wooden_crate_01_diff_1k: walnutTex, painted_wooden_bench_diff_1k: walnutTex,
  };
  const sharedWorldNormalByName = {
    stone_nor: archTex.ashlarStoneNormal, cobble_nor: cobbleTex.pavingNormalMap,
    slate_nor: archTex.roofShingleNormal, terra_nor: archTex.roofShingleNormal,
    meadow_nor: cobbleTex.meadowNormalMap,
  };
  const dedupGlbTextures = (root) => {
    if (!root?.traverse) return;
    const kept = new Set();
    const toDispose = new Set();
    const dropSlots = ["roughnessMap", "metalnessMap", "aoMap"];
    root.traverse((node) => {
      if (!node?.isMesh || !node.material) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      for (const m of mats) {
        if (!m) continue;
        for (const ds of dropSlots) { if (m[ds]) { toDispose.add(m[ds]); m[ds] = null; } }
        if (m.normalMap) {
          const oldN = m.normalMap;
          const nn = String(oldN.name || "").replace(/\.(jpg|jpeg|png|webp)$/i, "").toLowerCase();
          const sharedN = sharedWorldNormalByName[nn];
          if (sharedN) { m.normalMap = sharedN; kept.add(sharedN); if (sharedN !== oldN) toDispose.add(oldN); }
          else { toDispose.add(oldN); m.normalMap = null; }
        }
        for (const s of ["map", "emissiveMap"]) {
          const tex = m[s];
          if (!tex) continue;
          if (s === "map") {
            const normName = String(tex.name || "").replace(/\.(jpg|jpeg|png|webp)$/i, "").toLowerCase();
            const shared = sharedWorldDiffuseByName[normName];
            if (shared && shared !== tex) { m.map = shared; kept.add(shared); toDispose.add(tex); continue; }
          }
          const key = fingerprintTex(tex);
          if (!key) { kept.add(tex); continue; }
          const cached = glbTexDedupCache.get(key);
          if (cached && cached !== tex) { m[s] = cached; kept.add(cached); toDispose.add(tex); }
          else { if (!cached) { tex.anisotropy = Math.min(8, maxAniso); glbTexDedupCache.set(key, tex); } kept.add(tex); }
        }
      }
    });
    for (const t of toDispose) { if (!kept.has(t)) t.dispose?.(); }
  };

  const GLB_PATH_ALIAS = {
    "world/tree_canopy.glb": "world/tree_oak.glb",
    "world/tree_forest_broad.glb": "world/tree_oak.glb",
    "world/tree_grove.glb": "world/tree_oak.glb",
    "world/tree_forest_tall.glb": "world/tree_pine.glb",
    "world/tree_forest_pine.glb": "world/tree_pine.glb",
    "world/bush_green.glb": "world/bush_round.glb",
  };
  const BOOT_SCENIC_GLBS = new Set(["world/canal_arch_bridge_hero.glb", "world/guild_citadel_hero.glb", "world/townhouse_tudor_slate.glb", "world/townhouse_tudor_terra.glb", "world/weeping_willow_hero.glb", "world/canal_skiff_hero.glb", "world/campfire_cauldron_hero.glb", "world/tree_pine.glb", "world/bridge_timber.glb", "world/town_lamp.glb", "world/town_bench.glb"]);
  let releaseWorldGate = null;
  const worldGatePromise = new Promise((res) => { releaseWorldGate = res; });
  const loadGlbCached = (relPath) => {
    const resolvedPath = GLB_PATH_ALIAS[relPath] || relPath;
    if (glbPromiseCache.has(resolvedPath)) return glbPromiseCache.get(resolvedPath);
    const runLoad = (resolve) => {
      try {
        loader.load(`./models3d/${resolvedPath}?v=${rev}`, (gltf) => {
          loadedGlbCount += 1; dedupGlbTextures(gltf?.scene); resolve(gltf);
        }, undefined, () => resolve(null));
      } catch { resolve(null); }
    };
    const p = new Promise((resolve) => (resolvedPath.startsWith("world/") && !BOOT_SCENIC_GLBS.has(resolvedPath) ? worldGatePromise.then(() => runLoad(resolve)) : runLoad(resolve)));
    glbPromiseCache.set(resolvedPath, p);
    return p;
  };
  const loadAnimClipsSafe = async (relPath) => {
    try {
      const gltf = await loadGlbCached(relPath);
      return Array.isArray(gltf?.animations) ? gltf.animations : [];
    } catch { return []; }
  };

  const atmosphereBlender = new DiurnalAtmosphereBlender(THREE);
  const windowKit = new SharedWarmWindowKit(THREE, glowTex);
  const fireflyKit = new SharedFireflyKit(THREE);
  const rainCurtain = createGpuRainCurtain(THREE, isMobile ? 110 : 260);
  const snowfall = createGpuSnowfall(THREE, isMobile ? 96 : 220);
  const soaringBirds = createSoaringBirds(THREE, isMobile ? 5 : 7);
  const petalBreeze = createGpuPetalBreeze(THREE, isMobile ? 56 : 96);
  const sunbeamShafts = createSunbeamShafts(THREE);
  const pollenMotes = createAmbientPollenMotes(THREE, isMobile ? 36 : 64);
  townGroup.add(rainCurtain.mesh, snowfall.mesh, soaringBirds.mesh, petalBreeze.mesh, sunbeamShafts.mesh, pollenMotes.mesh);
  const pulseVfx = createStylizedPulseVfx(THREE, glowTex, townGroup);
  const triggerStylizedPulse = (px, pz, colorHex = 0xfde047) => pulseVfx.trigger(px, pz, colorHex);

  const staticHeroSources = [];
  const staticHeroBatchGroup = new THREE.Group();
  townGroup.add(staticHeroBatchGroup);
  let staticHeroDirty = false, staticHeroTimer = 0;
  const flushStaticHeroBatch = () => {
    if (!staticHeroDirty) return;
    staticHeroDirty = false; clearTimeout(staticHeroTimer); staticHeroTimer = 0;
    buildMergedHemisphereBatch(THREE, staticHeroSources, staticHeroBatchGroup);
  };
  const registerStaticHeroGroup = (srcGroup) => {
    if (!srcGroup || srcGroup.children.length === 0) return;
    srcGroup.updateMatrixWorld(true);
    staticHeroSources.push(srcGroup);
    staticHeroDirty = true; clearTimeout(staticHeroTimer);
    staticHeroTimer = setTimeout(flushStaticHeroBatch, isSoftwareGl ? 600 : 120);
  };

  const townscape = createTownscapeInfrastructure({ THREE, parentGroup: townGroup, matPool, pavingMaterial, woodMaterial, stoneMaterial, archTex, glowTex, walkableMeshes, loadGlbCached, registerStaticHeroGroup, isMobile });
  const scenicMasterpieces = createScenicMasterpieces({ THREE, parentGroup: townGroup, clickableTargets, walkableMeshes, matPool, pavingMaterial, woodMaterial, stoneMaterial, archTex, glowTex, loadGlbCached, registerStaticHeroGroup, isMobile });
  const livelyDetails = createLivelyTownDetails({ THREE, parentGroup: townGroup, clickableTargets, matPool, woodMaterial, stoneMaterial, archTex, glowTex, loadGlbCached, registerStaticHeroGroup, isMobile });
  const cameraSpringArm = createCameraSpringArm({ chunkBuildingSpecs: CHUNK_LANDMARK_SPECS, outerChunkSpecs: OUTER_CHUNK_SPECS, urbanTownhouses: URBAN_TOWNHOUSES });
  const chunkStreamer = new ChunkedWorldStreamer({ THREE, parentGroup: townGroup, matPool, bankMaterial, pavingMaterial, woodMaterial, stoneMaterial, glowTex, contactShadowTex, clickableTargets, walkableMeshes, loadGlbCached, windowKit, fireflyKit, isMobile });
  chunkStreamer.syncActiveWindow(null, 0, 9.5, 22.0);
  const combatStage = createCombatStageController({ THREE, SkeletonUtils, combatGroup, matPool, woodMaterial, stoneMaterial, runeTex, glowTex, contactShadowTex, loadGlbCached, charProtos, weaponProtos, worldProtos, clipsByName, audioEngine, isMobile });
  const spiritOrbs = new WindSpiritOrbsManager(THREE, townGroup, clickableTargets, glowTex);
  const edictVisuals = createLogosEdictVisuals({ THREE, parentGroup: townGroup, clickableTargets, glowTex, walkableMeshes });
  const mysteryAltars = createParkourAndSecretChests({ THREE, parentGroup: townGroup, clickableTargets, walkableMeshes, matPool, woodMaterial, stoneMaterial, glowTex, loadGlbCached, registerStaticHeroGroup, isMobile });
  flushStaticHeroBatch();
  const atmosphereRefs = { skyAndClouds, sceneFog: scene.fog, sunLight, hemiLight, matPool, chunkStreamer, bridgeWarmLight, lanternSpriteMat };

  let townPlayerActor = null;
  const townPlayerTargetPos = new THREE.Vector3(0, 0, 9.5);
  let townPlayerTargetYaw = Math.PI;
  let townPlayerClipName = "Idle_A";
  const townNpcActors = new Map();
  const heroMoveState = { moving: false, sprint: false, x: 0, y: 0, z: 9.5, yaw: Math.PI };
  let visualProbeOverride = null;
  let pauseAutoLoop = false;

  function prewarmSceneShaders() {
    if (shadersPrewarmed || isSoftwareGl) return;
    shadersPrewarmed = true;
    try {
      const prevCombatVis = combatGroup.visible;
      combatGroup.visible = true;
      if (typeof renderer.compileAsync === "function") {
        void renderer.compileAsync(scene, camera).finally(() => { combatGroup.visible = latestSnapshot?.stageMode === "combat" ? true : prevCombatVis; });
      } else { renderer.compile?.(scene, camera); combatGroup.visible = prevCombatVis; }
    } catch { combatGroup.visible = latestSnapshot?.stageMode === "combat"; }
  }

  void (async () => {
    const [townAnimClipLists, heroG, swordG, shieldG] = await Promise.all([
      Promise.all(TOWN_ANIM_PACKS.map((p) => loadAnimClipsSafe(p))),
      loadGlbCached(TOWN_CHAR_FILES.protagonist_a), loadGlbCached(TOWN_WEAPON_FILES.sword), loadGlbCached(TOWN_WEAPON_FILES.shield),
      ...Array.from(BOOT_SCENIC_GLBS, (p) => loadGlbCached(p)),
    ]);
    for (const clipList of townAnimClipLists) {
      for (const clip of clipList) clipsByName.set(clip.name, clip);
    }
    if (heroG?.scene) charProtos.set("protagonist_a", heroG.scene);
    if (swordG?.scene) weaponProtos.set("sword", swordG.scene);
    if (shieldG?.scene) weaponProtos.set("shield", shieldG.scene);
    if (charProtos.has("protagonist_a") && !townPlayerActor) {
      townPlayerActor = new RiggedActorInstance(THREE, SkeletonUtils, charProtos.get("protagonist_a"), clipsByName, 0.84, matPool, true, "hero_player");
      townPlayerActor.group.rotation.y = townPlayerTargetYaw;
      townPlayerActor.yawSeeded = true;
      townPlayerActor.attachHandItem("right", weaponProtos.get("sword"), 0.92);
      townPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.88);
      townPlayerActor.play("Idle_A", 0.05);
      const pShadow = new THREE.Mesh(charShadowGeo, charShadowMat); pShadow.position.y = 0.03; townPlayerActor.group.add(pShadow);
      townGroup.add(townPlayerActor.group);
    }
    await new Promise((r) => setTimeout(r, 0));
    flushStaticHeroBatch();
    coreHeroReady = true;
    setTimeout(prewarmSceneShaders, 140);
    setTimeout(ensureNpcCharProtosLoaded, 260);
  })();

  function ensureNpcCharProtosLoaded() {
    if (npcPackStarted || !coreHeroReady) return;
    npcPackStarted = true;
    void (async () => {
      const extraClipLists = await Promise.all(TOWN_EXTRA_ANIM_PACKS.map((p) => loadAnimClipsSafe(p)));
      for (const clipList of extraClipLists) {
        for (const clip of clipList) {
          if (!clipsByName.has(clip.name)) clipsByName.set(clip.name, clip);
        }
      }
      for (const [k, p] of Object.entries(TOWN_CHAR_FILES)) {
        if (k === "protagonist_a") continue;
        const g = await loadGlbCached(p);
        if (g?.scene) charProtos.set(k, g.scene);
      }
      for (const [k, p] of Object.entries(TOWN_WEAPON_FILES)) {
        if (k === "sword" || k === "shield") continue;
        const g = await loadGlbCached(p);
        if (g?.scene) weaponProtos.set(k, g.scene);
      }
    })();
  }

  const keysDown = new Set();
  const pendingInput = {
    jump: false, cameraYawDelta: 0, cameraPitchDelta: 0, cameraZoomDelta: 0,
    tappedDistrictId: null, tappedNpcId: null, tappedSpiritId: null, tappedMysteryId: null,
    tappedFishingId: null, tappedCookingId: null, tappedWalkX: null, tappedWalkZ: null, combatAction: null,
  };

  const isTypingInDomInput = () => {
    const el = document.activeElement;
    return Boolean(el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA"));
  };

  window.addEventListener("keydown", (ev) => {
    if (isTypingInDomInput()) return;
    audioEngine?.unlock?.();
    const k = ev.key.toLowerCase();
    const isSpace = k === " " || ev.code === "Space";
    if (isSpace) ev.preventDefault();
    keysDown.add(k);
    if (latestSnapshot?.stageMode === "combat") {
      if (k === "j") pendingInput.combatAction = "attack";
      else if (k === "k") pendingInput.combatAction = "parry";
      else if (isSpace) pendingInput.combatAction = "jump";
      else if (k === "l") pendingInput.combatAction = "roll";
      else if (k === "u") pendingInput.combatAction = "block";
      else if (k === "i") pendingInput.combatAction = "ultimate";
    } else if (latestSnapshot?.stageMode === "town" && isSpace) {
      pendingInput.jump = true;
      audioEngine?.playStepTarget?.();
    }
  });
  window.addEventListener("keyup", (ev) => keysDown.delete(ev.key.toLowerCase()));
  window.addEventListener("blur", () => keysDown.clear());

  const raycaster = new THREE.Raycaster();
  raycaster.layers.enable(1);
  const ndc = new THREE.Vector2();

  function raycastSceneClick(clientX, clientY) {
    audioEngine?.unlock?.();
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(clickableTargets, false);
    if (hits.length > 0) {
      const ud = hits[0].object.userData || {};
      if (ud.fishingSpotId) { pendingInput.tappedFishingId = ud.fishingSpotId; audioEngine?.playSpiritChime?.(); return; }
      if (ud.cookingSpotId) { pendingInput.tappedCookingId = ud.cookingSpotId; audioEngine?.playStepTarget?.(); return; }
      if (ud.mysteryId) { pendingInput.tappedMysteryId = ud.mysteryId; audioEngine?.playMysteryChord?.(); return; }
      if (ud.spiritId) { pendingInput.tappedSpiritId = ud.spiritId; audioEngine?.playSpiritChime?.(); return; }
      if (ud.npcId) { pendingInput.tappedNpcId = ud.npcId; return; }
      if (ud.districtId) { pendingInput.tappedDistrictId = ud.districtId; audioEngine?.playStepTarget?.(); return; }
    }

    if (latestSnapshot?.stageMode === "town") {
      const groundHits = raycaster.intersectObjects(walkableMeshes, false);
      if (groundHits.length > 0) {
        const pt = groundHits[0].point;
        const wx = Math.max(-64.0, Math.min(64.0, Math.round(pt.x * 100) / 100));
        const wz = Math.max(-60.0, Math.min(62.0, Math.round(pt.z * 100) / 100));
        pendingInput.tappedWalkX = wx;
        pendingInput.tappedWalkZ = wz;
        walkTargetRing.position.set(wx, Math.max(0.06, pt.y + 0.06), wz);
        walkTargetTimer = 1.05;
        audioEngine?.playStepTarget?.();
      }
    }
  }

  let latestSnapshot = null;
  let currentArtStyle = "watercolor";
  let currentPerfTier = "";

  const smoothCamPos = new THREE.Vector3(10.5, 9.2, 20.5);
  const smoothCamLook = new THREE.Vector3(0, 2.6, -3.5);
  const tmpCamGoal = new THREE.Vector3();
  const tmpLookGoal = new THREE.Vector3();
  const tmpHeroProj = new THREE.Vector3();

  let fpsFrameCount = 0;
  let fpsWindowStart = performance.now();
  const bootGraceUntil = fpsWindowStart + 6500;
  let lowFpsStreak = 0;
  let highFpsStreak = 0;
  let measuredFps = 60;
  let measuredDrawCalls = 0;
  let qualityMode = "auto";
  let adaptiveEco = false;
  let lastCssWidth = 1;
  let lastCssHeight = 1;
  let firstFrameRendered = false, dioramaCamSeeded = false, softwareBootSettledRendered = false;
  let lastShadowSnapX = NaN, lastShadowSnapZ = NaN, lastProbeShadowSig = "";

  function resolveEffectiveTier(guestTier = "high") {
    if (qualityMode === "eco" || guestTier === "eco" || adaptiveEco) return "eco";
    if (qualityMode === "high") return "high";
    return isMobile ? "mobile" : guestTier;
  }

  function applyPerformanceTier(tier = "high", artStyle = "watercolor") {
    const eff = resolveEffectiveTier(tier);
    const key = `${eff}_${artStyle}`;
    if (key === currentPerfTier) return;
    currentPerfTier = key;
    const useShadows = eff !== "eco";
    const targetDpr =
      eff === "eco"
        ? Math.min(1.4, rawDeviceDpr)
        : qualityMode === "high"
          ? Math.min(isSoftwareGl && isMobile ? 1.5 : 2.25, rawDeviceDpr)
          : maxNativeDpr;
    renderer.setPixelRatio(targetDpr);
    postProcessor.resize(lastCssWidth, lastCssHeight, targetDpr);
    renderer.shadowMap.enabled = useShadows;
    if (useShadows) renderer.shadowMap.needsUpdate = true;
    sunLight.castShadow = useShadows;
    bridgeWarmLight.visible = useShadows;
    townPlayerActor?.setOutlineVisible(false);
    combatStage.setVisualTier({ useShadows, showOutline: false });
    bankMaterial.map = artStyle === "miniature_pbr" ? cobbleTex.classicMap : cobbleTex.meadowMap;
    bankMaterial.needsUpdate = true;
  }

  function applyAtmosphereAndStyle(optics) {
    const hour = optics?.hour ?? 16;
    const weather = optics?.weather ?? "clear";
    const artStyle = optics?.artStyle ?? "watercolor";
    currentArtStyle = artStyle;
    applyPerformanceTier(optics?.perfTier ?? "high", artStyle);
    atmosphereBlender.setTarget(artStyle, hour, weather);
  }

  function syncTownActors(town) {
    if (!town || visualProbeOverride) return;
    ensureNpcCharProtosLoaded();

    townPlayerTargetPos.set(town.playerX, town.playerY, town.playerZ);
    townPlayerTargetYaw = town.playerYaw;
    townPlayerClipName = town.playerClip || "Idle_A";
    townPlayerActor?.play(townPlayerClipName, 0.14);

    const isDio = latestSnapshot?.stageMode === "diorama";
    chunkStreamer.syncActiveWindow(
      isDio ? null : town.activeChunkKeys,
      isDio ? 0 : town.playerX,
      isDio ? 8.0 : town.playerZ,
      isDio ? 34.0 : town.visibleRadius || 16.5,
    );
    matPool.uniforms.uMistRadius.value = isDio ? 96.0 : Math.max(58.0, (town.unloadRadius || 36.0) * 1.72);

    spiritOrbs.sync(town.spirits, town.playerX, town.playerZ);
    edictVisuals.sync(town);
    mysteryAltars.sync(town.mysteries);

    const npcSyncCtx = {
      THREE, SkeletonUtils, townGroup, matPool, charProtos, weaponProtos, clipsByName, clickableTargets,
      npcProxyHitGeo, npcProxyHitMat, charShadowGeo, charShadowMat, getOrCreateNpcBillboardMaterial,
      townNpcActors, cameraPos: camera.position,
    };
    const activeNpcIds = new Set();
    for (const npc of town.npcs || []) {
      activeNpcIds.add(npc.id);
      const nearPlayer = !visualProbeOverride && Math.hypot(npc.x - town.playerX, npc.z - town.playerZ) <= 14.0;
      syncTownNpcActorEntry(npcSyncCtx, npc, nearPlayer, town.dialogueFocus);
    }

    for (const [id, actor] of townNpcActors.entries()) {
      if (!activeNpcIds.has(id)) actor.group.visible = false;
    }
  }

  function resize() {
    const parent = canvas.parentElement;
    if (!parent) return;
    const w = Math.max(1, parent.clientWidth);
    const h = Math.max(1, parent.clientHeight);
    lastCssWidth = w;
    lastCssHeight = h;
    renderer.setSize(w, h, false);
    postProcessor.resize(w, h, renderer.getPixelRatio());
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener("resize", resize);

  function renderFrameNow(now, rawDt) {
    if (latestSnapshot?.layout === "hidden" && !visualProbeOverride) return;

    const nowSec = visualProbeOverride ? visualProbeOverride.uTime : now * 0.001;
    const optics = visualProbeOverride || latestSnapshot?.optics;
    const effTier = visualProbeOverride ? "high" : resolveEffectiveTier(optics?.perfTier || "high");
    const isEco = effTier === "eco";
    const weather = optics?.weather || "clear";

    matPool.uniforms.uTime.value = nowSec;
    atmosphereBlender.step(visualProbeOverride ? 1.0 : rawDt, atmosphereRefs);
    matPool.uniforms.uRainWetness.value = Math.min(1.0, atmosphereBlender.rainIntensity * 1.15);
    matPool.uniforms.uSkyZenithColor.value.copy(skyAndClouds.skyUniforms.uZenith.value);
    matPool.uniforms.uSkyHorizonColor.value.copy(skyAndClouds.skyUniforms.uHorizon.value);
    skyAndClouds.spinClouds(currentArtStyle, nowSec);
    windowKit.update(nowSec, atmosphereBlender.windowGlow);
    fireflyKit.update(nowSec, atmosphereBlender.fireflyGlow);

    const isCombat = !visualProbeOverride && latestSnapshot?.stageMode === "combat";
    const isMoving = townPlayerClipName.includes("Walk") || townPlayerClipName.includes("Run");
    const isSprint = townPlayerClipName.includes("Run");
    const focusX = visualProbeOverride ? visualProbeOverride.lookAt[0] : townPlayerTargetPos.x;
    const focusZ = visualProbeOverride ? visualProbeOverride.lookAt[2] : townPlayerTargetPos.z;
    const livelySnap = !isCombat
      ? livelyDetails.update(nowSec, rawDt, focusX, focusZ, atmosphereBlender.windowGlow, isEco, !visualProbeOverride && Boolean(latestSnapshot?.town?.canalIceWalk))
      : null;

    if (!visualProbeOverride) {
      audioEngine?.syncEnvironment?.({
        stageMode: latestSnapshot?.stageMode || "town", districtId: latestSnapshot?.town?.activeDistrictId || "",
        dominantFaction: optics?.dominantFaction || "alde", combatPhase: latestSnapshot?.combat?.phase || "idle",
        comboCount: latestSnapshot?.combat?.comboCount || 0, weather,
        fireflyGlow: atmosphereBlender.fireflyGlow, snowAmount: atmosphereBlender.snowAmount, rainIntensity: atmosphereBlender.rainIntensity,
        isWalking: !isCombat && isMoving, sprint: isSprint, playerX: townPlayerTargetPos.x, playerZ: townPlayerTargetPos.z,
        forgeStruck: Boolean(livelySnap?.forgeStruck), caravanX: livelySnap?.caravanX ?? 0, caravanZ: livelySnap?.caravanZ ?? 45,
        caravanMoving: Boolean(livelySnap?.caravanMoving),
      });
    }

    townGroup.visible = !isCombat;
    combatGroup.visible = isCombat;

    if (isCombat) {
      rainCurtain.mesh.visible = snowfall.mesh.visible = soaringBirds.mesh.visible = false;
      petalBreeze.mesh.visible = sunbeamShafts.mesh.visible = false;
      matPool.uniforms.uPlayerPos.value.set(0, 0, 0);
      matPool.uniforms.uMistRadius.value = 42.0;
      combatStage.step(rawDt, now, nowSec, tmpCamGoal, tmpLookGoal);
      const combatFov = camera.aspect < 1.0 ? 52.0 : 38.0;
      if (Math.abs(camera.fov - combatFov) > 0.05) { camera.fov += (combatFov - camera.fov) * 0.14; camera.updateProjectionMatrix(); }
      if (camera.aspect < 1.05) { tmpCamGoal.z *= Math.min(1.95, 1.05 / Math.max(0.45, camera.aspect)); tmpCamGoal.y += 0.65; }
      smoothCamPos.lerp(tmpCamGoal, 0.14);
      smoothCamLook.lerp(tmpLookGoal, 0.18);
      camera.position.copy(smoothCamPos);
      camera.lookAt(smoothCamLook);
    } else {
      heroMoveState.moving = !visualProbeOverride && isMoving;
      heroMoveState.sprint = isSprint;
      heroMoveState.x = townPlayerActor ? townPlayerActor.group.position.x : townPlayerTargetPos.x;
      heroMoveState.y = townPlayerActor ? townPlayerActor.group.position.y : townPlayerTargetPos.y;
      heroMoveState.z = townPlayerActor ? townPlayerActor.group.position.z : townPlayerTargetPos.z;
      heroMoveState.yaw = townPlayerTargetYaw;

      townscape.update(nowSec, atmosphereBlender.windowGlow, rawDt, heroMoveState);
      scenicMasterpieces.update(nowSec, atmosphereBlender.windowGlow);
      chunkStreamer.step(
        rawDt, nowSec, effTier, currentArtStyle,
        atmosphereBlender.fireflyGlow, atmosphereBlender.windowGlow,
        atmosphereBlender.rainIntensity, skyAndClouds.skyUniforms,
      );
      rainCurtain.update(nowSec, atmosphereBlender.rainIntensity, focusX, focusZ, isEco);
      snowfall.update(nowSec, atmosphereBlender.snowAmount, focusX, focusZ, isEco);
      const clearDayOrDusk =
        !isEco &&
        currentArtStyle !== "miniature_pbr" &&
        atmosphereBlender.rainIntensity < 0.22 &&
        atmosphereBlender.snowAmount < 0.22 &&
        atmosphereBlender.fireflyGlow < 0.48;
      soaringBirds.update(nowSec, clearDayOrDusk);
      petalBreeze.update(
        nowSec, rawDt, clearDayOrDusk && !visualProbeOverride,
        latestSnapshot?.town?.activeDistrictId || "well_plaza", focusX, focusZ,
      );
      const isDuskMood = currentArtStyle === "twilight_anime" || Boolean(atmosphereBlender.target?.isDusk);
      sunbeamShafts.update(nowSec, clearDayOrDusk && weather === "clear", isDuskMood ? 0.11 : 0.08, isDuskMood);
      pollenMotes.update(nowSec, clearDayOrDusk && !visualProbeOverride && weather === "clear", focusX, focusZ);
      pulseVfx.update(rawDt, Boolean(visualProbeOverride));

      spiritOrbs.update(nowSec, rawDt);
      edictVisuals.update(nowSec, townPlayerActor ? townPlayerActor.group.position : townPlayerTargetPos);
      mysteryAltars.update(nowSec, rawDt);

      if (walkTargetTimer > 0 && !visualProbeOverride) {
        walkTargetTimer = Math.max(0, walkTargetTimer - rawDt);
        const p = 1 - walkTargetTimer / 1.05;
        walkTargetRing.scale.setScalar(0.75 + p * 1.65);
        walkTargetRing.material.opacity = (1 - p) * 0.9;
      } else {
        walkTargetRing.material.opacity = 0;
      }

      if (visualProbeOverride) {
        const [ex, ey, ez] = visualProbeOverride.eye;
        const [lx, ly, lz] = visualProbeOverride.lookAt;
        camera.fov = visualProbeOverride.fov || 42;
        camera.updateProjectionMatrix();
        camera.position.set(ex, ey, ez);
        camera.lookAt(lx, ly, lz);
        matPool.uniforms.uPlayerPos.value.set(ex, 0, ez);
        matPool.uniforms.uMistRadius.value = 112.0;
        sunLight.target.position.set(lx, 0, lz);
        sunLight.target.updateMatrixWorld();
        sunLight.position.set(lx - 13, 24, lz + 14);
        const probeSig = `${ex},${ey},${ez},${lx},${ly},${lz}`;
        if (probeSig !== lastProbeShadowSig || !firstFrameRendered) {
          lastProbeShadowSig = probeSig;
          renderer.shadowMap.needsUpdate = true;
        }
        for (const dot of guideTrailDots) dot.visible = false;
      } else {
        if (townPlayerActor) {
          townPlayerActor.group.visible = !latestSnapshot?.town?.dialogueFocus;
          const playerIdle = townPlayerClipName === "Idle_A" || townPlayerClipName === "Interact";
          if (playerIdle || townPlayerActor.group.position.distanceToSquared(townPlayerTargetPos) < 0.0025) {
            townPlayerActor.group.position.copy(townPlayerTargetPos);
          } else {
            const followAlpha = 1 - Math.exp(-Math.min(0.06, rawDt) * 26);
            townPlayerActor.group.position.lerp(townPlayerTargetPos, followAlpha);
          }
          const playerYawAlpha = 1 - Math.exp(-Math.min(0.08, rawDt) * 20);
          townPlayerActor.group.rotation.y = lerpAngle(townPlayerActor.group.rotation.y, townPlayerTargetYaw, playerYawAlpha);
          townPlayerActor.update(rawDt);
          matPool.uniforms.uPlayerPos.value.copy(townPlayerActor.group.position);
          playerFlowHalo.position.set(
            townPlayerActor.group.position.x,
            Math.max(0.06, townPlayerActor.group.position.y * 0.12 + 0.06),
            townPlayerActor.group.position.z,
          );
        } else {
          matPool.uniforms.uPlayerPos.value.copy(townPlayerTargetPos);
        }
        playerFlowHalo.rotation.z = nowSec * 1.2;

    const isSoftwareBootFast = isSoftwareGl && !visualProbeOverride && !window.__logosBootTelemetry?.hudReadyMs;
    if (!isSoftwareBootFast) ensureSkyPmrem();
    const sx = Math.round(townPlayerTargetPos.x * 4) / 4;
    const sz = Math.round(townPlayerTargetPos.z * 4) / 4;
    sunLight.target.position.set(sx, 0, sz); sunLight.target.updateMatrixWorld();
    sunLight.position.set(sx - 13, 24, sz + 14);
    if (!isSoftwareBootFast && (sx !== lastShadowSnapX || sz !== lastShadowSnapZ || !firstFrameRendered)) {
      lastShadowSnapX = sx; lastShadowSnapZ = sz; renderer.shadowMap.needsUpdate = true;
    } else if (isSoftwareBootFast) renderer.shadowMap.needsUpdate = false;

        const px = townPlayerTargetPos.x;
        const pz = townPlayerTargetPos.z;
        const npcYawAlpha = 1 - Math.exp(-Math.min(0.08, rawDt) * 16);
        for (const npcActor of townNpcActors.values()) {
          if (!npcActor.group.visible) continue;
          if (npcActor.yawSeeded && typeof npcActor.targetYaw === "number") {
            npcActor.group.rotation.y = lerpAngle(npcActor.group.rotation.y, npcActor.targetYaw, npcYawAlpha);
          }
          const dx = npcActor.group.position.x - px;
          const dz = npcActor.group.position.z - pz;
          npcActor.updateWithLod(rawDt, dx * dx + dz * dz, isEco);
        }

        updateGuideTrailDots(guideTrailDots, latestSnapshot, px, pz, nowSec);
        const t = latestSnapshot?.town;
        const aspect = camera.aspect || 1;
        const isDioramaStage = !latestSnapshot || latestSnapshot.stageMode === "diorama";
        if (!isDioramaStage) dioramaCamSeeded = false;
        const portraitBoost = aspect < 0.85 ? Math.min(14.0, (0.85 - aspect) * 34.0) : 0.0;
        const baseFov = isDioramaStage ? (aspect < 0.85 ? 46.8 : 33.5) : optics?.cameraPreset === "diorama_iso" ? 27.0 : currentArtStyle === "miniature_pbr" ? 31.0 : 34.0;
        const targetFov = baseFov + portraitBoost;
        if (Math.abs(camera.fov - targetFov) > 0.05) { camera.fov = isDioramaStage && !dioramaCamSeeded ? targetFov : camera.fov + (targetFov - camera.fov) * 0.14; camera.updateProjectionMatrix(); }
        const fovDistComp = aspect < 0.85 ? 1.04 : Math.tan((42 * Math.PI / 180) * 0.5) / Math.tan((targetFov * Math.PI / 180) * 0.5);

        if (isDioramaStage) {
          const sway = Math.sin(now * 0.00012);
          if (aspect < 0.85) { tmpCamGoal.set(20.0 + sway * 1.6, 15.8, 46.5 - Math.abs(sway) * 1.0); tmpLookGoal.set(-6.2, -5.6, -9.5); }
          else { tmpCamGoal.set(17.5 + sway * 2.4, 9.6, 25.5 - Math.abs(sway) * 1.2); tmpLookGoal.set(-5.4, 1.4, -9.2); }
          if (!dioramaCamSeeded) { dioramaCamSeeded = true; smoothCamPos.copy(tmpCamGoal); smoothCamLook.copy(tmpLookGoal); }
          else { smoothCamPos.lerp(tmpCamGoal, 0.22); smoothCamLook.lerp(tmpLookGoal, 0.24); }
        } else if (t?.dialogueFocus) {
          cameraSpringArm.resolveDialogueFrame(t, aspect, rawDt, tmpCamGoal, tmpLookGoal);
          smoothCamPos.lerp(tmpCamGoal, 0.42); smoothCamLook.lerp(tmpLookGoal, 0.42);
          const talker = t.dialogueFocus.npcId && townNpcActors.get(t.dialogueFocus.npcId);
          if (talker) {
            const desiredTalkYaw = Math.atan2(smoothCamPos.x - t.dialogueFocus.x, smoothCamPos.z - t.dialogueFocus.z);
            talker.targetYaw = desiredTalkYaw;
            talker.group.rotation.y = lerpAngle(talker.group.rotation.y, desiredTalkYaw, 0.36);
          }
        } else if (t) {
          const camDiag = cameraSpringArm.resolveFrame({
            playerX: t.playerX, playerY: t.playerY, playerZ: t.playerZ,
            yaw: t.cameraYaw || 0, pitch: t.cameraPitch || 0.34,
            desiredDist: (t.cameraDistance || 7.5) * fovDistComp,
            lookAhead: optics?.cameraPreset === "close_duel" ? 1.95 : 1.45,
            lookYOffset: optics?.cameraPreset === "close_duel" ? 1.38 : 1.48,
            dt: rawDt, outCamPos: tmpCamGoal, outLookPos: tmpLookGoal,
          });
          smoothCamPos.lerp(tmpCamGoal, camDiag.occluded ? 0.58 : 0.16);
          smoothCamLook.lerp(tmpLookGoal, 0.24);
        }
        camera.position.copy(smoothCamPos);
        camera.lookAt(smoothCamLook);
      }
    }

    const ap = optics?.aperture || "f4.0";
    const isDioOptic =
      latestSnapshot?.stageMode === "diorama" || optics?.cameraPreset === "diorama_iso" || currentArtStyle === "miniature_pbr";
    const liveMobileGameplay = !visualProbeOverride && isMobile && !isDioOptic && ap !== "f1.8";
    const liveMobilePost = !visualProbeOverride && isMobile;
    const tiltShiftStrength = typeof visualProbeOverride?.tiltShiftStrength === "number"
      ? visualProbeOverride.tiltShiftStrength
      : (isCombat || liveMobileGameplay) ? 0.0
        : ap === "f1.8" ? (isDioOptic ? 0.95 : 0.85)
          : ap === "f4.0" ? (isDioOptic ? 0.68 : (!visualProbeOverride ? 0.0 : 0.42)) : 0.0;
    const activeLookTarget = visualProbeOverride ? tmpLookGoal.set(...visualProbeOverride.lookAt) : smoothCamLook;
    const focusDepth = typeof visualProbeOverride?.focusDepth === "number"
      ? visualProbeOverride.focusDepth
      : camera.position.distanceTo(activeLookTarget);
    let focusY = 0.48;
    if (!visualProbeOverride && !isCombat && townPlayerActor && tiltShiftStrength > 0.01) {
      tmpHeroProj.set(townPlayerActor.group.position.x, townPlayerActor.group.position.y + 1.0, townPlayerActor.group.position.z).project(camera);
      focusY = Math.max(0.24, Math.min(0.62, tmpHeroProj.y * 0.5 + 0.5));
    }
    const nightOrRainBoost =
      atmosphereBlender.windowGlow * 0.14 + atmosphereBlender.rainIntensity * 0.06 + (isCombat ? 0.05 : 0);
    const isSoftwareBootFast = isSoftwareGl && !visualProbeOverride && !window.__logosBootTelemetry?.hudReadyMs;
    if (!isSoftwareBootFast) ensureSkyPmrem();
    postProcessor.render(scene, camera, {
      enabled: !isEco && !isSoftwareBootFast,
      bloomStrength: liveMobilePost ? Math.min(0.26, 0.12 + nightOrRainBoost * 0.72) : Math.min(0.42, 0.20 + nightOrRainBoost),
      threshold: liveMobilePost ? (atmosphereBlender.windowGlow > 0.3 ? 0.91 : 0.97) : (atmosphereBlender.windowGlow > 0.3 ? 0.88 : 0.94),
      knee: liveMobilePost ? 0.15 : 0.30, exposure: 1.04, vignette: isCombat ? 0.14 : 0.08,
      tiltShiftStrength, focusDepth, focusY, tiltBand: ap === "f1.8" ? 0.25 : 0.31,
      aoStrength: liveMobilePost ? 0.26 : (ap === "f11" ? 0.36 : (currentArtStyle === "miniature_pbr" ? 0.50 : 0.44)),
      sharpness: liveMobilePost ? 0.34 : (currentArtStyle === "miniature_pbr" ? 0.64 : 0.58),
    });
    measuredDrawCalls = renderer.info.render.calls;
    if (!firstFrameRendered) {
      firstFrameRendered = true;
      if (!isSoftwareGl) releaseWorldGate?.();
      if (window.__logosBootTelemetry && !window.__logosBootTelemetry.first3dFrameMs) {
        window.__logosBootTelemetry.first3dFrameMs = Math.round(performance.now() - window.__logosBootTelemetry.t0);
      }
    }
  }

  let rafId = 0;
  let contextLost = false;
  const onContextLost = (ev) => { ev.preventDefault(); contextLost = true; };
  const onContextRestored = () => { contextLost = false; applyPerformanceTier(latestSnapshot?.optics?.perfTier || "high", currentArtStyle); };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  let prevNow = performance.now(), lastRenderEndMs = 0, hudReadySeenAt = 0;
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (pauseAutoLoop || contextLost) return;
    const hudBootDone = Boolean(window.__logosBootTelemetry?.hudReadyMs || document.getElementById("boot-overlay")?.classList.contains("hidden"));
    if (isSoftwareGl && firstFrameRendered && !visualProbeOverride) {
      if (coreHeroReady && hudBootDone && !softwareBootSettledRendered) softwareBootSettledRendered = true;
      else {
        if (!hudBootDone || window.__logosEnableVisualCapture) return;
        if (!hudReadySeenAt) hudReadySeenAt = performance.now();
        if (performance.now() - hudReadySeenAt < 800) return;
        releaseWorldGate?.();
        if (performance.now() - lastRenderEndMs < 240) return;
      }
    }
    const rawDt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
    prevNow = now;
    renderFrameNow(now, rawDt);
    lastRenderEndMs = performance.now();

    fpsFrameCount += 1;
    const elapsedMs = now - fpsWindowStart;
    if (elapsedMs >= 800) {
      measuredFps = Math.min(120, Math.max(1, Math.round((fpsFrameCount * 1000) / elapsedMs)));
      fpsFrameCount = 0;
      fpsWindowStart = now;
      if (qualityMode === "auto" && now > bootGraceUntil && !visualProbeOverride) {
        if (measuredFps < 26) {
          lowFpsStreak += 1;
          highFpsStreak = 0;
          if (lowFpsStreak >= 4 && !adaptiveEco) {
            adaptiveEco = true;
            applyPerformanceTier(latestSnapshot?.optics?.perfTier || "high", currentArtStyle);
          }
        } else if (measuredFps >= 50) {
          lowFpsStreak = 0;
          if (adaptiveEco) {
            highFpsStreak += 1;
            if (highFpsStreak >= 3) {
              adaptiveEco = false;
              highFpsStreak = 0;
              applyPerformanceTier(latestSnapshot?.optics?.perfTier || "high", currentArtStyle);
            }
          }
        } else {
          lowFpsStreak = 0;
        }
      }
    }
  }
  rafId = requestAnimationFrame(animate);

  window.__logosVisualProbe = createVisualProbeApi({
    canvas, renderer, chunkStreamer, glbPromiseCache, livelyDetails, atmosphereBlender,
    applyAtmosphereAndStyle, resize, renderFrameNow, playerFlowHalo, walkTargetRing,
    spiritOrbs, edictVisuals, townNpcActors, waitForPbrTexturesReady, flushStaticHeroBatch, releaseWorldGate,
    getTownPlayerActor: () => townPlayerActor,
    getCoreReady: () => coreHeroReady,
    getFirstFrameRendered: () => firstFrameRendered,
    isBootFrameSettled: () => !isSoftwareGl || softwareBootSettledRendered,
    getLoadedGlbCount: () => loadedGlbCount,
    getMeasuredDrawCalls: () => measuredDrawCalls,
    getMeasuredFps: () => measuredFps,
    getPostStats: () => postProcessor.getStats?.(),
    setPauseAutoLoop: (v) => { pauseAutoLoop = v; },
    setQualityHigh: () => { qualityMode = "high"; adaptiveEco = false; },
    setVisualProbeOverride: (v) => { visualProbeOverride = v; },
  });

  return {
    resize,
    cycleQualityMode() {
      qualityMode = qualityMode === "auto" ? "high" : qualityMode === "high" ? "eco" : "auto";
      adaptiveEco = false;
      applyPerformanceTier(latestSnapshot?.optics?.perfTier || "high", currentArtStyle);
      return qualityMode;
    },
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
        triggerStylizedPulse(cmd.x || 0, cmd.z || 0, 0x38bdf8);
      } else if (cmd.type === "pulse_vfx") {
        const px = cmd.x || townPlayerTargetPos.x || 0;
        const pz = cmd.z || townPlayerTargetPos.z || 0;
        if (cmd.cue === "spirit_bloom") {
          spiritOrbs.triggerBloom(px, pz);
          triggerStylizedPulse(px, pz, 0xfde047);
          audioEngine?.playSpiritChime?.();
        } else if (cmd.cue === "mystery_awaken") {
          mysteryAltars.triggerAwaken(px, pz);
          triggerStylizedPulse(px, pz, 0xa78bfa);
          audioEngine?.playMysteryChord?.();
        } else {
          triggerStylizedPulse(px, pz, 0x34d399);
          audioEngine?.playSpiritChime?.();
        }
      }
      return { ok: true };
    },
    dispose() {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("webglcontextlost", onContextLost); canvas.removeEventListener("webglcontextrestored", onContextRestored);
      postProcessor.dispose?.(); skyPmrem?.target?.dispose?.(); renderer.dispose?.();
    },
    syncFromGuest(snapshot) {
      latestSnapshot = snapshot;
      if (!visualProbeOverride) {
        if (snapshot?.optics) {
          applyAtmosphereAndStyle(snapshot.optics);
          const eff = resolveEffectiveTier(snapshot.optics.perfTier);
          const ap = snapshot.optics.aperture || "f4.0";
          const safeOptics =
            eff !== "high"
              ? { ...snapshot.optics, perfTier: "eco", aperture: "f11", gpuTiltShiftActive: false }
              : { ...snapshot.optics, gpuTiltShiftActive: ap !== "f11" };
          updateOpticsDomOverlay(opticsEls, safeOptics, snapshot.layout);
        }
        if (snapshot?.town) syncTownActors(snapshot.town);
        if (snapshot?.combat && snapshot.stageMode === "combat") combatStage.sync(snapshot.combat);
      }

      const canWalk = latestSnapshot?.stageMode === "town" && !latestSnapshot?.stickHidden;
      const moveX = canWalk ? (keysDown.has("d") || keysDown.has("arrowright") ? 1 : 0) - (keysDown.has("a") || keysDown.has("arrowleft") ? 1 : 0) : 0;
      const moveZ = canWalk ? (keysDown.has("s") || keysDown.has("arrowdown") ? 1 : 0) - (keysDown.has("w") || keysDown.has("arrowup") ? 1 : 0) : 0;
      const styleTag = currentArtStyle === "watercolor" ? "青空流式3D" : currentArtStyle === "twilight_anime" ? "暮色流式3D" : "微缩流式3D";

      const out = {
        moveX, moveZ, sprint: keysDown.has("shift"), jump: Boolean(pendingInput.jump),
        cameraYawDelta: pendingInput.cameraYawDelta, cameraPitchDelta: pendingInput.cameraPitchDelta,
        cameraZoomDelta: pendingInput.cameraZoomDelta, tappedDistrictId: pendingInput.tappedDistrictId,
        tappedNpcId: pendingInput.tappedNpcId, tappedSpiritId: pendingInput.tappedSpiritId,
        tappedMysteryId: pendingInput.tappedMysteryId, tappedFishingId: pendingInput.tappedFishingId,
        tappedCookingId: pendingInput.tappedCookingId, tappedWalkX: pendingInput.tappedWalkX,
        tappedWalkZ: pendingInput.tappedWalkZ, combatAction: pendingInput.combatAction,
        backend: styleTag, loadedGlbCount, loadedChunks: chunkStreamer.countMountedChunks(),
        fps: measuredFps, drawCalls: measuredDrawCalls,
      };
      Object.assign(pendingInput, {
        jump: false, cameraYawDelta: 0, cameraPitchDelta: 0, cameraZoomDelta: 0,
        tappedDistrictId: null, tappedNpcId: null, tappedSpiritId: null, tappedMysteryId: null,
        tappedFishingId: null, tappedCookingId: null, tappedWalkX: null, tappedWalkZ: null, combatAction: null,
      });
      return out;
    },
  };
}
