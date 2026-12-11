/**
 * 言灵大陆 · 天空要塞 3D 剑印演武场独立舞台模块 (`web-shell/scene3d-combat-stage.js`)
 *
 * V2.7 模块化抽离与视觉升级：
 * 1. 将 3D 演武场从 `scene3d-engine.js` 独立拆出，大幅降低主引擎体积并丰富决斗舞台层次；
 * 2. 新增远景层峦环绕 (`mountain_trees.glb`)、八柱石砌雉堞围栏、迎风飘扬四域战旗 (`flag_gold/crimson/azure`)；
 * 3. 新增角色脚底软接触阴影 (`contactShadowTex`)、随四象圣印实时变色的脚底符文法阵与零 GC 升腾金烬粒子。
 */

import {
  ArenaSparkBurst,
  COMBAT_ANIM_PACKS,
  COMBAT_CHAR_FILES,
  COMBAT_WEAPON_FILES,
  COMBAT_WORLD_FILES,
  RiggedActorInstance,
  WeaponSlashRibbon,
  addInstancedProto,
  lerpAngle,
  triggerCombatCueVfx,
} from "./scene3d-actors.js?v=v1.0.125-ff298d2";
import { createSpiritFamiliarRig } from "./scene3d-edicts.js?v=v1.0.125-ff298d2";

const STANCE_RING_HEX = {
  holy_en: 0xfde047,
  flame_yue: 0xf97316,
  wind_ja: 0x34d399,
  frost_zh: 0x38bdf8,
};

const COMBAT_EXTRA_WORLD_FILES = {
  flag_gold: "world/flag_gold.glb",
  flag_crimson: "world/flag_crimson.glb",
  flag_azure: "world/flag_azure.glb",
  mountain_trees: "world/mountain_trees.glb",
};

