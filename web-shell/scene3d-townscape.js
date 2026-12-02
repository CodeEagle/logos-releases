/**
 * 言灵大陆 · 雾桥四域立体城邦基础设施：石板大道、八角喷泉广场、石砌运河驳岸、拱式木廊桥、摇橹船、
 * 四域文化牌坊鸟居、全城暖光街灯与群山环谷远景 (`web-shell/scene3d-townscape.js`)
 *
 * 性能与渲染设计：
 * 1. 大量采用 `InstancedMesh` 合批（运河驳岸石墙、44 根系船石柱、28 盏铸铁街灯、远景群山与丘陵），
 *    在将城镇细节密度提升数倍的同时保持极低 Draw Call；
 * 2. 所有道路、广场与侧翼拱桥均注册至 `walkableMeshes`，无缝支持 3D 地面点选自动寻路；
 * 3. 街灯、石灯笼、骑楼灯笼与铁匠锻炉随 `windowGlow` 在傍晚/夜间/雨雪天自动亮起暖金光晕。
 */

import { addInstancedProto } from "./scene3d-actors.js";

const STREETLAMP_COORDS = [
  // 南北御道两侧
  [-2.55, 24.5], [2.55, 24.5],
  [-2.55, 19.2], [2.55, 19.2],
  [-2.55, 13.6], [2.55, 13.6],
  [-2.55, 4.2], [2.55, 4.2],
  [-2.55, -4.2], [2.55, -4.2],
  [-2.55, -14.8], [2.55, -14.8],
  [-2.55, -19.6], [2.55, -19.6],
  // 南岸河滨长廊与东西市集酒馆
  [-8.2, 4.3], [-14.2, 4.3], [-16.6, 11.8], [-15.2, 16.2],
  [7.8, 4.3], [14.8, 4.3], [16.4, 9.2],
  // 北岸河滨长廊、医馆、神祠与观星营
  [-7.6, -4.3], [-14.2, -4.3], [-15.2, -9.8],
  [7.8, -4.3], [14.8, -4.3], [15.8, -9.6],
  [11.2, -17.6], [3.6, -21.2],
];

const ROAD_SEGMENTS = [
  // 南北中央石板御道
  { x: 0, z: 15.8, w: 3.8, len: 24.4, yaw: 0 },
  { x: 0, z: -15.2, w: 3.8, len: 23.2, yaw: 0 },
  // 南北两岸运河滨水石板步道
  { x: -1.5, z: 4.55, w: 42.0, len: 2.35, yaw: 0 },
  { x: 0, z: -4.55, w: 39.0, len: 2.35, yaw: 0 },
  // 通往十大街区庭院的石板支路
  { x: 8.2, z: 8.4, w: 11.5, len: 2.5, yaw: -0.06 },
  { x: -7.8, z: 8.4, w: 11.2, len: 2.5, yaw: 0.06 },
  { x: -14.6, z: 13.8, w: 2.4, len: 9.8, yaw: 0.56 },
  { x: -6.2, z: 20.6, w: 2.2, len: 9.6, yaw: 0.72 },
  { x: 10.5, z: 17.6, w: 2.2, len: 12.5, yaw: -0.78 },
  { x: -7.6, z: -8.6, w: 10.6, len: 2.4, yaw: -0.05 },
  { x: 7.8, z: -8.6, w: 10.8, len: 2.4, yaw: 0.05 },
  { x: 13.2, z: -14.4, w: 2.35, len: 9.8, yaw: -0.14 },
  // 东西两座侧翼木拱桥引道
  { x: 12.5, z: 6.2, w: 2.8, len: 4.2, yaw: 0 },
  { x: 12.5, z: -6.2, w: 2.8, len: 4.2, yaw: 0 },
  { x: -15.3, z: 6.2, w: 2.6, len: 4.2, yaw: 0 },
  { x: -15.3, z: -6.2, w: 2.6, len: 4.2, yaw: 0 },
];

const PLAZA_DISCS = [
  { x: 0, z: 8.0, r: 4.9 },
  { x: 12.5, z: 8.8, r: 4.6 },
  { x: -11.5, z: 8.8, r: 4.4 },
  { x: -16.8, z: 16.8, r: 3.9 },
  { x: 0, z: -9.2, r: 5.0 },
  { x: -12.0, z: -8.8, r: 4.1 },
  { x: 12.6, z: -9.0, r: 4.3 },
  { x: 14.0, z: -18.8, r: 4.3 },
  { x: 0, z: -20.8, r: 4.4 },
];

