/**
 * 言灵大陆 · 雾桥四域立体城邦基础设施、外圈双层苍翠覆雪群山环、古引水石桥剪影与运河远帆 (`web-shell/scene3d-townscape.js`)
 *
 * V3.0 空间纵深与景深包裹升级：
 * 1. **双层水彩群山与古引水桥剪影环 (`r = 56m~90m`)**：外圈苍翠中峰 + 覆雪高岭 + 西北高架古引水石拱桥与远方哨塔，消除棋盘悬崖感；
 * 2. **城郊起伏草丘与东西运河远帆 (`|x| = 31m~58m`)**：16 座缓坡草丘柔化城郊边界，东西河口延展碧波与 2 艘缓行白帆船；
 * 3. **HDR 暖灯与炊烟踏尘联动**：街灯灯芯与迎宾灯串提供物理过曝亮度，与半分辨率辉光管线自然交融。
 */

import { addInstancedProto } from "./scene3d-actors.js";

const STREETLAMP_COORDS = [
  [-2.45, 22.8, 1.57], [2.45, 22.8, -1.57],
  [-2.45, 17.6, 1.57], [2.45, 17.6, -1.57],
  [-2.45, 12.8, 1.57], [2.45, 12.8, -1.57],
  [-3.45, 3.8, 0.6], [3.45, 3.8, -0.6],
  [-3.45, -3.8, 2.5], [3.45, -3.8, -2.5],
  [-2.45, -13.8, 1.57], [2.45, -13.8, -1.57],
  [-2.45, -18.8, 1.57], [2.45, -18.8, -1.57],
  [-8.2, 4.15, 0], [-14.2, 4.15, 0], [-16.6, 11.8, 1.57], [-15.2, 16.2, 1.57],
  [7.8, 4.15, 0], [14.8, 4.15, 0], [16.4, 9.2, -1.57],
  [-7.6, -4.15, 3.14], [-14.2, -4.15, 3.14], [-15.2, -9.8, 1.57],
  [7.8, -4.15, 3.14], [14.8, -4.15, 3.14], [15.8, -9.6, -1.57],
  [11.2, -17.6, -1.57],
];

const BENCH_COORDS = [
  [-3.85, 6.2, 0.58], [3.85, 6.2, -0.58],
  [-3.85, 9.8, 2.56], [3.85, 9.8, -2.56],
  [-2.85, 15.8, 1.57], [2.85, 15.8, -1.57],
  [-6.2, 3.65, 3.14], [6.2, 3.65, 3.14],
  [-6.2, -3.65, 0], [6.2, -3.65, 0],
  [-3.9, -9.2, 1.57], [3.9, -9.2, -1.57],
];

const CHIMNEY_EMITTERS = [
  [-19.95, 2.72, 15.55],
  [-6.45, 4.65, 19.75],
  [-12.75, 4.75, 11.55],
  [14.95, 4.55, 19.75],
];

const ROAD_SEGMENTS = [
  { x: 0, z: 15.5, w: 4.1, len: 24.8, yaw: 0 },
  { x: 0, z: -15.2, w: 4.0, len: 23.4, yaw: 0 },
  { x: -1.2, z: 4.45, w: 43.0, len: 2.55, yaw: 0 },
  { x: 0, z: -4.45, w: 40.0, len: 2.55, yaw: 0 },
  { x: 8.2, z: 8.4, w: 11.8, len: 2.65, yaw: -0.05 },
  { x: -7.8, z: 8.4, w: 11.4, len: 2.65, yaw: 0.05 },
  { x: -14.6, z: 13.8, w: 2.55, len: 9.8, yaw: 0.56 },
  { x: -6.2, z: 20.6, w: 2.35, len: 9.6, yaw: 0.72 },
  { x: 10.5, z: 17.6, w: 2.35, len: 12.5, yaw: -0.78 },
  { x: -7.6, z: -8.6, w: 10.8, len: 2.5, yaw: -0.05 },
  { x: 7.8, z: -8.6, w: 11.0, len: 2.5, yaw: 0.05 },
  { x: 13.2, z: -14.4, w: 2.45, len: 9.8, yaw: -0.14 },
  { x: 12.5, z: 6.2, w: 2.9, len: 4.4, yaw: 0 },
  { x: 12.5, z: -6.2, w: 2.9, len: 4.4, yaw: 0 },
  { x: -15.3, z: 6.2, w: 2.8, len: 4.4, yaw: 0 },
  { x: -15.3, z: -6.2, w: 2.8, len: 4.4, yaw: 0 },
];

const CURB_SEGMENTS = [
  [-2.15, 19.8, 0.24, 14.8, 0], [2.15, 19.8, 0.24, 14.8, 0],
  [-2.1, -16.8, 0.24, 15.2, 0], [2.1, -16.8, 0.24, 15.2, 0],
  [-8.6, 3.18, 9.6, 0.26, 0], [8.0, 3.18, 8.2, 0.26, 0],
  [-8.6, -3.18, 9.6, 0.26, 0], [8.0, -3.18, 8.2, 0.26, 0],
];