export function createCombatStageController({
  THREE,
  SkeletonUtils,
  combatGroup,
  matPool,
  woodMaterial,
  stoneMaterial,
  runeTex,
  glowTex,
  contactShadowTex,
  loadGlbCached,
  charProtos,
  weaponProtos,
  worldProtos,
  clipsByName,
  audioEngine,
  isMobile = false,
}) {
  let combatPackLoading = false;
  let combatPackReady = false;
  let combatPropsPopulated = false;

  let combatPlayerActor = null;
  let combatEnemyActor = null;
  let combatEnemyModelId = "";
  let combatWeaponId = "";
  let latestCombat = null;
  let lastHandledCueSeq = 0;
  let parryDomeTimer = 0;
  let shockwaveTimer = 0;
  let outlineEnabled = true;

  let combatTelegraphRing = null;
  let combatParryDome = null;
  let combatShockwaveRing = null;
  let combatTorchLight = null;
  let playerStanceRing = null;
  let playerShadowDisc = null;
  let enemyShadowDisc = null;
  let emberPoints = null;
  let emberSeeds = null;
  let arenaIceSheet = null;
  let arenaFieldOuterRing = null;
  let arenaFieldInnerRing = null;

  const slashRibbon = new WeaponSlashRibbon(THREE, 18);
  const sparkBurst = new ArenaSparkBurst(THREE, glowTex, 36);
  const combatSpiritRig = createSpiritFamiliarRig(THREE, glowTex);
  combatGroup.add(slashRibbon.mesh, sparkBurst.points, combatSpiritRig.group);

  const tmpBase = new THREE.Vector3();
  const tmpTip = new THREE.Vector3();

  function buildDioramaBase() {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(7.75, 8.35, 1.32, 48), woodMaterial);
    plinth.position.y = -0.68;
    plinth.receiveShadow = !isMobile;
    combatGroup.add(plinth);

    const stoneRim = new THREE.Mesh(new THREE.TorusGeometry(7.62, 0.22, 8, 48), stoneMaterial);
    stoneRim.rotation.x = Math.PI / 2;
    stoneRim.position.y = 0.04;
    combatGroup.add(stoneRim);

    const arenaFloor = new THREE.Mesh(
      new THREE.CircleGeometry(7.52, 48),
      matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ map: runeTex })),
    );
    arenaFloor.rotation.x = -Math.PI / 2;
    arenaFloor.position.y = 0.006;
    arenaFloor.receiveShadow = !isMobile;
    combatGroup.add(arenaFloor);

    // 演武台周圈石砌矮垛（14 段 InstancedMesh 合批）
    const merlonCount = 14;
    const merlonInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.92, 0.44, 0.34),
      stoneMaterial,
      merlonCount,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < merlonCount; i += 1) {
      const a = -Math.PI * 0.92 + (i / (merlonCount - 1)) * Math.PI * 0.84;
      dummy.position.set(Math.sin(a) * 7.32, 0.22, -Math.cos(a) * 6.85 - 0.35);
      dummy.rotation.set(0, -a, 0);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(i, dummy.matrix);
    }
    merlonInst.instanceMatrix.needsUpdate = true;
    combatGroup.add(merlonInst);

    if (contactShadowTex) {
      const shadowGeo = new THREE.PlaneGeometry(2.15, 2.15);
      shadowGeo.rotateX(-Math.PI / 2);
      const shadowMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
      });
      playerShadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
      playerShadowDisc.position.set(-1.75, 0.012, 0);
      enemyShadowDisc = new THREE.Mesh(shadowGeo, shadowMat);
      enemyShadowDisc.position.set(1.75, 0.012, 0);
      combatGroup.add(playerShadowDisc, enemyShadowDisc);
    }

    playerStanceRing = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.66,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    playerStanceRing.rotation.x = -Math.PI / 2;
    playerStanceRing.position.set(-1.75, 0.024, 0);
    combatGroup.add(playerStanceRing);

    combatTelegraphRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.24, 40),
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    combatTelegraphRing.rotation.x = -Math.PI / 2;
    combatTelegraphRing.position.set(1.75, 0.03, 0);
    combatGroup.add(combatTelegraphRing);

    combatParryDome = new THREE.Mesh(
      new THREE.SphereGeometry(1.22, 20, 14),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        wireframe: false,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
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
        depthWrite: false,
      }),
    );
    combatShockwaveRing.rotation.x = -Math.PI / 2;
    combatShockwaveRing.position.set(0, 0.05, 0);
    combatGroup.add(combatShockwaveRing);

    // V7.2 演武场四大言灵地形领域 3D 舞台图层（六棱镜面冰场 + 双层元素法则光环）
    arenaIceSheet = new THREE.Mesh(
      new THREE.CircleGeometry(7.28, 6),
      new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        transparent: true,
        opacity: 0.46,
      }),
    );
    arenaIceSheet.rotation.x = -Math.PI / 2;
    arenaIceSheet.position.y = 0.018;
    arenaIceSheet.visible = false;

    arenaFieldOuterRing = new THREE.Mesh(
      new THREE.RingGeometry(4.85, 5.45, 40),
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    arenaFieldOuterRing.rotation.x = -Math.PI / 2;
    arenaFieldOuterRing.position.y = 0.026;
    arenaFieldOuterRing.visible = false;

    arenaFieldInnerRing = new THREE.Mesh(
      new THREE.RingGeometry(2.35, 2.72, 32),
      new THREE.MeshBasicMaterial({
        color: 0xfef08a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.52,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    arenaFieldInnerRing.rotation.x = -Math.PI / 2;
    arenaFieldInnerRing.position.y = 0.028;
    arenaFieldInnerRing.visible = false;
    combatGroup.add(arenaIceSheet, arenaFieldOuterRing, arenaFieldInnerRing);

    combatTorchLight = new THREE.PointLight(0xffa94d, 8, 16, 1.5);
    combatTorchLight.position.set(0, 3.8, -3.5);
    combatTorchLight.visible = !isMobile;
    combatGroup.add(combatTorchLight);

    // 演武场升腾金烬粒子（单次 Points 合批，零 GC）
    const emberCount = isMobile ? 18 : 28;
    emberSeeds = new Float32Array(emberCount * 3);
    const emberPos = new Float32Array(emberCount * 3);
    for (let i = 0; i < emberCount; i += 1) {
      const ang = (i / emberCount) * Math.PI * 2;
      const rad = 2.4 + (i % 5) * 0.95;
      emberSeeds[i * 3] = Math.cos(ang) * rad;
      emberSeeds[i * 3 + 1] = (i * 0.17) % 1;
      emberSeeds[i * 3 + 2] = Math.sin(ang) * rad - 0.6;
    }
    const emberGeo = new THREE.BufferGeometry();
    emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPos, 3));
    emberPoints = new THREE.Points(
      emberGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xfde68a,
        size: 0.28,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    emberPoints.frustumCulled = false;
    combatGroup.add(emberPoints);
  }

  function ensureCombatEnemy(modelId) {
    const resolvedId = charProtos.has(modelId) ? modelId : (charProtos.has("skeleton_warrior") ? "skeleton_warrior" : "knight");
    if (combatEnemyActor && combatEnemyModelId === resolvedId) return;
    const proto = charProtos.get(resolvedId);
    if (!proto) return;
    if (combatEnemyActor) combatGroup.remove(combatEnemyActor.group);
    combatEnemyModelId = resolvedId;
    const scale = resolvedId === "barbarian" ? 1.04 : resolvedId === "black_knight" ? 0.98 : 0.94;
    combatEnemyActor = new RiggedActorInstance(
      THREE,
      SkeletonUtils,
      proto,
      clipsByName,
      scale,
      matPool,
      outlineEnabled,
      `combat_enemy_${resolvedId}`,
    );
    combatEnemyActor.group.position.set(1.75, 0, 0);
    combatEnemyActor.group.rotation.y = -Math.PI / 2;
    const rightKey = resolvedId === "barbarian"
      ? "axe"
      : resolvedId === "black_knight"
        ? "greatsword"
        : resolvedId === "skeleton_mage"
          ? "staff"
          : resolvedId === "skeleton_rogue"
            ? "dagger"
            : "skeleton_blade";
    combatEnemyActor.attachHandItem(
      "right",
      weaponProtos.get(rightKey) || weaponProtos.get("skeleton_blade") || weaponProtos.get("sword"),
      0.95,
    );
    if (resolvedId === "black_knight" && weaponProtos.has("shield")) {
      combatEnemyActor.attachHandItem("left", weaponProtos.get("shield"), 0.95);
    }
    combatEnemyActor.play("Idle_A", 0.05);
    combatGroup.add(combatEnemyActor.group);
  }

  function populateGlbProps() {
    if (combatPropsPopulated) return;
    combatPropsPopulated = true;

    const pillarTransforms = [];
    const torchProto = worldProtos.get("torch_lit");
    for (let i = 0; i < 8; i += 1) {
      const a = -Math.PI * 0.88 + (i / 7) * Math.PI * 0.76;
      const px = Math.sin(a) * 6.35;
      const pz = -Math.cos(a) * 5.45 - 1.05;
      pillarTransforms.push([px, 0, pz, 1.08, -a]);
      if (torchProto && (i === 1 || i === 3 || i === 4 || i === 6)) {
        const t = torchProto.clone(true);
        t.scale.setScalar(1.22);
        t.position.set(px * 0.88, 1.62, pz * 0.88);
        matPool.applyToObjectTree(t, { castShadow: false, receiveShadow: false });
        combatGroup.add(t);
      }
    }
    addInstancedProto(THREE, combatGroup, worldProtos.get("pillar_decorated"), pillarTransforms, matPool, !isMobile);

    // 四域迎风猎猎战旗（GPU 顶点微风摆动）
    addInstancedProto(
      THREE,
      combatGroup,
      worldProtos.get("flag_gold"),
      [[-2.4, 0, -5.85, 4.9, 0.2], [2.4, 0, -5.85, 4.9, -0.2]],
      matPool,
      false,
      true,
    );
    addInstancedProto(
      THREE,
      combatGroup,
      worldProtos.get("flag_crimson"),
      [[-5.2, 0, -4.45, 4.6, 0.55], [5.2, 0, -4.45, 4.6, -0.55]],
      matPool,
      false,
      true,
    );
    addInstancedProto(
      THREE,
      combatGroup,
      worldProtos.get("flag_azure"),
      [[-6.6, 0, -1.85, 4.5, 0.95], [6.6, 0, -1.85, 4.5, -0.95]],
      matPool,
      false,
      true,
    );

    // 演武台远景高山云海环抱
    const mtnProto = worldProtos.get("mountain_trees");
    if (mtnProto) {
      const mtnTransforms = [];
      const peaks = isMobile ? 10 : 14;
      for (let i = 0; i < peaks; i += 1) {
        const ang = -Math.PI * 0.95 + (i / Math.max(1, peaks - 1)) * Math.PI * 1.9;
        const r = 28.5 + (i % 3) * 3.4;
        const sc = 6.8 + (i % 4) * 1.15;
        mtnTransforms.push([Math.sin(ang) * r, -3.2, -Math.cos(ang) * r - 4.0, sc, -ang]);
      }
      addInstancedProto(THREE, combatGroup, mtnProto, mtnTransforms, matPool, false);
    }

    const pKey = latestCombat?.playerModel && charProtos.has(latestCombat.playerModel)
      ? latestCombat.playerModel
      : (charProtos.has("protagonist_a") ? "protagonist_a" : "knight");
    const heroProto = charProtos.get(pKey);
    if (heroProto && !combatPlayerActor) {
      combatPlayerActor = new RiggedActorInstance(
        THREE,
        SkeletonUtils,
        heroProto,
        clipsByName,
        0.92,
        matPool,
        outlineEnabled,
        `combat_hero_${pKey}`,
      );
      combatPlayerActor.group.position.set(-1.75, 0, 0);
      combatPlayerActor.group.rotation.y = Math.PI / 2;
      combatPlayerActor.attachHandItem("right", weaponProtos.get("axe") || weaponProtos.get("sword"), 0.92);
      combatPlayerActor.attachHandItem("left", weaponProtos.get("shield"), 0.92);
      combatPlayerActor.play("Idle_A", 0.05);
      combatGroup.add(combatPlayerActor.group);
      combatWeaponId = "blunt_holy";
    }
    ensureCombatEnemy(latestCombat?.enemyModel || "skeleton_warrior");
  }

  function ensureAssetsLoaded() {
    if (combatPackReady || combatPackLoading) return;
    combatPackLoading = true;
    void (async () => {
      const animGltfs = await Promise.all(COMBAT_ANIM_PACKS.map((p) => loadGlbCached(p)));
      for (const g of animGltfs) {
        if (!g?.animations) continue;
        for (const clip of g.animations) {
          if (!clipsByName.has(clip.name)) clipsByName.set(clip.name, clip);
        }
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
        ...Object.entries({ ...COMBAT_WORLD_FILES, ...COMBAT_EXTRA_WORLD_FILES }).map(async ([k, p]) => {
          const g = await loadGlbCached(p);
          if (g?.scene) worldProtos.set(k, g.scene);
        }),
      ]);
      combatPackReady = true;
      populateGlbProps();
    })();
  }

  buildDioramaBase();

  return {
    setVisualTier({ useShadows, showOutline }) {
      outlineEnabled = Boolean(showOutline);
      if (combatTorchLight) combatTorchLight.visible = Boolean(useShadows);
      combatPlayerActor?.setOutlineVisible(outlineEnabled);
      combatEnemyActor?.setOutlineVisible(outlineEnabled);
    },

    sync(combat) {
      if (!combat) return;
      latestCombat = combat;
      ensureAssetsLoaded();
      if (combatPackReady) {
        if (!combatPropsPopulated) populateGlbProps();
        ensureCombatEnemy(combat.enemyModel || "skeleton_warrior");
      }

      if (combatPlayerActor && combat.weaponId && combat.weaponId !== combatWeaponId) {
        combatWeaponId = combat.weaponId;
        const wKey = combat.weaponId === "blunt_holy" ? "axe" : "sword";
        combatPlayerActor.attachHandItem("right", weaponProtos.get(wKey) || weaponProtos.get("sword"), 0.92);
      }

      const pFacingYaw = combat.playerX <= combat.enemyX ? Math.PI / 2 : -Math.PI / 2;
      const eFacingYaw = combat.playerX <= combat.enemyX ? -Math.PI / 2 : Math.PI / 2;
      if (combatPlayerActor) {
        combatPlayerActor.group.position.set(combat.playerX, combat.playerY, 0);
        combatPlayerActor.group.rotation.y = lerpAngle(combatPlayerActor.group.rotation.y, pFacingYaw, 0.35);
        combatPlayerActor.play(combat.playerClip || "Idle_A", 0.08);
      }
      if (combatEnemyActor) {
        combatEnemyActor.group.position.set(combat.enemyX, combat.enemySlipping ? -0.12 : 0, 0);
        combatEnemyActor.group.rotation.y = lerpAngle(combatEnemyActor.group.rotation.y, eFacingYaw, 0.35);
        combatEnemyActor.group.rotation.z = combat.enemySlipping ? 0.34 : 0;
        combatEnemyActor.play(combat.enemyClip || "Idle_A", 0.08);
      }
      if (playerShadowDisc) {
        playerShadowDisc.position.x = combat.playerX;
        const jumpFade = Math.max(0.28, 1 - (combat.playerY || 0) * 0.32);
        playerShadowDisc.scale.setScalar(jumpFade);
      }
      if (enemyShadowDisc) {
        enemyShadowDisc.position.x = combat.enemyX;
      }
      combatSpiritRig.syncPet(combat.activeSpiritPet || null, false);
      if (playerStanceRing) {
        playerStanceRing.position.x = combat.playerX;
        playerStanceRing.material.color.setHex(STANCE_RING_HEX[combat.stanceId] || 0xfde047);
      }

      const field = combat.arenaField || "none";
      if (arenaIceSheet) arenaIceSheet.visible = field === "frost_rink";
      if (arenaFieldOuterRing && arenaFieldInnerRing) {
        const active = field !== "none";
        arenaFieldOuterRing.visible = active;
        arenaFieldInnerRing.visible = active;
        if (field === "frost_rink") {
          arenaFieldOuterRing.material.color.setHex(0x38bdf8);
          arenaFieldInnerRing.material.color.setHex(0xe0f2fe);
        } else if (field === "feather_updraft") {
          arenaFieldOuterRing.material.color.setHex(0x34d399);
          arenaFieldInnerRing.material.color.setHex(0xa7f3d0);
        } else if (field === "blazing_crucible") {
          arenaFieldOuterRing.material.color.setHex(0xf97316);
          arenaFieldInnerRing.material.color.setHex(0xfef08a);
        } else if (field === "starlight_vortex") {
          arenaFieldOuterRing.material.color.setHex(0xfacc15);
          arenaFieldInnerRing.material.color.setHex(0xc084fc);
        }
      }
      if (emberPoints) {
        emberPoints.material.color.setHex(
          field === "frost_rink"
            ? 0xbae6fd
            : field === "feather_updraft"
              ? 0x6ee7b7
              : field === "blazing_crucible"
                ? 0xfb923c
                : field === "starlight_vortex"
                  ? 0xfef08a
                  : 0xfde68a,
        );
        emberPoints.material.size = field === "blazing_crucible" ? 0.42 : 0.28;
      }

      if (combatTelegraphRing) {
        if (combat.telegraphProgress > 0.01) {
          combatTelegraphRing.position.x = combat.enemyX;
          combatTelegraphRing.material.opacity = 0.82;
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
        const fx = triggerCombatCueVfx({
          cueKind: combat.cueKind,
          combat,
          slashRibbon,
          sparkBurst,
          playerActor: combatPlayerActor,
          enemyActor: combatEnemyActor,
          audioEngine,
        });
        if (fx.parryDome > 0) parryDomeTimer = fx.parryDome;
        if (fx.shockwave > 0) shockwaveTimer = fx.shockwave;
      }
    },

    step(rawDt, now, nowSec, tmpCamGoal, tmpLookGoal) {
      ensureAssetsLoaded();
      const c = latestCombat;
      const hitStop = c?.hitStopStrength || 0;
      const visualDt = rawDt * (1 - hitStop * 0.88);
      combatPlayerActor?.update(visualDt);
      combatEnemyActor?.update(visualDt);
      slashRibbon.update(visualDt, combatPlayerActor, tmpBase, tmpTip);
      sparkBurst.update(visualDt);
      combatSpiritRig.update(nowSec, c?.playerX ?? -1.75, c?.playerY ?? 0, 0, Math.PI / 2);

      if (playerStanceRing) {
        const comboBoost = Math.min(0.28, (c?.comboCount || 0) * 0.05);
        playerStanceRing.rotation.z = nowSec * 1.45;
        playerStanceRing.scale.setScalar(0.96 + Math.sin(nowSec * 3.8) * 0.05 + comboBoost * 0.3);
        playerStanceRing.material.opacity = 0.52 + comboBoost;
      }

      const field = c?.arenaField || "none";
      if (arenaFieldOuterRing?.visible && arenaFieldInnerRing) {
        arenaFieldOuterRing.rotation.z = nowSec * (field === "feather_updraft" ? 1.85 : 0.72);
        arenaFieldInnerRing.rotation.z = -nowSec * (field === "feather_updraft" ? 2.4 : 1.15);
        arenaFieldInnerRing.position.y =
          field === "feather_updraft" ? 0.25 + ((nowSec * 0.85) % 1) * 1.45 : 0.028;
      }
      if (arenaIceSheet?.visible) {
        arenaIceSheet.material.opacity = 0.42 + Math.sin(nowSec * 2.4) * 0.08;
      }

      if (emberPoints && emberSeeds) {
        const attr = emberPoints.geometry.attributes.position;
        const arr = attr.array;
        const count = emberSeeds.length / 3;
        const riseMul = field === "blazing_crucible" ? 0.58 : field === "feather_updraft" ? 0.48 : 0.26;
        for (let i = 0; i < count; i += 1) {
          const t = (nowSec * riseMul + emberSeeds[i * 3 + 1]) % 1;
          arr[i * 3] = emberSeeds[i * 3] + Math.sin(nowSec * 1.4 + i) * 0.22;
          arr[i * 3 + 1] = 0.15 + t * (field === "feather_updraft" ? 4.2 : 3.4);
          arr[i * 3 + 2] = emberSeeds[i * 3 + 2] + Math.cos(nowSec * 1.1 + i) * 0.18;
        }
        attr.needsUpdate = true;
      }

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

      const midX = c ? (c.playerX + c.enemyX) * 0.5 : 0;
      const distZ = c?.phase === "broken" || c?.phase === "chant" ? 5.55 : 7.15;
      const shake = (c?.shakeAmplitude || 0) * 0.015;
      const liftY = Math.max(0, (c?.playerY || 0) * 0.36);
      tmpCamGoal.set(midX + Math.sin(now * 0.06) * shake, 2.52 + liftY + Math.cos(now * 0.075) * shake, distZ);
      tmpLookGoal.set(midX, 1.2 + liftY * 0.55, 0);
    },
  };
}
