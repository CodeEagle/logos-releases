/**
 * 言灵大陆 · Nano Banana 2 三大主视觉原稿 1:1 真 3D 景观雕刻模块 (`web-shell/scene3d-scenic.js`)
 *
 * 严格遵循 `docs/design_mockups/SCENE_1_TO_1_SPEC.md` 与 `IMAGE_TO_3D_MODELING_SOP.md`（零 2D 背景贴片）：
 * 1. **主视角 01（雾桥运河·垂柳钓台·水底卵石滩·篝火铁釜·半木构石板屋）**：
 *    拱券契石 + 26 根雕花石栏杆 + 6 盏黄铜桥灯、4 株垂丝万缕的迎风垂柳 (`168` 缕 InstancedMesh)、
 *    220 枚河床浅滩鹅卵石与青苔河石、2 艘系泊乌篷木舟、西岸临水胡桃木钓台（双鱼桶+弯竹竿+朱红浮漂）与东岸青石板三脚铁釜暖灶 + 半木构石板瓦小屋；
 * 2. **主视角 02（八角青石广场·双层雕花涌泉·斜撑敞轩·北岸五级石阶与多尖塔王城主堡）**：
 *    深青板岩八角镶边环、双层莲瓣雕花涌泉 + 6 座盛放石花坛、广场两侧 45° 斜撑挑檐木亭与北岸中轴多尖塔王城主堡；
 * 3. **主视角 03（观星高台暮色·原木长凳围火·内透暖光双帐篷·双层圆坛浑天仪与 4 尊发光符文巨石）**：
 *    三张劈木原木长凳半环绕火塘、两顶内透暖琥珀灯火的探险帆布帐篷、双层青苔圆石坛旋转黄铜浑天仪，以及镶嵌青金双色发光言灵符文的四尊参天立石。
 */

import { buildDetailedCampfireHearth as buildDetailedCampfireHearthBase } from "./scene3d-edicts.js?v=v1.0.87-e8dd0fc";
import { createPitchedRoofGeo } from "./scene3d-materials.js?v=v1.0.87-e8dd0fc";
import { mergeStaticSubtreeByMaterial } from "./scene3d-batch.js?v=v1.0.87-e8dd0fc";

