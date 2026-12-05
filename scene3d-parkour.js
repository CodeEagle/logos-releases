/**
 * 言灵大陆 · 五条高台连跳踏跺与屋顶发光言灵秘宝箱渲染器 (`web-shell/scene3d-parkour.js`)
 *
 * V5.2 与 Guest `src/scene3d/world-parkour.ts` 1:1 严格对齐：
 * 1. **10 座中继跳台 (`PARKOUR_STEP_MESH_SPECS`)**：青石踏跺、双层樟木货箱、橡木酒桶台、挑梁木台与风箱石阶，
 *    顶面镶嵌呼吸鎏金落脚环并纳入 `walkableMeshes`；
 * 2. **5 座屋顶发光言灵秘宝箱 (`ROOFTOP_SECRET_CHESTS`)**：挂载 `world/chest_gold.glb` 真 3D 描金宝箱于五座挑檐敞轩屋顶
 *    (`y = 2.48m ~ 2.52m`)，配通天金色光柱、自转言灵符文环、Layer-1 点击代理与 44 粒开箱流金迸发粒子。
 */

import { createMergedStaticClone } from "./scene3d-actors.js?v=v1.0.87-e8dd0fc";
import { mergeStaticSubtreeByMaterial } from "./scene3d-batch.js?v=v1.0.87-e8dd0fc";

