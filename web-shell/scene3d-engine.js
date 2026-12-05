/**
 * 言灵大陆 · Three.js WebGL2 光影后处理、36 区块流式山谷、1:1 主视觉景观与视觉探针主引擎 (`web-shell/scene3d-engine.js`)
 */
import { FACTION_HEX, RiggedActorInstance, TOWN_ANIM_PACKS, TOWN_CHAR_FILES, TOWN_WEAPON_FILES } from "./scene3d-actors.js";
import { ChunkedWorldStreamer } from "./scene3d-chunks.js";
import { createCombatStageController } from "./scene3d-combat-stage.js";
import { createLogosEdictVisuals } from "./scene3d-edicts.js";
import { createLivelyTownDetails } from "./scene3d-lively.js";
import {
  bakeSkyPmremEnvironment, createArchitecturalTextures, createArenaRuneTexture,
  createCobblestoneTextures, createContactShadowTexture, createSoftGlowTexture,
  createWalnutWoodTexture, getOrCreateNpcBillboardMaterial, updateOpticsDomOverlay,
} from "./scene3d-materials.js";
import { createParkourAndSecretChests } from "./scene3d-parkour.js";
import { createLogosPostProcessor } from "./scene3d-post.js";
import { createScenicMasterpieces } from "./scene3d-scenic.js";
import { StylizedMaterialPool, WindSpiritOrbsManager, createSkyAndClouds } from "./scene3d-stylized.js";
import { createTownscapeInfrastructure } from "./scene3d-townscape.js";
import {
  DiurnalAtmosphereBlender, SharedFireflyKit, SharedWarmWindowKit,
  createAmbientPollenMotes, createGpuPetalBreeze, createGpuRainCurtain,
  createGpuSnowfall, createSoaringBirds, createSunbeamShafts,
} from "./scene3d-weather.js";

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
  const maxNativeDpr = isMobile ? Math.min(1.75, rawDeviceDpr) : Math.min(2.0, rawDeviceDpr);

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    preserveDrawingBuffer: Boolean(window.__logosEnableVisualCapture),
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(maxNativeDpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.AgXToneMapping || THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = !isMobile;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const maxAniso = Math.min(16, renderer.capabilities?.getMaxAnisotropy?.() || 8);
  const postProcessor = createLogosPostProcessor({ THREE, renderer, isMobile });

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x72c2eb);
  scene.fog = new THREE.FogExp2(0xdcecf5, 0.0016);
  const skyPmrem = bakeSkyPmremEnvironment(THREE, renderer);
  if (skyPmrem?.texture) {
    scene.environment = skyPmrem.texture;
    if ("environmentIntensity" in scene) scene.environmentIntensity = 0.44;
  }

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

  const glCtx = renderer.getContext?.();
  const dbgExt = glCtx?.getExtension?.("WEBGL_debug_renderer_info");
  const isSoftwareGl = /SwiftShader|llvmpipe|Software/i.test(
    String((dbgExt && glCtx?.getParameter?.(dbgExt.UNMASKED_RENDERER_WEBGL)) || ""),
  );
  const sunLight = new THREE.DirectionalLight(0xfff4d6, 2.75);
  sunLight.position.set(-14, 24, 15);
  sunLight.castShadow = !isMobile;
  const shadowRes = isSoftwareGl ? 1024 : 2048;
  sunLight.shadow.mapSize.set(shadowRes, shadowRes);
  sunLight.shadow.camera.near = 2;
  sunLight.shadow.camera.far = 90;
  sunLight.shadow.camera.left = -25;
  sunLight.shadow.camera.right = 25;
  sunLight.shadow.camera.top = 25;
  sunLight.shadow.camera.bottom = -25;
  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.038;
  scene.add(sunLight);

  const townGroup = new THREE.Group();
  const combatGroup = new THREE.Group();
  combatGroup.visible = false;
  scene.add(townGroup, combatGroup);

  const woodMaterial = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ map: walnutTex }), { userData: { matClass: "wood" } }),
  );
  const bankMaterial = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ map: cobbleTex.meadowMap }), {
      normalMap: cobbleTex.meadowNormalMap,
      userData: { matClass: "foliage", roughness: 0.92 },
    }),
  );
  const pavingMaterial = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ color: 0xffffff }), {
      userData: {
        matClass: "stone",
        worldMap: cobbleTex.pavingMap,
        worldNormalMap: cobbleTex.pavingNormalMap,
        worldUvScale: 0.34,
        polygonOffsetFactor: -1,
      },
    }),
    { polygonOffsetFactor: -1 },
  );
  const stoneMaterial = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ color: 0xeae2d2, map: archTex.ashlarStoneMap }), {
      normalMap: archTex.ashlarStoneNormal,
      userData: { matClass: "stone" },
    }),
  );

  const clickableTargets = [];
  const walkableMeshes = [];
  const npcProxyHitGeo = new THREE.CylinderGeometry(0.54, 0.54, 2.15, 8);
  const npcProxyHitMat = new THREE.MeshBasicMaterial();

  const bridgeWarmLight = new THREE.PointLight(0xffb454, 3.6, 22, 1.5);
  bridgeWarmLight.position.set(0, 3.4, 0);
  townGroup.add(bridgeWarmLight);

  const lanternSpriteMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffe8a3,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
  });

  const playerFlowHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.45, 0.68, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
    }),
  );
  playerFlowHalo.rotation.x = -Math.PI / 2;
  playerFlowHalo.position.set(0, 0.06, 9.5);
  townGroup.add(playerFlowHalo);

  const walkTargetRing = new THREE.Mesh(
    new THREE.RingGeometry(0.32, 0.56, 32),
    new THREE.MeshBasicMaterial({
      color: 0x34d399,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    }),
  );
  walkTargetRing.rotation.x = -Math.PI / 2;
  townGroup.add(walkTargetRing);
  let walkTargetTimer = 0;

  const guideDotGeo = new THREE.RingGeometry(0.16, 0.34, 16);
  const guideTrailDots = Array.from({ length: 11 }, () => {
    const dot = new THREE.Mesh(
      guideDotGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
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

  // 零 GC 池化言灵符文冲击波 VFX（环 + 24 粒螺旋上升星尘）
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
  townGroup.add(pulseRingMesh, pulseSparkPoints);

  let stylizedPulseTimer = 0;
  function triggerStylizedPulse(px, pz, colorHex = 0xfde047) {
    stylizedPulseTimer = 0.85;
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
  }

  const townscape = createTownscapeInfrastructure({
    THREE, parentGroup: townGroup, matPool, pavingMaterial, woodMaterial, stoneMaterial, archTex, glowTex, walkableMeshes, loadGlbCached, isMobile,
  });
  const scenicMasterpieces = createScenicMasterpieces({
    THREE, parentGroup: townGroup, clickableTargets, walkableMeshes, matPool, pavingMaterial, woodMaterial, stoneMaterial, archTex, glowTex, isMobile,
  });
  const livelyDetails = createLivelyTownDetails({
    THREE, parentGroup: townGroup, clickableTargets, matPool, woodMaterial, stoneMaterial, archTex, glowTex, loadGlbCached, isMobile,
  });
  const chunkStreamer = new ChunkedWorldStreamer({
    THREE, parentGroup: townGroup, matPool, bankMaterial, pavingMaterial, woodMaterial, stoneMaterial,
    glowTex, contactShadowTex, clickableTargets, walkableMeshes, loadGlbCached, windowKit, fireflyKit, isMobile,
  });
  chunkStreamer.syncActiveWindow(null, 0, 9.5, 22.0);

  const combatStage = createCombatStageController({
    THREE, SkeletonUtils, combatGroup, matPool, woodMaterial, stoneMaterial, runeTex, glowTex, contactShadowTex,
    loadGlbCached, charProtos, weaponProtos, worldProtos, clipsByName, audioEngine, isMobile,
  });

  const spiritOrbs = new WindSpiritOrbsManager(THREE, townGroup, clickableTargets, glowTex);
  const edictVisuals = createLogosEdictVisuals({ THREE, parentGroup: townGroup, clickableTargets, glowTex, walkableMeshes });
  const mysteryAltars = createParkourAndSecretChests({
    THREE, parentGroup: townGroup, clickableTargets, walkableMeshes, matPool, woodMaterial, stoneMaterial, glowTex, loadGlbCached, isMobile,
  });
  const atmosphereRefs = {
    skyAndClouds, sceneFog: scene.fog, sunLight, hemiLight, matPool, chunkStreamer, bridgeWarmLight, lanternSpriteMat,
  };

  let townPlayerActor = null;
  const townPlayerTargetPos = new THREE.Vector3(0, 0, 9.5);
  let townPlayerTargetYaw = Math.PI;
  let townPlayerClipName = "Idle_A";
  const townNpcActors = new Map();
  const heroMoveState = { moving: false, sprint: false, x: 0, y: 0, z: 9.5, yaw: Math.PI };
  let visualProbeOverride = null;
  let pauseAutoLoop = false;

  function prewarmSceneShaders() {
    if (shadersPrewarmed) return;
    shadersPrewarmed = true;
    try {
      const prevCombatVis = combatGroup.visible;
      combatGroup.visible = true;
      if (typeof renderer.compileAsync === "function") {
        void renderer.compileAsync(scene, camera).finally(() => {
          combatGroup.visible = latestSnapshot?.stageMode === "combat" ? true : prevCombatVis;
        });
      } else {
        renderer.compile?.(scene, camera);
        combatGroup.visible = prevCombatVis;
      }
    } catch {
      combatGroup.visible = latestSnapshot?.stageMode === "combat";
    }
  }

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
        THREE, SkeletonUtils, charProtos.get("knight"), clipsByName, 0.82, matPool, true,
      );
      townPlayerActor.attachHandItem("right", weaponProtos.get("sword"), 0.92);
      townPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      townPlayerActor.play("Idle_A", 0.05);
      townGroup.add(townPlayerActor.group);
    }
    coreHeroReady = true;
    setTimeout(prewarmSceneShaders, 140);
    setTimeout(ensureNpcCharProtosLoaded, 260);
  })();

  function ensureNpcCharProtosLoaded() {
    if (npcPackStarted || !coreHeroReady) return;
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

  const smoothCamPos = new THREE.Vector3(0, 7, 17);
  const smoothCamLook = new THREE.Vector3(0, 1.1, 8);
  const tmpCamGoal = new THREE.Vector3();
  const tmpLookGoal = new THREE.Vector3();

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
  let firstFrameRendered = false;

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
    const useShadows = eff === "high" && (!isMobile || qualityMode === "high");
    const targetDpr =
      eff === "eco"
        ? Math.min(1.4, rawDeviceDpr)
        : qualityMode === "high"
          ? Math.min(2.25, rawDeviceDpr)
          : maxNativeDpr;
    renderer.setPixelRatio(targetDpr);
    postProcessor.resize(lastCssWidth, lastCssHeight, targetDpr);
    renderer.shadowMap.enabled = useShadows;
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

    spiritOrbs.sync(town.spirits);
    edictVisuals.sync(town);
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
              opacity: 0.65,
            }),
          );
          halo.rotation.x = -Math.PI / 2;
          halo.position.y = 0.04;
          actor.group.add(halo);
          actor.halo = halo;
          const tagSprite = new THREE.Sprite(
            getOrCreateNpcBillboardMaterial(THREE, npc.label, npc.lang, npc.barkPreview),
          );
          tagSprite.position.set(0, 2.35, 0);
          tagSprite.scale.set(2.35, 0.66, 1);
          tagSprite.userData = { npcId: npc.id };
          clickableTargets.push(tagSprite);
          actor.group.add(tagSprite);
          actor.tagSprite = tagSprite;

          const npcProxy = new THREE.Mesh(npcProxyHitGeo, npcProxyHitMat);
          npcProxy.position.y = 1.05;
          npcProxy.layers.set(1);
          npcProxy.userData = { npcId: npc.id };
          clickableTargets.push(npcProxy);
          actor.group.add(npcProxy);

          townGroup.add(actor.group);
          townNpcActors.set(npc.id, actor);
        }
      }
      if (actor) {
        actor.group.visible = true;
        actor.group.position.set(npc.x, npc.y || 0, npc.z);
        actor.group.rotation.y = npc.yaw;
        actor.play(npc.clip || "Idle_A", 0.18);
        if (actor.tagSprite) {
          actor.tagSprite.material = getOrCreateNpcBillboardMaterial(THREE, npc.label, npc.lang, npc.barkPreview);
        }
      }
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
        stageMode: latestSnapshot?.stageMode || "town",
        districtId: latestSnapshot?.town?.activeDistrictId || "",
        dominantFaction: optics?.dominantFaction || "alde",
        combatPhase: latestSnapshot?.combat?.phase || "idle",
        comboCount: latestSnapshot?.combat?.comboCount || 0,
        weather,
        fireflyGlow: atmosphereBlender.fireflyGlow,
        snowAmount: atmosphereBlender.snowAmount,
        rainIntensity: atmosphereBlender.rainIntensity,
        isWalking: !isCombat && isMoving,
        sprint: isSprint,
        playerX: townPlayerTargetPos.x,
        playerZ: townPlayerTargetPos.z,
        forgeStruck: Boolean(livelySnap?.forgeStruck),
        caravanX: livelySnap?.caravanX ?? 0,
        caravanZ: livelySnap?.caravanZ ?? 45,
        caravanMoving: Boolean(livelySnap?.caravanMoving),
      });
    }

    townGroup.visible = !isCombat;
    combatGroup.visible = isCombat;

    if (isCombat) {
      rainCurtain.mesh.visible = false;
      snowfall.mesh.visible = false;
      soaringBirds.mesh.visible = false;
      petalBreeze.mesh.visible = false;
      sunbeamShafts.mesh.visible = false;
      matPool.uniforms.uPlayerPos.value.set(0, 0, 0);
      matPool.uniforms.uMistRadius.value = 42.0;
      combatStage.step(rawDt, now, nowSec, tmpCamGoal, tmpLookGoal);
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

      if (stylizedPulseTimer > 0 && !visualProbeOverride) {
        stylizedPulseTimer = Math.max(0, stylizedPulseTimer - rawDt);
        const prog = 1 - stylizedPulseTimer / 0.85;
        pulseRingMesh.scale.setScalar(0.6 + prog * 4.8);
        pulseRingMat.opacity = (1 - prog) * 0.88;
        pulseSparkMat.opacity = (1 - prog) * 0.95;
        for (let i = 0; i < pulseSparkCount; i += 1) {
          const o = i * 3;
          pulseSparkVel[o + 1] -= 3.2 * rawDt;
          pulseSparkPos[o] += pulseSparkVel[o] * rawDt;
          pulseSparkPos[o + 1] = Math.max(0.08, pulseSparkPos[o + 1] + pulseSparkVel[o + 1] * rawDt);
          pulseSparkPos[o + 2] += pulseSparkVel[o + 2] * rawDt;
        }
        pulseSparkAttr.needsUpdate = true;
        if (stylizedPulseTimer <= 0) {
          pulseRingMesh.visible = false;
          pulseSparkPoints.visible = false;
        }
      } else if (visualProbeOverride) {
        pulseRingMesh.visible = false;
        pulseSparkPoints.visible = false;
      }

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
        for (const dot of guideTrailDots) dot.visible = false;
      } else {
        if (townPlayerActor) {
          townPlayerActor.group.position.lerp(townPlayerTargetPos, 0.34);
          townPlayerActor.group.rotation.y = townPlayerTargetYaw;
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
        const gx = t?.guideTargetX;
        const gz = t?.guideTargetZ;
        const showTrail =
          latestSnapshot?.stageMode === "town" &&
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

        if (latestSnapshot?.stageMode === "diorama") {
          const orbit = now * 0.00014 + 0.38;
          tmpCamGoal.set(Math.sin(orbit) * 32.5, 13.5, Math.cos(orbit) * 32.5 + 8.0);
          tmpLookGoal.set(0, 2.2, 6.0);
          smoothCamPos.lerp(tmpCamGoal, 0.06);
          smoothCamLook.lerp(tmpLookGoal, 0.08);
        } else if (t) {
          const dist = t.cameraDistance || 7.5;
          const pitch = t.cameraPitch || 0.34;
          const yaw = t.cameraYaw || 0;
          const horiz = Math.cos(pitch) * dist;
          const camY = Math.max(1.35, t.playerY + 1.45 + Math.sin(pitch) * dist);
          tmpCamGoal.set(t.playerX + Math.sin(yaw) * horiz, camY, t.playerZ + Math.cos(yaw) * horiz);
          const lookAhead = optics?.cameraPreset === "close_duel" ? 1.95 : 1.45;
          tmpLookGoal.set(
            t.playerX - Math.sin(yaw) * lookAhead,
            t.playerY + (optics?.cameraPreset === "close_duel" ? 1.38 : 1.48),
            t.playerZ - Math.cos(yaw) * lookAhead,
          );
          smoothCamPos.lerp(tmpCamGoal, 0.16);
          smoothCamLook.lerp(tmpLookGoal, 0.22);
        }
        camera.position.copy(smoothCamPos);
        camera.lookAt(smoothCamLook);
      }
    }

    const nightOrRainBoost =
      atmosphereBlender.windowGlow * 0.14 + atmosphereBlender.rainIntensity * 0.06 + (isCombat ? 0.05 : 0);
    postProcessor.render(scene, camera, {
      enabled: !isEco,
      bloomStrength: Math.min(0.42, 0.20 + nightOrRainBoost),
      threshold: atmosphereBlender.windowGlow > 0.3 ? 0.88 : 0.94,
      exposure: 1.04,
      vignette: isCombat ? 0.14 : 0.08,
    });
    measuredDrawCalls = renderer.info.render.calls;
    if (!firstFrameRendered) {
      firstFrameRendered = true;
      if (window.__logosBootTelemetry && !window.__logosBootTelemetry.first3dFrameMs) {
        window.__logosBootTelemetry.first3dFrameMs = Math.round(performance.now() - window.__logosBootTelemetry.t0);
      }
    }
  }

  let rafId = 0;
  let contextLost = false;
  const onContextLost = (ev) => {
    ev.preventDefault();
    contextLost = true;
  };
  const onContextRestored = () => {
    contextLost = false;
    applyPerformanceTier(latestSnapshot?.optics?.perfTier || "high", currentArtStyle);
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);

  let prevNow = performance.now();
  function animate(now) {
    rafId = requestAnimationFrame(animate);
    if (pauseAutoLoop || contextLost) return;
    const rawDt = Math.min(0.05, Math.max(0.001, (now - prevNow) * 0.001));
    prevNow = now;
    renderFrameNow(now, rawDt);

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

  const toggleCleanScene = (clean) => {
    playerFlowHalo.visible = !clean;
    walkTargetRing.visible = !clean;
    if (townPlayerActor) townPlayerActor.group.visible = !clean;
    spiritOrbs.setDiagnosticCleanMode(clean);
    edictVisuals.setDiagnosticCleanMode(clean);
    for (const npc of townNpcActors.values()) {
      if (npc.tagSprite) npc.tagSprite.visible = !clean;
      if (npc.halo) npc.halo.visible = !clean;
      npc.group.visible = !clean;
    }
    for (const sel of ["#pocket", "#satchel-root", "#boot-overlay", "#virtual-stick-root"]) {
      const el = document.querySelector(sel);
      if (el) el.style.visibility = clean ? "hidden" : "";
    }
  };

  window.__logosVisualProbe = {
    isReady: () => Boolean(coreHeroReady && firstFrameRendered),
    captureHudComposite() {
      renderFrameNow(performance.now(), 0.016);
      renderer.getContext?.()?.finish?.();
      const comp = document.createElement("canvas");
      comp.width = canvas.width || 1376;
      comp.height = canvas.height || 768;
      const ctx = comp.getContext("2d");
      ctx.drawImage(canvas, 0, 0, comp.width, comp.height);
      const hud = document.getElementById("pocket");
      if (hud && hud.width > 0) ctx.drawImage(hud, 0, 0, comp.width, comp.height);
      return comp.toDataURL("image/png");
    },
    async captureMasterView(cfg = {}) {
      pauseAutoLoop = true;
      qualityMode = "high";
      adaptiveEco = false;
      const eye = cfg.eye || [-6.8, 5.8, 12.6];
      const lookAt = cfg.lookAt || [0.6, 1.15, 1.2];
      await chunkStreamer.flushForPose(lookAt[0], lookAt[2], 46);
      await Promise.all(Array.from(glbPromiseCache.values()));
      visualProbeOverride = {
        eye,
        lookAt,
        fov: cfg.fov || 42,
        artStyle: cfg.artStyle || "watercolor",
        hour: cfg.hour ?? 15.5,
        weather: cfg.weather || "clear",
        uTime: cfg.uTime ?? 12.0,
      };
      livelyDetails.setCaravanOverride(cfg.caravanOverride || null);
      toggleCleanScene(cfg.cleanFrame !== false);
      applyAtmosphereAndStyle(visualProbeOverride);
      atmosphereBlender.initialized = false;
      resize();
      renderFrameNow(visualProbeOverride.uTime * 1000, 0.016);
      renderer.getContext?.()?.finish?.();
      const dataUrl = canvas.toDataURL("image/png");
      return {
        ok: true,
        dataUrl,
        loadedGlbCount,
        loadedChunks: chunkStreamer.countMountedChunks(),
        drawCalls: measuredDrawCalls,
        triangles: renderer.info.render.triangles,
        bootTelemetry: window.__logosBootTelemetry || null,
      };
    },
    clearView() {
      pauseAutoLoop = false;
      visualProbeOverride = null;
      livelyDetails.setCaravanOverride(null);
      toggleCleanScene(false);
    },
    getMetrics: () => ({
      loadedGlbCount,
      loadedChunks: chunkStreamer.countMountedChunks(),
      drawCalls: measuredDrawCalls,
      fps: measuredFps,
      memory: {
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
      },
      bootTelemetry: window.__logosBootTelemetry || null,
    }),
  };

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
      canvas.removeEventListener("webglcontextlost", onContextLost);
      canvas.removeEventListener("webglcontextrestored", onContextRestored);
      postProcessor.dispose?.();
      skyPmrem?.target?.dispose?.();
      renderer.dispose?.();
    },
    syncFromGuest(snapshot) {
      latestSnapshot = snapshot;
      if (!visualProbeOverride) {
        if (snapshot?.optics) {
          applyAtmosphereAndStyle(snapshot.optics);
          const eff = resolveEffectiveTier(snapshot.optics.perfTier);
          const safeOptics =
            eff !== "high" ? { ...snapshot.optics, perfTier: "eco", aperture: "f11" } : snapshot.optics;
          updateOpticsDomOverlay(opticsEls, safeOptics, snapshot.layout);
        }
        if (snapshot?.town) syncTownActors(snapshot.town);
        if (snapshot?.combat && snapshot.stageMode === "combat") combatStage.sync(snapshot.combat);
      }

      let moveX = 0;
      let moveZ = 0;
      if (keysDown.has("a") || keysDown.has("arrowleft")) moveX -= 1;
      if (keysDown.has("d") || keysDown.has("arrowright")) moveX += 1;
      if (keysDown.has("w") || keysDown.has("arrowup")) moveZ -= 1;
      if (keysDown.has("s") || keysDown.has("arrowdown")) moveZ += 1;

      const styleTag =
        currentArtStyle === "watercolor"
          ? "青空流式3D"
          : currentArtStyle === "twilight_anime"
            ? "暮色流式3D"
            : "微缩流式3D";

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