export function createScenicMasterpieces({
  THREE,
  parentGroup,
  clickableTargets,
  walkableMeshes,
  matPool,
  pavingMaterial,
  woodMaterial,
  stoneMaterial,
  archTex = null,
  glowTex,
  isMobile = false,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const mkMat = (hex, matClass = "stone", extra = {}) =>
    matPool.getStylizedMaterial(
      Object.assign(new THREE.MeshBasicMaterial({ color: hex }), {
        userData: { matClass, ...extra },
      }),
      extra,
    );

  const warmLimestoneMat = archTex?.ashlarStoneMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xeee6d6, map: archTex.ashlarStoneMap }), {
          normalMap: archTex.ashlarStoneNormal,
          userData: { matClass: "stone" },
        }),
      )
    : mkMat(0xd8ccb4, "stone");
  const mossyStoneMat = mkMat(0x7e886b, "stone");
  const darkSlateMat = archTex?.slateRoofMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xe2e8f0, map: archTex.slateRoofMap }), {
          normalMap: archTex.roofShingleNormal,
          userData: { matClass: "roof", polygonOffsetFactor: -2 },
        }),
        { polygonOffsetFactor: -2 },
      )
    : mkMat(0x47525e, "roof", { polygonOffsetFactor: -2 });
  const terracottaRoofMat = archTex?.terracottaRoofMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xf2e4dc, map: archTex.terracottaRoofMap }), {
          normalMap: archTex.roofShingleNormal,
          userData: { matClass: "roof" },
        }),
      )
    : mkMat(0xa8583b, "roof");
  const tudorWallMat = archTex?.tudorFacadeMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xf7f2e6, map: archTex.tudorFacadeMap }), {
          userData: { matClass: "stone" },
        }),
      )
    : mkMat(0xe4d8be, "stone");
  const limePlasterMat = mkMat(0xe4d8be, "stone");
  const darkTimberMat = mkMat(0x4a311e, "wood");
  const brassMetalMat = mkMat(0xd4a243, "metal");
  const wroughtIronMat = mkMat(0x283038, "metal");
  const willowLeafMat = mkMat(0x6e9440, "foliage", { windSway: true });
  const pineLeafMat = mkMat(0x2d4a34, "foliage", { windSway: true });
  const canvasTentMat = mkMat(0xcabaa0, "wood");
  const crimsonBannerMat = mkMat(0xa6362a, "roof", { windSway: true });
  const azureBannerMat = mkMat(0x285886, "roof", { windSway: true });
  const flowerGoldMat = mkMat(0xeab308, "foliage", { windSway: true });
  const flowerBlueMat = mkMat(0x60a5fa, "foliage", { windSway: true });

  const runeCyanMat = new THREE.MeshBasicMaterial({ color: 0x48f5e8 });
  const runeGoldMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const warmLanternCoreMat = new THREE.MeshBasicMaterial({ color: 0xffe49c });
  const tentWarmCoreMat = new THREE.MeshBasicMaterial({
    color: 0xffbe5c,
    transparent: true,
    opacity: 0.92,
  });
  const proxyMat = new THREE.MeshBasicMaterial();

  const dummy = new THREE.Object3D();
  const animatedSkiffs = [];
  const animatedRipples = [];
  const animatedFlames = [];
  const animatedSteam = [];
  const campOrbitCrystals = [];
  const nightLampHalos = [];
  let campArmillaryOuter = null;
  let campArmillaryInner = null;
  let campFireLight = null;
  let campRuneLight = null;
  const sharedLanternHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffd27a,
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
  });

  // =========================================================================
  // 1. 雾桥精雕石拱券、26 根雕花石栏杆与 6 盏锻铁黄铜桥灯 (View 01 & View 02 中心)
  // =========================================================================
  function buildMistbridgeArchAndBalusters() {
    const brGroup = new THREE.Group();
    root.add(brGroup);

    // 桥底半圆石拱筒壳 + 两侧 13 块放射拱券契石 (Voussoirs)
    const vaultGeo = new THREE.CylinderGeometry(3.65, 3.65, 9.15, 20, 1, true, 0, Math.PI);
    const vault = new THREE.Mesh(vaultGeo, mossyStoneMat);
    vault.rotation.z = Math.PI / 2;
    vault.scale.set(0.24, 1, 1);
    vault.position.set(0, -0.46, 0);
    vault.receiveShadow = !isMobile;
    brGroup.add(vault);

    const voussoirGeo = new THREE.BoxGeometry(0.42, 0.44, 0.72);
    const voussoirInst = new THREE.InstancedMesh(voussoirGeo, warmLimestoneMat, 26);
    voussoirInst.receiveShadow = !isMobile;
    let vIdx = 0;
    for (const sideX of [-4.56, 4.56]) {
      for (let i = 0; i < 13; i += 1) {
        const u = (i / 12) * 2 - 1;
        const ang = u * 1.18;
        const z = u * 3.85;
        const y = Math.cos(u * Math.PI * 0.5) * 0.88 - 0.16;
        dummy.position.set(sideX, y, z);
        dummy.rotation.set(ang * 0.55, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        voussoirInst.setMatrixAt(vIdx++, dummy.matrix);
      }
    }
    voussoirInst.instanceMatrix.needsUpdate = true;
    brGroup.add(voussoirInst);

    // 两侧拱曲线石栏底座、28 根车制古典花瓶石栏杆 (`LatheGeometry`) 与压顶扶手
    const mkLathe = (pts, segs) =>
      new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), segs);
    const balusterGeo = mkLathe(
      [[0, -0.31], [0.14, -0.31], [0.14, -0.24], [0.08, -0.19], [0.135, -0.05], [0.115, 0.08], [0.068, 0.19], [0.125, 0.25], [0.125, 0.31], [0, 0.31]],
      10,
    );
    const balusterInst = new THREE.InstancedMesh(balusterGeo, warmLimestoneMat, 28);
    balusterInst.castShadow = false;
    balusterInst.receiveShadow = !isMobile;
    const railGeo = new THREE.BoxGeometry(0.32, 0.14, 2.95);
    let bIdx = 0;
    for (const sideX of [-4.58, 4.58]) {
      for (let i = 0; i < 14; i += 1) {
        const z = -3.9 + (i / 13) * 7.8;
        const archY = Math.cos((z / 4.3) * Math.PI * 0.5) * 0.78;
        dummy.position.set(sideX, 0.54 + archY, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        balusterInst.setMatrixAt(bIdx++, dummy.matrix);
      }
      // 拱形压顶石栏扶手（3 段折线贴合拱背）
      for (const [segZ, segY, tiltX] of [[-2.55, 1.18, -0.18], [0.0, 1.44, 0.0], [2.55, 1.18, 0.18]]) {
        const rail = new THREE.Mesh(railGeo, warmLimestoneMat);
        rail.position.set(sideX, segY, segZ);
        rail.rotation.x = tiltX;
        rail.receiveShadow = !isMobile;
        brGroup.add(rail);
      }
    }
    balusterInst.instanceMatrix.needsUpdate = true;
    brGroup.add(balusterInst);

    // 6 座雕花桥头/桥心石望柱与车制锻铁黄铜暖光灯笼
    const bridgeLampPos = [
      [-4.62, 4.05, 0.55], [4.62, 4.05, 0.55], [-4.62, 0.0, 1.28],
      [4.62, 0.0, 1.28], [-4.62, -4.05, 0.55], [4.62, -4.05, 0.55],
    ];
    const pierInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 1.05, 0.56), warmLimestoneMat, bridgeLampPos.length);
    pierInst.receiveShadow = !isMobile;
    const postGeo = mkLathe(
      [[0, -0.46], [0.11, -0.46], [0.09, -0.34], [0.055, -0.22], [0.042, 0.34], [0.095, 0.42], [0, 0.46]],
      8,
    );
    const postInst = new THREE.InstancedMesh(postGeo, wroughtIronMat, bridgeLampPos.length);
    const cageInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.12, 0.32, 6), brassMetalMat, bridgeLampPos.length);
    const capInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.24, 0.22, 6), brassMetalMat, bridgeLampPos.length);
    const coreInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.10, 8, 8), warmLanternCoreMat, bridgeLampPos.length);
    const setInstAt = (inst, idx, x, y, z) => { dummy.position.set(x, y, z); dummy.updateMatrix(); inst.setMatrixAt(idx, dummy.matrix); };
    bridgeLampPos.forEach(([px, pz, py], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      setInstAt(pierInst, idx, px, py, pz);
      setInstAt(postInst, idx, px, py + 0.92, pz);
      setInstAt(cageInst, idx, px, py + 1.44, pz);
      setInstAt(capInst, idx, px, py + 1.68, pz);
      setInstAt(coreInst, idx, px, py + 1.42, pz);
      const halo = new THREE.Sprite(sharedLanternHaloMat);
      halo.position.set(px, py + 1.44, pz);
      halo.scale.setScalar(1.15);
      halo.visible = false;
      nightLampHalos.push(halo);
      brGroup.add(halo);
    });
    pierInst.instanceMatrix.needsUpdate = postInst.instanceMatrix.needsUpdate = cageInst.instanceMatrix.needsUpdate = capInst.instanceMatrix.needsUpdate = coreInst.instanceMatrix.needsUpdate = true;
    brGroup.add(pierInst, postInst, cageInst, capInst, coreInst);

    // 滨河石砌下水阶梯
    const stairStepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.65, 0.16, 0.38), warmLimestoneMat, 4);
    stairStepInst.receiveShadow = !isMobile;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    for (let st = 0; st < 4; st += 1) setInstAt(stairStepInst, st, -7.4, 0.04 - st * 0.11, 4.18 - st * 0.34);
    stairStepInst.instanceMatrix.needsUpdate = true;
    brGroup.add(stairStepInst);
  }

  // =========================================================================
  // 2. 垂柳树冠、西岸胡桃木临水钓台、河床鹅卵石浅滩、系泊乌篷舟与东岸青石篝火屋舍 (View 01 1:1)
  // =========================================================================
  function buildCanalWillowsPebblesAndQuayHearth() {
    const willowSpecs = [
      { x: -12.4, z: -4.75, scale: 1.24, leanX: 0.16, leanZ: 0.28 },
      { x: -16.8, z: -4.95, scale: 1.12, leanX: 0.14, leanZ: 0.22 },
      { x: -9.4, z: 5.9, scale: 1.12, leanX: 0.16, leanZ: -0.20 },
      { x: 9.8, z: 5.8, scale: 1.05, leanX: -0.14, leanZ: -0.18 },
    ];

    const frondGeo = new THREE.ConeGeometry(0.24, 2.65, 5);
    frondGeo.translate(0, -1.25, 0);
    const frondTransforms = [];

    for (const w of willowSpecs) {
      const wg = new THREE.Group();
      wg.position.set(w.x, 0, w.z);
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24 * w.scale, 0.42 * w.scale, 3.4 * w.scale, 8), darkTimberMat);
      trunk.position.set(w.leanX * 1.4, 1.65 * w.scale, w.leanZ * 1.4);
      trunk.rotation.set(w.leanZ, 0, -w.leanX);
      trunk.castShadow = !isMobile;
      wg.add(trunk);

      const limbGeo = new THREE.CylinderGeometry(0.10, 0.18, 2.0 * w.scale, 6);
      for (let b = 0; b < 4; b += 1) {
        const ang = (b / 4) * Math.PI * 2 + 0.4;
        const limb = new THREE.Mesh(limbGeo, darkTimberMat);
        limb.position.set(
          w.leanX * 2.2 + Math.cos(ang) * 0.75 * w.scale,
          3.35 * w.scale,
          w.leanZ * 2.2 + Math.sin(ang) * 0.75 * w.scale,
        );
        limb.rotation.set(Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55);
        wg.add(limb);
      }
      root.add(wg);

      const crownX = w.x + w.leanX * 2.4;
      const crownY = 4.15 * w.scale;
      const crownZ = w.z + w.leanZ * 2.5;
      for (let f = 0; f < 46; f += 1) {
        const ring = f < 16 ? 0.85 : f < 32 ? 1.65 : 2.38;
        const a = (f * 2.39996) % (Math.PI * 2);
        const rx = crownX + Math.cos(a) * ring * w.scale;
        const rz = crownZ + Math.sin(a) * ring * w.scale;
        const ry = crownY + (1.0 - ring / 2.6) * 0.85 * w.scale;
        const lenScale = (0.88 + (f % 5) * 0.14) * w.scale;
        frondTransforms.push([rx, ry, rz, 0.96 * w.scale, lenScale, a]);
      }
    }

    const frondInst = new THREE.InstancedMesh(frondGeo, willowLeafMat, frondTransforms.length);
    frondInst.castShadow = false;
    frondInst.receiveShadow = !isMobile;
    frondTransforms.forEach(([fx, fy, fz, sx, sy, yaw], idx) => {
      dummy.position.set(fx, fy, fz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(sx, sy, sx);
      dummy.updateMatrix();
      frondInst.setMatrixAt(idx, dummy.matrix);
    });
    frondInst.instanceMatrix.needsUpdate = true;
    root.add(frondInst);

    // View 01 左岸柳荫临水胡桃木栈钓台 (-11.6, -3.15, 向运河中央探出) + 南岸钓台 (-7.6, 3.65)
    const bambooMat = mkMat(0xb8862d, "wood");
    const bobberRedMat = mkMat(0xdc2626, "roof");
    const plankGeo = new THREE.BoxGeometry(2.35, 0.12, 0.34);
    const pierPostGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.25, 8);
    const rodGeo = new THREE.CylinderGeometry(0.02, 0.05, 3.15, 7);
    const bobberGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const rippleGeo = new THREE.RingGeometry(0.22, 0.34, 24);
    const pierHitGeo = new THREE.CylinderGeometry(1.35, 1.35, 2.0, 8);
    for (const [px, pz, pyaw, bobX, bobZ, spotId] of [
      [-11.6, -3.15, Math.PI, -10.55, -1.35, "pier_willow"],
      [-7.6, 3.65, 0, -6.65, 1.55, "pier_willow"],
    ]) {
      const pier = new THREE.Group();
      pier.position.set(px, 0, pz);
      pier.rotation.y = pyaw;
      const plankInst = new THREE.InstancedMesh(plankGeo, woodMaterial, 7);
      plankInst.castShadow = false;
      plankInst.receiveShadow = !isMobile;
      for (let p = 0; p < 7; p += 1) {
        dummy.position.set(0, 0.22, -1.15 + p * 0.38);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plankInst.setMatrixAt(p, dummy.matrix);
      }
      plankInst.instanceMatrix.needsUpdate = true;
      pier.add(plankInst);

      const postInst = new THREE.InstancedMesh(pierPostGeo, darkTimberMat, 4);
      [[-0.95, -1.15], [0.95, -1.15], [-0.95, 0.95], [0.95, 0.95]].forEach(([cx, cz], idx) => {
        dummy.position.set(cx, -0.12, cz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        postInst.setMatrixAt(idx, dummy.matrix);
      });
      postInst.instanceMatrix.needsUpdate = true;
      pier.add(postInst);

      for (const [bx, bz, sc] of [[-0.68, 0.35, 1.0], [-0.32, 0.68, 0.84]]) {
        const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.22 * sc, 0.18 * sc, 0.42 * sc, 10), woodMaterial);
        bucket.position.set(bx, 0.48 * sc, bz);
        pier.add(bucket);
      }
      const rod = new THREE.Mesh(rodGeo, bambooMat);
      rod.position.set(0.45, 0.96, -0.88);
      rod.rotation.set(-0.98, 0.22, 0);
      pier.add(rod);

      const bobber = new THREE.Mesh(bobberGeo, bobberRedMat);
      bobber.position.set(bobX, -0.18, bobZ);
      bobber.userData = { dynamicNode: true };
      const rippleMat = new THREE.MeshBasicMaterial({ color: 0xdcfce7, side: THREE.DoubleSide, transparent: true, opacity: 0.52 });
      const ripple = new THREE.Mesh(rippleGeo, rippleMat);
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(bobX, -0.205, bobZ);
      ripple.userData = { dynamicNode: true };
      root.add(bobber, ripple);
      animatedRipples.push({ bobber, ripple, rippleMat, phase: px * 0.1 });

      const scenicPierHit = new THREE.Mesh(pierHitGeo, proxyMat);
      scenicPierHit.position.set(0, 0.9, 0);
      scenicPierHit.layers.set(1);
      scenicPierHit.userData = { fishingSpotId: spotId };
      clickableTargets.push(scenicPierHit);
      pier.add(scenicPierHit);
      root.add(pier);
    }

    // 河床浅滩 220 枚多色调鹅卵石与青苔河石（透过清澈水体与焦散清晰可见）
    const pebbleGeo = new THREE.DodecahedronGeometry(0.28, 1);
    const pebbleInst = new THREE.InstancedMesh(pebbleGeo, mossyStoneMat, 220);
    let seed = 7719;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 220; i += 1) {
      const side = i % 2 === 0 ? 1 : -1;
      const px = -34.0 + rnd() * 72.0;
      const pz = side * (2.25 + rnd() * 1.85);
      const sc = 0.55 + rnd() * 1.45;
      dummy.position.set(px, -0.44 + (Math.abs(pz) - 2.25) * 0.11, pz);
      dummy.rotation.set(rnd() * 0.5, rnd() * Math.PI * 2, rnd() * 0.5);
      dummy.scale.set(sc * 1.25, sc * 0.52, sc);
      dummy.updateMatrix();
      pebbleInst.setMatrixAt(i, dummy.matrix);
    }
    pebbleInst.instanceMatrix.needsUpdate = true;
    root.add(pebbleInst);

    // 两艘真实流线曲肋木制小扁舟 (`ExtrudeGeometry` 双尖弧形船体 + 船舷压条 + 横座板 + 木桨 + 船头灯)
    const skiffShape = new THREE.Shape();
    skiffShape.moveTo(-1.82, 0);
    skiffShape.quadraticCurveTo(-0.85, 0.54, 0, 0.56);
    skiffShape.quadraticCurveTo(0.85, 0.54, 1.82, 0);
    skiffShape.quadraticCurveTo(0.85, -0.54, 0, -0.56);
    skiffShape.quadraticCurveTo(-0.85, -0.54, -1.82, 0);
    const skiffHullGeo = new THREE.ExtrudeGeometry(skiffShape, {
      depth: 0.30,
      bevelEnabled: true,
      bevelThickness: 0.04,
      bevelSize: 0.04,
      bevelSegments: 2,
    });
    skiffHullGeo.rotateX(Math.PI / 2);
    skiffHullGeo.translate(0, 0.14, 0);
    const thwartGeo = new THREE.BoxGeometry(0.26, 0.06, 0.92);
    const oarGeo = new THREE.BoxGeometry(2.05, 0.045, 0.11);
    const stemGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.32, 6);
    const skiffLampGeo = new THREE.SphereGeometry(0.11, 8, 8);
    for (const [sx, sz, syaw, ph] of [
      [-7.2, -1.95, 0.18, 0.5],
      [4.55, -2.05, -0.32, 2.1],
    ]) {
      const skiff = new THREE.Group();
      skiff.position.set(sx, -0.15, sz);
      skiff.rotation.y = syaw;
      skiff.userData = { dynamicNode: true };
      const hull = new THREE.Mesh(skiffHullGeo, woodMaterial);
      for (const tx of [-0.62, 0, 0.62]) {
        const thwart = new THREE.Mesh(thwartGeo, darkTimberMat);
        thwart.position.set(tx, 0.16, 0);
        skiff.add(thwart);
      }
      const oar = new THREE.Mesh(oarGeo, darkTimberMat);
      oar.position.set(-0.1, 0.21, 0.26);
      oar.rotation.y = 0.14;
      const stem = new THREE.Mesh(stemGeo, wroughtIronMat);
      stem.position.set(1.42, 0.28, 0);
      const lamp = new THREE.Mesh(skiffLampGeo, warmLanternCoreMat);
      lamp.position.set(1.42, 0.42, 0);
      skiff.add(hull, oar, stem, lamp);
      root.add(skiff);
      animatedSkiffs.push({ group: skiff, baseY: -0.15, phase: ph });
    }

    // View 01 右前景（西湾南岸 + 东湾南岸）：滨河不规则青石板晒台 + 石圈篝火三脚铁釜 + 真实二层悬挑人字山墙半木构屋舍
    for (const [ax, az, aw, ad] of [
      [-11.8, 5.25, 9.8, 5.6],
      [4.6, 7.6, 9.6, 6.8],
    ]) {
      const quayApron = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), pavingMaterial);
      quayApron.rotation.x = -Math.PI / 2;
      quayApron.position.set(ax, 0.035, az);
      quayApron.receiveShadow = !isMobile;
      quayApron.userData = { walkableGround: true };
      if (Array.isArray(walkableMeshes)) walkableMeshes.push(quayApron);
      root.add(quayApron);
    }

    buildDetailedCampfireHearth({ x: -11.4, z: 4.45, cookingSpotId: "hearth_south", stoneCount: 10 });
    buildDetailedCampfireHearth({ x: 2.15, z: 6.95, cookingSpotId: "hearth_south", stoneCount: 10 });
    for (const fl of animatedFlames) {
      if (fl.flame) fl.flame.userData = { ...fl.flame.userData, dynamicNode: true };
    }

    const cottageGableGeo = createPitchedRoofGeo(THREE, 4.35, 1.85, 3.85);
    const cottageBeamGeo = new THREE.BoxGeometry(0.15, 0.16, 0.34);
    const plinthGeo = new THREE.BoxGeometry(3.9, 0.65, 3.5);
    const lowerWallGeo = new THREE.BoxGeometry(3.6, 1.35, 3.2);
    const upperJettyGeo = new THREE.BoxGeometry(3.92, 1.55, 3.48);
    const doorFrameGeo = new THREE.BoxGeometry(0.92, 1.42, 0.16);
    const stepStoneGeo = new THREE.BoxGeometry(1.18, 0.18, 0.48);
    const ridgeBeamGeo = new THREE.BoxGeometry(0.18, 0.18, 3.96);
    const chimneyGeo = new THREE.BoxGeometry(0.62, 2.15, 0.62);
    const chimneyCapGeo = new THREE.BoxGeometry(0.78, 0.18, 0.78);
    for (const [cx, cz, cyaw, roofMat] of [
      [-8.6, 7.35, -2.52, darkSlateMat],
      [6.95, 8.15, -0.38, terracottaRoofMat],
    ]) {
      const cottage = new THREE.Group();
      cottage.position.set(cx, 0, cz);
      cottage.rotation.y = cyaw;
      const plinth = new THREE.Mesh(plinthGeo, warmLimestoneMat);
      plinth.position.y = 0.325;
      plinth.receiveShadow = !isMobile;
      const lowerWall = new THREE.Mesh(lowerWallGeo, warmLimestoneMat);
      lowerWall.position.y = 1.32;
      lowerWall.castShadow = !isMobile;
      lowerWall.receiveShadow = !isMobile;
      const upperJetty = new THREE.Mesh(upperJettyGeo, tudorWallMat);
      upperJetty.position.y = 2.75;
      upperJetty.castShadow = !isMobile;
      upperJetty.receiveShadow = !isMobile;
      for (const jx of [-1.45, -0.48, 0.48, 1.45]) {
        const corbel = new THREE.Mesh(cottageBeamGeo, darkTimberMat);
        corbel.position.set(jx, 1.92, 1.66);
        corbel.receiveShadow = !isMobile;
        cottage.add(corbel);
      }
      const doorFrame = new THREE.Mesh(doorFrameGeo, darkTimberMat);
      doorFrame.position.set(-0.88, 1.15, 1.62);
      doorFrame.receiveShadow = !isMobile;
      const stepStone = new THREE.Mesh(stepStoneGeo, mossyStoneMat);
      stepStone.position.set(-0.88, 0.12, 1.82);
      stepStone.receiveShadow = !isMobile;
      const pitchedRoof = new THREE.Mesh(cottageGableGeo, roofMat);
      pitchedRoof.position.y = 3.52;
      pitchedRoof.castShadow = !isMobile;
      pitchedRoof.receiveShadow = !isMobile;
      const ridgeBeam = new THREE.Mesh(ridgeBeamGeo, darkTimberMat);
      ridgeBeam.position.y = 5.36;
      ridgeBeam.receiveShadow = !isMobile;
      const chimney = new THREE.Mesh(chimneyGeo, warmLimestoneMat);
      chimney.position.set(1.02, 4.35, -0.72);
      chimney.receiveShadow = !isMobile;
      const chimneyCap = new THREE.Mesh(chimneyCapGeo, darkSlateMat);
      chimneyCap.position.set(1.02, 5.45, -0.72);
      chimneyCap.receiveShadow = !isMobile;
      cottage.add(plinth, lowerWall, upperJetty, doorFrame, stepStone, pitchedRoof, ridgeBeam, chimney, chimneyCap);
      root.add(cottage);
    }
  }

  function buildDetailedCampfireHearth(spotCfg) {
    buildDetailedCampfireHearthBase(
      { THREE, root, dummy, warmLimestoneMat, darkTimberMat, wroughtIronMat, mkMat, glowTex, proxyMat, clickableTargets, animatedFlames, animatedSteam },
      spotCfg,
    );
  }

  // =========================================================================
  // 3. 八角广场深青板岩环、双层雕花涌泉 + 6 石花坛、斜撑敞轩与王城阶梯主堡 (View 02 1:1)
  // =========================================================================
  function buildPlazaFountainPavilionsAndCastleKeep() {
    // 广场正八角深灰板岩镶边环 (0, 18.0, r = 9.05m)
    const octSegInst = new THREE.InstancedMesh(new THREE.BoxGeometry(7.15, 0.06, 0.58), darkSlateMat, 8);
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      dummy.position.set(Math.sin(a) * 8.85, 0.052, 18.0 + Math.cos(a) * 8.85);
      dummy.rotation.set(0, a, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      octSegInst.setMatrixAt(i, dummy.matrix);
    }
    octSegInst.instanceMatrix.needsUpdate = true;
    root.add(octSegInst);

    // 车制古典莲瓣雕花双层涌泉 (-5.2, 18.4, LatheGeometry) + 6 座盛放鲜花石花坛
    const ftn = new THREE.Group();
    ftn.position.set(-5.2, 0, 18.4);
    const ftnColGeo = new THREE.LatheGeometry(
      [[0, 0], [0.55, 0], [0.48, 0.25], [0.32, 0.52], [0.28, 1.08], [0.44, 1.32], [1.16, 1.54], [1.22, 1.72], [0.98, 1.72], [0.92, 1.58], [0.22, 1.62], [0.26, 2.02], [0.05, 2.42], [0, 2.46]].map(
        ([x, y]) => new THREE.Vector2(x, y),
      ),
      18,
    );
    const ftnSculpture = new THREE.Mesh(ftnColGeo, warmLimestoneMat);
    ftnSculpture.position.y = 0.28;
    ftnSculpture.castShadow = !isMobile;
    const upperWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.96, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.86 }),
    );
    upperWater.rotation.x = -Math.PI / 2;
    upperWater.position.y = 1.94;
    ftn.add(ftnSculpture, upperWater);

    const boxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.76, 0.38, 0.52), warmLimestoneMat, 6);
    const bushInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.30, 8, 6), willowLeafMat, 6);
    const goldBloomInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.14, 0), flowerGoldMat, 3);
    const blueBloomInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.14, 0), flowerBlueMat, 3);
    for (let p = 0; p < 6; p += 1) {
      const ang = (p / 6) * Math.PI * 2 + 0.25;
      const px = Math.cos(ang) * 2.68;
      const pz = Math.sin(ang) * 2.68;
      dummy.position.set(px, 0.19, pz);
      dummy.rotation.set(0, -ang + Math.PI / 2, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      boxInst.setMatrixAt(p, dummy.matrix);

      dummy.position.set(px, 0.44, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1.25, 0.72, 0.9);
      dummy.updateMatrix();
      bushInst.setMatrixAt(p, dummy.matrix);

      dummy.position.set(px, 0.62, pz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      if (p % 2 === 0) goldBloomInst.setMatrixAt(p >> 1, dummy.matrix);
      else blueBloomInst.setMatrixAt(p >> 1, dummy.matrix);
    }
    boxInst.instanceMatrix.needsUpdate = bushInst.instanceMatrix.needsUpdate = goldBloomInst.instanceMatrix.needsUpdate = blueBloomInst.instanceMatrix.needsUpdate = true;
    ftn.add(boxInst, bushInst, goldBloomInst, blueBloomInst);
    root.add(ftn);

    // 广场左右对称人字斜撑木构敞轩与垂挂旌旗
    const pavGableGeo = createPitchedRoofGeo(THREE, 4.25, 1.35, 3.05);
    const pavDeckGeo = new THREE.BoxGeometry(3.8, 0.22, 2.7);
    const pavPlinthGeo = new THREE.BoxGeometry(0.32, 0.28, 0.32);
    const pavColGeo = new THREE.CylinderGeometry(0.11, 0.13, 2.48, 8);
    const pavBraceGeo = new THREE.BoxGeometry(0.12, 0.72, 0.12);
    const pavRidgeGeo = new THREE.BoxGeometry(0.18, 0.16, 3.12);
    const pavBannerGeo = new THREE.BoxGeometry(0.46, 1.25, 0.04);
    for (const [px, pz, pyaw, roofMat, bannerMat] of [
      [-8.35, 18.2, 1.48, terracottaRoofMat, crimsonBannerMat],
      [8.35, 18.2, -1.48, darkSlateMat, azureBannerMat],
    ]) {
      const pav = new THREE.Group();
      pav.position.set(px, 0, pz);
      pav.rotation.y = pyaw;
      const deck = new THREE.Mesh(pavDeckGeo, warmLimestoneMat);
      deck.position.y = 0.11;
      deck.receiveShadow = !isMobile;
      pav.add(deck);
      for (const [cx, cz] of [[-1.55, -1.0], [1.55, -1.0], [-1.55, 1.0], [1.55, 1.0]]) {
        const plinth = new THREE.Mesh(pavPlinthGeo, mossyStoneMat);
        plinth.position.set(cx, 0.26, cz);
        plinth.receiveShadow = !isMobile;
        const col = new THREE.Mesh(pavColGeo, darkTimberMat);
        col.position.set(cx, 1.48, cz);
        col.castShadow = !isMobile;
        col.receiveShadow = !isMobile;
        const brace = new THREE.Mesh(pavBraceGeo, darkTimberMat);
        brace.position.set(cx * 0.78, 2.28, cz);
        brace.rotation.z = cx > 0 ? 0.68 : -0.68;
        brace.receiveShadow = !isMobile;
        pav.add(plinth, col, brace);
      }
      const roof = new THREE.Mesh(pavGableGeo, roofMat);
      roof.position.y = 2.68;
      roof.castShadow = !isMobile;
      roof.receiveShadow = !isMobile;
      const ridge = new THREE.Mesh(pavRidgeGeo, darkTimberMat);
      ridge.position.y = 4.04;
      ridge.receiveShadow = !isMobile;
      const banner = new THREE.Mesh(pavBannerGeo, bannerMat);
      banner.position.set(0, 1.88, 1.04);
      banner.userData = { keepUnmerged: true };
      pav.add(roof, ridge, banner);
      root.add(pav);
    }

    // 北岸中轴五级礼仪青石大台阶 + 多翼哥特玫瑰窗钟楼王城主堡 (0, -27.8)
    const stepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.14, 1.45), warmLimestoneMat, 5);
    stepInst.receiveShadow = !isMobile;
    for (let s = 0; s < 5; s += 1) {
      dummy.position.set(0, 0.07 + s * 0.08, -19.2 - s * 1.15);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(7.6 - s * 0.35, 1, 1);
      dummy.updateMatrix();
      stepInst.setMatrixAt(s, dummy.matrix);
    }
    stepInst.instanceMatrix.needsUpdate = true;
    root.add(stepInst);

    const keep = new THREE.Group();
    keep.position.set(0, 0.42, -27.8);
    const keepNaveRoofGeo = createPitchedRoofGeo(THREE, 7.65, 2.45, 5.85);
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.8, 5.4), warmLimestoneMat);
    mainHall.position.y = 3.4;
    mainHall.castShadow = mainHall.receiveShadow = !isMobile;
    const mainNaveRoof = new THREE.Mesh(keepNaveRoofGeo, darkSlateMat);
    mainNaveRoof.position.y = 6.75;
    mainNaveRoof.castShadow = mainNaveRoof.receiveShadow = !isMobile;
    const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(4.0, 5.2, 3.8), warmLimestoneMat);
    upperKeep.position.y = 8.9;
    upperKeep.castShadow = upperKeep.receiveShadow = !isMobile;
    const centralSpire = new THREE.Mesh(new THREE.ConeGeometry(2.55, 5.6, 8), darkSlateMat);
    centralSpire.position.y = 14.2;
    centralSpire.castShadow = centralSpire.receiveShadow = !isMobile;
    const spireFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 1.45, 6), brassMetalMat);
    spireFinial.position.y = 17.5;
    keep.add(mainHall, mainNaveRoof, upperKeep, centralSpire, spireFinial);

    // 对称侧翼议事厅 + 人字板岩屋顶
    const wingRoofGeo = createPitchedRoofGeo(THREE, 3.6, 1.45, 3.9);
    const wingGeo = new THREE.BoxGeometry(3.2, 4.6, 3.6);
    for (const wx of [-5.2, 5.2]) {
      const wing = new THREE.Mesh(wingGeo, warmLimestoneMat);
      wing.position.set(wx, 2.3, -0.35);
      wing.castShadow = wing.receiveShadow = !isMobile;
      const wRoof = new THREE.Mesh(wingRoofGeo, darkSlateMat);
      wRoof.position.set(wx, 4.6, -0.35);
      wRoof.castShadow = wRoof.receiveShadow = !isMobile;
      keep.add(wing, wRoof);
    }

    // 哥特正门拱门吊闸 + 玫瑰花窗 + 中轴公会大钟盘
    const addM = (parent, geo, mat, x, y, z) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      parent.add(m);
      return m;
    };
    addM(keep, new THREE.BoxGeometry(2.65, 3.25, 0.55), mossyStoneMat, 0, 1.62, 2.66);
    addM(keep, new THREE.BoxGeometry(1.92, 2.55, 0.16), darkTimberMat, 0, 1.32, 2.70);
    addM(keep, new THREE.BoxGeometry(1.88, 2.55, 0.22), wroughtIronMat, 0, 1.92, 2.78);
    addM(keep, new THREE.BoxGeometry(0.58, 0.52, 0.62), brassMetalMat, 0, 3.22, 2.78);
    addM(keep, new THREE.TorusGeometry(0.82, 0.12, 8, 20), brassMetalMat, 0, 5.15, 2.74);
    addM(keep, new THREE.CircleGeometry(0.74, 20), warmLanternCoreMat, 0, 5.15, 2.71);
    addM(keep, new THREE.TorusGeometry(0.88, 0.11, 8, 24), brassMetalMat, 0, 9.55, 1.94);
    addM(keep, new THREE.CircleGeometry(0.82, 24), limePlasterMat, 0, 9.55, 1.92);
    addM(keep, new THREE.BoxGeometry(0.08, 0.58, 0.06), wroughtIronMat, 0, 9.72, 1.96);
    addM(keep, new THREE.BoxGeometry(0.42, 1.85, 0.06), azureBannerMat, -1.68, 2.45, 2.78);
    addM(keep, new THREE.BoxGeometry(0.42, 1.85, 0.06), crimsonBannerMat, 1.68, 2.45, 2.78);

    const buttressCoords = [[-3.55, 2.65], [3.55, 2.65], [-3.55, -2.65], [3.55, -2.65]];
    const buttressInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.68, 5.8, 0.68), mossyStoneMat, 4);
    buttressCoords.forEach(([bx, bz], idx) => {
      dummy.position.set(bx, 2.9, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      buttressInst.setMatrixAt(idx, dummy.matrix);
    });
    buttressInst.instanceMatrix.needsUpdate = true;
    keep.add(buttressInst);

    const merlonInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.55, 0.65, 0.45), warmLimestoneMat, 14);
    let mIdx = 0;
    for (let i = 0; i < 6; i += 1) {
      dummy.position.set(-2.5 + i * 1.0, 7.08, 2.55);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(mIdx++, dummy.matrix);
    }
    for (let i = 0; i < 4; i += 1) {
      dummy.position.set(-1.65 + i * 1.1, 11.72, 1.88);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(mIdx++, dummy.matrix);
      dummy.position.set(-1.65 + i * 1.1, 11.72, -1.88);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(mIdx++, dummy.matrix);
    }
    merlonInst.instanceMatrix.needsUpdate = true;
    keep.add(merlonInst);

    const lancetInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 1.05, 0.14), warmLanternCoreMat, 6);
    [[-1.85, 4.75, 2.72], [1.85, 4.75, 2.72], [-1.05, 8.65, 2.02], [1.05, 8.65, 2.02], [-3.4, 6.25, 1.98], [3.4, 6.25, 1.98]].forEach(([wx, wy, wz], idx) => {
      dummy.position.set(wx, wy, wz);
      dummy.updateMatrix();
      lancetInst.setMatrixAt(idx, dummy.matrix);
    });
    lancetInst.instanceMatrix.needsUpdate = true;
    keep.add(lancetInst);

    const turretGeo = new THREE.CylinderGeometry(1.15, 1.28, 8.8, 10);
    const corbelGeo = new THREE.CylinderGeometry(1.38, 1.18, 0.55, 10);
    const spireGeo = new THREE.ConeGeometry(1.42, 3.6, 10);
    const tFinialGeo = new THREE.SphereGeometry(0.18, 8, 6);
    for (const sx of [-3.4, 3.4]) {
      const turret = new THREE.Mesh(turretGeo, warmLimestoneMat);
      turret.position.set(sx, 4.4, 0.8);
      turret.castShadow = turret.receiveShadow = !isMobile;
      const corbel = new THREE.Mesh(corbelGeo, mossyStoneMat);
      corbel.position.set(sx, 8.65, 0.8);
      corbel.receiveShadow = !isMobile;
      const spire = new THREE.Mesh(spireGeo, darkSlateMat);
      spire.position.set(sx, 10.5, 0.8);
      spire.castShadow = spire.receiveShadow = !isMobile;
      const tFinial = new THREE.Mesh(tFinialGeo, brassMetalMat);
      tFinial.position.set(sx, 12.35, 0.8);
      keep.add(turret, corbel, spire, tFinial);
    }
    root.add(keep);
  }

  // =========================================================================
  // 4. 观星营地暮色：原木长凳围火、内透暖光双帐篷、圆石坛浑天仪与 4 尊发光符文巨石 (View 03 1:1)
  // =========================================================================
  function buildStargazerCampRunesAndTents() {
    // 围绕 hearth_camp (28.2, -39.6) 的三张劈木原木长凳与柴薪堆
    const benchSeatGeo = new THREE.BoxGeometry(1.75, 0.14, 0.44);
    const benchLegGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.38, 7);
    for (const [bx, bz, byaw] of [[26.35, -38.35, 0.62], [28.2, -37.45, 0.0], [30.05, -38.35, -0.62]]) {
      const bench = new THREE.Group();
      bench.position.set(bx, 0, bz);
      bench.rotation.y = byaw;
      const seat = new THREE.Mesh(benchSeatGeo, woodMaterial);
      seat.position.y = 0.42;
      seat.castShadow = seat.receiveShadow = !isMobile;
      const legL = new THREE.Mesh(benchLegGeo, darkTimberMat);
      legL.position.set(-0.62, 0.19, 0);
      legL.receiveShadow = !isMobile;
      const legR = legL.clone();
      legR.position.x = 0.62;
      bench.add(seat, legL, legR);
      root.add(bench);
    }
    if (!isMobile) {
      campFireLight = new THREE.PointLight(0xff9838, 3.8, 16, 1.5);
      campFireLight.position.set(28.2, 1.25, -39.6);
      root.add(campFireLight);
    }

    // 两顶内透暖琥珀灯火的 A 字帆布探险帐篷 (24.6, -39.1) & (27.1, -43.5)
    const tentHaloMat = new THREE.SpriteMaterial({
      map: glowTex, color: 0xffc46b, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending,
    });
    for (const [tx, tz, tyaw, sc] of [[24.6, -39.1, 0.52, 1.12], [27.1, -43.5, 0.12, 1.02]]) {
      const tent = new THREE.Group();
      tent.position.set(tx, 0, tz);
      tent.rotation.y = tyaw;
      const prism = new THREE.Mesh(new THREE.ConeGeometry(1.55 * sc, 2.25 * sc, 4), canvasTentMat);
      prism.position.y = 1.12 * sc;
      prism.rotation.y = Math.PI / 4;
      prism.scale.set(1.05, 1, 1.48);
      prism.castShadow = prism.receiveShadow = !isMobile;
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.75 * sc, 6), darkTimberMat);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.y = 2.02 * sc;
      ridge.receiveShadow = !isMobile;
      const warmDoor = new THREE.Mesh(new THREE.ConeGeometry(0.72 * sc, 1.38 * sc, 3), tentWarmCoreMat);
      warmDoor.position.set(0, 0.68 * sc, 1.18 * sc);
      const lanternHalo = new THREE.Sprite(tentHaloMat);
      lanternHalo.position.set(0, 0.85 * sc, 1.28 * sc);
      lanternHalo.scale.setScalar(1.55 * sc);
      lanternHalo.visible = false;
      nightLampHalos.push(lanternHalo);
      tent.add(prism, ridge, warmDoor, lanternHalo);
      root.add(tent);
    }

    // 右侧双层青苔圆石祭坛 + 多环旋转黄铜浑天仪 + 4 尊发光青金符文参天立石 (32.2, -40.8)
    const dais = new THREE.Group();
    dais.position.set(32.2, 0, -40.8);
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.28, 20), mossyStoneMat);
    tier1.position.y = 0.14;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.92, 0.30, 20), warmLimestoneMat);
    tier2.position.y = 0.42;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.92, 12), warmLimestoneMat);
    pillar.position.y = 1.02;
    tier1.receiveShadow = tier2.receiveShadow = pillar.receiveShadow = !isMobile;

    campArmillaryOuter = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.055, 10, 28), brassMetalMat);
    campArmillaryOuter.position.y = 2.02;
    campArmillaryOuter.userData = { dynamicNode: true };
    campArmillaryInner = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 10, 24), brassMetalMat);
    campArmillaryInner.position.y = 2.02;
    campArmillaryInner.userData = { dynamicNode: true };
    const zodiacRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.04, 6, 28), brassMetalMat);
    zodiacRing.rotation.x = Math.PI / 2;
    zodiacRing.position.y = 0.58;
    const coreStar = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), runeGoldMat);
    coreStar.position.y = 2.02;
    dais.add(tier1, tier2, pillar, zodiacRing, campArmillaryOuter, campArmillaryInner, coreStar);

    const orbitCryGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let c = 0; c < 6; c += 1) {
      const cry = new THREE.Mesh(orbitCryGeo, c % 2 === 0 ? runeCyanMat : runeGoldMat);
      cry.userData = { dynamicNode: true };
      dais.add(cry);
      campOrbitCrystals.push({ mesh: cry, phase: (c / 6) * Math.PI * 2 });
    }

    const runeRingGeo = new THREE.TorusGeometry(0.18, 0.026, 6, 16);
    for (const [mx, mz, mh, myaw, isCyan] of [
      [-1.65, -1.55, 2.95, 0.28, true], [0.35, -2.25, 3.55, -0.15, false],
      [1.95, -0.85, 3.25, -0.48, true], [1.45, 1.45, 2.65, -0.85, true],
    ]) {
      const menhir = new THREE.Group();
      menhir.position.set(mx, 0.14, mz);
      menhir.rotation.y = myaw;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, mh, 6), mossyStoneMat);
      body.position.y = mh * 0.5;
      body.scale.set(1.18, 1, 0.76);
      body.castShadow = body.receiveShadow = !isMobile;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.55, 6), mossyStoneMat);
      cap.position.y = mh + 0.26;
      cap.scale.set(1.18, 1, 0.76);
      cap.receiveShadow = !isMobile;
      menhir.add(body, cap);

      const rMat = isCyan ? runeCyanMat : runeGoldMat;
      for (let r = 0; r < 4; r += 1) {
        const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.22 - (r % 2) * 0.06, 0.09, 0.04), rMat);
        glyph.position.set(((r % 2) - 0.5) * 0.1, 0.65 + r * 0.52, 0.39);
        glyph.rotation.z = (r - 1.5) * 0.22;
        menhir.add(glyph);
      }
      const runeRing = new THREE.Mesh(runeRingGeo, runeCyanMat);
      runeRing.position.set(0, mh * 0.62, 0.40);
      menhir.add(runeRing);
      dais.add(menhir);
    }

    if (!isMobile) {
      campRuneLight = new THREE.PointLight(0x38f2e6, 2.4, 12, 1.6);
      campRuneLight.position.set(0.6, 2.2, -0.4);
      dais.add(campRuneLight);
    }
    root.add(dais);

    // 观星台背景高耸雪松剪影群（InstancedMesh 合批）
    const pineSpecs = [[22.2, -41.8, 1.35], [23.8, -45.6, 1.52], [35.8, -44.6, 1.44], [36.6, -39.8, 1.28]];
    const pTrunkInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 7), darkTimberMat, pineSpecs.length);
    const pConeInst = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), pineLeafMat, pineSpecs.length * 3);
    pConeInst.castShadow = !isMobile;
    pineSpecs.forEach(([px, pz, ps], i) => {
      dummy.position.set(px, 1.1 * ps, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(ps, ps, ps);
      dummy.updateMatrix();
      pTrunkInst.setMatrixAt(i, dummy.matrix);
      for (let t = 0; t < 3; t += 1) {
        dummy.position.set(px, (2.2 + t * 1.35) * ps, pz);
        dummy.scale.set((1.65 - t * 0.36) * ps, (2.4 - t * 0.35) * ps, (1.65 - t * 0.36) * ps);
        dummy.updateMatrix();
        pConeInst.setMatrixAt(i * 3 + t, dummy.matrix);
      }
    });
    pTrunkInst.instanceMatrix.needsUpdate = pConeInst.instanceMatrix.needsUpdate = true;
    root.add(pTrunkInst, pConeInst);
  }

  buildMistbridgeArchAndBalusters();
  buildCanalWillowsPebblesAndQuayHearth();
  buildPlazaFountainPavilionsAndCastleKeep();
  buildStargazerCampRunesAndTents();
  mergeStaticSubtreeByMaterial(THREE, root);

  return {
    group: root,
    update(nowSec, windowGlow = 0) {
      const showNightHalos = windowGlow > 0.04;
      for (let i = 0; i < nightLampHalos.length; i += 1) {
        nightLampHalos[i].visible = showNightHalos;
      }
      for (const sk of animatedSkiffs) {
        sk.group.position.y = sk.baseY + Math.sin(nowSec * 1.75 + sk.phase) * 0.036;
        sk.group.rotation.z = Math.sin(nowSec * 1.25 + sk.phase) * 0.028;
      }
      for (const rp of animatedRipples) {
        rp.bobber.position.y = -0.18 + Math.sin(nowSec * 3.1 + rp.phase) * 0.03;
        const u = (nowSec * 0.55 + rp.phase) % 1;
        rp.ripple.scale.setScalar(0.8 + u * 2.2);
        rp.rippleMat.opacity = (1 - u) * 0.52;
      }
      for (const fl of animatedFlames) {
        const flick = 0.86 + 0.18 * Math.sin(nowSec * 9.2 + fl.phase) + 0.08 * Math.cos(nowSec * 14.3);
        fl.flame.scale.set(0.94 + 0.08 * Math.sin(nowSec * 6.8), flick, 0.94 + 0.08 * Math.cos(nowSec * 7.2));
        fl.glow.scale.setScalar(1.75 + flick * 0.32);
      }
      for (const st of animatedSteam) {
        const u = (nowSec * 0.46 + st.offset + st.phase) % 1;
        st.sprite.position.y = 0.98 + u * 1.32;
        st.sprite.position.x = Math.sin(nowSec * 2.0 + u * 4.0) * 0.11;
        st.sprite.scale.setScalar(0.44 + u * 0.62);
        st.mat.opacity = Math.sin(u * Math.PI) * 0.34;
      }
      if (campArmillaryOuter && campArmillaryInner) {
        campArmillaryOuter.rotation.y = nowSec * 0.45;
        campArmillaryInner.rotation.x = 0.45 + nowSec * 0.68;
        campArmillaryInner.rotation.z = nowSec * 0.32;
      }
      for (const orb of campOrbitCrystals) {
        const a = nowSec * 0.72 + orb.phase;
        orb.mesh.position.set(Math.cos(a) * 1.45, 2.02 + Math.sin(nowSec * 1.6 + orb.phase) * 0.22, Math.sin(a) * 1.45);
        orb.mesh.rotation.y = nowSec * 1.4;
      }
      if (campFireLight) {
        campFireLight.intensity = 2.6 + windowGlow * 2.2 + Math.sin(nowSec * 8.4) * 0.35;
      }
      if (campRuneLight) {
        campRuneLight.intensity = 1.4 + windowGlow * 2.0 + Math.sin(nowSec * 2.8) * 0.3;
      }
    },
  };
}
