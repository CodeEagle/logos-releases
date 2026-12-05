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

export function createScenicMasterpieces({
  THREE,
  parentGroup,
  clickableTargets,
  walkableMeshes,
  matPool,
  pavingMaterial,
  woodMaterial,
  stoneMaterial,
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

  const warmLimestoneMat = mkMat(0xd8ccb4, "stone");
  const mossyStoneMat = mkMat(0x7e886b, "stone");
  const darkSlateMat = mkMat(0x47525e, "roof", { polygonOffsetFactor: -2 });
  const terracottaRoofMat = mkMat(0xa8583b, "roof");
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
    vault.scale.set(1, 0.34, 1);
    vault.position.set(0, -0.52, 0);
    brGroup.add(vault);

    const voussoirGeo = new THREE.BoxGeometry(0.42, 0.44, 0.72);
    const voussoirInst = new THREE.InstancedMesh(voussoirGeo, warmLimestoneMat, 26);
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

    // 两侧拱曲线石栏底座、26 根车制宝瓶石栏杆与压顶扶手
    const balusterGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.62, 8);
    const balusterInst = new THREE.InstancedMesh(balusterGeo, warmLimestoneMat, 28);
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
      for (const [segZ, segY, tiltX] of [
        [-2.55, 1.18, -0.18],
        [0.0, 1.44, 0.0],
        [2.55, 1.18, 0.18],
      ]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 2.95), warmLimestoneMat);
        rail.position.set(sideX, segY, segZ);
        rail.rotation.x = tiltX;
        brGroup.add(rail);
      }
    }
    balusterInst.instanceMatrix.needsUpdate = true;
    brGroup.add(balusterInst);

    // 6 座雕花桥头/桥心石望柱与锻铁黄铜暖光灯笼（InstancedMesh 批处理降 Draw Calls）
    const bridgeLampPos = [
      [-4.62, 4.05, 0.55],
      [4.62, 4.05, 0.55],
      [-4.62, 0.0, 1.28],
      [4.62, 0.0, 1.28],
      [-4.62, -4.05, 0.55],
      [4.62, -4.05, 0.55],
    ];
    const pierInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.56, 1.05, 0.56), warmLimestoneMat, bridgeLampPos.length);
    const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.92, 6), wroughtIronMat, bridgeLampPos.length);
    const cageInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.34, 6), brassMetalMat, bridgeLampPos.length);
    const coreInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.10, 8, 8), warmLanternCoreMat, bridgeLampPos.length);
    bridgeLampPos.forEach(([px, pz, py], idx) => {
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.position.set(px, py, pz);
      dummy.updateMatrix();
      pierInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(px, py + 0.92, pz);
      dummy.updateMatrix();
      postInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(px, py + 1.42, pz);
      dummy.updateMatrix();
      cageInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(px, py + 1.40, pz);
      dummy.updateMatrix();
      coreInst.setMatrixAt(idx, dummy.matrix);
      const halo = new THREE.Sprite(sharedLanternHaloMat);
      halo.position.set(px, py + 1.42, pz);
      halo.scale.setScalar(1.15);
      brGroup.add(halo);
    });
    pierInst.instanceMatrix.needsUpdate = postInst.instanceMatrix.needsUpdate = cageInst.instanceMatrix.needsUpdate = coreInst.instanceMatrix.needsUpdate = true;
    brGroup.add(pierInst, postInst, cageInst, coreInst);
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

      for (let b = 0; b < 4; b += 1) {
        const ang = (b / 4) * Math.PI * 2 + 0.4;
        const limb = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.18, 2.0 * w.scale, 6), darkTimberMat);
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
    frondInst.castShadow = !isMobile;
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
    for (const [px, pz, pyaw, bobX, bobZ, spotId] of [
      [-11.6, -3.15, Math.PI, -10.55, -1.35, "pier_willow"],
      [-7.6, 3.65, 0, -6.65, 1.55, "pier_willow"],
    ]) {
      const pier = new THREE.Group();
      pier.position.set(px, 0, pz);
      pier.rotation.y = pyaw;
      const plankInst = new THREE.InstancedMesh(plankGeo, woodMaterial, 7);
      plankInst.castShadow = !isMobile;
      plankInst.receiveShadow = true;
      for (let p = 0; p < 7; p += 1) {
        dummy.position.set(0, 0.22, -1.15 + p * 0.38);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        plankInst.setMatrixAt(p, dummy.matrix);
      }
      plankInst.instanceMatrix.needsUpdate = true;
      pier.add(plankInst);

      const postInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.11, 0.12, 1.25, 8), darkTimberMat, 4);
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
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.05, 3.15, 7), bambooMat);
      rod.position.set(0.45, 0.96, -0.88);
      rod.rotation.set(-0.98, 0.22, 0);
      pier.add(rod);

      const bobber = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), bobberRedMat);
      bobber.position.set(bobX, -0.18, bobZ);
      const rippleMat = new THREE.MeshBasicMaterial({ color: 0xdcfce7, side: THREE.DoubleSide, transparent: true, opacity: 0.52 });
      const ripple = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.34, 24), rippleMat);
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(bobX, -0.205, bobZ);
      root.add(bobber, ripple);
      animatedRipples.push({ bobber, ripple, rippleMat, phase: px * 0.1 });

      const scenicPierHit = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 2.0, 8), proxyMat);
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

    // 两艘系泊木制小扁舟（船肋、横坐板与船头暖灯）
    for (const [sx, sz, syaw, ph] of [
      [-7.2, -1.95, 0.18, 0.5],
      [4.55, -2.05, -0.32, 2.1],
    ]) {
      const skiff = new THREE.Group();
      skiff.position.set(sx, -0.15, sz);
      skiff.rotation.y = syaw;
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.28, 0.96), woodMaterial);
      const prowF = new THREE.Mesh(new THREE.ConeGeometry(0.48, 0.72, 4), woodMaterial);
      prowF.rotation.z = -Math.PI / 2;
      prowF.rotation.y = Math.PI / 4;
      prowF.position.set(1.55, 0.04, 0);
      const prowB = prowF.clone();
      prowB.rotation.z = Math.PI / 2;
      prowB.position.set(-1.55, 0.04, 0);
      const thwart = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.88), darkTimberMat);
      thwart.position.set(0, 0.15, 0);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), warmLanternCoreMat);
      lamp.position.set(1.28, 0.28, 0);
      skiff.add(hull, prowF, prowB, thwart, lamp);
      root.add(skiff);
      animatedSkiffs.push({ group: skiff, baseY: -0.15, phase: ph });
    }

    // View 01 右前景（西湾南岸 + 东湾南岸）：滨河不规则青石板晒台 + 石圈篝火三脚铁釜 + 半木构石板瓦小屋
    for (const [ax, az, aw, ad] of [
      [-11.8, 5.25, 9.8, 5.6],
      [4.6, 7.6, 9.6, 6.8],
    ]) {
      const quayApron = new THREE.Mesh(new THREE.PlaneGeometry(aw, ad), pavingMaterial);
      quayApron.rotation.x = -Math.PI / 2;
      quayApron.position.set(ax, 0.035, az);
      quayApron.receiveShadow = !isMobile;
      if (Array.isArray(walkableMeshes)) walkableMeshes.push(quayApron);
      root.add(quayApron);
    }

    buildDetailedCampfireHearth({ x: -11.4, z: 4.45, cookingSpotId: "hearth_south", stoneCount: 10 });
    buildDetailedCampfireHearth({ x: 2.15, z: 6.95, cookingSpotId: "hearth_south", stoneCount: 10 });

    // 半木构石板瓦小屋（四角实木立柱、斜撑木桁、暖窗格与阶梯烟囱）
    const braceGeo = new THREE.BoxGeometry(0.12, 1.15, 0.12);
    const pillarGeo = new THREE.BoxGeometry(0.18, 2.38, 0.18);
    for (const [cx, cz, cyaw] of [
      [-8.6, 7.35, -2.52],
      [6.95, 8.15, -0.38],
    ]) {
      const cottage = new THREE.Group();
      cottage.position.set(cx, 0, cz);
      cottage.rotation.y = cyaw;
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.68, 3.45), mossyStoneMat);
      plinth.position.y = 0.34;
      const body = new THREE.Mesh(new THREE.BoxGeometry(3.6, 2.35, 3.2), limePlasterMat);
      body.position.y = 1.82;
      body.castShadow = !isMobile;
      body.receiveShadow = !isMobile;
      const crossBeam = new THREE.Mesh(new THREE.BoxGeometry(3.68, 0.18, 3.28), darkTimberMat);
      crossBeam.position.y = 1.75;
      const topBeam = new THREE.Mesh(new THREE.BoxGeometry(3.72, 0.2, 3.32), darkTimberMat);
      topBeam.position.y = 2.94;
      for (const [px, pz] of [[-1.76, -1.56], [1.76, -1.56], [-1.76, 1.56], [1.76, 1.56]]) {
        const post = new THREE.Mesh(pillarGeo, darkTimberMat);
        post.position.set(px, 1.84, pz);
        cottage.add(post);
      }
      for (const sx of [-1.15, 1.15]) {
        const brace = new THREE.Mesh(braceGeo, darkTimberMat);
        brace.position.set(sx, 2.35, 1.62);
        brace.rotation.z = sx > 0 ? 0.58 : -0.58;
        cottage.add(brace);
      }
      const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.84, 0.14), darkTimberMat);
      winFrame.position.set(0, 2.25, 1.6);
      const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.16), warmLanternCoreMat);
      winGlass.position.set(0, 2.25, 1.61);
      const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.88, 1.38, 0.14), darkTimberMat);
      doorFrame.position.set(-0.92, 1.35, 1.6);
      const gableRoof = new THREE.Mesh(new THREE.ConeGeometry(3.02, 2.02, 4), darkSlateMat);
      gableRoof.position.y = 3.96;
      gableRoof.rotation.y = Math.PI / 4;
      gableRoof.castShadow = !isMobile;
      const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.95, 0.6), warmLimestoneMat);
      chimney.position.set(0.95, 4.18, -0.65);
      const chimneyCap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.76), darkSlateMat);
      chimneyCap.position.set(0.95, 5.18, -0.65);
      cottage.add(plinth, body, crossBeam, topBeam, winFrame, winGlass, doorFrame, gableRoof, chimney, chimneyCap);
      root.add(cottage);
    }
  }

  function buildDetailedCampfireHearth({ x, z, cookingSpotId, stoneCount = 10 }) {
    const hg = new THREE.Group();
    hg.position.set(x, 0, z);
    const rockInst = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.21, 0), warmLimestoneMat, stoneCount);
    for (let s = 0; s < stoneCount; s += 1) {
      const ang = (s / stoneCount) * Math.PI * 2;
      dummy.position.set(Math.cos(ang) * 0.74, 0.11, Math.sin(ang) * 0.74);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(1.15, 0.72, 1.0);
      dummy.updateMatrix();
      rockInst.setMatrixAt(s, dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    hg.add(rockInst);

    const legInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.032, 0.042, 1.88, 6), wroughtIronMat, 3);
    for (let t = 0; t < 3; t += 1) {
      const ang = (t / 3) * Math.PI * 2 + 0.4;
      dummy.position.set(Math.cos(ang) * 0.42, 0.86, Math.sin(ang) * 0.42);
      dummy.rotation.set(-Math.sin(ang) * 0.28, 0, Math.cos(ang) * 0.28);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      legInst.setMatrixAt(t, dummy.matrix);
    }
    legInst.instanceMatrix.needsUpdate = true;
    hg.add(legInst);

    const cauldron = new THREE.Mesh(
      new THREE.SphereGeometry(0.42, 14, 10, 0, Math.PI * 2, Math.PI * 0.26, Math.PI * 0.74),
      wroughtIronMat,
    );
    cauldron.position.y = 0.76;
    const stew = new THREE.Mesh(new THREE.CircleGeometry(0.36, 14), mkMat(0xd97706, "wood"));
    stew.rotation.x = -Math.PI / 2;
    stew.position.y = 0.84;
    hg.add(cauldron, stew);

    const flameMat = new THREE.MeshBasicMaterial({
      color: 0xff8c24,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
    });
    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.62, 9), flameMat);
    flame.position.y = 0.35;
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffb347,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
      }),
    );
    glow.position.y = 0.48;
    glow.scale.setScalar(1.95);
    hg.add(flame, glow);
    animatedFlames.push({ flame, glow, phase: x * 0.3 });

    const sm = new THREE.SpriteMaterial({ map: glowTex, color: 0xfff8eb, transparent: true, opacity: 0.32 });
    const sp = new THREE.Sprite(sm);
    sp.position.y = 1.15;
    sp.scale.setScalar(0.62);
    hg.add(sp);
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

    // 双层雕花青石涌泉 (-5.2, 18.4) + 6 座盛放鲜花石花坛
    const ftn = new THREE.Group();
    ftn.position.set(-5.2, 0, 18.4);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.44, 1.48, 12), warmLimestoneMat);
    column.position.y = 1.02;
    column.castShadow = !isMobile;
    const upperBowl = new THREE.Mesh(new THREE.CylinderGeometry(1.08, 0.52, 0.34, 16), warmLimestoneMat);
    upperBowl.position.y = 1.66;
    upperBowl.castShadow = !isMobile;
    const upperWater = new THREE.Mesh(
      new THREE.CircleGeometry(0.96, 16),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.86 }),
    );
    upperWater.rotation.x = -Math.PI / 2;
    upperWater.position.y = 1.84;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 10), warmLimestoneMat);
    finial.position.y = 2.12;
    ftn.add(column, upperBowl, upperWater, finial);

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

    // 广场左右对称斜撑挑檐木构敞轩与垂挂旌旗
    for (const [px, pz, pyaw, roofMat, bannerMat] of [
      [-8.35, 18.2, 1.48, terracottaRoofMat, crimsonBannerMat],
      [8.35, 18.2, -1.48, darkSlateMat, azureBannerMat],
    ]) {
      const pav = new THREE.Group();
      pav.position.set(px, 0, pz);
      pav.rotation.y = pyaw;
      const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.5), warmLimestoneMat);
      deck.position.y = 0.08;
      pav.add(deck);
      for (const [cx, cz] of [[-1.55, -1.0], [1.55, -1.0], [-1.55, 1.0], [1.55, 1.0]]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.55, 0.18), darkTimberMat);
        col.position.set(cx, 1.32, cz);
        col.castShadow = !isMobile;
        const brace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), darkTimberMat);
        brace.position.set(cx * 0.78, 2.18, cz);
        brace.rotation.z = cx > 0 ? 0.68 : -0.68;
        pav.add(col, brace);
      }
      const roof = new THREE.Mesh(new THREE.ConeGeometry(2.75, 1.15, 4), roofMat);
      roof.position.y = 3.12;
      roof.rotation.y = Math.PI / 4;
      roof.scale.set(1.18, 1, 0.88);
      roof.castShadow = !isMobile;
      const banner = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.25, 0.04), bannerMat);
      banner.position.set(0, 1.88, 1.04);
      pav.add(roof, banner);
      root.add(pav);
    }

    // 北岸中轴五级礼仪青石大台阶 + 精雕多尖塔城垛王城主堡 (0, -27.8)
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
    const mainHall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 6.8, 5.4), warmLimestoneMat);
    mainHall.position.y = 3.4;
    mainHall.castShadow = !isMobile;
    const upperKeep = new THREE.Mesh(new THREE.BoxGeometry(4.4, 4.6, 4.0), limePlasterMat);
    upperKeep.position.y = 8.4;
    upperKeep.castShadow = !isMobile;
    const centralSpire = new THREE.Mesh(new THREE.ConeGeometry(2.65, 5.4, 8), darkSlateMat);
    centralSpire.position.y = 13.2;
    const spireFinial = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.18, 1.35, 6), brassMetalMat);
    spireFinial.position.y = 16.35;
    keep.add(mainHall, upperKeep, centralSpire, spireFinial);

    // 拱门吊闸正门 + 鎏金拱心石 + 四角阶梯扶壁 + 女儿墙城垛 + 暖光尖拱窗
    const gateFrame = new THREE.Mesh(new THREE.BoxGeometry(2.55, 3.1, 0.45), mossyStoneMat);
    gateFrame.position.set(0, 1.55, 2.66);
    const portcullis = new THREE.Mesh(new THREE.BoxGeometry(1.88, 2.55, 0.22), wroughtIronMat);
    portcullis.position.set(0, 1.32, 2.74);
    const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.48, 0.56), brassMetalMat);
    keystone.position.set(0, 3.05, 2.75);
    const gateBannerL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.85, 0.06), azureBannerMat);
    gateBannerL.position.set(-1.68, 2.45, 2.78);
    const gateBannerR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.85, 0.06), crimsonBannerMat);
    gateBannerR.position.set(1.68, 2.45, 2.78);
    keep.add(gateFrame, portcullis, keystone, gateBannerL, gateBannerR);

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
      dummy.position.set(-1.65 + i * 1.1, 10.95, 1.88);
      dummy.updateMatrix();
      merlonInst.setMatrixAt(mIdx++, dummy.matrix);
      dummy.position.set(-1.65 + i * 1.1, 10.95, -1.88);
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

    for (const sx of [-3.4, 3.4]) {
      const turret = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.28, 8.8, 10), warmLimestoneMat);
      turret.position.set(sx, 4.4, 0.8);
      const corbel = new THREE.Mesh(new THREE.CylinderGeometry(1.38, 1.18, 0.55, 10), mossyStoneMat);
      corbel.position.set(sx, 8.65, 0.8);
      const spire = new THREE.Mesh(new THREE.ConeGeometry(1.42, 3.6, 10), darkSlateMat);
      spire.position.set(sx, 10.5, 0.8);
      const tFinial = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), brassMetalMat);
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
    for (const [bx, bz, byaw] of [
      [26.35, -38.35, 0.62],
      [28.2, -37.45, 0.0],
      [30.05, -38.35, -0.62],
    ]) {
      const bench = new THREE.Group();
      bench.position.set(bx, 0, bz);
      bench.rotation.y = byaw;
      const seat = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.14, 0.44), woodMaterial);
      seat.position.y = 0.42;
      seat.castShadow = !isMobile;
      const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.38, 7), darkTimberMat);
      legL.position.set(-0.62, 0.19, 0);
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
    for (const [tx, tz, tyaw, sc] of [
      [24.6, -39.1, 0.52, 1.12],
      [27.1, -43.5, 0.12, 1.02],
    ]) {
      const tent = new THREE.Group();
      tent.position.set(tx, 0, tz);
      tent.rotation.y = tyaw;
      const prism = new THREE.Mesh(new THREE.ConeGeometry(1.55 * sc, 2.25 * sc, 4), canvasTentMat);
      prism.position.y = 1.12 * sc;
      prism.rotation.y = Math.PI / 4;
      prism.scale.set(1.05, 1, 1.48);
      prism.castShadow = !isMobile;
      const ridge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.75 * sc, 6), darkTimberMat);
      ridge.rotation.x = Math.PI / 2;
      ridge.position.y = 2.02 * sc;
      const warmDoor = new THREE.Mesh(new THREE.ConeGeometry(0.72 * sc, 1.38 * sc, 3), tentWarmCoreMat);
      warmDoor.position.set(0, 0.68 * sc, 1.18 * sc);
      const lanternHalo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: 0xffc46b,
          transparent: true,
          opacity: 0.78,
          blending: THREE.AdditiveBlending,
        }),
      );
      lanternHalo.position.set(0, 0.85 * sc, 1.28 * sc);
      lanternHalo.scale.setScalar(1.55 * sc);
      tent.add(prism, ridge, warmDoor, lanternHalo);
      root.add(tent);
    }

    // 右侧双层青苔圆石祭坛 + 多环旋转黄铜浑天仪 + 4 尊发光青金符文参天立石 (32.2, -40.8)
    const dais = new THREE.Group();
    dais.position.set(32.2, 0, -40.8);
    const tier1 = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.75, 0.28, 20), mossyStoneMat);
    tier1.position.y = 0.14;
    tier1.receiveShadow = !isMobile;
    const tier2 = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.92, 0.30, 20), warmLimestoneMat);
    tier2.position.y = 0.42;
    tier2.receiveShadow = !isMobile;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.46, 0.92, 12), warmLimestoneMat);
    pillar.position.y = 1.02;

    campArmillaryOuter = new THREE.Mesh(new THREE.TorusGeometry(0.74, 0.055, 10, 28), brassMetalMat);
    campArmillaryOuter.position.y = 2.02;
    campArmillaryInner = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 10, 24), brassMetalMat);
    campArmillaryInner.position.y = 2.02;
    const zodiacRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.04, 6, 28), brassMetalMat);
    zodiacRing.rotation.x = Math.PI / 2;
    zodiacRing.position.y = 0.58;
    const coreStar = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), runeGoldMat);
    coreStar.position.y = 2.02;
    dais.add(tier1, tier2, pillar, zodiacRing, campArmillaryOuter, campArmillaryInner, coreStar);

    const orbitCryGeo = new THREE.OctahedronGeometry(0.11, 0);
    for (let c = 0; c < 6; c += 1) {
      const cry = new THREE.Mesh(orbitCryGeo, c % 2 === 0 ? runeCyanMat : runeGoldMat);
      dais.add(cry);
      campOrbitCrystals.push({ mesh: cry, phase: (c / 6) * Math.PI * 2 });
    }

    for (const [mx, mz, mh, myaw, isCyan] of [
      [-1.65, -1.55, 2.95, 0.28, true],
      [0.35, -2.25, 3.55, -0.15, false],
      [1.95, -0.85, 3.25, -0.48, true],
      [1.45, 1.45, 2.65, -0.85, true],
    ]) {
      const menhir = new THREE.Group();
      menhir.position.set(mx, 0.14, mz);
      menhir.rotation.y = myaw;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.52, mh, 6), mossyStoneMat);
      body.position.y = mh * 0.5;
      body.scale.set(1.18, 1, 0.76);
      body.castShadow = !isMobile;
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.55, 6), mossyStoneMat);
      cap.position.y = mh + 0.26;
      cap.scale.set(1.18, 1, 0.76);
      menhir.add(body, cap);

      const rMat = isCyan ? runeCyanMat : runeGoldMat;
      for (let r = 0; r < 4; r += 1) {
        const glyph = new THREE.Mesh(new THREE.BoxGeometry(0.22 - (r % 2) * 0.06, 0.09, 0.04), rMat);
        glyph.position.set(((r % 2) - 0.5) * 0.1, 0.65 + r * 0.52, 0.39);
        glyph.rotation.z = (r - 1.5) * 0.22;
        menhir.add(glyph);
      }
      const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.026, 6, 16), runeCyanMat);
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
    const pineSpecs = [
      [22.2, -41.8, 1.35],
      [23.8, -45.6, 1.52],
      [35.8, -44.6, 1.44],
      [36.6, -39.8, 1.28],
    ];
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

  return {
    group: root,
    update(nowSec, windowGlow = 0) {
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