const PARKOUR_STEP_MESH_SPECS = [
  // 1. 水井广场 · 涌泉书廊登檐线
  { cx: -1.6, cz: 17.8, kind: "disc", radius: 0.96, halfW: 0, halfD: 0, topY: 1.18, visual: "stone_plinth" },
  { cx: 2.2, cz: 17.1, kind: "box", radius: 0, halfW: 0.94, halfD: 0.94, topY: 1.84, visual: "crate" },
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
  isMobile = false,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const brassMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xeab308 }));
  const crateTrimMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x92400e }));
  const stepRings = [];
  const glbMountTargets = [];

  const stepRingGeo = new THREE.RingGeometry(0.36, 0.56, 24);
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

    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(stepRingGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = s.topY + 0.025;
    ring.userData = { dynamicNode: true };
    g.add(ring);
    stepRings.push({ mesh: ring, mat: ringMat, phase: i * 0.65 });
    glbMountTargets.push({ group: g, visual: s.visual, topY: s.topY });
    root.add(g);
  }

  // 5 座屋顶发光言灵秘宝箱
  const chestsById = new Map();
  const proxyGeo = new THREE.CylinderGeometry(0.92, 0.92, 1.45, 10);
  const proxyMat = new THREE.MeshBasicMaterial();
  const haloGeo = new THREE.RingGeometry(0.58, 0.86, 28);
  const beamGeo = new THREE.CylinderGeometry(0.22, 0.48, 3.6, 14, 1, true);
  const plinthGeo = new THREE.BoxGeometry(1.16, 0.12, 0.88);
  const fallbackChestGeo = new THREE.BoxGeometry(0.76, 0.52, 0.54);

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

    const haloMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
      blending: THREE.AdditiveBlending,
    });
    const halo = new THREE.Mesh(haloGeo, haloMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.14;
    halo.userData = { dynamicNode: true };

    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const beam = new THREE.Mesh(beamGeo, beamMat);
    beam.position.y = 1.9;
    beam.userData = { dynamicNode: true };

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

    g.add(halo, beam, glowSprite, hitProxy);
    root.add(g);

    chestsById.set(spec.id, {
      group: g,
      fallbackChest,
      chestMesh: null,
      halo,
      haloMat,
      beam,
      beamMat,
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
  const ironMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x1e293b }));
  const brothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const hearthRockGeo = new THREE.DodecahedronGeometry(0.18, 0);
  const hearthLogGeo = new THREE.CylinderGeometry(0.07, 0.08, 1.05, 7);
  const hearthPoleGeo = new THREE.CylinderGeometry(0.03, 0.038, 1.78, 6);
  const hearthPotGeo = new THREE.SphereGeometry(0.38, 12, 10, 0, Math.PI * 2, Math.PI * 0.28, Math.PI * 0.72);
  const hearthBrothGeo = new THREE.CircleGeometry(0.33, 14);
  const hearthFlameGeo = new THREE.ConeGeometry(0.28, 0.56, 9);
  const hearthHitGeo = new THREE.CylinderGeometry(1.15, 1.15, 2.0, 10);

  for (let hIdx = 0; hIdx < HEARTH_COOKING_STATIONS.length; hIdx += 1) {
    const hs = HEARTH_COOKING_STATIONS[hIdx];
    const hg = new THREE.Group();
    hg.position.set(hs.x, 0, hs.z);

    for (let s = 0; s < 8; s += 1) {
      const ang = (s / 8) * Math.PI * 2;
      const rock = new THREE.Mesh(hearthRockGeo, stoneMaterial);
      rock.position.set(Math.cos(ang) * 0.66, 0.1, Math.sin(ang) * 0.66);
      hg.add(rock);
    }
    for (let l = 0; l < 3; l += 1) {
      const log = new THREE.Mesh(hearthLogGeo, crateTrimMat);
      log.position.y = 0.12;
      log.rotation.z = Math.PI / 2;
      log.rotation.y = (l / 3) * Math.PI;
      hg.add(log);
    }
    for (let t = 0; t < 3; t += 1) {
      const ang = (t / 3) * Math.PI * 2 + 0.3;
      const pole = new THREE.Mesh(hearthPoleGeo, ironMat);
      pole.position.set(Math.cos(ang) * 0.38, 0.82, Math.sin(ang) * 0.38);
      pole.rotation.z = Math.cos(ang) * 0.28;
      pole.rotation.x = -Math.sin(ang) * 0.28;
      hg.add(pole);
    }
    const pot = new THREE.Mesh(hearthPotGeo, ironMat);
    pot.position.y = 0.74;
    const broth = new THREE.Mesh(hearthBrothGeo, brothMat);
    broth.rotation.x = -Math.PI / 2;
    broth.position.y = 0.82;
    hg.add(pot, broth);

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

    const steamPuffs = Array.from({ length: 3 }, (_, pIdx) => {
      const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0xfffbeb, transparent: true, opacity: 0.35 });
      const sp = new THREE.Sprite(sm);
      sp.position.y = 1.05 + pIdx * 0.35;
      sp.scale.setScalar(0.55);
      hg.add(sp);
      return { sprite: sp, mat: sm, offset: pIdx * 0.33 };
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
    const [chestG, crateG, barrelG] = await Promise.all([
      loadGlbCached("world/chest_gold.glb"),
      loadGlbCached("world/crate_open.glb"),
      loadGlbCached("world/barrel.glb"),
    ]);
    const staticAsyncGroup = new THREE.Group();
    root.add(staticAsyncGroup);
    if (barrelG?.scene) {
      for (const bm of fishBucketMounts) {
        const bucket = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: false, receiveShadow: !isMobile });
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
        const prop = createMergedStaticClone(THREE, crateG.scene, matPool, { castShadow: false, receiveShadow: !isMobile });
        prop.scale.setScalar(0.68);
        prop.position.set(0.45, st.topY, -0.45);
        anchor.add(prop);
        staticAsyncGroup.add(anchor);
      } else if (st.visual === "barrel_stack" && barrelG?.scene) {
        const anchor = new THREE.Group();
        anchor.position.copy(st.group.position);
        const prop = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: false, receiveShadow: !isMobile });
        prop.scale.setScalar(0.66);
        prop.position.set(-0.42, st.topY, 0.38);
        anchor.add(prop);
        staticAsyncGroup.add(anchor);
      }
    }
    mergeStaticSubtreeByMaterial(THREE, staticAsyncGroup, { exclude: clickableTargets, disposeMerged: false });
  })();

  return {
    sync(mysteries) {
      if (!Array.isArray(mysteries)) return;
      for (const m of mysteries) {
        const ent = chestsById.get(m.id);
        if (!ent) continue;
        ent.solved = Boolean(m.solved);
        if (ent.solved) {
          ent.haloMat.color.setHex(0x34d399);
          ent.glowSpriteMat.color.setHex(0x6ee7b7);
          ent.beam.visible = false;
        } else {
          ent.haloMat.color.setHex(0xfef08a);
          ent.glowSpriteMat.color.setHex(0xffe066);
          ent.beam.visible = true;
        }
      }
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
      for (const sr of stepRings) {
        const p = 0.5 + 0.5 * Math.sin(nowSec * 2.6 + sr.phase);
        sr.mat.opacity = 0.34 + p * 0.44;
        sr.mesh.scale.setScalar(0.92 + p * 0.14);
      }

      for (const ent of chestsById.values()) {
        const bob = Math.sin(nowSec * 2.4 + ent.phase) * 0.05;
        if (ent.chestMesh) ent.chestMesh.position.y = 0.12 + (ent.solved ? 0 : bob);
        ent.halo.rotation.z = nowSec * (ent.solved ? 0.6 : 1.45);
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 3.2 + ent.phase);
        ent.glowSpriteMat.opacity = ent.solved ? 0.36 : 0.72 + pulse * 0.28;
        ent.glowSprite.scale.setScalar(ent.solved ? 1.15 : 1.58 + pulse * 0.36);
        if (!ent.solved) {
          ent.beamMat.opacity = 0.16 + pulse * 0.18;
          ent.beam.rotation.y = nowSec * 0.9;
        }
      }

      for (const fv of fishingVisuals) {
        fv.pierGlow.visible = windowGlow > 0.04;
        const dip = Math.sin(nowSec * 3.4 + fv.phase) * 0.035 - Math.max(0, Math.sin(nowSec * 1.35 + fv.phase) - 0.72) * 0.18;
        fv.bobberGroup.position.y = -0.16 + dip;
        const rp = (nowSec * 0.65 + fv.phase * 0.2) % 1;
        fv.ripple.scale.setScalar(0.75 + rp * 2.1);
        fv.rippleMat.opacity = (1 - rp) * 0.68;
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
    dummy.position.set(bx, -0.36, bz);
    dummy.rotation.set(0, yaw, 0);
    dummy.scale.set(sx, sy, sz);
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

  const radialSegs = isMobile ? 72 : 96;
  const rings = 9;
  const mtnVerts = [];
  const mtnColors = [];
  const mtnIndices = [];
  const tmpCol = new THREE.Color();
  const valleyGrass = new THREE.Color(0x527d58);
  const rockyMid = new THREE.Color(0x4b7485);
  const mistPeak = new THREE.Color(0x88aebf);
  const snowCapCol = new THREE.Color(0xe6f0f5);

  for (let rIdx = 0; rIdx <= rings; rIdx += 1) {
    const rv = rIdx / rings;
    const rad = 92.0 + rv * 72.0;
    const ridgeEnv = Math.pow(Math.sin(rv * Math.PI), 0.72);
    for (let aIdx = 0; aIdx <= radialSegs; aIdx += 1) {
      const a = (aIdx / radialSegs) * Math.PI * 2;
      const southPass = Math.exp(-Math.pow(Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5)) / 0.36, 2));
      const northLift = 1.0 + Math.max(0, -Math.sin(a)) * 0.42;
      const n1 = Math.sin(a * 5.0 + 0.4) * 0.5 + 0.5;
      const n2 = 1.0 - Math.abs(Math.sin(a * 11.0 + rv * 2.1 + 1.3));
      const n3 = 1.0 - Math.abs(Math.cos(a * 19.0 - rv * 3.4));
      const roughH = (4.5 + n1 * 7.8 + n2 * 6.4 + n3 * 3.2) * northLift;
      const y = -1.6 + roughH * ridgeEnv * (1.0 - southPass * 0.58);
      mtnVerts.push(Math.cos(a) * rad, y, Math.sin(a) * rad);

      const normH = Math.max(0, Math.min(1, (y + 1.2) / 22.0));
      if (normH < 0.34) tmpCol.copy(valleyGrass).lerp(rockyMid, normH / 0.34);
      else if (normH < 0.70) tmpCol.copy(rockyMid).lerp(mistPeak, (normH - 0.34) / 0.36);
      else tmpCol.copy(mistPeak).lerp(snowCapCol, (normH - 0.70) / 0.30);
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

  const spans = 9;
  const aqBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial, spans + 4);
  aqBoxInst.castShadow = false;
  for (let s = 0; s <= spans; s += 1) {
    dummy.position.set(-86 + s * 6.2, 8.2, -88.5 - s * 0.65);
    dummy.rotation.set(0, -0.12, 0);
    dummy.scale.set(1.45, 17.5, 1.95);
    dummy.updateMatrix();
    aqBoxInst.setMatrixAt(s, dummy.matrix);
  }
  dummy.position.set(-58.0, 17.2, -91.5);
  dummy.rotation.set(0, -0.12, 0);
  dummy.scale.set(56.5, 1.65, 2.35);
  dummy.updateMatrix();
  aqBoxInst.setMatrixAt(spans + 1, dummy.matrix);
  [
    [74.5, 10.2, -92.5, 3.6, 21.5],
    [-92.5, 9.2, -58.5, 3.4, 19.2],
  ].forEach(([tx, ty, tz, tw, th], idx) => {
    dummy.position.set(tx, ty, tz);
    dummy.rotation.set(0, 0.35, 0);
    dummy.scale.set(tw, th, tw);
    dummy.updateMatrix();
    aqBoxInst.setMatrixAt(spans + 2 + idx, dummy.matrix);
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