function isBridgeOpening(x) {
  return (x >= -3.65 && x <= 3.65) || (x >= 10.75 && x <= 14.25) || (x >= -16.85 && x <= -13.75);
}

export function createTownscapeInfrastructure({
  THREE,
  parentGroup,
  matPool,
  pavingMaterial,
  woodMaterial,
  stoneMaterial,
  glowTex,
  walkableMeshes,
  loadGlbCached,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const crimsonMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xc83e2b }));
  const jadeMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x1f7a68 }));
  const goldTrimMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xeab308 }));
  const slateRoofMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x334155 }));
  const ironMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x292524 }));
  const awningAmberMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const awningCreamMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));

  const nightLampBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.45,
  });
  const nightLampHaloMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffc46b,
    transparent: true,
    opacity: 0.25,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const forgeCoalMat = new THREE.MeshBasicMaterial({
    color: 0xff6b1a,
    transparent: true,
    opacity: 0.88,
  });
  const fountainWaterMat = new THREE.MeshBasicMaterial({
    color: 0x38d9d6,
    transparent: true,
    opacity: 0.86,
  });

  const animatedBoats = [];
  let fountainRingMesh = null;

  // 1. 铺设全城暖砂岩石板大道与八角广场基座
  function buildRoadsAndPlazas() {
    for (const seg of ROAD_SEGMENTS) {
      const slab = new THREE.Mesh(
        new THREE.BoxGeometry(seg.w, 0.08, seg.len),
        pavingMaterial,
      );
      slab.position.set(seg.x, 0.01, seg.z);
      slab.rotation.y = seg.yaw || 0;
      slab.receiveShadow = true;
      slab.userData = { walkableGround: true };
      walkableMeshes.push(slab);
      root.add(slab);
    }

    const octGeo = new THREE.CylinderGeometry(1, 1.03, 0.09, 16);
    const rimGeo = new THREE.CylinderGeometry(1.04, 1.06, 0.06, 16);
    for (const pl of PLAZA_DISCS) {
      const disc = new THREE.Mesh(octGeo, pavingMaterial);
      disc.scale.set(pl.r, 1, pl.r);
      disc.position.set(pl.x, 0.015, pl.z);
      disc.receiveShadow = true;
      disc.userData = { walkableGround: true };
      walkableMeshes.push(disc);
      root.add(disc);

      const trim = new THREE.Mesh(rimGeo, stoneMaterial);
      trim.scale.set(pl.r, 1, pl.r);
      trim.position.set(pl.x, 0.002, pl.z);
      trim.receiveShadow = true;
      root.add(trim);
    }

    // 水井广场中央八角叠水喷泉池（环抱古井，不阻挡行走）
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 2.08, 0.34, 12), stoneMaterial);
    basinOuter.position.set(0, 0.17, 8.0);
    basinOuter.castShadow = basinOuter.receiveShadow = true;
    root.add(basinOuter);

    const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.72, 24), fountainWaterMat);
    basinWater.rotation.x = -Math.PI / 2;
    basinWater.position.set(0, 0.35, 8.0);
    root.add(basinWater);

    fountainRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.48, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.55,
      }),
    );
    fountainRingMesh.rotation.x = -Math.PI / 2;
    fountainRingMesh.position.set(0, 0.365, 8.0);
    root.add(fountainRingMesh);

    // 广场木质长椅（置于喷泉四角外沿）
    const benchSeatGeo = new THREE.BoxGeometry(1.35, 0.1, 0.42);
    for (const [bx, bz, byaw] of [
      [-3.5, 6.2, 0.55],
      [3.5, 6.2, -0.55],
      [-3.5, 9.8, 2.58],
      [3.5, 9.8, -2.58],
    ]) {
      const bench = new THREE.Mesh(benchSeatGeo, woodMaterial);
      bench.position.set(bx, 0.36, bz);
      bench.rotation.y = byaw;
      bench.castShadow = true;
      root.add(bench);
    }
  }

  // 2. 运河两岸石砌驳岸、系船石柱、东西拱式木廊桥、木栈码头与摇橹乌篷船
  function buildCanalEmbankmentsAndBridges() {
    const dummy = new THREE.Object3D();
    const quayCoords = [];
    const bollardCoords = [];
    for (let x = -30.5; x <= 30.5; x += 2.0) {
      if (isBridgeOpening(x)) continue;
      quayCoords.push([x, 3.02], [x, -3.02]);
      if (Math.abs(Math.round(x)) % 4 === 0) {
        bollardCoords.push([x, 3.22], [x, -3.22]);
      }
    }

    const quayGeo = new THREE.BoxGeometry(2.04, 0.72, 0.38);
    const quayInst = new THREE.InstancedMesh(quayGeo, stoneMaterial, quayCoords.length);
    quayInst.castShadow = quayInst.receiveShadow = true;
    quayCoords.forEach(([qx, qz], idx) => {
      dummy.position.set(qx, -0.06, qz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      quayInst.setMatrixAt(idx, dummy.matrix);
    });
    quayInst.instanceMatrix.needsUpdate = true;
    root.add(quayInst);

    const bollardGeo = new THREE.CylinderGeometry(0.14, 0.17, 0.54, 8);
    const bollardInst = new THREE.InstancedMesh(bollardGeo, stoneMaterial, bollardCoords.length);
    bollardInst.castShadow = true;
    bollardCoords.forEach(([bx, bz], idx) => {
      dummy.position.set(bx, 0.27, bz);
      dummy.updateMatrix();
      bollardInst.setMatrixAt(idx, dummy.matrix);
    });
    bollardInst.instanceMatrix.needsUpdate = true;
    root.add(bollardInst);

    // 升级东西两座侧翼木拱桥（东市集廊桥 x=12.5，西水车栈桥 x=-15.3）
    for (const [bridgeX, bridgeW, railMat] of [
      [12.5, 3.2, crimsonMat],
      [-15.3, 3.0, woodMaterial],
    ]) {
      const segs = 9;
      const deckGeo = new THREE.BoxGeometry(bridgeW, 0.2, 0.76);
      const postGeo = new THREE.BoxGeometry(0.16, 0.72, 0.16);
      const railGeo = new THREE.BoxGeometry(0.1, 0.1, 0.78);
      for (let i = 0; i < segs; i += 1) {
        const z = -2.88 + (i / (segs - 1)) * 5.76;
        const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
        const y = archT * 0.3;
        const deck = new THREE.Mesh(deckGeo, woodMaterial);
        deck.position.set(bridgeX, y + 0.02, z);
        deck.castShadow = deck.receiveShadow = true;
        deck.userData = { walkableGround: true };
        walkableMeshes.push(deck);
        root.add(deck);

        for (const side of [-1, 1]) {
          const rx = bridgeX + side * (bridgeW * 0.5 - 0.12);
          const rail = new THREE.Mesh(railGeo, railMat);
          rail.position.set(rx, y + 0.54, z);
          root.add(rail);
          if (i % 2 === 0) {
            const post = new THREE.Mesh(postGeo, woodMaterial);
            post.position.set(rx, y + 0.34, z);
            post.castShadow = true;
            root.add(post);
          }
        }
      }
    }

    // 东市集货运木栈码头 & 西酒馆渡口栈桥 + 两艘轻摇木船
    for (const [pierX, boatX, boatZ, canopyMat, phase] of [
      [17.5, 19.2, 1.55, awningAmberMat, 0.4],
      [-7.6, -6.1, 1.62, crimsonMat, 2.3],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.2), woodMaterial);
      pier.position.set(pierX, 0.12, 2.35);
      pier.castShadow = pier.receiveShadow = true;
      root.add(pier);
      for (const px of [pierX - 1.05, pierX + 1.05]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.95, 6), woodMaterial);
        piling.position.set(px, -0.25, 1.45);
        root.add(piling);
      }

      const boat = new THREE.Group();
      boat.position.set(boatX, -0.14, boatZ);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.28, 0.92), woodMaterial);
      hull.castShadow = true;
      boat.add(hull);
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.72, 4), woodMaterial);
      prow.rotation.z = -Math.PI / 2;
      prow.rotation.y = Math.PI / 4;
      prow.position.set(1.48, 0.04, 0);
      boat.add(prow);
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 1.25, 8, 1, false, 0, Math.PI),
        canopyMat,
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.set(-0.1, 0.22, 0);
      boat.add(canopy);
      const boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), nightLampBulbMat);
      boatLantern.position.set(1.25, 0.36, 0);
      boat.add(boatLantern);
      root.add(boat);
      animatedBoats.push({ group: boat, baseY: -0.14, phase });
    }
  }

  // 3. 四域标志性街景建筑（和州朱红大鸟居+石灯笼、粤海骑楼牌坊+茶肆彩篷摊、神州飞檐牌楼、矮人赤焰锻炉）
  function buildFourRealmLandmarks() {
    // (A) 和州神祠参道：朱红大鸟居 (`12.5, -5.8`) 与四座石灯笼
    const torii = new THREE.Group();
    torii.position.set(12.5, 0, -5.8);
    for (const px of [-1.65, 1.65]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.65, 10), crimsonMat);
      col.position.set(px, 1.82, 0);
      col.castShadow = true;
      torii.add(col);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.28, 10), ironMat);
      plinth.position.set(px, 0.14, 0);
      torii.add(plinth);
    }
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.24, 0.36), slateRoofMat);
    kasagi.position.set(0, 3.72, 0);
    kasagi.castShadow = true;
    torii.add(kasagi);
    const shimaki = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.18, 0.28), crimsonMat);
    shimaki.position.set(0, 3.52, 0);
    torii.add(shimaki);
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 0.22), crimsonMat);
    nuki.position.set(0, 2.86, 0);
    torii.add(nuki);
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.14), goldTrimMat);
    tablet.position.set(0, 3.18, 0);
    torii.add(tablet);
    root.add(torii);

    for (const [tx, tz] of [
      [10.5, -7.2], [14.5, -7.2],
      [10.5, -9.8], [14.5, -9.8],
    ]) {
      const toro = new THREE.Group();
      toro.position.set(tx, 0, tz);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 1.05, 6), stoneMaterial);
      post.position.y = 0.52;
      toro.add(post);
      const lightBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.34), nightLampBulbMat);
      lightBox.position.y = 1.18;
      toro.add(lightBox);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.28, 6), stoneMaterial);
      cap.position.y = 1.46;
      toro.add(cap);
      root.add(toro);
    }

    // (B) 粤海东市：岭南骑楼金匾牌坊 (`7.6, 8.4`) 与三座早市彩篷摊档
    const yueArch = new THREE.Group();
    yueArch.position.set(7.6, 0, 8.4);
    yueArch.rotation.y = Math.PI / 2;
    for (const px of [-1.75, 1.75]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.55, 0.28), crimsonMat);
      p.position.set(px, 1.78, 0);
      p.castShadow = true;
      yueArch.add(p);
      const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.2, 10, 10), nightLampBulbMat);
      lantern.position.set(px * 0.72, 2.75, 0.24);
      yueArch.add(lantern);
    }
    const yueRoof = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.3, 0.72), goldTrimMat);
    yueRoof.position.set(0, 3.62, 0);
    yueRoof.castShadow = true;
    yueArch.add(yueRoof);
    const yuePlaque = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.18), jadeMat);
    yuePlaque.position.set(0, 3.12, 0);
    yueArch.add(yuePlaque);
    root.add(yueArch);

    for (const [sx, sz, syaw, matA] of [
      [16.4, 6.4, -0.5, awningAmberMat],
      [16.6, 11.4, -2.3, crimsonMat],
      [9.4, 12.6, 2.7, jadeMat],
    ]) {
      const stall = new THREE.Group();
      stall.position.set(sx, 0, sz);
      stall.rotation.y = syaw;
      const counter = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.78, 0.95), woodMaterial);
      counter.position.y = 0.39;
      counter.castShadow = true;
      stall.add(counter);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 1.35), matA);
      canopy.position.set(0, 1.92, 0.08);
      canopy.rotation.x = 0.18;
      canopy.castShadow = true;
      stall.add(canopy);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 0.12), awningCreamMat);
      trim.position.set(0, 1.78, 0.72);
      stall.add(trim);
      for (const cx of [-0.88, 0.88]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.9, 6), woodMaterial);
        leg.position.set(cx, 0.95, -0.38);
        stall.add(leg);
      }
      root.add(stall);
    }

    // (C) 神州观星营：青玉重檐观星牌楼 (`11.6, -14.2`)
    const shenGate = new THREE.Group();
    shenGate.position.set(11.6, 0, -14.2);
    shenGate.rotation.y = -0.22;
    for (const px of [-1.6, 1.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 8), woodMaterial);
      col.position.set(px, 1.8, 0);
      col.castShadow = true;
      shenGate.add(col);
    }
    const jadeEave1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.26, 0.78), jadeMat);
    jadeEave1.position.set(0, 3.65, 0);
    shenGate.add(jadeEave1);
    const jadeEave2 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 0.62), jadeMat);
    jadeEave2.position.set(0, 4.12, 0);
    shenGate.add(jadeEave2);
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), goldTrimMat);
    finial.position.set(0, 4.42, 0);
    shenGate.add(finial);
    root.add(shenGate);

    // (D) 奥尔德黑铁工坊：室外石砌赤焰锻炉 (`-19.6, 15.8`)
    const forge = new THREE.Group();
    forge.position.set(-19.6, 0, 15.8);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.92, 1.35), stoneMaterial);
    hearth.position.y = 0.46;
    hearth.castShadow = true;
    forge.add(hearth);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.2, 0.68), stoneMaterial);
    chimney.position.set(-0.35, 1.65, -0.25);
    chimney.castShadow = true;
    forge.add(chimney);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.76), forgeCoalMat);
    coals.position.set(0.24, 0.94, 0.12);
    forge.add(coals);
    const forgeHalo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xff7b29,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    forgeHalo.position.set(0.24, 1.25, 0.12);
    forgeHalo.scale.setScalar(2.2);
    forge.add(forgeHalo);
    root.add(forge);
  }

  // 4. 全城 28 盏铸铁暖光街灯（3 个 InstancedMesh 合批 + 傍晚渐亮光晕）
  function buildStreetlamps() {
    const count = STREETLAMP_COORDS.length;
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 2.65, 6), ironMat, count);
    const capInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.24, 0.22, 6), ironMat, count);
    const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), nightLampBulbMat, count);
    poleInst.castShadow = true;

    const dummy = new THREE.Object3D();
    STREETLAMP_COORDS.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 1.32, lz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 2.86, lz);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 2.64, lz);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);

      const halo = new THREE.Sprite(nightLampHaloMat);
      halo.position.set(lx, 2.64, lz);
      halo.scale.setScalar(1.85);
      root.add(halo);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(poleInst);
    root.add(capInst);
    root.add(bulbInst);
  }

  // 5. 四周远景层峦与翠林丘陵环抱（消除地图外沿悬空断崖感）
  function buildValleyHorizonRing() {
    if (!loadGlbCached) return;
    void (async () => {
      const [mtnGltf, hillGltf] = await Promise.all([
        loadGlbCached("world/mountain_trees.glb"),
        loadGlbCached("world/hills_trees.glb"),
      ]);
      const mtnTransforms = [];
      const hillTransforms = [];
      const peaks = 20;
      for (let i = 0; i < peaks; i += 1) {
        const ang = (i / peaks) * Math.PI * 2 + 0.14;
        // 留出南门城外远眺缺口，使进城中轴视线通透但两侧连绵层峦
        const isSouthAxis = Math.abs(Math.cos(ang)) < 0.16 && Math.sin(ang) > 0.85;
        const rMtn = isSouthAxis ? 46.5 : 38.5 + (i % 3) * 3.2;
        const scMtn = isSouthAxis ? 6.2 : 8.4 + (i % 4) * 1.35;
        mtnTransforms.push([
          Math.cos(ang) * rMtn,
          -0.55,
          Math.sin(ang) * rMtn,
          scMtn,
          -ang + Math.PI * 0.5,
        ]);

        if (!isSouthAxis && i % 2 === 0) {
          const rHill = 32.8 + (i % 3) * 1.6;
          hillTransforms.push([
            Math.cos(ang + 0.12) * rHill,
            -0.45,
            Math.sin(ang + 0.12) * rHill,
            5.4 + (i % 3) * 0.8,
            ang * 1.7,
          ]);
        }
      }
      if (mtnGltf?.scene) {
        addInstancedProto(THREE, root, mtnGltf.scene, mtnTransforms, matPool);
      }
      if (hillGltf?.scene) {
        addInstancedProto(THREE, root, hillGltf.scene, hillTransforms, matPool);
      }
    })();
  }

  buildRoadsAndPlazas();
  buildCanalEmbankmentsAndBridges();
  buildFourRealmLandmarks();
  buildStreetlamps();
  buildValleyHorizonRing();

  return {
    group: root,
    update(nowSec, windowGlow = 0) {
      nightLampBulbMat.opacity = 0.34 + windowGlow * 0.66;
      nightLampHaloMat.opacity = 0.08 + windowGlow * 0.78;
      forgeCoalMat.opacity = 0.72 + Math.sin(nowSec * 5.2) * 0.18;

      if (fountainRingMesh) {
        const pulse = 0.92 + Math.sin(nowSec * 2.8) * 0.08;
        fountainRingMesh.scale.setScalar(pulse);
        fountainRingMesh.rotation.z = nowSec * 0.35;
      }

      for (const b of animatedBoats) {
        b.group.position.y = b.baseY + Math.sin(nowSec * 1.85 + b.phase) * 0.045;
        b.group.rotation.z = Math.sin(nowSec * 1.35 + b.phase) * 0.032;
        b.group.rotation.x = Math.cos(nowSec * 1.1 + b.phase) * 0.02;
      }
    },
  };
}
