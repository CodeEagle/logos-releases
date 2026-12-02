/**
 * 言灵大陆 · 雾桥四域立体城邦全合批基础设施 (`web-shell/scene3d-townscape.js`)
 *
 * 移动端 60FPS 极致合批优化：
 * 1. 全城 16 段石板大道合批为 **1 个 `InstancedMesh`**，9 座八角广场与石缘合批为 **2 个 `InstancedMesh`**；
 * 2. 东西两座拱式木廊桥（74 个桥面/栏杆/立柱部件）合批为 **4 个 `InstancedMesh`**；
 * 3. 全城 28 盏铸铁街灯光晕由 28 个独立 `Sprite` 升级为 **单次 `THREE.Points` GPU 合批绘制（1 Draw Call）**；
 * 4. 运河驳岸石墙、44 根系船石柱与 36 座远景层峦全部采用 `InstancedMesh`，兼顾立体城邦丰富度与手机端丝滑帧率。
 */

import { addInstancedProto } from "./scene3d-actors.js";

const STREETLAMP_COORDS = [
  [-2.55, 24.5], [2.55, 24.5],
  [-2.55, 19.2], [2.55, 19.2],
  [-2.55, 13.6], [2.55, 13.6],
  [-2.55, 4.2], [2.55, 4.2],
  [-2.55, -4.2], [2.55, -4.2],
  [-2.55, -14.8], [2.55, -14.8],
  [-2.55, -19.6], [2.55, -19.6],
  [-8.2, 4.3], [-14.2, 4.3], [-16.6, 11.8], [-15.2, 16.2],
  [7.8, 4.3], [14.8, 4.3], [16.4, 9.2],
  [-7.6, -4.3], [-14.2, -4.3], [-15.2, -9.8],
  [7.8, -4.3], [14.8, -4.3], [15.8, -9.6],
  [11.2, -17.6], [3.6, -21.2],
];

