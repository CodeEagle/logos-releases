/**
 * 言灵大陆 · 五条高台连跳踏跺与屋顶发光言灵秘宝箱渲染器 (`web-shell/scene3d-parkour.js`)
 *
 * V5.2 与 Guest `src/scene3d/world-parkour.ts` 1:1 严格对齐：
 * 1. **10 座中继跳台 (`PARKOUR_STEP_MESH_SPECS`)**：青石踏跺、双层樟木货箱、橡木酒桶台、挑梁木台与风箱石阶，
 *    顶面镶嵌呼吸鎏金落脚环并纳入 `walkableMeshes`；
 * 2. **5 座屋顶发光言灵秘宝箱 (`ROOFTOP_SECRET_CHESTS`)**：挂载 `world/chest_gold.glb` 真 3D 描金宝箱于五座挑檐敞轩屋顶
 *    (`y = 2.48m ~ 2.52m`)，配通天金色光柱、自转言灵符文环、Layer-1 点击代理与 44 粒开箱流金迸发粒子。
 */

import { createMergedStaticClone } from "./scene3d-actors.js";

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
  for (let i = 0; i < PARKOUR_STEP_MESH_SPECS.length; i += 1) {
    const s = PARKOUR_STEP_MESH_SPECS[i];
    const g = new THREE.Group();
    g.position.set(s.cx, 0, s.cz);

    let topWalkMesh = null;
    if (s.kind === "disc") {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(s.radius * 0.94, s.radius, s.topY, 14),
        s.visual === "barrel_stack" ? woodMaterial : stoneMaterial,
      );
      body.position.y = s.topY * 0.5;
      body.castShadow = !isMobile;
      body.receiveShadow = true;
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(s.radius * 0.98, s.radius * 0.98, 0.08, 16),
        s.visual === "barrel_stack" ? crateTrimMat : brassMat,
      );
      cap.position.y = s.topY - 0.04;
      topWalkMesh = cap;
      g.add(body, cap);
    } else if (s.visual === "timber_beam") {
      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(s.halfW * 2, 0.22, s.halfD * 2),
        woodMaterial,
      );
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
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(s.halfW * 2, s.topY, s.halfD * 2),
        bodyMat,
      );
      body.position.y = s.topY * 0.5;
      body.castShadow = !isMobile;
      body.receiveShadow = true;
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(s.halfW * 2.03, 0.1, s.halfD * 2.03),
        s.visual === "crate" ? crateTrimMat : brassMat,
      );
      band.position.y = s.topY - 0.06;
      topWalkMesh = body;
      g.add(body, band);
    }

    if (topWalkMesh && Array.isArray(walkableMeshes)) {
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

  for (let idx = 0; idx < ROOFTOP_SECRET_CHESTS.length; idx += 1) {
    const spec = ROOFTOP_SECRET_CHESTS[idx];
    const g = new THREE.Group();
    g.position.set(spec.x, spec.y, spec.z);
    g.rotation.y = spec.yaw;

    const plinth = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.12, 0.88),
      brassMat,
    );
    plinth.position.y = 0.06;
    g.add(plinth);

    const fallbackChest = new THREE.Mesh(
      new THREE.BoxGeometry(0.76, 0.52, 0.54),
      brassMat,
    );
    fallbackChest.position.y = 0.36;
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

  // 异步挂载真实 GLB 描金宝箱与木箱酒桶装饰
  void (async () => {
    const [chestG, crateG, barrelG] = await Promise.all([
      loadGlbCached("world/chest_gold.glb"),
      loadGlbCached("world/crate_open.glb"),
      loadGlbCached("world/barrel.glb"),
    ]);
    if (chestG?.scene) {
      for (const entry of chestsById.values()) {
        const clone = createMergedStaticClone(THREE, chestG.scene, matPool, { castShadow: !isMobile });
        clone.scale.setScalar(0.96);
        clone.position.y = 0.12;
        entry.fallbackChest.visible = false;
        entry.chestMesh = clone;
        entry.group.add(clone);
      }
    }
    for (const st of glbMountTargets) {
      if (st.visual === "crate" && crateG?.scene) {
        const prop = createMergedStaticClone(THREE, crateG.scene, matPool, { castShadow: false });
        prop.scale.setScalar(0.68);
        prop.position.set(0.45, st.topY, -0.45);
        st.group.add(prop);
      } else if (st.visual === "barrel_stack" && barrelG?.scene) {
        const prop = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: false });
        prop.scale.setScalar(0.66);
        prop.position.set(-0.42, st.topY, 0.38);
        st.group.add(prop);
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
    update(nowSec, dt) {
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
