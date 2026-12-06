/**
 * 言灵大陆 · 五条高台连跳踏跺与屋顶发光言灵秘宝箱渲染器 (`web-shell/scene3d-parkour.js`)
 *
 * V5.2 与 Guest `src/scene3d/world-parkour.ts` 1:1 严格对齐：
 * 1. **10 座中继跳台 (`PARKOUR_STEP_MESH_SPECS`)**：青石踏跺、双层樟木货箱、橡木酒桶台、挑梁木台与风箱石阶，
 *    顶面镶嵌呼吸鎏金落脚环并纳入 `walkableMeshes`；
 * 2. **5 座屋顶发光言灵秘宝箱 (`ROOFTOP_SECRET_CHESTS`)**：挂载 `world/chest_gold.glb` 真 3D 描金宝箱于五座挑檐敞轩屋顶
 *    (`y = 2.48m ~ 2.52m`)，配通天金色光柱、自转言灵符文环、Layer-1 点击代理与 44 粒开箱流金迸发粒子。
 */

import { createMergedStaticClone } from "./scene3d-actors.js?v=v1.0.101-e14d0fe";
import { mergeStaticSubtreeByMaterial } from "./scene3d-batch.js?v=v1.0.101-e14d0fe";

const PARKOUR_STEP_MESH_SPECS = [
  // 1. 水井广场 · 涌泉书廊登檐线（移至广场西侧围廊前，还中央广场开阔泉庭构图）
  { cx: -9.2, cz: 21.4, kind: "disc", radius: 0.96, halfW: 0, halfD: 0, topY: 1.18, visual: "stone_plinth" },
  { cx: -9.8, cz: 17.6, kind: "box", radius: 0, halfW: 0.94, halfD: 0.94, topY: 1.84, visual: "crate" },
  // 2. 越海东市集 · 丝果货垛跃顶线
  { cx: 30.0, cz: 17.4, kind: "box", radius: 0, halfW: 0.96, halfD: 0.96, topY: 1.26, visual: "crate" },
  { cx: 27.2, cz: 20.9, kind: "box", radius: 0, halfW: 0.98, halfD: 0.92, topY: 1.88, visual: "timber_beam" },
  // 3. 龙息酒馆 · 橡木酒桶凌空线
  { cx: -21.8, cz: 19.4, kind: "disc", radius: 0.94, halfW: 0, halfD: 0, topY: 1.24, visual: "barrel_stack" },
  { cx: -21.8, cz: 21.8, kind: "box", radius: 0, halfW: 0.90, halfD: 0.90, topY: 1.88, visual: "stone_plinth" },
  // 4. 黑铁工坊 · 炉火铁砧登顶线
  { cx: -37.2, cz: 40.4, kind: "box", radius: 0, halfW: 0.92, halfD: 0.92, topY: 1.26, visual: "crate" },
  { cx: -39.6, cz: 37.4, kind: "box", radius: 0, halfW: 0.90, halfD: 0.90, topY: 1.90, visual: "stone_plinth" },
  // 5. 公会城堡 · 王城露台巡礼线
  { cx: -4.8, cz: -23.4, kind: "box", radius: 0, halfW: 1.02, halfD: 0.95, topY: 1.12, visual: "stone_plinth" },
  { cx: -7.0, cz: -22.0, kind: "box", radius: 0, halfW: 0.96, halfD: 0.92, topY: 1.82, visual: "timber_beam" },
];

const ROOFTOP_SECRET_CHESTS = [
  { id: "chest_plaza_eave", x: 6.4, y: 2.52, z: 16.4, yaw: 2.7 },
  { id: "chest_market_silk", x: 24.4, y: 2.52, z: 24.4, yaw: 2.35 },
  { id: "chest_tavern_brew", x: -23.6, y: 2.52, z: 23.8, yaw: 2.15 },
  { id: "chest_forge_ember", x: -43.8, y: 2.56, z: 36.8, yaw: 0.85 },
  { id: "chest_guild_crest", x: -8.6, y: 2.52, z: -20.8, yaw: 0.45 },
];

const CANAL_FISHING_PIERS = [
  { id: "pier_willow", standX: -14.6, standZ: 5.2, bobberX: -14.6, bobberZ: 2.35, dirZ: -1 },
  { id: "pier_harbor", standX: 39.5, standZ: 5.2, bobberX: 39.5, bobberZ: 2.25, dirZ: -1 },
  { id: "pier_watermill", standX: -16.2, standZ: -5.2, bobberX: -16.2, bobberZ: -2.45, dirZ: 1 },
];

const HEARTH_COOKING_STATIONS = [
  { id: "hearth_south", x: 4.2, z: 33.2 },
  { id: "hearth_tavern", x: -24.8, z: 15.6 },
  { id: "hearth_camp", x: 28.2, z: -39.6 },
];