const ROAD_SEGMENTS = [
  { x: 0, z: 15.8, w: 3.8, len: 24.4, yaw: 0 },
  { x: 0, z: -15.2, w: 3.8, len: 23.2, yaw: 0 },
  { x: -1.5, z: 4.55, w: 42.0, len: 2.35, yaw: 0 },
  { x: 0, z: -4.55, w: 39.0, len: 2.35, yaw: 0 },
  { x: 8.2, z: 8.4, w: 11.5, len: 2.5, yaw: -0.06 },
  { x: -7.8, z: 8.4, w: 11.2, len: 2.5, yaw: 0.06 },
  { x: -14.6, z: 13.8, w: 2.4, len: 9.8, yaw: 0.56 },
  { x: -6.2, z: 20.6, w: 2.2, len: 9.6, yaw: 0.72 },
  { x: 10.5, z: 17.6, w: 2.2, len: 12.5, yaw: -0.78 },
  { x: -7.6, z: -8.6, w: 10.6, len: 2.4, yaw: -0.05 },
  { x: 7.8, z: -8.6, w: 10.8, len: 2.4, yaw: 0.05 },
  { x: 13.2, z: -14.4, w: 2.35, len: 9.8, yaw: -0.14 },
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
  const awningCreamMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));

  const nightLampBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.45,
  });
  const streetlampHaloMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffc46b,
    size: isMobile ? 2.1 : 2.6,
    sizeAttenuation: true,
    transparent: true,
    opacity: 0,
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
  let lampHaloPoints = null;
  const dummy = new THREE.Object3D();

  // 1. 全合批石板路网与八角广场基座（仅 3 Draw Calls）
  function buildRoadsAndPlazas() {
    const roadInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.08, 1),
      pavingMaterial,
      ROAD_SEGMENTS.length,
    );
    roadInst.receiveShadow = !isMobile;
    roadInst.userData = { walkableGround: true };
    ROAD_SEGMENTS.forEach((seg, i) => {
      dummy.position.set(seg.x, 0.01, seg.z);
      dummy.rotation.set(0, seg.yaw || 0, 0);
      dummy.scale.set(seg.w, 1, seg.len);
      dummy.updateMatrix();
      roadInst.setMatrixAt(i, dummy.matrix);
    });
    roadInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(roadInst);
    root.add(roadInst);

    const octGeo = new THREE.CylinderGeometry(1, 1.03, 0.09, 16);
    const rimGeo = new THREE.CylinderGeometry(1.04, 1.06, 0.06, 16);
    const plazaInst = new THREE.InstancedMesh(octGeo, pavingMaterial, PLAZA_DISCS.length);
    const rimInst = new THREE.InstancedMesh(rimGeo, stoneMaterial, PLAZA_DISCS.length);
    plazaInst.receiveShadow = !isMobile;
    plazaInst.userData = { walkableGround: true };
    PLAZA_DISCS.forEach((pl, i) => {
      dummy.position.set(pl.x, 0.015, pl.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pl.r, 1, pl.r);
      dummy.updateMatrix();
      plazaInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(pl.x, 0.002, pl.z);
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
    });
    plazaInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(plazaInst);
    root.add(plazaInst);
    root.add(rimInst);

    // 水井广场中央叠水喷泉池与围合木椅
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.92, 2.08, 0.34, 12), stoneMaterial);
    basinOuter.position.set(0, 0.17, 8.0);
    root.add(basinOuter);

    const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.72, 20), fountainWaterMat);
    basinWater.rotation.x = -Math.PI / 2;
    basinWater.position.set(0, 0.35, 8.0);
    root.add(basinWater);

    fountainRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.12, 1.48, 20),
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

    const benchInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1.35, 0.12, 0.42), woodMaterial, 4);
    [
      [-3.5, 6.2, 0.55],
      [3.5, 6.2, -0.55],
      [-3.5, 9.8, 2.58],
      [3.5, 9.8, -2.58],
    ].forEach(([bx, bz, byaw], idx) => {
      dummy.position.set(bx, 0.36, bz);
      dummy.rotation.set(0, byaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      benchInst.setMatrixAt(idx, dummy.matrix);
    });
    benchInst.instanceMatrix.needsUpdate = true;
    root.add(benchInst);
  }

  // 2. 全合批运河石砌驳岸、系船石柱、东西拱式木廊桥与乌篷摇橹船
  function buildCanalEmbankmentsAndBridges() {
    const quayCoords = [];
    const bollardCoords = [];
    for (let x = -30.5; x <= 30.5; x += 2.0) {
      if (isBridgeOpening(x)) continue;
      quayCoords.push([x, 3.02], [x, -3.02]);
      if (Math.abs(Math.round(x)) % 4 === 0) {
        bollardCoords.push([x, 3.22], [x, -3.22]);
      }
    }

    const quayInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.04, 0.72, 0.38),
      stoneMaterial,
      quayCoords.length,
    );
    quayCoords.forEach(([qx, qz], idx) => {
      dummy.position.set(qx, -0.06, qz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      quayInst.setMatrixAt(idx, dummy.matrix);
    });
    quayInst.instanceMatrix.needsUpdate = true;
    root.add(quayInst);

    const bollardInst = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.14, 0.17, 0.54, 6),
      stoneMaterial,
      bollardCoords.length,
    );
    bollardCoords.forEach(([bx, bz], idx) => {
      dummy.position.set(bx, 0.27, bz);
      dummy.updateMatrix();
      bollardInst.setMatrixAt(idx, dummy.matrix);
    });
    bollardInst.instanceMatrix.needsUpdate = true;
    root.add(bollardInst);

    // 东西两座侧翼木拱桥合批为 InstancedMesh（消除 74 个独立 Mesh Draw Call！）
    const segs = 9;
    const deckTransforms = [];
    const postTransforms = [];
    const crimsonRails = [];
    const woodRails = [];
    for (const [bridgeX, bridgeW, isCrimson] of [
      [12.5, 3.2, true],
      [-15.3, 3.0, false],
    ]) {
      for (let i = 0; i < segs; i += 1) {
        const z = -2.88 + (i / (segs - 1)) * 5.76;
        const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
        const y = archT * 0.3;
        deckTransforms.push([bridgeX, y + 0.02, z, bridgeW]);
        for (const side of [-1, 1]) {
          const rx = bridgeX + side * (bridgeW * 0.5 - 0.12);
          if (isCrimson) crimsonRails.push([rx, y + 0.54, z]);
          else woodRails.push([rx, y + 0.54, z]);
          if (i % 2 === 0) postTransforms.push([rx, y + 0.34, z]);
        }
      }
    }

    const deckInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.2, 0.76),
      woodMaterial,
      deckTransforms.length,
    );
    deckInst.userData = { walkableGround: true };
    deckTransforms.forEach(([dx, dy, dz, dw], i) => {
      dummy.position.set(dx, dy, dz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(dw, 1, 1);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);
    });
    deckInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(deckInst);
    root.add(deckInst);

    const postInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.72, 0.16),
      woodMaterial,
      postTransforms.length,
    );
    postTransforms.forEach(([px, py, pz], i) => {
      dummy.position.set(px, py, pz);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postInst.setMatrixAt(i, dummy.matrix);
    });
    postInst.instanceMatrix.needsUpdate = true;
    root.add(postInst);

    for (const [arr, mat] of [
      [crimsonRails, crimsonMat],
      [woodRails, woodMaterial],
    ]) {
      const rInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.1, 0.1, 0.78), mat, arr.length);
      arr.forEach(([rx, ry, rz], i) => {
        dummy.position.set(rx, ry, rz);
        dummy.updateMatrix();
        rInst.setMatrixAt(i, dummy.matrix);
      });
      rInst.instanceMatrix.needsUpdate = true;
      root.add(rInst);
    }

    // 东市集码头 & 西酒馆渡口栈桥 + 两艘轻摇木船
    for (const [pierX, boatX, boatZ, canopyMat, phase] of [
      [17.5, 19.2, 1.55, awningAmberMat, 0.4],
      [-7.6, -6.1, 1.62, crimsonMat, 2.3],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.18, 2.2), woodMaterial);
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
        new THREE.CylinderGeometry(0.46, 0.46, 1.25, 6, 1, false, 0, Math.PI),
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

  // 3. 四域标志性街景建筑（和州朱红大鸟居+合批石灯笼、粤海骑楼牌坊+彩篷摊、神州飞檐牌楼、矮人锻炉）
  function buildFourRealmLandmarks() {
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

    // 4 座参道石灯笼合批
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
    yueArch.position.set(7.6, 0, 8.4);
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
      stall.add(counter);
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.12, 1.35), matA);
      canopy.position.set(0, 1.92, 0.08);
      canopy.rotation.x = 0.18;
      stall.add(canopy);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(2.18, 0.1, 0.12), awningCreamMat);
      trim.position.set(0, 1.78, 0.72);
      stall.add(trim);
      root.add(stall);
    }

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
  }

  // 4. 全城 28 盏铸铁街灯（全部合批：灯杆/灯帽/灯芯各 1 个 InstancedMesh + 光晕 1 个 Points！）
  function buildStreetlamps() {
    const count = STREETLAMP_COORDS.length;
    const poleInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.06, 0.09, 2.65, 5), ironMat, count);
    const capInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.24, 0.22, 5), ironMat, count);
    const bulbInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), nightLampBulbMat, count);
    const haloPos = new Float32Array((count + 1) * 3);

    STREETLAMP_COORDS.forEach(([lx, lz], i) => {
      dummy.position.set(lx, 1.32, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 2.86, lz);
      dummy.updateMatrix();
      capInst.setMatrixAt(i, dummy.matrix);

      dummy.position.set(lx, 2.64, lz);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);

      haloPos[i * 3] = lx;
      haloPos[i * 3 + 1] = 2.64;
      haloPos[i * 3 + 2] = lz;
    });
    // 顺带将矮人铁匠炉火光晕并入同一 Points 缓冲（0 额外 Draw Call）
    const forgeIdx = count * 3;
    haloPos[forgeIdx] = -19.36;
    haloPos[forgeIdx + 1] = 1.25;
    haloPos[forgeIdx + 2] = 15.92;

    poleInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(poleInst, capInst, bulbInst);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    lampHaloPoints = new THREE.Points(haloGeo, streetlampHaloMat);
    lampHaloPoints.frustumCulled = false;
    lampHaloPoints.visible = false;
    root.add(lampHaloPoints);
  }

  // 5. 四周远景层峦与翠林丘陵环抱（关闭远山实时阴影投射，仅 2 个 InstancedMesh）
  function buildValleyHorizonRing() {
    if (!loadGlbCached) return;
    void (async () => {
      const [mtnGltf, hillGltf] = await Promise.all([
        loadGlbCached("world/mountain_trees.glb"),
        loadGlbCached("world/hills_trees.glb"),
      ]);
      const mtnTransforms = [];
      const hillTransforms = [];
      const peaks = isMobile ? 14 : 20;
      for (let i = 0; i < peaks; i += 1) {
        const ang = (i / peaks) * Math.PI * 2 + 0.14;
        const isSouthAxis = Math.abs(Math.cos(ang)) < 0.18 && Math.sin(ang) > 0.84;
        const rMtn = isSouthAxis ? 46.5 : 38.5 + (i % 3) * 3.2;
        const scMtn = isSouthAxis ? 6.2 : 8.6 + (i % 4) * 1.35;
        mtnTransforms.push([Math.cos(ang) * rMtn, -0.55, Math.sin(ang) * rMtn, scMtn, -ang + Math.PI * 0.5]);
        if (!isSouthAxis && i % 2 === 0) {
          const rHill = 32.8 + (i % 3) * 1.6;
          hillTransforms.push([Math.cos(ang + 0.12) * rHill, -0.45, Math.sin(ang + 0.12) * rHill, 5.4 + (i % 3) * 0.8, ang * 1.7]);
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
  buildCanalEmbankmentsAndBridges();
  buildFourRealmLandmarks();
  buildStreetlamps();
  buildValleyHorizonRing();

  return {
    group: root,
    update(nowSec, windowGlow = 0) {
      nightLampBulbMat.opacity = 0.34 + windowGlow * 0.66;
      if (lampHaloPoints) {
        const showHalos = windowGlow > 0.04;
        lampHaloPoints.visible = showHalos;
        if (showHalos) streetlampHaloMat.opacity = windowGlow * 0.82;
      }
      forgeCoalMat.opacity = 0.72 + Math.sin(nowSec * 5.2) * 0.18;

      if (fountainRingMesh) {
        fountainRingMesh.scale.setScalar(0.92 + Math.sin(nowSec * 2.8) * 0.08);
        fountainRingMesh.rotation.z = nowSec * 0.35;
      }

      for (const b of animatedBoats) {
        b.group.position.y = b.baseY + Math.sin(nowSec * 1.85 + b.phase) * 0.045;
        b.group.rotation.z = Math.sin(nowSec * 1.35 + b.phase) * 0.032;
      }
    },
  };
}