const PLAZA_DISCS = [
  { x: 0, z: 8.0, r: 5.25 },
  { x: 0, z: 17.6, r: 3.65 },
  { x: 12.5, z: 8.8, r: 4.75 },
  { x: -11.5, z: 8.8, r: 4.55 },
  { x: -16.8, z: 16.8, r: 4.0 },
  { x: 0, z: -9.2, r: 5.15 },
  { x: -12.0, z: -8.8, r: 4.2 },
  { x: 12.6, z: -9.0, r: 4.4 },
  { x: 14.0, z: -18.8, r: 4.35 },
  { x: 0, z: -20.8, r: 4.45 },
];

const SUBURBAN_BERMS = [
  [-32.5, 22.0, 8.5, 1.45, 6.2, 0.3], [-33.0, 9.5, 8.0, 1.35, 5.8, -0.4],
  [-33.5, -10.5, 8.8, 1.5, 6.4, 0.5], [-31.5, -24.5, 9.2, 1.65, 6.8, -0.3],
  [-16.0, -31.5, 9.6, 1.75, 6.2, 0.15], [0.0, -32.8, 11.5, 2.05, 6.8, 0.0],
  [16.5, -31.5, 9.4, 1.7, 6.2, -0.2], [31.5, -23.5, 9.0, 1.6, 6.5, 0.4],
  [33.2, -10.2, 8.6, 1.45, 6.0, -0.5], [33.0, 10.4, 8.4, 1.4, 5.8, 0.35],
  [31.8, 22.8, 8.8, 1.55, 6.4, -0.25], [18.5, 31.8, 9.5, 1.65, 6.0, 0.18],
  [-18.5, 31.8, 9.5, 1.65, 6.0, -0.18], [9.8, 32.5, 6.8, 1.15, 5.2, 0.1],
  [-9.8, 32.5, 6.8, 1.15, 5.2, -0.1], [26.8, -29.5, 7.6, 1.45, 5.8, 0.6],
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
  isMobile = false,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const crimsonMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xc83e2b }));
  const jadeMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x1f7a68 }));
  const goldTrimMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xeab308 }));
  const slateRoofMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x334155 }));
  const ironMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x292524 }));
  const awningAmberMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const meadowHillMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x4f8f46 }));
  const midMountainMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x3b6e75 }));
  const farMountainMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x4f7696 }));
  const snowCrestMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf1f5f9 }));
  const sailClothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xfffbeb }));

  const nightLampBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.45,
  });
  const streetlampHaloMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffc46b,
    size: isMobile ? 2.1 : 2.5,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const forgeCoalMat = new THREE.MeshBasicMaterial({
    color: 0xff7b29,
    transparent: true,
    opacity: 0.9,
  });
  const fountainWaterMat = new THREE.MeshBasicMaterial({
    color: 0x38d9d6,
    transparent: true,
    opacity: 0.88,
  });

  const animatedBoats = [];
  const distantSkiffs = [];
  let fountainRingMesh = null;
  let fountainSprayPoints = null;
  let fountainSprayBase = null;
  let lampHaloPoints = null;
  let chimneySmokePoints = null;
  let footstepPoints = null;
  const footstepPositions = new Float32Array(16 * 3);
  const footstepLives = new Float32Array(16);
  let footstepCursor = 0;
  let footstepSpawnCooldown = 0;
  const dummy = new THREE.Object3D();

  // 1. 世界坐标无缝砂岩石板大道 + 暖米石砌路缘 + 十座阶梯广场
  function buildRoadsAndPlazas() {
    const roadInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.08, 1),
      pavingMaterial,
      ROAD_SEGMENTS.length,
    );
    roadInst.receiveShadow = !isMobile;
    roadInst.userData = { walkableGround: true };
    ROAD_SEGMENTS.forEach((seg, i) => {
      dummy.position.set(seg.x, 0.012, seg.z);
      dummy.rotation.set(0, seg.yaw || 0, 0);
      dummy.scale.set(seg.w, 1, seg.len);
      dummy.updateMatrix();
      roadInst.setMatrixAt(i, dummy.matrix);
    });
    roadInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(roadInst);
    root.add(roadInst);

    const curbInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.16, 1),
      stoneMaterial,
      CURB_SEGMENTS.length,
    );
    CURB_SEGMENTS.forEach(([cx, cz, cw, cl, cyaw], i) => {
      dummy.position.set(cx, 0.06, cz);
      dummy.rotation.set(0, cyaw || 0, 0);
      dummy.scale.set(cw, 1, cl);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
    });
    curbInst.instanceMatrix.needsUpdate = true;
    root.add(curbInst);

    const octGeo = new THREE.CylinderGeometry(1, 1.03, 0.09, 20);
    const rimGeo = new THREE.CylinderGeometry(1.05, 1.08, 0.06, 20);
    const plazaInst = new THREE.InstancedMesh(octGeo, pavingMaterial, PLAZA_DISCS.length);
    const rimInst = new THREE.InstancedMesh(rimGeo, stoneMaterial, PLAZA_DISCS.length);
    plazaInst.receiveShadow = !isMobile;
    plazaInst.userData = { walkableGround: true };
    PLAZA_DISCS.forEach((pl, i) => {
      dummy.position.set(pl.x, 0.018, pl.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pl.r, 1, pl.r);
      dummy.updateMatrix();
      plazaInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(pl.x, 0.004, pl.z);
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
    });
    plazaInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(plazaInst);
    root.add(plazaInst, rimInst);

    const compassMedallion = new THREE.Mesh(
      new THREE.RingGeometry(1.35, 1.72, 24),
      goldTrimMat,
    );
    compassMedallion.rotation.x = -Math.PI / 2;
    compassMedallion.position.set(0, 0.068, 8.0);
    root.add(compassMedallion);

    const basinStep = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.22, 0.14, 16), stoneMaterial);
    basinStep.position.set(-3.1, 0.08, 8.2);
    root.add(basinStep);

    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.68, 1.84, 0.34, 16), stoneMaterial);
    basinOuter.position.set(-3.1, 0.22, 8.2);
    root.add(basinOuter);

    const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.52, 24), fountainWaterMat);
    basinWater.rotation.x = -Math.PI / 2;
    basinWater.position.set(-3.1, 0.4, 8.2);
    root.add(basinWater);

    fountainRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.32, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
      }),
    );
    fountainRingMesh.rotation.x = -Math.PI / 2;
    fountainRingMesh.position.set(-3.1, 0.415, 8.2);
    root.add(fountainRingMesh);

    const sprayCount = 24;
    fountainSprayBase = new Float32Array(sprayCount * 3);
    const sprayPos = new Float32Array(sprayCount * 3);
    for (let i = 0; i < sprayCount; i += 1) {
      const ang = (i / sprayCount) * Math.PI * 2;
      fountainSprayBase[i * 3] = Math.cos(ang);
      fountainSprayBase[i * 3 + 1] = (i % 7) / 7;
      fountainSprayBase[i * 3 + 2] = Math.sin(ang);
    }
    const sprayGeo = new THREE.BufferGeometry();
    sprayGeo.setAttribute("position", new THREE.BufferAttribute(sprayPos, 3));
    fountainSprayPoints = new THREE.Points(
      sprayGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xe0f7ff,
        size: 0.34,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    root.add(fountainSprayPoints);

    // 南城门大道高空迎宾彩旗暖灯绳
    const garlandLanterns = [];
    const garlandFlags = [];
    for (const gz of [15.8, 20.4]) {
      for (let gi = 0; gi < 7; gi += 1) {
        const t = gi / 6;
        const gx = -4.2 + t * 8.4;
        const gy = 4.65 - Math.sin(t * Math.PI) * 0.58;
        if (gi % 2 === 1) garlandLanterns.push([gx, gy, gz]);
        else garlandFlags.push([gx, gy - 0.12, gz]);
      }
    }
    const gBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.14, 6, 6), nightLampBulbMat, garlandLanterns.length);
    garlandLanterns.forEach(([gx, gy, gz], idx) => {
      dummy.position.set(gx, gy, gz);
      dummy.scale.set(1, 1.25, 1);
      dummy.updateMatrix();
      gBulbInst.setMatrixAt(idx, dummy.matrix);
    });
    gBulbInst.instanceMatrix.needsUpdate = true;
    root.add(gBulbInst);

    const gFlagInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.16, 0.34, 3), awningAmberMat, garlandFlags.length);
    garlandFlags.forEach(([gx, gy, gz], idx) => {
      dummy.position.set(gx, gy, gz);
      dummy.rotation.set(Math.PI, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      gFlagInst.setMatrixAt(idx, dummy.matrix);
    });
    gFlagInst.instanceMatrix.needsUpdate = true;
    root.add(gFlagInst);
  }

  // 2. 运河石砌护岸、系船石柱、三桥可行走桥面碰撞层与摇橹乌篷船
  function buildCanalEmbankmentsAndBoats() {
    const quayCoords = [];
    const bollardCoords = [];
    for (let x = -30.5; x <= 30.5; x += 2.0) {
      if (isBridgeOpening(x)) continue;
      quayCoords.push([x, 3.02], [x, -3.02]);
      if (Math.abs(Math.round(x)) % 4 === 0) {
        bollardCoords.push([x, 3.24], [x, -3.24]);
      }
    }

    const quayInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.04, 0.76, 0.42),
      stoneMaterial,
      quayCoords.length,
    );
    quayCoords.forEach(([qx, qz], idx) => {
      dummy.position.set(qx, -0.04, qz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      quayInst.setMatrixAt(idx, dummy.matrix);
    });
    quayInst.instanceMatrix.needsUpdate = true;
    root.add(quayInst);

    const bollardInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.52, 6),
      stoneMaterial,
      bollardCoords.length,
    );
    bollardCoords.forEach(([bx, bz], idx) => {
      dummy.position.set(bx, 0.28, bz);
      dummy.updateMatrix();
      bollardInst.setMatrixAt(idx, dummy.matrix);
    });
    bollardInst.instanceMatrix.needsUpdate = true;
    root.add(bollardInst);

    const navBridgeInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.14, 6.3),
      pavingMaterial,
      3,
    );
    navBridgeInst.userData = { walkableGround: true };
    [
      [0, 0.42, 0, 5.4],
      [12.5, 0.22, 0, 3.1],
      [-15.3, 0.22, 0, 3.0],
    ].forEach(([bx, by, bz, bw], idx) => {
      dummy.position.set(bx, by, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(bw, 1, 1);
      dummy.updateMatrix();
      navBridgeInst.setMatrixAt(idx, dummy.matrix);
    });
    navBridgeInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(navBridgeInst);
    root.add(navBridgeInst);

    for (const [pierX, boatX, boatZ, canopyMat, phase] of [
      [17.5, 19.2, 1.55, awningAmberMat, 0.4],
      [-7.6, -6.1, 1.62, crimsonMat, 2.3],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.1), woodMaterial);
      pier.position.set(pierX, 0.12, 2.35);
      root.add(pier);

      const boat = new THREE.Group();
      boat.position.set(boatX, -0.14, boatZ);
      boat.add(new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.28, 0.92), woodMaterial));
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
      const boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 6), nightLampBulbMat);
      boatLantern.position.set(1.25, 0.36, 0);
      boat.add(boatLantern);
      root.add(boat);
      animatedBoats.push({ group: boat, baseY: -0.14, phase });
    }
  }

  // 3. 四域文化牌坊地标与袅袅炉火炊烟 + 脚底踏尘微粒
  function buildFourRealmLandmarksAndSmoke() {
    const torii = new THREE.Group();
    torii.position.set(12.5, 0, -5.8);
    for (const px of [-1.65, 1.65]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 3.65, 8), crimsonMat);
      col.position.set(px, 1.82, 0);
      torii.add(col);
    }
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4.45, 0.24, 0.36), slateRoofMat);
    kasagi.position.set(0, 3.72, 0);
    torii.add(kasagi);
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.2, 0.24), crimsonMat);
    nuki.position.set(0, 2.92, 0);
    torii.add(nuki);
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.62, 0.14), goldTrimMat);
    tablet.position.set(0, 3.24, 0);
    torii.add(tablet);
    root.add(torii);

    const toroCoords = [[10.5, -7.2], [14.5, -7.2], [10.5, -9.8], [14.5, -9.8]];
    const toroPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.2, 1.05, 6), stoneMaterial, 4);
    const toroCapInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.42, 0.28, 6), stoneMaterial, 4);
    const toroBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.3, 0.32), nightLampBulbMat, 4);
    toroCoords.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, 0.52, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      toroPostInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(tx, 1.46, tz);
      dummy.updateMatrix();
      toroCapInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(tx, 1.18, tz);
      dummy.updateMatrix();
      toroBoxInst.setMatrixAt(idx, dummy.matrix);
    });
    toroPostInst.instanceMatrix.needsUpdate = true;
    toroCapInst.instanceMatrix.needsUpdate = true;
    toroBoxInst.instanceMatrix.needsUpdate = true;
    root.add(toroPostInst, toroCapInst, toroBoxInst);

    const yueArch = new THREE.Group();
    yueArch.position.set(8.2, 0, 8.4);
    yueArch.rotation.y = Math.PI / 2;
    for (const px of [-1.75, 1.75]) {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.55, 0.28), crimsonMat);
      p.position.set(px, 1.78, 0);
      yueArch.add(p);
    }
    const yueRoof = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.3, 0.72), goldTrimMat);
    yueRoof.position.set(0, 3.62, 0);
    yueArch.add(yueRoof);
    const yuePlaque = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.48, 0.18), jadeMat);
    yuePlaque.position.set(0, 3.12, 0);
    yueArch.add(yuePlaque);
    root.add(yueArch);

    const shenGate = new THREE.Group();
    shenGate.position.set(11.6, 0, -14.2);
    shenGate.rotation.y = -0.22;
    for (const px of [-1.6, 1.6]) {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.2, 3.6, 8), woodMaterial);
      col.position.set(px, 1.8, 0);
      shenGate.add(col);
    }
    const jadeEave1 = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.26, 0.78), jadeMat);
    jadeEave1.position.set(0, 3.65, 0);
    shenGate.add(jadeEave1);
    const jadeEave2 = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.24, 0.62), jadeMat);
    jadeEave2.position.set(0, 4.12, 0);
    shenGate.add(jadeEave2);
    root.add(shenGate);

    const forge = new THREE.Group();
    forge.position.set(-19.6, 0, 15.8);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.92, 1.35), stoneMaterial);
    hearth.position.y = 0.46;
    forge.add(hearth);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.68, 2.2, 0.68), stoneMaterial);
    chimney.position.set(-0.35, 1.65, -0.25);
    forge.add(chimney);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.18, 0.76), forgeCoalMat);
    coals.position.set(0.24, 0.94, 0.12);
    forge.add(coals);
    root.add(forge);

    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    chimneySmokePoints = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xf8fafc,
        size: isMobile ? 0.95 : 1.15,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      }),
    );
    chimneySmokePoints.frustumCulled = false;
    root.add(chimneySmokePoints);

    for (let i = 0; i < 16; i += 1) {
      footstepPositions[i * 3 + 1] = -20;
    }
    const dustGeo = new THREE.BufferGeometry();
    dustGeo.setAttribute("position", new THREE.BufferAttribute(footstepPositions, 3));
    footstepPoints = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xfef3c7,
        size: 0.58,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    footstepPoints.frustumCulled = false;
    root.add(footstepPoints);
  }

  // 4. 28 盏街灯夜间光晕（单次 THREE.Points 合批）
  function buildLampHalos() {
    const count = STREETLAMP_COORDS.length;
    const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 6, 6), nightLampBulbMat, count);
    const haloPos = new Float32Array((count + 1) * 3);

    STREETLAMP_COORDS.forEach(([lx, lz, lyaw], i) => {
      const armOffset = 0.42;
      const bx = lx + Math.cos(lyaw) * armOffset;
      const bz = lz - Math.sin(lyaw) * armOffset;
      dummy.position.set(bx, 2.74, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);

      haloPos[i * 3] = bx;
      haloPos[i * 3 + 1] = 2.74;
      haloPos[i * 3 + 2] = bz;
    });
    const forgeIdx = count * 3;
    haloPos[forgeIdx] = -19.36;
    haloPos[forgeIdx + 1] = 1.25;
    haloPos[forgeIdx + 2] = 15.92;

    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(bulbInst);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    lampHaloPoints = new THREE.Points(haloGeo, streetlampHaloMat);
    lampHaloPoints.frustumCulled = false;
    lampHaloPoints.visible = false;
    root.add(lampHaloPoints);
  }

  // 5. V3.0 外圈双层苍翠覆雪群山环、古引水石桥剪影、城郊草丘与东西运河远帆
  function buildHorizonVistaAndTerraces() {
    const bermGeo = new THREE.SphereGeometry(1, 10, 6);
    const bermInst = new THREE.InstancedMesh(bermGeo, meadowHillMat, SUBURBAN_BERMS.length);
    bermInst.castShadow = false;
    bermInst.receiveShadow = false;
    SUBURBAN_BERMS.forEach(([bx, bz, sx, sy, sz, yaw], i) => {
      dummy.position.set(bx, -0.36, bz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(sx, sy, sz);
      dummy.updateMatrix();
      bermInst.setMatrixAt(i, dummy.matrix);
    });
    bermInst.instanceMatrix.needsUpdate = true;
    root.add(bermInst);

    // 北岸公会城堡双层石阶裙座
    const plinthInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.26, 1), stoneMaterial, 2);
    [
      [0, 0.08, -12.4, 15.4, 7.6],
      [0, 0.22, -12.6, 12.8, 5.8],
    ].forEach(([px, py, pz, pw, pd], idx) => {
      dummy.position.set(px, py, pz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pw, 1, pd);
      dummy.updateMatrix();
      plinthInst.setMatrixAt(idx, dummy.matrix);
    });
    plinthInst.instanceMatrix.needsUpdate = true;
    root.add(plinthInst);

    // 外圈双层远山剪影环（中层苍翠群峰 + 外层覆雪高岭，正南迎宾峡谷豁开）
    const midCount = isMobile ? 16 : 22;
    const farCount = isMobile ? 14 : 18;
    const coneGeo = new THREE.ConeGeometry(1, 1, 7);
    coneGeo.translate(0, 0.5, 0);
    const midInst = new THREE.InstancedMesh(coneGeo, midMountainMat, midCount);
    const farInst = new THREE.InstancedMesh(coneGeo, farMountainMat, farCount);
    const snowInst = new THREE.InstancedMesh(coneGeo, snowCrestMat, farCount);
    midInst.castShadow = farInst.castShadow = snowInst.castShadow = false;

    for (let i = 0; i < midCount; i += 1) {
      const a = (i / midCount) * Math.PI * 2 + 0.09;
      const southGap = Math.abs(Math.cos(a)) < 0.24 && Math.sin(a) > 0.78;
      const r = southGap ? 72.0 : 58.0 + (i % 3) * 4.5;
      const w = southGap ? 9.5 : 13.5 + (i % 4) * 2.4;
      const h = southGap ? 8.2 : 14.5 + ((i * 7) % 5) * 3.2;
      dummy.position.set(Math.cos(a) * r, -1.2, Math.sin(a) * r);
      dummy.rotation.set(0, a * 1.3, 0);
      dummy.scale.set(w, h, w * 0.82);
      dummy.updateMatrix();
      midInst.setMatrixAt(i, dummy.matrix);
    }
    for (let i = 0; i < farCount; i += 1) {
      const a = (i / farCount) * Math.PI * 2 + 0.24;
      const isNorth = Math.sin(a) < -0.55;
      const r = 77.0 + (i % 3) * 5.0;
      const w = 17.0 + (i % 4) * 3.2;
      const h = (isNorth ? 28.5 : 21.5) + ((i * 5) % 4) * 3.6;
      const mx = Math.cos(a) * r;
      const mz = Math.sin(a) * r;
      dummy.position.set(mx, -1.5, mz);
      dummy.rotation.set(0, -a, 0);
      dummy.scale.set(w, h, w * 0.78);
      dummy.updateMatrix();
      farInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(mx, -1.5 + h * 0.64, mz);
      dummy.scale.set(w * 0.36, h * 0.37, w * 0.36 * 0.78);
      dummy.updateMatrix();
      snowInst.setMatrixAt(i, dummy.matrix);
    }
    midInst.instanceMatrix.needsUpdate = true;
    farInst.instanceMatrix.needsUpdate = true;
    snowInst.instanceMatrix.needsUpdate = true;
    root.add(midInst, farInst, snowInst);

    // 西北山谷古引水石拱桥与两座远景哨塔剪影（合批网格）
    const spans = 7;
    const aqBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial, spans + 4);
    aqBoxInst.castShadow = false;
    for (let s = 0; s <= spans; s += 1) {
      dummy.position.set(-46 + s * 3.8, 5.2, -47.5 - s * 0.45);
      dummy.rotation.set(0, -0.12, 0);
      dummy.scale.set(0.95, 11.2, 1.35);
      dummy.updateMatrix();
      aqBoxInst.setMatrixAt(s, dummy.matrix);
    }
    dummy.position.set(-32.7, 11.1, -49.1);
    dummy.rotation.set(0, -0.12, 0);
    dummy.scale.set(28.2, 1.15, 1.65);
    dummy.updateMatrix();
    aqBoxInst.setMatrixAt(spans + 1, dummy.matrix);
    [
      [39.5, 6.8, -50.5, 2.5, 14.5],
      [-50.5, 6.2, -31.5, 2.3, 13.2],
    ].forEach(([tx, ty, tz, tw, th], idx) => {
      dummy.position.set(tx, ty, tz);
      dummy.rotation.set(0, 0.35, 0);
      dummy.scale.set(tw, th, tw);
      dummy.updateMatrix();
      aqBoxInst.setMatrixAt(spans + 2 + idx, dummy.matrix);
    });
    aqBoxInst.instanceMatrix.needsUpdate = true;
    root.add(aqBoxInst);

    // 东西运河远景水脉延伸与 2 艘缓缓远航的白帆小舟
    const canalExtMat = new THREE.MeshBasicMaterial({ color: 0x158694, transparent: true, opacity: 0.88 });
    for (const extX of [-45.5, 45.5]) {
      const extWater = new THREE.Mesh(new THREE.PlaneGeometry(31.0, 6.1), canalExtMat);
      extWater.rotation.x = -Math.PI / 2;
      extWater.position.set(extX, -0.23, 0);
      root.add(extWater);
    }
    for (const [baseX, dir, phase] of [
      [38.5, 1, 0.6],
      [-39.5, -1, 2.4],
    ]) {
      const skiff = new THREE.Group();
      skiff.position.set(baseX, -0.12, dir * 0.6);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.3, 0.9), woodMaterial);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.75, 2.35, 3), sailClothMat);
      sail.position.set(0.1, 1.28, 0);
      sail.scale.set(1.15, 1, 0.22);
      skiff.add(hull, sail);
      root.add(skiff);
      distantSkiffs.push({ group: skiff, baseX, dir, phase });
    }
  }

  // 6. 精雕中世纪石拱桥/木廊桥、弯臂街灯、木长椅、广场繁花花坛与近景林峦
  function buildSculptedGlbTownscape() {
    if (!loadGlbCached) return;
    void (async () => {
      const [
        stoneBridgeG,
        timberBridgeG,
        lampG,
        benchG,
        flowerBlueG,
        flowerGoldG,
        mtnGltf,
        hillGltf,
      ] = await Promise.all([
        loadGlbCached("world/bridge_stone.glb"),
        loadGlbCached("world/bridge_timber.glb"),
        loadGlbCached("world/town_lamp.glb"),
        loadGlbCached("world/town_bench.glb"),
        loadGlbCached("world/flower_blue.glb"),
        loadGlbCached("world/flower_gold.glb"),
        loadGlbCached("world/mountain_trees.glb"),
        loadGlbCached("world/hills_trees.glb"),
      ]);

      if (stoneBridgeG?.scene) {
        addInstancedProto(
          THREE,
          root,
          stoneBridgeG.scene,
          [[0, 0.22, 0, 4.9, 0, 2.35, 3.38]],
          matPool,
          !isMobile,
        );
      }
      if (timberBridgeG?.scene) {
        addInstancedProto(
          THREE,
          root,
          timberBridgeG.scene,
          [
            [12.5, 0.02, 0, 2.65, 0, 1.75, 3.28],
            [-15.3, 0.02, 0, 2.55, 0, 1.75, 3.28],
          ],
          matPool,
          !isMobile,
        );
      }
      if (lampG?.scene) {
        const lampTransforms = STREETLAMP_COORDS.map(([lx, lz, lyaw]) => [lx, 0, lz, 3.05, lyaw + Math.PI]);
        addInstancedProto(THREE, root, lampG.scene, lampTransforms, matPool, false);
      } else {
        const fallbackPole = new THREE.InstancedMesh(
          new THREE.CylinderGeometry(0.06, 0.09, 2.65, 5),
          ironMat,
          STREETLAMP_COORDS.length,
        );
        STREETLAMP_COORDS.forEach(([lx, lz], idx) => {
          dummy.position.set(lx, 1.32, lz);
          dummy.updateMatrix();
          fallbackPole.setMatrixAt(idx, dummy.matrix);
        });
        fallbackPole.instanceMatrix.needsUpdate = true;
        root.add(fallbackPole);
      }
      if (benchG?.scene) {
        const benchTransforms = BENCH_COORDS.map(([bx, bz, byaw]) => [bx, 0.02, bz, 4.4, byaw]);
        addInstancedProto(THREE, root, benchG.scene, benchTransforms, matPool, false);
      }
      if (flowerBlueG?.scene) {
        addInstancedProto(
          THREE,
          root,
          flowerBlueG.scene,
          [
            [-2.45, 0.03, 6.5, 1.25, 0.4],
            [2.45, 0.03, 9.5, 1.25, 1.9],
            [-2.75, 0.02, 16.4, 1.3, 0.8],
            [2.75, 0.02, 18.8, 1.3, 2.2],
            [-4.6, 0.02, 3.6, 1.2, 1.1],
            [4.6, 0.02, 3.6, 1.2, 2.6],
          ],
          matPool,
          false,
          true,
        );
      }
      if (flowerGoldG?.scene) {
        addInstancedProto(
          THREE,
          root,
          flowerGoldG.scene,
          [
            [2.45, 0.03, 6.5, 1.28, 1.2],
            [-2.45, 0.03, 9.5, 1.28, 2.7],
            [2.75, 0.02, 16.4, 1.3, 0.3],
            [-2.75, 0.02, 18.8, 1.3, 1.7],
            [-2.8, 0.02, 13.8, 1.2, 0.9],
            [2.8, 0.02, 13.8, 1.2, 2.4],
          ],
          matPool,
          false,
          true,
        );
      }

      const mtnTransforms = [];
      const hillTransforms = [];
      const peaks = isMobile ? 14 : 20;
      for (let i = 0; i < peaks; i += 1) {
        const ang = (i / peaks) * Math.PI * 2 + 0.14;
        const isSouthAxis = Math.abs(Math.cos(ang)) < 0.18 && Math.sin(ang) > 0.84;
        const rMtn = isSouthAxis ? 47.5 : 38.5 + (i % 3) * 3.2;
        const scMtn = isSouthAxis ? 6.4 : 8.8 + (i % 4) * 1.35;
        mtnTransforms.push([Math.cos(ang) * rMtn, -0.55, Math.sin(ang) * rMtn, scMtn, -ang + Math.PI * 0.5]);
        if (!isSouthAxis && i % 2 === 0) {
          const rHill = 32.8 + (i % 3) * 1.6;
          hillTransforms.push([Math.cos(ang + 0.12) * rHill, -0.45, Math.sin(ang + 0.12) * rHill, 5.5 + (i % 3) * 0.8, ang * 1.7]);
        }
      }
      if (mtnGltf?.scene) {
        addInstancedProto(THREE, root, mtnGltf.scene, mtnTransforms, matPool, false);
      }
      if (hillGltf?.scene) {
        addInstancedProto(THREE, root, hillGltf.scene, hillTransforms, matPool, false);
      }
    })();
  }

  buildRoadsAndPlazas();
  buildCanalEmbankmentsAndBoats();
  buildFourRealmLandmarksAndSmoke();
  buildLampHalos();
  buildHorizonVistaAndTerraces();
  buildSculptedGlbTownscape();

  return {
    group: root,
    update(nowSec, windowGlow = 0, dt = 0.016, heroMove = null) {
      nightLampBulbMat.color.setRGB(1.0 + windowGlow * 0.45, 0.89 + windowGlow * 0.25, 0.62);
      nightLampBulbMat.opacity = 0.36 + windowGlow * 0.64;
      if (lampHaloPoints) {
        const showHalos = windowGlow > 0.04;
        lampHaloPoints.visible = showHalos;
        if (showHalos) streetlampHaloMat.opacity = windowGlow * 0.68;
      }
      forgeCoalMat.opacity = 0.74 + Math.sin(nowSec * 5.2) * 0.18;

      if (fountainRingMesh) {
        fountainRingMesh.scale.setScalar(0.92 + Math.sin(nowSec * 2.8) * 0.08);
        fountainRingMesh.rotation.z = nowSec * 0.35;
      }
      if (fountainSprayPoints && fountainSprayBase) {
        const attr = fountainSprayPoints.geometry.attributes.position;
        const arr = attr.array;
        for (let i = 0; i < 24; i += 1) {
          const t = (nowSec * 1.15 + fountainSprayBase[i * 3 + 1]) % 1;
          const r = 0.16 + t * 1.18;
          arr[i * 3] = -3.1 + fountainSprayBase[i * 3] * r;
          arr[i * 3 + 1] = 0.85 + Math.sin(t * Math.PI) * 1.05 * (1 - t * 0.35);
          arr[i * 3 + 2] = 8.2 + fountainSprayBase[i * 3 + 2] * r;
        }
        attr.needsUpdate = true;
      }

      if (chimneySmokePoints) {
        const sAttr = chimneySmokePoints.geometry.attributes.position;
        const sArr = sAttr.array;
        for (let i = 0; i < 32; i += 1) {
          const [ex, ey, ez] = CHIMNEY_EMITTERS[i & 3];
          const phase = ((nowSec * 0.32 + (i >> 2) / 8) % 1);
          sArr[i * 3] = ex + phase * 0.85 + Math.sin(nowSec * 1.3 + i) * 0.18 * phase;
          sArr[i * 3 + 1] = ey + phase * 3.1;
          sArr[i * 3 + 2] = ez - phase * 0.45 + Math.cos(nowSec * 1.1 + i) * 0.15 * phase;
        }
        sAttr.needsUpdate = true;
      }

      if (footstepPoints) {
        if (heroMove && heroMove.moving) {
          footstepPoints.material.color.setHex(heroMove.sprint ? 0x6ee7b7 : 0xfef3c7);
          footstepSpawnCooldown -= dt;
          if (footstepSpawnCooldown <= 0) {
            footstepSpawnCooldown = heroMove.sprint ? 0.075 : 0.13;
            const slot = footstepCursor & 15;
            footstepCursor += 1;
            const spread = slot % 2 === 0 ? 0.16 : -0.16;
            footstepPositions[slot * 3] = heroMove.x + Math.cos(heroMove.yaw) * spread;
            footstepPositions[slot * 3 + 1] = heroMove.y + 0.08;
            footstepPositions[slot * 3 + 2] = heroMove.z - Math.sin(heroMove.yaw) * spread;
            footstepLives[slot] = 0.48;
          }
        }
        let anyAlive = false;
        for (let i = 0; i < 16; i += 1) {
          if (footstepLives[i] > 0) {
            anyAlive = true;
            footstepLives[i] = Math.max(0, footstepLives[i] - dt);
            footstepPositions[i * 3 + 1] += dt * 0.62;
            if (footstepLives[i] <= 0) footstepPositions[i * 3 + 1] = -20;
          }
        }
        footstepPoints.visible = anyAlive;
        if (anyAlive) footstepPoints.geometry.attributes.position.needsUpdate = true;
      }

      for (const b of animatedBoats) {
        b.group.position.y = b.baseY + Math.sin(nowSec * 1.85 + b.phase) * 0.045;
        b.group.rotation.z = Math.sin(nowSec * 1.35 + b.phase) * 0.032;
      }
      for (const sk of distantSkiffs) {
        sk.group.position.x = sk.baseX + Math.sin(nowSec * 0.16 + sk.phase) * 6.5 * sk.dir;
        sk.group.position.y = -0.12 + Math.sin(nowSec * 1.5 + sk.phase) * 0.04;
        sk.group.rotation.z = Math.sin(nowSec * 1.2 + sk.phase) * 0.035;
      }
    },
  };
}