export function createParkourAndSecretChests({
  THREE,
  parentGroup,
  clickableTargets,
  walkableMeshes,
  matPool,
  woodMaterial,
  stoneMaterial,
  glowTex,
  loadGlbCached,
  registerStaticHeroGroup = null,
  isMobile = false,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const brassMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xeab308 }));
  const crateTrimMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x92400e }));
  const stepRings = [];
  const glbMountTargets = [];

  const stepRingGeo = new THREE.RingGeometry(0.36, 0.56, 24);
  stepRingGeo.rotateX(-Math.PI / 2);
  const sharedStepRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.20, blending: THREE.AdditiveBlending,
  });
  const stepRingInst = new THREE.InstancedMesh(stepRingGeo, sharedStepRingMat, PARKOUR_STEP_MESH_SPECS.length);
  stepRingInst.userData = { dynamicNode: true, keepUnmerged: true };
  const instDummy = new THREE.Object3D();
  root.add(stepRingInst);
  const unitStepBoxGeo = new THREE.BoxGeometry(1, 1, 1);
  const unitStepCylGeo = new THREE.CylinderGeometry(1, 1, 1, 10);
  for (let i = 0; i < PARKOUR_STEP_MESH_SPECS.length; i += 1) {
    const s = PARKOUR_STEP_MESH_SPECS[i];
    const g = new THREE.Group();
    g.position.set(s.cx, 0, s.cz);

    let topWalkMesh = null;
    if (s.kind === "disc") {
      const body = new THREE.Mesh(
        unitStepCylGeo,
        s.visual === "barrel_stack" ? woodMaterial : stoneMaterial,
      );
      body.scale.set(s.radius * 0.97, s.topY, s.radius * 0.97);
      body.position.y = s.topY * 0.5;
      body.castShadow = !isMobile;
      body.receiveShadow = true;
      const cap = new THREE.Mesh(
        unitStepCylGeo,
        s.visual === "barrel_stack" ? crateTrimMat : brassMat,
      );
      cap.scale.set(s.radius * 0.98, 0.08, s.radius * 0.98);
      cap.position.y = s.topY - 0.04;
      topWalkMesh = cap;
      g.add(body, cap);
    } else if (s.visual === "timber_beam") {
      const deck = new THREE.Mesh(unitStepBoxGeo, woodMaterial);
      deck.scale.set(s.halfW * 2, 0.22, s.halfD * 2);
      deck.position.y = s.topY - 0.11;
      deck.castShadow = !isMobile;
      deck.receiveShadow = true;
      topWalkMesh = deck;
      g.add(deck);
      const legGeo = new THREE.CylinderGeometry(0.09, 0.1, s.topY - 0.18, 8);
      for (const [lx, lz] of [
        [-s.halfW + 0.18, -s.halfD + 0.18],
        [s.halfW - 0.18, -s.halfD + 0.18],
        [-s.halfW + 0.18, s.halfD - 0.18],
        [s.halfW - 0.18, s.halfD - 0.18],
      ]) {
        const leg = new THREE.Mesh(legGeo, crateTrimMat);
        leg.position.set(lx, (s.topY - 0.18) * 0.5, lz);
        g.add(leg);
      }
    } else {
      const bodyMat = s.visual === "crate" ? woodMaterial : stoneMaterial;
      const body = new THREE.Mesh(unitStepBoxGeo, bodyMat);
      body.scale.set(s.halfW * 2, s.topY, s.halfD * 2);
      body.position.y = s.topY * 0.5;
      body.castShadow = !isMobile;
      body.receiveShadow = true;
      const band = new THREE.Mesh(
        unitStepBoxGeo,
        s.visual === "crate" ? crateTrimMat : brassMat,
      );
      band.scale.set(s.halfW * 2.03, 0.1, s.halfD * 2.03);
      band.position.y = s.topY - 0.06;
      topWalkMesh = body;
      g.add(body, band);
    }

    if (topWalkMesh && Array.isArray(walkableMeshes)) {
      topWalkMesh.userData = { ...topWalkMesh.userData, walkableGround: true };
      walkableMeshes.push(topWalkMesh);
    }

    instDummy.position.set(s.cx, s.topY + 0.025, s.cz);
    instDummy.rotation.set(0, 0, 0);
    instDummy.scale.setScalar(1);
    instDummy.updateMatrix();
    stepRingInst.setMatrixAt(i, instDummy.matrix);
    glbMountTargets.push({ group: g, visual: s.visual, topY: s.topY });
    root.add(g);
  }
  stepRingInst.instanceMatrix.needsUpdate = true;

  // 5 座屋顶发光言灵秘宝箱
  const chestsById = new Map();
  const proxyGeo = new THREE.CylinderGeometry(0.92, 0.92, 1.45, 10);
  const proxyMat = new THREE.MeshBasicMaterial();
  const haloGeo = new THREE.RingGeometry(0.58, 0.86, 28);
  haloGeo.rotateX(-Math.PI / 2);
  const beamGeo = new THREE.CylinderGeometry(0.08, 0.34, 2.35, 14, 1, true);
  const plinthGeo = new THREE.BoxGeometry(1.16, 0.12, 0.88);
  const fallbackChestGeo = new THREE.BoxGeometry(0.76, 0.52, 0.54);
  const sharedHaloMat = new THREE.MeshBasicMaterial({
    color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0.82, blending: THREE.AdditiveBlending,
  });
  const sharedBeamMat = new THREE.MeshBasicMaterial({
    color: 0xfde047, side: THREE.DoubleSide, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  const chestHaloInst = new THREE.InstancedMesh(haloGeo, sharedHaloMat, ROOFTOP_SECRET_CHESTS.length);
  const chestBeamInst = new THREE.InstancedMesh(beamGeo, sharedBeamMat, ROOFTOP_SECRET_CHESTS.length);
  chestHaloInst.userData = { dynamicNode: true, keepUnmerged: true };
  chestBeamInst.userData = { dynamicNode: true, keepUnmerged: true };
  const haloGoldCol = new THREE.Color(0xfef08a);
  const haloSolvedCol = new THREE.Color(0x34d399);
  root.add(chestHaloInst, chestBeamInst);

  for (let idx = 0; idx < ROOFTOP_SECRET_CHESTS.length; idx += 1) {
    const spec = ROOFTOP_SECRET_CHESTS[idx];
    const g = new THREE.Group();
    g.position.set(spec.x, spec.y, spec.z);
    g.rotation.y = spec.yaw;

    const plinth = new THREE.Mesh(plinthGeo, brassMat);
    plinth.position.y = 0.06;
    g.add(plinth);

    const fallbackChest = new THREE.Mesh(fallbackChestGeo, brassMat);
    fallbackChest.position.y = 0.36;
    fallbackChest.userData = { dynamicNode: true };
    g.add(fallbackChest);

    const glowSpriteMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffe066,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    });
    const glowSprite = new THREE.Sprite(glowSpriteMat);
    glowSprite.position.y = 0.68;
    glowSprite.scale.setScalar(1.75);

    const hitProxy = new THREE.Mesh(proxyGeo, proxyMat);
    hitProxy.position.y = 0.65;
    hitProxy.layers.set(1);
    hitProxy.userData = { mysteryId: spec.id };
    clickableTargets.push(hitProxy);

    g.add(glowSprite, hitProxy);
    root.add(g);

    instDummy.position.set(spec.x, spec.y + 0.14, spec.z);
    instDummy.rotation.set(0, spec.yaw, 0);
    instDummy.scale.setScalar(1);
    instDummy.updateMatrix();
    chestHaloInst.setMatrixAt(idx, instDummy.matrix);
    chestHaloInst.setColorAt(idx, haloGoldCol);
    instDummy.position.set(spec.x, spec.y + 1.32, spec.z);
    instDummy.updateMatrix();
    chestBeamInst.setMatrixAt(idx, instDummy.matrix);

    chestsById.set(spec.id, {
      idx,
      spec,
      group: g,
      fallbackChest,
      chestMesh: null,
      glowSprite,
      glowSpriteMat,
      baseY: spec.y,
      solved: false,
      phase: idx * 1.15,
    });
  }

  // 开箱 44 粒流金迸发特效池
  const burstCount = 44;
  const burstPos = new Float32Array(burstCount * 3);
  const burstVel = new Float32Array(burstCount * 3);
  let burstLife = 0;
  const burstGeo = new THREE.BufferGeometry();
  const burstAttr = new THREE.BufferAttribute(burstPos, 3);
  burstGeo.setAttribute("position", burstAttr);
  const burstMat = new THREE.PointsMaterial({
    color: 0xfef08a,
    map: glowTex,
    size: 0.44,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const burstPoints = new THREE.Points(burstGeo, burstMat);
  burstPoints.frustumCulled = false;
  burstPoints.visible = false;
  root.add(burstPoints);

  // V6.0 建造 3 座翡翠运河木栈垂钓台（木栈桥面、鱼篓木桶、弧形竹钓竿、朱红浮漂、涟漪环与 Layer-1 点击代理）
  const fishingVisuals = [];
  const bambooMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xa16207 }));
  const bobberRedMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const lineMat = new THREE.LineBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.72 });
  const rippleGeo = new THREE.RingGeometry(0.18, 0.34, 24);
  const pierDeckGeo = new THREE.BoxGeometry(2.1, 0.14, 2.35);
  const pierPostGeo = new THREE.CylinderGeometry(0.09, 0.1, 0.85, 8);
  const rodGeo = new THREE.CylinderGeometry(0.022, 0.048, 2.85, 7);
  const bobberBallGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const bobberTipGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.24, 6);
  const pierHitGeo = new THREE.CylinderGeometry(1.35, 1.35, 2.2, 10);
  const bobberHitGeo = new THREE.CylinderGeometry(0.95, 0.95, 1.4, 8);
  const sharedPierGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
  });
  const fishBucketMounts = [];

  for (let fIdx = 0; fIdx < CANAL_FISHING_PIERS.length; fIdx += 1) {
    const fp = CANAL_FISHING_PIERS[fIdx];
    const pierGroup = new THREE.Group();
    const deckZ = fp.standZ + fp.dirZ * 0.95;
    const deck = new THREE.Mesh(pierDeckGeo, woodMaterial);
    deck.position.set(fp.standX, 0.16, deckZ);
    deck.receiveShadow = true;
    deck.userData = { walkableGround: true };
    pierGroup.add(deck);
    if (Array.isArray(walkableMeshes)) walkableMeshes.push(deck);

    for (const sx of [-0.88, 0.88]) {
      const p = new THREE.Mesh(pierPostGeo, crateTrimMat);
      p.position.set(fp.standX + sx, -0.05, fp.standZ + fp.dirZ * 1.85);
      pierGroup.add(p);
    }

    const rod = new THREE.Mesh(rodGeo, bambooMat);
    rod.position.set(fp.standX + 0.38, 1.05, fp.standZ + fp.dirZ * 1.38);
    rod.rotation.x = fp.dirZ * 0.92;
    pierGroup.add(rod);

    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(fp.standX + 0.38, 1.92, fp.standZ + fp.dirZ * 2.52),
      new THREE.Vector3(fp.bobberX, -0.14, fp.bobberZ),
    ]);
    pierGroup.add(new THREE.Line(lineGeo, lineMat));

    const bobberGroup = new THREE.Group();
    bobberGroup.position.set(fp.bobberX, -0.16, fp.bobberZ);
    bobberGroup.userData = { dynamicNode: true };
    const bobberBall = new THREE.Mesh(bobberBallGeo, bobberRedMat);
    const bobberTip = new THREE.Mesh(bobberTipGeo, brassMat);
    bobberTip.position.y = 0.14;
    bobberGroup.add(bobberBall, bobberTip);
    pierGroup.add(bobberGroup);

    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65,
      blending: THREE.AdditiveBlending,
    });
    const ripple = new THREE.Mesh(rippleGeo, rippleMat);
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(fp.bobberX, -0.21, fp.bobberZ);
    ripple.userData = { dynamicNode: true };
    pierGroup.add(ripple);

    const pierGlow = new THREE.Sprite(sharedPierGlowMat);
    pierGlow.position.set(fp.standX + 0.38, 1.35, fp.standZ + fp.dirZ * 0.95);
    pierGlow.scale.setScalar(1.35);
    pierGlow.visible = false;
    pierGroup.add(pierGlow);

    const pierHit = new THREE.Mesh(pierHitGeo, proxyMat);
    pierHit.position.set(fp.standX, 1.0, deckZ);
    pierHit.layers.set(1);
    pierHit.userData = { fishingSpotId: fp.id };
    clickableTargets.push(pierHit);
    pierGroup.add(pierHit);

    const bobberHit = new THREE.Mesh(bobberHitGeo, proxyMat);
    bobberHit.position.set(fp.bobberX, 0.2, fp.bobberZ);
    bobberHit.layers.set(1);
    bobberHit.userData = { fishingSpotId: fp.id };
    clickableTargets.push(bobberHit);
    pierGroup.add(bobberHit);

    fishBucketMounts.push({ group: pierGroup, x: fp.standX - 0.68, z: fp.standZ + fp.dirZ * 0.55 });
    fishingVisuals.push({ bobberGroup, ripple, rippleMat, pierGlow, phase: fIdx * 1.7 });
    root.add(pierGroup);
  }

  // V6.0 建造 3 座篝火铁釜与铜釜暖灶烹饪台（青石火塘圈、交叉柴薪、跃动火焰、三脚黑铁炖锅、袅袅炊烟与 Layer-1 点击代理）
  const hearthVisuals = [];
  const hearthFlameGeo = new THREE.ConeGeometry(0.28, 0.56, 9);
  const hearthHitGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.0, 10);

  for (let hIdx = 0; hIdx < HEARTH_COOKING_STATIONS.length; hIdx += 1) {
    const hs = HEARTH_COOKING_STATIONS[hIdx];
    const hg = new THREE.Group();
    hg.position.set(hs.x, 0, hs.z);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
    });
    const flameCone = new THREE.Mesh(hearthFlameGeo, flameMat);
    flameCone.position.y = 0.34;
    flameCone.userData = { dynamicNode: true };
    hg.add(flameCone);

    const fireGlowMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffb74d,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
    });
    const fireGlow = new THREE.Sprite(fireGlowMat);
    fireGlow.position.y = 0.48;
    fireGlow.scale.setScalar(1.85);
    hg.add(fireGlow);

    const steamPuffs = Array.from({ length: 1 }, () => {
      const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0xfffbeb, transparent: true, opacity: 0.35 });
      const sp = new THREE.Sprite(sm);
      sp.position.y = 1.05;
      sp.scale.setScalar(0.72);
      hg.add(sp);
      return { sprite: sp, mat: sm, offset: 0.2 };
    });

    const hearthHit = new THREE.Mesh(hearthHitGeo, proxyMat);
    hearthHit.position.y = 0.95;
    hearthHit.layers.set(1);
    hearthHit.userData = { cookingSpotId: hs.id };
    clickableTargets.push(hearthHit);
    hg.add(hearthHit);

    hearthVisuals.push({ flameCone, fireGlow, fireGlowMat, steamPuffs, phase: hIdx * 1.4 });
    root.add(hg);
  }
  root.traverse((n) => {
    if (n.isMesh && !n.userData?.dynamicNode && !n.material?.transparent && n.layers?.mask === 1) {
      n.receiveShadow = !isMobile;
    }
  });
  mergeStaticSubtreeByMaterial(THREE, root);

  // 异步挂载真实 GLB 描金宝箱与木箱酒桶装饰
  void (async () => {
    const [chestG, crateG, barrelG, hearthG] = await Promise.all([
      loadGlbCached("world/chest_gold.glb"),
      loadGlbCached("world/crate_open.glb"),
      loadGlbCached("world/barrel.glb"),
      loadGlbCached("world/campfire_cauldron_hero.glb"),
    ]);
    const staticAsyncGroup = new THREE.Group();
    if (hearthG?.scene) {
      for (const hs of HEARTH_COOKING_STATIONS) {
        const hearth = createMergedStaticClone(THREE, hearthG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        hearth.position.set(hs.x, 0, hs.z);
        hearth.rotation.y = hs.x * 0.37;
        staticAsyncGroup.add(hearth);
      }
    }
    if (barrelG?.scene) {
      for (const bm of fishBucketMounts) {
        const bucket = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        bucket.scale.setScalar(0.46);
        bucket.position.set(bm.x, 0.22, bm.z);
        staticAsyncGroup.add(bucket);
      }
    }
    if (chestG?.scene) {
      for (const entry of chestsById.values()) {
        const clone = createMergedStaticClone(THREE, chestG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        clone.scale.setScalar(0.96);
        clone.position.y = 0.12;
        clone.userData = { dynamicNode: true };
        entry.fallbackChest.visible = false;
        entry.chestMesh = clone;
        entry.group.add(clone);
      }
    }
    for (const st of glbMountTargets) {
      if (st.visual === "crate" && crateG?.scene) {
        const anchor = new THREE.Group();
        anchor.position.copy(st.group.position);
        const prop = createMergedStaticClone(THREE, crateG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        prop.scale.setScalar(0.68);
        prop.position.set(0.45, st.topY, -0.45);
        anchor.add(prop);
        staticAsyncGroup.add(anchor);
      } else if (st.visual === "barrel_stack" && barrelG?.scene) {
        const anchor = new THREE.Group();
        anchor.position.copy(st.group.position);
        const prop = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        prop.scale.setScalar(0.66);
        prop.position.set(-0.42, st.topY, 0.38);
        anchor.add(prop);
        staticAsyncGroup.add(anchor);
      }
    }
    if (staticAsyncGroup.children.length > 0) {
      if (registerStaticHeroGroup) {
        registerStaticHeroGroup(staticAsyncGroup);
      } else {
        root.add(staticAsyncGroup);
        mergeStaticSubtreeByMaterial(THREE, staticAsyncGroup, { exclude: clickableTargets, disposeMerged: false });
      }
    }
  })();

  return {
    sync(mysteries) {
      if (!Array.isArray(mysteries)) return;
      for (const m of mysteries) {
        const ent = chestsById.get(m.id);
        if (!ent) continue;
        ent.solved = Boolean(m.solved);
        chestHaloInst.setColorAt(ent.idx, ent.solved ? haloSolvedCol : haloGoldCol);
        ent.glowSpriteMat.color.setHex(ent.solved ? 0x6ee7b7 : 0xffe066);
      }
      if (chestHaloInst.instanceColor) chestHaloInst.instanceColor.needsUpdate = true;
    },
    triggerAwaken(x, z) {
      let targetY = 2.6;
      for (const spec of ROOFTOP_SECRET_CHESTS) {
        if (Math.hypot(spec.x - x, spec.z - z) < 3.0) {
          targetY = spec.y + 0.45;
          break;
        }
      }
      for (let i = 0; i < burstCount; i += 1) {
        const o = i * 3;
        const ang = (i / burstCount) * Math.PI * 2 + Math.random() * 0.4;
        const spd = 1.8 + Math.random() * 4.4;
        burstPos[o] = x;
        burstPos[o + 1] = targetY;
        burstPos[o + 2] = z;
        burstVel[o] = Math.cos(ang) * spd;
        burstVel[o + 1] = 2.6 + Math.random() * 4.2;
        burstVel[o + 2] = Math.sin(ang) * spd;
      }
      burstLife = 1.15;
      burstPoints.visible = true;
      burstAttr.needsUpdate = true;
    },
    update(nowSec, dt, windowGlow = 0) {
      sharedStepRingMat.opacity = 0.14 + (0.5 + 0.5 * Math.sin(nowSec * 2.6)) * 0.16;

      for (const ent of chestsById.values()) {
        const bob = Math.sin(nowSec * 2.4 + ent.phase) * 0.05;
        if (ent.chestMesh) ent.chestMesh.position.y = 0.12 + (ent.solved ? 0 : bob);
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 3.2 + ent.phase);
        ent.glowSpriteMat.opacity = ent.solved ? 0.36 : 0.72 + pulse * 0.28;
        ent.glowSprite.scale.setScalar(ent.solved ? 1.15 : 1.58 + pulse * 0.36);

        instDummy.position.set(ent.spec.x, ent.spec.y + 0.14, ent.spec.z);
        instDummy.rotation.set(0, nowSec * (ent.solved ? 0.6 : 1.45), 0);
        instDummy.scale.setScalar(1);
        instDummy.updateMatrix();
        chestHaloInst.setMatrixAt(ent.idx, instDummy.matrix);

        instDummy.position.set(ent.spec.x, ent.spec.y + 1.32, ent.spec.z);
        instDummy.rotation.set(0, nowSec * 0.9, 0);
        instDummy.scale.setScalar(ent.solved ? 0 : 1);
        instDummy.updateMatrix();
        chestBeamInst.setMatrixAt(ent.idx, instDummy.matrix);
      }
      chestHaloInst.instanceMatrix.needsUpdate = true;
      chestBeamInst.instanceMatrix.needsUpdate = true;
      sharedBeamMat.opacity = 0.11 + (0.5 + 0.5 * Math.sin(nowSec * 3.2)) * 0.08;

      for (const fv of fishingVisuals) {
        fv.pierGlow.visible = windowGlow > 0.04;
        const dip = Math.sin(nowSec * 3.4 + fv.phase) * 0.035 - Math.max(0, Math.sin(nowSec * 1.35 + fv.phase) - 0.72) * 0.18;
        fv.bobberGroup.position.y = -0.16 + dip;
        const rp = (nowSec * 0.65 + fv.phase * 0.2) % 1;
        fv.ripple.scale.setScalar(0.75 + rp * 2.1);
        fv.rippleMat.opacity = (1 - rp) * 0.36;
      }

      for (const hv of hearthVisuals) {
        const flick = 0.85 + 0.22 * Math.sin(nowSec * 9.5 + hv.phase) + 0.1 * Math.cos(nowSec * 15.2);
        hv.flameCone.scale.set(0.92 + 0.1 * Math.sin(nowSec * 7.1), flick, 0.92 + 0.1 * Math.cos(nowSec * 6.7));
        hv.fireGlow.scale.setScalar(1.65 + flick * 0.35);
        hv.fireGlowMat.opacity = 0.68 + flick * 0.2;
        for (const sp of hv.steamPuffs) {
          const u = (nowSec * 0.48 + sp.offset + hv.phase * 0.1) % 1;
          sp.sprite.position.y = 0.96 + u * 1.35;
          sp.sprite.position.x = Math.sin(nowSec * 2.1 + u * 4.0) * 0.12;
          sp.sprite.scale.setScalar(0.42 + u * 0.68);
          sp.mat.opacity = Math.sin(u * Math.PI) * 0.38;
        }
      }

      if (burstLife > 0) {
        burstLife = Math.max(0, burstLife - dt);
        for (let i = 0; i < burstCount; i += 1) {
          const o = i * 3;
          burstVel[o + 1] -= 9.2 * dt;
          burstPos[o] += burstVel[o] * dt;
          burstPos[o + 1] += burstVel[o + 1] * dt;
          burstPos[o + 2] += burstVel[o + 2] * dt;
        }
        burstMat.opacity = Math.min(1, burstLife * 1.2);
        burstAttr.needsUpdate = true;
        if (burstLife <= 0) burstPoints.visible = false;
      }
    },
  };
}

const SUBURBAN_BERMS = [
  [-69.5, 46.0, 14.5, 2.35, 10.2, 0.3], [-70.0, 19.5, 13.8, 2.15, 9.8, -0.4],
  [-70.5, -21.5, 14.8, 2.4, 10.4, 0.5], [-68.5, -49.5, 15.2, 2.65, 10.8, -0.3],
  [-34.0, -67.5, 16.6, 2.75, 10.2, 0.15], [0.0, -69.8, 19.5, 3.15, 11.2, 0.0],
  [34.5, -67.5, 16.4, 2.7, 10.2, -0.2], [67.5, -48.5, 15.0, 2.6, 10.5, 0.4],
  [70.2, -20.2, 14.6, 2.45, 10.0, -0.5], [70.0, 20.4, 14.4, 2.4, 9.8, 0.35],
  [68.8, 46.8, 14.8, 2.55, 10.4, -0.25], [38.5, 68.8, 16.5, 2.65, 10.0, 0.18],
  [-38.5, 68.8, 16.5, 2.65, 10.0, -0.18], [19.8, 69.5, 11.8, 1.85, 8.6, 0.1],
  [-19.8, 69.5, 11.8, 1.85, 8.6, -0.1], [54.8, -62.5, 13.6, 2.45, 9.8, 0.6],
];

/** V10.0 连续山谷山脊、外郊草丘、北岸双层石阶裙座与远景风帆 */
export function buildHorizonVistaAndTerraces({
  THREE, root, dummy, matPool, meadowHillMat, stoneMaterial, woodMaterial, sailClothMat, distantSkiffs, isMobile = false,
}) {
  const bermInst = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), meadowHillMat, SUBURBAN_BERMS.length);
  bermInst.castShadow = false;
  bermInst.receiveShadow = false;
  bermInst.userData = { keepUnmerged: true };
  SUBURBAN_BERMS.forEach(([bx, bz, sx, sy, sz, yaw], i) => {
    dummy.position.set(bx, -0.58, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sx, sy * 0.64, sz);
    dummy.updateMatrix();
    bermInst.setMatrixAt(i, dummy.matrix);
  });
  bermInst.instanceMatrix.needsUpdate = true;
  root.add(bermInst);

  const plinthInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.22, 1), stoneMaterial, 2);
  [
    [0, 0.11, -26.8, 19.6, 9.2],
    [0, 0.31, -27.0, 17.8, 8.0],
  ].forEach(([px, py, pz, pw, pd], idx) => {
    dummy.position.set(px, py, pz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(pw, 1, pd);
    dummy.updateMatrix();
    plinthInst.setMatrixAt(idx, dummy.matrix);
  });
  plinthInst.instanceMatrix.needsUpdate = true;
  root.add(plinthInst);

  const radialSegs = isMobile ? 96 : 128;
  const rings = 14;
  const mtnVerts = [];
  const mtnColors = [];
  const mtnIndices = [];
  const tmpCol = new THREE.Color();
  const valleyGrass = new THREE.Color(0x567654);
  const alpineSlope = new THREE.Color(0x5d7878);
  const rockyMid = new THREE.Color(0x748ca0);
  const mistPeak = new THREE.Color(0xb0c6d6);
  const snowCapCol = new THREE.Color(0xf0f6fa);

  for (let rIdx = 0; rIdx <= rings; rIdx += 1) {
    const rv = rIdx / rings;
    const rad = 80.0 + rv * 80.0;
    const ridgeEnv = Math.pow(Math.sin(rv * Math.PI), 0.72);
    for (let aIdx = 0; aIdx <= radialSegs; aIdx += 1) {
      const a = (aIdx / radialSegs) * Math.PI * 2;
      const southPass = Math.exp(-Math.pow(Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5)) / 0.36, 2));
      const northLift = 1.0 + Math.max(0, -Math.sin(a)) * 0.48;
      const n1 = Math.sin(a * 5.0 + 0.4) * 0.5 + 0.5;
      const n2 = 1.0 - Math.abs(Math.sin(a * 11.0 + rv * 2.1 + 1.3));
      const n3 = 1.0 - Math.abs(Math.cos(a * 19.0 - rv * 3.4));
      const n4 = Math.sin(a * 29.0 + rv * 5.2) * 0.5 + 0.5;
      const ridged = Math.pow(Math.max(0, n2 * 0.65 + n3 * 0.35), 1.35);
      const roughH = (4.2 + n1 * 7.6 + ridged * 8.4 + n4 * 2.2) * northLift;
      const y = -1.6 + roughH * ridgeEnv * (1.0 - southPass * 0.58);
      mtnVerts.push(Math.cos(a) * rad, y, Math.sin(a) * rad);

      const normH = Math.max(0, Math.min(1, (y + 1.2) / 23.0 + (n4 - 0.5) * 0.08));
      const ridgeShade = 0.88 + 0.16 * Math.cos(a - 0.85) + (n3 - 0.5) * 0.10;
      if (normH < 0.28) tmpCol.copy(valleyGrass).lerp(alpineSlope, normH / 0.28);
      else if (normH < 0.52) tmpCol.copy(alpineSlope).lerp(rockyMid, (normH - 0.28) / 0.24);
      else if (normH < 0.76) tmpCol.copy(rockyMid).lerp(mistPeak, (normH - 0.52) / 0.24);
      else tmpCol.copy(mistPeak).lerp(snowCapCol, (normH - 0.76) / 0.24);
      tmpCol.multiplyScalar(ridgeShade);
      mtnColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }
  }
  const stride = radialSegs + 1;
  for (let rIdx = 0; rIdx < rings; rIdx += 1) {
    for (let aIdx = 0; aIdx < radialSegs; aIdx += 1) {
      const a0 = rIdx * stride + aIdx;
      const a1 = a0 + 1;
      const b0 = a0 + stride;
      const b1 = b0 + 1;
      mtnIndices.push(a0, a1, b0, a1, b1, b0);
    }
  }
  const alpineGeo = new THREE.BufferGeometry();
  alpineGeo.setAttribute("position", new THREE.Float32BufferAttribute(mtnVerts, 3));
  alpineGeo.setAttribute("color", new THREE.Float32BufferAttribute(mtnColors, 3));
  alpineGeo.setIndex(mtnIndices);
  alpineGeo.computeVertexNormals();
  const alpineMat = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true }), {
      userData: { matClass: "stone" },
    }),
  );
  const alpineMesh = new THREE.Mesh(alpineGeo, alpineMat);
  alpineMesh.castShadow = false;
  alpineMesh.receiveShadow = false;
  root.add(alpineMesh);

  const distantStoneMat = matPool.getStylizedMaterial(
    Object.assign(new THREE.MeshBasicMaterial({ color: 0x8fa0aa }), { userData: { matClass: "stone" } }),
  );
  const bastionSpecs = [
    [-78.0, 2.2, -94.0, 3.2, 8.8, 3.2, 0.28],
    [-72.5, 1.4, -91.5, 9.6, 5.2, 1.8, -0.14],
    [74.5, 2.6, -92.5, 3.0, 9.4, 3.0, 0.35],
    [68.5, 1.4, -89.5, 9.2, 5.0, 1.8, 0.18],
    [-92.5, 2.4, -58.5, 3.0, 8.8, 3.0, 0.42],
    [-89.5, 1.3, -52.5, 1.8, 4.8, 8.6, 0.05],
  ];
  const aqBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), distantStoneMat, bastionSpecs.length);
  aqBoxInst.castShadow = false;
  bastionSpecs.forEach(([bx, by, bz, sx, sy, sz, yaw], idx) => {
    dummy.position.set(bx, by, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sx, sy, sz);
    dummy.updateMatrix();
    aqBoxInst.setMatrixAt(idx, dummy.matrix);
  });
  aqBoxInst.instanceMatrix.needsUpdate = true;
  root.add(aqBoxInst);

  const canalExtMat = new THREE.MeshBasicMaterial({ color: 0x158694, transparent: true, opacity: 0.88 });
  const extWaterGeo = new THREE.PlaneGeometry(46.0, 8.5);
  for (const extX of [-94.0, 94.0]) {
    const extWater = new THREE.Mesh(extWaterGeo, canalExtMat);
    extWater.rotation.x = -Math.PI / 2;
    extWater.position.set(extX, -0.23, 0);
    root.add(extWater);
  }
  const skiffHullGeo = new THREE.BoxGeometry(3.2, 0.34, 1.1);
  const skiffSailGeo = new THREE.ConeGeometry(0.92, 2.85, 3);
  for (const [baseX, dir, phase] of [
    [82.5, 1, 0.6],
    [-83.5, -1, 2.4],
  ]) {
    const skiff = new THREE.Group();
    skiff.position.set(baseX, -0.12, dir * 1.1);
    skiff.userData = { dynamicNode: true };
    const hull = new THREE.Mesh(skiffHullGeo, woodMaterial);
    const sail = new THREE.Mesh(skiffSailGeo, sailClothMat);
    sail.position.set(0.1, 1.52, 0);
    sail.scale.set(1.18, 1, 0.24);
    skiff.add(hull, sail);
    root.add(skiff);
    distantSkiffs.push({ group: skiff, baseX, dir, phase });
  }
}
