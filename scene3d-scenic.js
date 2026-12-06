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

import { addInstancedProto, createMergedStaticClone } from "./scene3d-actors.js?v=v1.0.101-e14d0fe";
import { createPitchedRoofGeo } from "./scene3d-materials.js?v=v1.0.101-e14d0fe";
import { mergeStaticSubtreeByMaterial } from "./scene3d-batch.js?v=v1.0.101-e14d0fe";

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
  loadGlbCached = null,
  registerStaticHeroGroup = null,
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
  const canvasTentMat = mkMat(0xcabaa0, "wood");
  const crimsonBannerMat = mkMat(0xa6362a, "roof", { windSway: true });
  const azureBannerMat = mkMat(0x285886, "roof", { windSway: true });
  const flowerGoldMat = mkMat(0xeab308, "foliage", { windSway: true });
  const flowerBlueMat = mkMat(0x60a5fa, "foliage", { windSway: true });
  const flameGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff8c24,
    transparent: true,
    opacity: 0.85,
    blending: THREE.AdditiveBlending,
  });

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
  // 1. 雾桥滨河石砌下水阶梯与夜景灯笼晕影（桥体改用精雕 GLB canal_arch_bridge_hero.glb）
  // =========================================================================
  function buildMistbridgeArchAndBalusters() {
    const brGroup = new THREE.Group();
    root.add(brGroup);
    const bridgeLampPos = [
      [-4.1, 4.9, 1.35], [4.1, 4.9, 1.35], [-4.1, -4.9, 1.35], [4.1, -4.9, 1.35],
    ];
    for (const [px, pz, py] of bridgeLampPos) {
      const halo = new THREE.Sprite(sharedLanternHaloMat);
      halo.position.set(px, py + 0.65, pz);
      halo.scale.setScalar(1.05);
      halo.visible = false;
      nightLampHalos.push(halo);
      brGroup.add(halo);
    }

    const stairStepInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.65, 0.16, 0.38), warmLimestoneMat, 4);
    stairStepInst.receiveShadow = !isMobile;
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    for (let st = 0; st < 4; st += 1) {
      dummy.position.set(-7.4, 0.04 - st * 0.11, 4.18 - st * 0.34);
      dummy.updateMatrix();
      stairStepInst.setMatrixAt(st, dummy.matrix);
    }
    stairStepInst.instanceMatrix.needsUpdate = true;
    brGroup.add(stairStepInst);

    // 实体暖灰岩拱券腹墙托座：紧贴 hero 拱桥两侧翼面承托拱顶楔石
    const spandrelInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.46, 1, 0.92), warmLimestoneMat, 18);
    spandrelInst.castShadow = !isMobile;
    spandrelInst.receiveShadow = !isMobile;
    let spIdx = 0;
    for (const sx of [-3.82, 3.82]) {
      for (let i = 0; i < 9; i += 1) {
        const z = -3.4 + i * 0.85;
        const t = 1.0 - Math.min(1, Math.abs(z) / 3.9);
        const h = 0.72 - t * 0.30;
        const cy = 0.24 * Math.sin(t * Math.PI * 0.5) + 0.06;
        dummy.position.set(sx, cy, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        spandrelInst.setMatrixAt(spIdx++, dummy.matrix);
      }
    }
    spandrelInst.instanceMatrix.needsUpdate = true;
    brGroup.add(spandrelInst);
  }

  // =========================================================================
  // 2. 西岸胡桃木临水钓台、河床鹅卵石浅滩、英雄 GLB 柳树/乌篷舟/篝火与民居 (View 01 1:1)
  // =========================================================================
  function buildCanalWillowsPebblesAndQuayHearth() {
    const bambooMat = mkMat(0xb8862d, "wood");
    const bobberRedMat = mkMat(0xdc2626, "roof");
    const plankGeo = new THREE.BoxGeometry(2.35, 0.12, 0.34);
    const pierPostGeo = new THREE.CylinderGeometry(0.11, 0.12, 1.25, 8);
    const rodGeo = new THREE.CylinderGeometry(0.02, 0.05, 3.15, 7);
    const bobberGeo = new THREE.SphereGeometry(0.11, 10, 10);
    const rippleGeo = new THREE.RingGeometry(0.26, 0.31, 24);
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
      const rippleMat = new THREE.MeshBasicMaterial({ color: 0x99f6e4, side: THREE.DoubleSide, transparent: true, opacity: 0.26, depthWrite: false });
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

    buildDetailedCampfireHearth({ x: -11.4, z: 4.45, cookingSpotId: "hearth_south" });
    buildDetailedCampfireHearth({ x: 5.45, z: 6.95, cookingSpotId: "hearth_south" });
  }

  function buildDetailedCampfireHearth({ x, z, cookingSpotId }) {
    const hg = new THREE.Group();
    hg.position.set(x, 0, z);
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.52, 8), flameGlowMat);
    flame.position.y = 0.34;
    flame.userData = { dynamicNode: true };
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffb347,
        transparent: true,
        opacity: 0.78,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.y = 0.48;
    glow.scale.setScalar(1.85);
    const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff8eb, transparent: true, opacity: 0.28 });
    const sp = new THREE.Sprite(sm);
    sp.position.y = 1.15;
    sp.scale.setScalar(0.58);
    hg.add(flame, glow, sp);
    animatedFlames.push({ flame, glow, phase: x * 0.3 });
    animatedSteam.push({ sprite: sp, mat: sm, offset: 0.15, phase: z * 0.2 });
    if (cookingSpotId) {
      const hit = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.0, 8), proxyMat);
      hit.position.y = 0.95;
      hit.layers.set(1);
      hit.userData = { cookingSpotId };
      clickableTargets.push(hit);
      hg.add(hit);
    }
    root.add(hg);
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

    // 北岸中轴五级礼仪青石大台阶 + 王城主堡三角山墙实体填充 + 礼仪石栏花坛护廊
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

    const keepGable = new THREE.Mesh(createPitchedRoofGeo(THREE, 6.8, 2.55, 4.6), warmLimestoneMat);
    keepGable.position.set(0, 7.55, -27.7);
    const keepCornice = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.24, 4.9), darkSlateMat);
    keepCornice.position.set(0, 7.48, -27.7);
    root.add(keepGable, keepCornice);

    const balRailInst = new THREE.InstancedMesh(new THREE.BoxGeometry(5.2, 0.56, 0.36), warmLimestoneMat, 2);
    const balHedgeInst = new THREE.InstancedMesh(new THREE.BoxGeometry(4.8, 0.42, 0.58), willowLeafMat, 2);
    [[-7.6, -16.8], [7.6, -16.8]].forEach(([bx, bz], i) => {
      dummy.position.set(bx, 0.32, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      balRailInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(bx, 0.24, bz + 0.58);
      dummy.updateMatrix();
      balHedgeInst.setMatrixAt(i, dummy.matrix);
    });
    balRailInst.instanceMatrix.needsUpdate = balHedgeInst.instanceMatrix.needsUpdate = true;
    root.add(balRailInst, balHedgeInst);

    const plazaCorners = [[-5.8, 12.6], [5.8, 12.6], [-5.8, 23.4], [5.8, 23.4]];
    const cPlanterInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.95, 0.42, 0.95), warmLimestoneMat, 4);
    const cShrubInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.36, 8, 6), willowLeafMat, 4);
    const cBloomInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.15, 0), flowerGoldMat, 4);
    plazaCorners.forEach(([px, pz], i) => {
      dummy.position.set(px, 0.21, pz);
      dummy.rotation.set(0, Math.PI / 4, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cPlanterInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 0.50, pz);
      dummy.scale.set(1.15, 0.72, 1.15);
      dummy.updateMatrix();
      cShrubInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(px, 0.68, pz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      cBloomInst.setMatrixAt(i, dummy.matrix);
    });
    cPlanterInst.instanceMatrix.needsUpdate = cShrubInst.instanceMatrix.needsUpdate = cBloomInst.instanceMatrix.needsUpdate = true;
    root.add(cPlanterInst, cShrubInst, cBloomInst);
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

    // 观星北崖低矮青苔矮墙与火塘劈木柴薪垛
    const campWallInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.55, 0.56, 0.44), mossyStoneMat, 5);
    for (let w = 0; w < 5; w += 1) {
      dummy.position.set(24.0 + w * 2.85, 0.28, -50.8 + Math.abs(w - 2) * 0.35);
      dummy.rotation.set(0, (w - 2) * 0.08, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      campWallInst.setMatrixAt(w, dummy.matrix);
    }
    campWallInst.instanceMatrix.needsUpdate = true;
    const logGeo = new THREE.CylinderGeometry(0.08, 0.09, 0.72, 6);
    const logInst = new THREE.InstancedMesh(logGeo, darkTimberMat, 3);
    [[29.8, 0.09, -40.2, 0.4], [29.92, 0.09, -40.38, 0.5], [29.86, 0.22, -40.29, 0.45]].forEach(([lx, ly, lz, ry], i) => {
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(Math.PI / 2, ry, 0.2);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      logInst.setMatrixAt(i, dummy.matrix);
    });
    logInst.instanceMatrix.needsUpdate = true;
    root.add(campWallInst, logInst);
  }

  buildMistbridgeArchAndBalusters();
  buildCanalWillowsPebblesAndQuayHearth();
  buildPlazaFountainPavilionsAndCastleKeep();
  buildStargazerCampRunesAndTents();
  mergeStaticSubtreeByMaterial(THREE, root);

  if (loadGlbCached) {
    void (async () => {
      const [
        bridgeG,
        citadelG,
        willowG,
        skiffG,
        hearthG,
        pineG,
      ] = await Promise.all([
        loadGlbCached("world/canal_arch_bridge_hero.glb"),
        loadGlbCached("world/guild_citadel_hero.glb"),
        loadGlbCached("world/weeping_willow_hero.glb"),
        loadGlbCached("world/canal_skiff_hero.glb"),
        loadGlbCached("world/campfire_cauldron_hero.glb"),
        loadGlbCached("world/tree_pine.glb"),
      ]);

      const asyncHeroGroup = new THREE.Group();

      if (bridgeG?.scene) {
        const b = createMergedStaticClone(THREE, bridgeG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        b.scale.set(1.20, 1.0, 0.94);
        asyncHeroGroup.add(b);
      }
      if (citadelG?.scene) {
        const c = createMergedStaticClone(THREE, citadelG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        c.position.set(0, 0.35, -27.2);
        c.scale.setScalar(0.86);
        asyncHeroGroup.add(c);
      }
      if (hearthG?.scene) {
        for (const [hx, hz, hyaw] of [[-11.4, 4.45, 0.3], [5.45, 6.95, 1.1]]) {
          const h = createMergedStaticClone(THREE, hearthG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
          h.position.set(hx, 0, hz);
          h.rotation.y = hyaw;
          asyncHeroGroup.add(h);
        }
      }
      if (skiffG?.scene) {
        for (const [sx, sz, syaw] of [[-7.2, -1.95, 0.18], [4.55, -2.05, -0.32]]) {
          const sk = createMergedStaticClone(THREE, skiffG.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
          sk.position.set(sx, -0.18, sz);
          sk.rotation.y = Math.PI * 0.5 + syaw;
          asyncHeroGroup.add(sk);
        }
      }
      if (asyncHeroGroup.children.length > 0) {
        if (registerStaticHeroGroup) {
          registerStaticHeroGroup(asyncHeroGroup);
        } else {
          root.add(asyncHeroGroup);
          mergeStaticSubtreeByMaterial(THREE, asyncHeroGroup, { disposeMerged: false });
        }
      }

      if (willowG?.scene) {
        addInstancedProto(
          THREE,
          root,
          willowG.scene,
          [
            [-12.6, 0, -4.75, 1.12, 0.45, 0.98, 1.12],
            [-17.4, 0, -4.95, 1.08, 1.85, 0.95, 1.08],
            [-12.8, 0, 4.95, 1.10, -0.55, 0.96, 1.10],
            [11.4, 0, 4.95, 1.06, 2.35, 0.94, 1.06],
            [18.5, 0, -4.95, 1.05, 0.8, 0.94, 1.05],
            [23.8, 0, 4.95, 1.02, 2.1, 0.92, 1.02],
            [34.2, 0, -4.95, 1.12, 1.4, 0.98, 1.12],
            [38.5, 0, 4.95, 1.06, -0.7, 0.94, 1.06],
          ],
          matPool,
          false,
          true,
        );
      }
      if (pineG?.scene) {
        addInstancedProto(
          THREE,
          root,
          pineG.scene,
          [
            [18.2, 0, -44.6, 1.35, 0.2],
            [26.2, 0, -52.6, 1.48, 1.1],
            [35.8, 0, -44.6, 1.44, 2.2],
            [36.6, 0, -39.8, 1.28, 0.7],
            [16.5, 0, -54.2, 1.65, 0.5],
            [29.5, 0, -56.4, 1.72, 1.8],
            [40.8, 0, -52.8, 1.58, 2.5],
          ],
          matPool,
          false,
          true,
        );
      }
    })();
  }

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
