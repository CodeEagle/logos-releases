/**
 * 言灵大陆 · V5.0 `144m × 144m` 宏大城邦大道、十座八角广场、三桥实体石栏、双层远山群峰与运河远帆
 * (`web-shell/scene3d-townscape.js`)
 *
 * 与 `src/scene3d/world-colliders.ts` 保持严格 1:1 几何及高度对齐：
 * 1. 中轴迎宾大道贯穿 `z ∈ [-54, +60]`，南北滨河长街横贯 `x ∈ [-58, +58]`；
 * 2. `8.4m` 宽碧波运河 (`|z| < 4.2m`) 两侧石砌驳岸与系船柱，配合中央石拱桥 (`x = 0`)、东木廊桥 (`x = 28`)、西水车桥 (`x = -32`) 及两侧实体桥栏；
 * 3. 外圈缓坡草丘 (`r = 72m~86m`) 与双层苍翠覆雪群山环 (`r = 112m~158m`) 包裹辽阔山谷。
 */

import { addInstancedProto } from "./scene3d-actors.js";
import { createPitchedRoofGeo } from "./scene3d-materials.js";

const URBAN_TOWNHOUSES = [
  // 南城门迎宾大道两侧二/三层实景街区联排建筑 (x >= ±11.2, 避开主路与视线)
  { x: -12.6, z: 48.8, yaw: 1.57, w: 4.8, d: 3.8, h1: 1.65, h2: 1.85, slate: false, awning: true },
  { x: 12.6, z: 48.8, yaw: -1.57, w: 4.8, d: 3.8, h1: 1.65, h2: 1.95, slate: true, awning: false },
  { x: -13.4, z: 38.8, yaw: 1.57, w: 5.2, d: 3.9, h1: 1.7, h2: 2.1, slate: true, awning: true },
  { x: 13.4, z: 38.8, yaw: -1.57, w: 5.0, d: 3.9, h1: 1.7, h2: 1.9, slate: false, awning: true },
  { x: -13.0, z: 31.4, yaw: 1.57, w: 4.6, d: 3.6, h1: 1.6, h2: 1.75, slate: false, awning: false },
  { x: 13.0, z: 31.4, yaw: -1.57, w: 4.6, d: 3.6, h1: 1.6, h2: 1.85, slate: true, awning: false },
  // 中心水井广场外围左右街坊群 (x = ±14.8..18.5, 框住 View 02 远景天际线)
  { x: -14.8, z: 22.8, yaw: 1.48, w: 4.8, d: 3.8, h1: 1.75, h2: 2.05, slate: true, awning: true },
  { x: 14.8, z: 22.8, yaw: -1.48, w: 4.8, d: 3.8, h1: 1.75, h2: 2.05, slate: false, awning: true },
  { x: -14.8, z: 12.6, yaw: 1.57, w: 4.6, d: 3.7, h1: 1.65, h2: 1.9, slate: false, awning: true },
  { x: 14.8, z: 12.6, yaw: -1.57, w: 4.6, d: 3.7, h1: 1.65, h2: 1.95, slate: true, awning: true },
  // 东市集商铺街区
  { x: 24.4, z: 28.8, yaw: 3.14, w: 5.2, d: 3.9, h1: 1.75, h2: 2.15, slate: false, awning: true },
  { x: 31.8, z: 28.8, yaw: 3.14, w: 5.0, d: 3.8, h1: 1.7, h2: 1.95, slate: true, awning: true },
  { x: 39.2, z: 24.2, yaw: -1.57, w: 4.8, d: 3.8, h1: 1.65, h2: 1.9, slate: false, awning: true },
  { x: 39.8, z: 12.8, yaw: -1.57, w: 4.6, d: 3.6, h1: 1.6, h2: 1.85, slate: true, awning: false },
  // 西岸龙息酒馆街区
  { x: -25.2, z: 28.8, yaw: 3.14, w: 5.2, d: 3.9, h1: 1.75, h2: 2.1, slate: false, awning: true },
  { x: -32.6, z: 28.8, yaw: 3.14, w: 4.8, d: 3.8, h1: 1.68, h2: 1.9, slate: true, awning: false },
  { x: -39.4, z: 19.6, yaw: 1.57, w: 4.8, d: 3.7, h1: 1.65, h2: 1.95, slate: true, awning: true },
  // 北岸公会东西两侧书院与骑士团街屋 (z <= -13.5)
  { x: -17.4, z: -14.2, yaw: 0, w: 5.0, d: 3.8, h1: 1.75, h2: 2.0, slate: true, awning: false },
  { x: 17.4, z: -14.2, yaw: 0, w: 5.0, d: 3.8, h1: 1.75, h2: 2.0, slate: false, awning: false },
  { x: -18.8, z: -26.2, yaw: 0.45, w: 4.8, d: 3.7, h1: 1.7, h2: 2.05, slate: true, awning: false },
  { x: 18.8, z: -26.2, yaw: -0.45, w: 4.8, d: 3.7, h1: 1.7, h2: 2.05, slate: true, awning: false },
  { x: -35.8, z: -13.4, yaw: 0, w: 4.8, d: 3.7, h1: 1.65, h2: 1.9, slate: false, awning: true },
  { x: 35.8, z: -13.4, yaw: 0, w: 4.8, d: 3.7, h1: 1.65, h2: 1.9, slate: true, awning: false },
  { x: -34.2, z: -28.4, yaw: 0.35, w: 4.8, d: 3.6, h1: 1.65, h2: 1.85, slate: true, awning: false },
];

const URBAN_STALLS = [
  [-5.2, 43.2, 1.57], [5.2, 43.2, -1.57],
  [-4.8, 32.8, 1.57], [4.8, 32.8, -1.57],
  [23.2, 14.2, 0.2], [32.4, 18.6, -0.5],
  [-22.8, 18.4, 0.45], [-29.4, 13.8, 0.15],
];

const STREETLAMP_COORDS = [
  [-3.2, 50.2, 1.57], [3.2, 50.2, -1.57],
  [-3.2, 41.5, 1.57], [3.2, 41.5, -1.57],
  [-3.2, 31.0, 1.57], [3.2, 31.0, -1.57],
  [-4.8, 5.4, 0.6], [4.8, 5.4, -0.6],
  [-4.8, -5.4, 2.5], [4.8, -5.4, -2.5],
  [-3.2, -31.0, 1.57], [3.2, -31.0, -1.57],
  [-3.2, -43.5, 1.57], [3.2, -43.5, -1.57],
  [-15.5, 5.8, 0], [-28.5, 5.8, 0], [-36.2, 28.5, 1.57], [-38.8, 36.2, 1.57],
  [15.5, 5.8, 0], [28.5, 5.8, 0], [34.2, 18.8, -1.57],
  [-15.5, -5.8, 3.14], [-28.5, -5.8, 3.14], [-31.8, -18.6, 1.57],
  [15.5, -5.8, 3.14], [28.5, -5.8, 3.14], [32.4, -18.8, -1.57],
  [25.6, -39.5, -1.57],
];

const BENCH_COORDS = [
  [-6.8, 14.8, 0.58], [6.8, 14.8, -0.58],
  [-6.8, 21.8, 2.56], [6.8, 21.8, -2.56],
  [-3.8, 35.8, 1.57], [3.8, 35.8, -1.57],
  [-12.4, 5.1, 3.14], [12.4, 5.1, 3.14],
  [-12.4, -5.1, 0], [12.4, -5.1, 0],
  [-6.8, -18.6, 1.57], [6.8, -18.6, -1.57],
];

const CHIMNEY_EMITTERS = [
  [-44.15, 2.85, 36.55],
  [-8.75, 4.75, 43.65],
  [-28.55, 4.85, 23.95],
  [32.65, 4.65, 39.65],
];

const ROAD_SEGMENTS = [
  { x: 0, z: 32.5, w: 5.4, len: 56.5, yaw: 0 },
  { x: 0, z: -30.5, w: 5.2, len: 52.5, yaw: 0 },
  { x: 0, z: 6.4, w: 108.0, len: 3.4, yaw: 0 },
  { x: 0, z: -6.4, w: 104.0, len: 3.4, yaw: 0 },
  { x: 15.0, z: 18.5, w: 26.0, len: 3.4, yaw: -0.03 },
  { x: -14.0, z: 18.5, w: 25.0, len: 3.4, yaw: 0.03 },
  { x: -32.0, z: 29.5, w: 3.4, len: 23.5, yaw: 0.48 },
  { x: 18.0, z: 39.5, w: 3.2, len: 29.0, yaw: -0.95 },
  { x: -15.0, z: -20.0, w: 24.0, len: 3.3, yaw: -0.03 },
  { x: 15.0, z: -20.0, w: 24.0, len: 3.3, yaw: 0.03 },
  { x: 29.0, z: -32.0, w: 3.3, len: 24.0, yaw: -0.08 },
  { x: 15.0, z: -46.0, w: 26.0, len: 3.1, yaw: 0.14 },
  { x: 28.0, z: 11.8, w: 3.8, len: 13.2, yaw: 0 },
  { x: 28.0, z: -11.8, w: 3.8, len: 13.2, yaw: 0 },
  { x: -32.0, z: 11.8, w: 3.6, len: 13.2, yaw: 0 },
  { x: -32.0, z: -11.8, w: 3.6, len: 13.2, yaw: 0 },
];

const CURB_SEGMENTS = [
  [-2.85, 36.0, 0.28, 34.0, 0], [2.85, 36.0, 0.28, 34.0, 0],
  [-2.75, -34.0, 0.28, 32.0, 0], [2.75, -34.0, 0.28, 32.0, 0],
  [-16.2, 4.42, 22.4, 0.3, 0], [16.2, 4.42, 22.4, 0.3, 0],
  [-16.2, -4.42, 22.4, 0.3, 0], [16.2, -4.42, 22.4, 0.3, 0],
];

const PLAZA_DISCS = [
  { x: 0, z: 18.0, r: 9.2 },
  { x: 0, z: 40.0, r: 7.4 },
  { x: 28.0, z: 18.5, r: 8.2 },
  { x: -26.0, z: 18.5, r: 8.0 },
  { x: -38.0, z: 40.0, r: 7.4 },
  { x: 0, z: -20.0, r: 9.0 },
  { x: -28.0, z: -20.0, r: 7.6 },
  { x: 28.0, z: -20.0, r: 7.8 },
  { x: 30.0, z: -44.0, r: 7.8 },
  { x: 0, z: -48.0, r: 8.0 },
  { x: -54.0, z: 48.0, r: 4.2 },
];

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

function isBridgeOpening(x) {
  return (x >= -4.8 && x <= 4.8) || (x >= -15.4 && x <= -9.2) || (x >= 25.4 && x <= 30.6) || (x >= -34.6 && x <= -29.4);
}

export function createTownscapeInfrastructure({
  THREE,
  parentGroup,
  matPool,
  pavingMaterial,
  woodMaterial,
  stoneMaterial,
  archTex = null,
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
  const slateRoofMat = archTex?.slateRoofMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xe2e8f0, map: archTex.slateRoofMap }), {
          normalMap: archTex.roofShingleNormal,
          userData: { matClass: "roof" },
        }),
      )
    : matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x334155 }));
  const terraRoofMat = archTex?.terracottaRoofMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xf2e4dc, map: archTex.terracottaRoofMap }), {
          normalMap: archTex.roofShingleNormal,
          userData: { matClass: "roof" },
        }),
      )
    : crimsonMat;
  const tudorUpperMat = archTex?.tudorFacadeMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xf7f2e6, map: archTex.tudorFacadeMap }), {
          userData: { matClass: "stone" },
        }),
      )
    : stoneMaterial;
  const awningStripeMat = archTex?.awningStripeMap
    ? matPool.getStylizedMaterial(
        Object.assign(new THREE.MeshBasicMaterial({ color: 0xffffff, map: archTex.awningStripeMap }), {
          userData: { matClass: "roof" },
        }),
      )
    : matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const ironMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x292524 }));
  const awningAmberMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const meadowHillMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x4f8f46 }));
  const sailClothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xfffbeb }));

  const nightLampBulbMat = new THREE.MeshBasicMaterial({
    color: 0xffe49e,
    transparent: true,
    opacity: 0.45,
  });
  const streetlampHaloMat = new THREE.PointsMaterial({
    map: glowTex,
    color: 0xffc46b,
    size: isMobile ? 2.2 : 2.7,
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

  function buildRoadsAndPlazas() {
    const roadGeo = new THREE.PlaneGeometry(1, 1);
    roadGeo.rotateX(-Math.PI / 2);
    const roadInst = new THREE.InstancedMesh(roadGeo, pavingMaterial, ROAD_SEGMENTS.length);
    roadInst.receiveShadow = !isMobile;
    roadInst.userData = { walkableGround: true };
    ROAD_SEGMENTS.forEach((seg, i) => {
      dummy.position.set(seg.x, 0.026, seg.z);
      dummy.rotation.set(0, seg.yaw || 0, 0);
      dummy.scale.set(seg.w, 1, seg.len);
      dummy.updateMatrix();
      roadInst.setMatrixAt(i, dummy.matrix);
    });
    roadInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(roadInst);
    root.add(roadInst);

    const curbInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(1, 0.14, 1),
      stoneMaterial,
      CURB_SEGMENTS.length,
    );
    CURB_SEGMENTS.forEach(([cx, cz, cw, cl, cyaw], i) => {
      dummy.position.set(cx, 0.07, cz);
      dummy.rotation.set(0, cyaw || 0, 0);
      dummy.scale.set(cw, 1, cl);
      dummy.updateMatrix();
      curbInst.setMatrixAt(i, dummy.matrix);
    });
    curbInst.instanceMatrix.needsUpdate = true;
    root.add(curbInst);

    const octGeo = new THREE.CircleGeometry(1.02, 8);
    octGeo.rotateX(-Math.PI / 2);
    octGeo.rotateY(Math.PI / 8);
    const rimGeo = new THREE.RingGeometry(0.98, 1.07, 8);
    rimGeo.rotateX(-Math.PI / 2);
    rimGeo.rotateY(Math.PI / 8);
    const plazaInst = new THREE.InstancedMesh(octGeo, pavingMaterial, PLAZA_DISCS.length);
    const rimInst = new THREE.InstancedMesh(rimGeo, slateRoofMat, PLAZA_DISCS.length);
    plazaInst.receiveShadow = !isMobile;
    plazaInst.userData = { walkableGround: true };
    PLAZA_DISCS.forEach((pl, i) => {
      dummy.position.set(pl.x, 0.042, pl.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(pl.r, 1, pl.r);
      dummy.updateMatrix();
      plazaInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(pl.x, 0.036, pl.z);
      dummy.updateMatrix();
      rimInst.setMatrixAt(i, dummy.matrix);
    });
    plazaInst.instanceMatrix.needsUpdate = true;
    rimInst.instanceMatrix.needsUpdate = true;
    walkableMeshes.push(plazaInst);
    root.add(rimInst, plazaInst);

    const compassMedallion = new THREE.Mesh(
      new THREE.RingGeometry(2.05, 2.52, 32),
      goldTrimMat,
    );
    compassMedallion.rotation.x = -Math.PI / 2;
    compassMedallion.position.set(0, 0.062, 18.0);
    root.add(compassMedallion);

    // 水井广场可跳上喷泉石阶 (-5.2, 18.4, r = 2.22, topY = 0.52)
    const basinStep = new THREE.Mesh(new THREE.CylinderGeometry(2.22, 2.38, 0.24, 20), stoneMaterial);
    basinStep.position.set(-5.2, 0.12, 18.4);
    root.add(basinStep);

    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 2.02, 0.5, 20), stoneMaterial);
    basinOuter.position.set(-5.2, 0.26, 18.4);
    root.add(basinOuter);

    const basinWater = new THREE.Mesh(new THREE.CircleGeometry(1.72, 24), fountainWaterMat);
    basinWater.rotation.x = -Math.PI / 2;
    basinWater.position.set(-5.2, 0.52, 18.4);
    root.add(basinWater);

    // 西南古石阵可跳上祭坛石台 (-54.0, 48.0, topY = 0.68) & 观星石台 (34.6, -41.8, topY = 0.64)
    const altarPlinth = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.68, 4.4), stoneMaterial);
    altarPlinth.position.set(-54.0, 0.34, 48.0);
    root.add(altarPlinth);

    const starPlinth = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.64, 2.3), stoneMaterial);
    starPlinth.position.set(34.6, 0.32, -41.8);
    root.add(starPlinth);

    fountainRingMesh = new THREE.Mesh(
      new THREE.RingGeometry(1.05, 1.48, 24),
      new THREE.MeshBasicMaterial({
        color: 0xe0f2fe,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.58,
      }),
    );
    fountainRingMesh.rotation.x = -Math.PI / 2;
    fountainRingMesh.position.set(-5.2, 0.535, 18.4);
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
        size: 0.38,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    root.add(fountainSprayPoints);

    const garlandLanterns = [];
    const garlandFlags = [];
    for (const gz of [36.5, 45.8]) {
      for (let gi = 0; gi < 9; gi += 1) {
        const t = gi / 8;
        const gx = -5.8 + t * 11.6;
        const gy = 4.95 - Math.sin(t * Math.PI) * 0.65;
        if (gi % 2 === 1) garlandLanterns.push([gx, gy, gz]);
        else garlandFlags.push([gx, gy - 0.12, gz]);
      }
    }
    const gBulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 6), nightLampBulbMat, garlandLanterns.length);
    garlandLanterns.forEach(([gx, gy, gz], idx) => {
      dummy.position.set(gx, gy, gz);
      dummy.scale.set(1, 1.25, 1);
      dummy.updateMatrix();
      gBulbInst.setMatrixAt(idx, dummy.matrix);
    });
    gBulbInst.instanceMatrix.needsUpdate = true;
    root.add(gBulbInst);

    const gFlagInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.18, 0.38, 3), awningAmberMat, garlandFlags.length);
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

  function buildCanalEmbankmentsAndBoats() {
    const quayCoords = [];
    const bollardCoords = [];
    for (let x = -66.0; x <= 66.0; x += 2.4) {
      if (isBridgeOpening(x)) continue;
      quayCoords.push([x, 4.32], [x, -4.32]);
      if (Math.abs(Math.round(x)) % 6 === 0) {
        bollardCoords.push([x, 4.58], [x, -4.58]);
      }
    }

    const quayInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(2.45, 0.84, 0.48),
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
      new THREE.CylinderGeometry(0.15, 0.18, 0.56, 6),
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
      new THREE.BoxGeometry(1, 0.16, 8.8),
      pavingMaterial,
      3,
    );
    navBridgeInst.userData = { walkableGround: true };
    [
      [0, 0.52, 0, 8.8],
      [28.0, 0.24, 0, 4.6],
      [-32.0, 0.24, 0, 4.6],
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

    // 东西木廊桥两侧护栏（中央雾桥由 scene3d-scenic.js 精雕拱背宝瓶石栏呈现）
    const railSpecs = [
      [25.55, 0.44, 0, 0.36, 0.52, 8.3],
      [30.45, 0.44, 0, 0.36, 0.52, 8.3],
      [-34.45, 0.44, 0, 0.36, 0.52, 8.3],
      [-29.55, 0.44, 0, 0.36, 0.52, 8.3],
    ];
    const railInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial, railSpecs.length);
    railSpecs.forEach(([rx, ry, rz, rw, rh, rd], idx) => {
      dummy.position.set(rx, ry, rz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(rw, rh, rd);
      dummy.updateMatrix();
      railInst.setMatrixAt(idx, dummy.matrix);
    });
    railInst.instanceMatrix.needsUpdate = true;
    root.add(railInst);

    for (const [pierX, boatX, boatZ, canopyMat, phase] of [
      [39.5, 42.2, 2.25, awningAmberMat, 0.4],
      [-14.6, -11.8, 2.35, crimsonMat, 2.3],
    ]) {
      const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.2, 2.6), woodMaterial);
      pier.position.set(pierX, 0.14, 3.35);
      const pilingGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.95, 7);
      for (const [pxOff, pzOff] of [[-1.35, -1.05], [1.35, -1.05], [-1.35, 1.05], [1.35, 1.05]]) {
        const piling = new THREE.Mesh(pilingGeo, woodMaterial);
        piling.position.set(pierX + pxOff, -0.04, 3.35 + pzOff);
        root.add(piling);
      }
      root.add(pier);

      const boat = new THREE.Group();
      boat.position.set(boatX, -0.14, boatZ);
      boat.add(new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.3, 1.05), woodMaterial));
      const prow = new THREE.Mesh(new THREE.ConeGeometry(0.52, 0.82, 4), woodMaterial);
      prow.rotation.z = -Math.PI / 2;
      prow.rotation.y = Math.PI / 4;
      prow.position.set(1.72, 0.04, 0);
      const stern = prow.clone();
      stern.rotation.z = Math.PI / 2;
      stern.position.set(-1.72, 0.04, 0);
      const oar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.06, 0.12), woodMaterial);
      oar.position.set(-0.15, 0.22, 0.48);
      oar.rotation.y = 0.18;
      boat.add(prow, stern, oar);
      const canopy = new THREE.Mesh(
        new THREE.CylinderGeometry(0.52, 0.52, 1.45, 8, 1, false, 0, Math.PI),
        canopyMat,
      );
      canopy.rotation.z = Math.PI / 2;
      canopy.position.set(-0.1, 0.24, 0);
      boat.add(canopy);
      const boatLantern = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 6), nightLampBulbMat);
      boatLantern.position.set(1.45, 0.4, 0);
      boat.add(boatLantern);
      root.add(boat);
      animatedBoats.push({ group: boat, baseY: -0.14, phase });
    }
  }

  function buildFourRealmLandmarksAndSmoke() {
    const torii = new THREE.Group();
    torii.position.set(28.0, 0, -12.6);
    for (const px of [-1.65, 1.65]) {
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.48, 8), slateRoofMat);
      plinth.position.set(px, 0.24, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.24, 3.85, 8), crimsonMat);
      col.position.set(px, 1.92, 0);
      torii.add(plinth, col);
    }
    const kasagi = new THREE.Mesh(new THREE.BoxGeometry(4.65, 0.26, 0.38), slateRoofMat);
    kasagi.position.set(0, 3.92, 0);
    for (const side of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.24, 0.38), slateRoofMat);
      tip.position.set(side * 2.52, 4.02, 0);
      tip.rotation.z = side * 0.26;
      torii.add(tip);
    }
    const nuki = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.22, 0.26), crimsonMat);
    nuki.position.set(0, 3.12, 0);
    const shimenawa = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 3.1, 8), sailClothMat);
    shimenawa.rotation.z = Math.PI / 2;
    shimenawa.position.set(0, 2.94, 0.16);
    const tablet = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.66, 0.15), goldTrimMat);
    tablet.position.set(0, 3.46, 0);
    torii.add(kasagi, nuki, shimenawa, tablet);
    root.add(torii);

    const toroCoords = [[25.4, -15.4], [30.6, -15.4], [25.4, -22.2], [30.6, -22.2]];
    const toroPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.15, 0.22, 1.15, 6), stoneMaterial, 4);
    const toroCapInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.46, 0.3, 6), stoneMaterial, 4);
    const toroBoxInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.34, 0.32, 0.34), nightLampBulbMat, 4);
    toroCoords.forEach(([tx, tz], idx) => {
      dummy.position.set(tx, 0.56, tz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      toroPostInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(tx, 1.54, tz);
      dummy.updateMatrix();
      toroCapInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(tx, 1.24, tz);
      dummy.updateMatrix();
      toroBoxInst.setMatrixAt(idx, dummy.matrix);
    });
    toroPostInst.instanceMatrix.needsUpdate = true;
    toroCapInst.instanceMatrix.needsUpdate = true;
    toroBoxInst.instanceMatrix.needsUpdate = true;
    root.add(toroPostInst, toroCapInst, toroBoxInst);

    const yueArch = new THREE.Group();
    yueArch.position.set(18.6, 0, 20.25);
    yueArch.rotation.y = Math.PI / 2;
    for (const px of [-1.75, 1.75]) {
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 0.45, 8), stoneMaterial);
      drum.position.set(px, 0.22, 0);
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.3, 3.75, 0.3), crimsonMat);
      p.position.set(px, 1.88, 0);
      const hangLantern = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), crimsonMat);
      hangLantern.position.set(px * 0.82, 2.75, 0.26);
      yueArch.add(drum, p, hangLantern);
    }
    const yueRoof = new THREE.Mesh(new THREE.BoxGeometry(4.75, 0.28, 0.82), goldTrimMat);
    yueRoof.position.set(0, 3.82, 0);
    const yueRoofTop = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.26, 0.66), jadeMat);
    yueRoofTop.position.set(0, 4.18, 0);
    const yuePlaque = new THREE.Mesh(new THREE.BoxGeometry(1.95, 0.5, 0.2), jadeMat);
    yuePlaque.position.set(0, 3.28, 0);
    yueArch.add(yueRoof, yueRoofTop, yuePlaque);
    root.add(yueArch);

    const shenGate = new THREE.Group();
    shenGate.position.set(26.8, 0, -35.8);
    for (const px of [-1.6, 1.6]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.48), stoneMaterial);
      base.position.set(px, 0.21, 0);
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 3.8, 8), woodMaterial);
      col.position.set(px, 1.9, 0);
      shenGate.add(base, col);
    }
    const jadeEave1 = new THREE.Mesh(new THREE.BoxGeometry(4.5, 0.28, 0.82), jadeMat);
    jadeEave1.position.set(0, 3.85, 0);
    const jadeEave2 = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.25, 0.65), jadeMat);
    jadeEave2.position.set(0, 4.32, 0);
    const shenFinial = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.48, 6), goldTrimMat);
    shenFinial.position.set(0, 4.68, 0);
    shenGate.add(jadeEave1, jadeEave2, shenFinial);
    root.add(shenGate);

    // 十字路口雕花石刻路标柱 (InstancedMesh 零额外 Draw Call)
    const wayCoords = [[-4.8, 28.5], [4.8, 28.5], [16.5, 9.2], [-16.5, 9.2], [16.5, -9.2], [-16.5, -9.2]];
    const wayPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.14, 0.19, 1.48, 6), stoneMaterial, wayCoords.length);
    const wayCapInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.26, 0.34, 6), goldTrimMat, wayCoords.length);
    wayCoords.forEach(([wx, wz], idx) => {
      dummy.position.set(wx, 0.74, wz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wayPostInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(wx, 1.62, wz);
      dummy.updateMatrix();
      wayCapInst.setMatrixAt(idx, dummy.matrix);
    });
    wayPostInst.instanceMatrix.needsUpdate = wayCapInst.instanceMatrix.needsUpdate = true;
    root.add(wayPostInst, wayCapInst);

    const forge = new THREE.Group();
    forge.position.set(-43.8, 0, 36.8);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.95, 1.02, 1.55), stoneMaterial);
    hearth.position.y = 0.51;
    forge.add(hearth);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.74, 2.35, 0.74), stoneMaterial);
    chimney.position.set(-0.35, 1.75, -0.25);
    forge.add(chimney);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.84), forgeCoalMat);
    coals.position.set(0.26, 1.04, 0.14);
    forge.add(coals);
    root.add(forge);

    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(32 * 3), 3));
    chimneySmokePoints = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        map: glowTex,
        color: 0xf8fafc,
        size: isMobile ? 1.05 : 1.25,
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
        size: 0.62,
        transparent: true,
        opacity: 0.56,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    footstepPoints.frustumCulled = false;
    root.add(footstepPoints);
  }

  function buildLampHalos() {
    const count = STREETLAMP_COORDS.length;
    const bulbInst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.12, 6, 6), nightLampBulbMat, count);
    const haloPos = new Float32Array((count + 1) * 3);

    STREETLAMP_COORDS.forEach(([lx, lz, lyaw], i) => {
      const armOffset = 0.42;
      const bx = lx + Math.cos(lyaw) * armOffset;
      const bz = lz - Math.sin(lyaw) * armOffset;
      dummy.position.set(bx, 2.78, bz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      bulbInst.setMatrixAt(i, dummy.matrix);

      haloPos[i * 3] = bx;
      haloPos[i * 3 + 1] = 2.78;
      haloPos[i * 3 + 2] = bz;
    });
    const forgeIdx = count * 3;
    haloPos[forgeIdx] = -43.54;
    haloPos[forgeIdx + 1] = 1.32;
    haloPos[forgeIdx + 2] = 36.94;

    bulbInst.instanceMatrix.needsUpdate = true;
    root.add(bulbInst);

    const haloGeo = new THREE.BufferGeometry();
    haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPos, 3));
    lampHaloPoints = new THREE.Points(haloGeo, streetlampHaloMat);
    lampHaloPoints.frustumCulled = false;
    lampHaloPoints.visible = false;
    root.add(lampHaloPoints);
  }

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

    // 北岸公会王城双层石阶裙座 (0, -26.8, halfW = 9.2, halfD = 4.2, topY = 0.42)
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

    const midCount = isMobile ? 18 : 24;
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
      const envelope = Math.sin(rv * Math.PI);
      const ridgeEnv = Math.pow(envelope, 0.72);
      for (let aIdx = 0; aIdx <= radialSegs; aIdx += 1) {
        const a = (aIdx / radialSegs) * Math.PI * 2;
        const southPass = Math.exp(-Math.pow((Math.atan2(Math.sin(a - Math.PI * 0.5), Math.cos(a - Math.PI * 0.5))) / 0.36, 2));
        const northLift = 1.0 + Math.max(0, -Math.sin(a)) * 0.42;
        const n1 = Math.sin(a * 5.0 + 0.4) * 0.5 + 0.5;
        const n2 = 1.0 - Math.abs(Math.sin(a * 11.0 + rv * 2.1 + 1.3));
        const n3 = 1.0 - Math.abs(Math.cos(a * 19.0 - rv * 3.4));
        const roughH = (4.5 + n1 * 7.8 + n2 * 6.4 + n3 * 3.2) * northLift;
        const y = -1.6 + roughH * ridgeEnv * (1.0 - southPass * 0.58);
        mtnVerts.push(Math.cos(a) * rad, y, Math.sin(a) * rad);

        const normH = Math.max(0, Math.min(1, (y + 1.2) / 22.0));
        if (normH < 0.34) {
          tmpCol.copy(valleyGrass).lerp(rockyMid, normH / 0.34);
        } else if (normH < 0.70) {
          tmpCol.copy(rockyMid).lerp(mistPeak, (normH - 0.34) / 0.36);
        } else {
          tmpCol.copy(mistPeak).lerp(snowCapCol, (normH - 0.70) / 0.30);
        }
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
    void midCount;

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
    for (const extX of [-94.0, 94.0]) {
      const extWater = new THREE.Mesh(new THREE.PlaneGeometry(46.0, 8.5), canalExtMat);
      extWater.rotation.x = -Math.PI / 2;
      extWater.position.set(extX, -0.23, 0);
      root.add(extWater);
    }
    for (const [baseX, dir, phase] of [
      [82.5, 1, 0.6],
      [-83.5, -1, 2.4],
    ]) {
      const skiff = new THREE.Group();
      skiff.position.set(baseX, -0.12, dir * 1.1);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.34, 1.1), woodMaterial);
      const sail = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.85, 3), sailClothMat);
      sail.position.set(0.1, 1.52, 0);
      sail.scale.set(1.18, 1, 0.24);
      skiff.add(hull, sail);
      root.add(skiff);
      distantSkiffs.push({ group: skiff, baseX, dir, phase });
    }
  }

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
          [[0, 0.28, 0, 7.6, 0, 2.85, 4.55]],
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
            [28.0, 0.04, 0, 3.85, 0, 2.15, 4.42],
            [-32.0, 0.04, 0, 3.85, 0, 2.15, 4.42],
          ],
          matPool,
          !isMobile,
        );
      }
      if (lampG?.scene) {
        const lampTransforms = STREETLAMP_COORDS.map(([lx, lz, lyaw]) => [lx, 0, lz, 3.15, lyaw + Math.PI]);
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
        const benchTransforms = BENCH_COORDS.map(([bx, bz, byaw]) => [bx, 0.02, bz, 4.5, byaw]);
        addInstancedProto(THREE, root, benchG.scene, benchTransforms, matPool, false);
      }
      if (flowerBlueG?.scene) {
        addInstancedProto(
          THREE,
          root,
          flowerBlueG.scene,
          [
            [-4.2, 0.03, 14.5, 1.35, 0.4],
            [4.2, 0.03, 21.5, 1.35, 1.9],
            [-3.8, 0.02, 36.4, 1.35, 0.8],
            [3.8, 0.02, 42.8, 1.35, 2.2],
            [-7.2, 0.02, 5.2, 1.3, 1.1],
            [7.2, 0.02, 5.2, 1.3, 2.6],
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
            [4.2, 0.03, 14.5, 1.38, 1.2],
            [-4.2, 0.03, 21.5, 1.38, 2.7],
            [3.8, 0.02, 36.4, 1.35, 0.3],
            [-3.8, 0.02, 42.8, 1.35, 1.7],
            [-3.9, 0.02, 28.8, 1.3, 0.9],
            [3.9, 0.02, 28.8, 1.3, 2.4],
          ],
          matPool,
          false,
          true,
        );
      }

      const mtnTransforms = [];
      const hillTransforms = [];
      const peaks = isMobile ? 16 : 22;
      for (let i = 0; i < peaks; i += 1) {
        const ang = (i / peaks) * Math.PI * 2 + 0.14;
        const isSouthAxis = Math.abs(Math.cos(ang)) < 0.18 && Math.sin(ang) > 0.84;
        const rMtn = isSouthAxis ? 98.0 : 92.5 + (i % 3) * 4.5;
        const scMtn = isSouthAxis ? 5.2 : 6.4 + (i % 4) * 1.1;
        mtnTransforms.push([Math.cos(ang) * rMtn, -0.65, Math.sin(ang) * rMtn, scMtn, -ang + Math.PI * 0.5]);
        if (!isSouthAxis && i % 2 === 0) {
          const rHill = 74.0 + (i % 3) * 3.2;
          hillTransforms.push([Math.cos(ang + 0.12) * rHill, -0.5, Math.sin(ang + 0.12) * rHill, 5.8 + (i % 3) * 0.9, ang * 1.7]);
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

  function buildRealisticUrbanQuarter() {
    // 1. 24 座二/三层真实半木构琢石联排屋舍（共 7 个 InstancedMesh 合批 Draw Call，构建完整滨河街坊天际线）
    const gfInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), stoneMaterial, URBAN_TOWNHOUSES.length);
    const ufInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), tudorUpperMat, URBAN_TOWNHOUSES.length);
    const chimInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.54, 1.85, 0.54), stoneMaterial, URBAN_TOWNHOUSES.length);
    gfInst.castShadow = gfInst.receiveShadow = !isMobile;
    ufInst.castShadow = ufInst.receiveShadow = !isMobile;

    const slateList = [];
    const terraList = [];
    const awningList = [];
    URBAN_TOWNHOUSES.forEach((b, idx) => {
      dummy.position.set(b.x, b.h1 * 0.5, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w, b.h1, b.d);
      dummy.updateMatrix();
      gfInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(b.x, b.h1 + b.h2 * 0.5, b.z);
      dummy.scale.set(b.w + 0.24, b.h2, b.d + 0.22);
      dummy.updateMatrix();
      ufInst.setMatrixAt(idx, dummy.matrix);

      const cosY = Math.cos(b.yaw);
      const sinY = Math.sin(b.yaw);
      dummy.position.set(b.x + cosY * (b.w * 0.28) - sinY * (b.d * 0.22), b.h1 + b.h2 + 1.05, b.z - sinY * (b.w * 0.28) - cosY * (b.d * 0.22));
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      chimInst.setMatrixAt(idx, dummy.matrix);

      if (b.slate) slateList.push(b);
      else terraList.push(b);
      if (b.awning) awningList.push(b);
    });
    gfInst.instanceMatrix.needsUpdate = ufInst.instanceMatrix.needsUpdate = chimInst.instanceMatrix.needsUpdate = true;
    root.add(gfInst, ufInst, chimInst);

    const unitRoofGeo = createPitchedRoofGeo(THREE, 1.0, 1.0, 1.0);
    if (slateList.length > 0) {
      const sRoofInst = new THREE.InstancedMesh(unitRoofGeo, slateRoofMat, slateList.length);
      sRoofInst.castShadow = !isMobile;
      slateList.forEach((b, idx) => {
        dummy.position.set(b.x, b.h1 + b.h2, b.z);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(b.w + 0.58, 1.68, b.d + 0.54);
        dummy.updateMatrix();
        sRoofInst.setMatrixAt(idx, dummy.matrix);
      });
      sRoofInst.instanceMatrix.needsUpdate = true;
      root.add(sRoofInst);
    }
    if (terraList.length > 0) {
      const tRoofInst = new THREE.InstancedMesh(unitRoofGeo, terraRoofMat, terraList.length);
      tRoofInst.castShadow = !isMobile;
      terraList.forEach((b, idx) => {
        dummy.position.set(b.x, b.h1 + b.h2, b.z);
        dummy.rotation.set(0, b.yaw, 0);
        dummy.scale.set(b.w + 0.58, 1.68, b.d + 0.54);
        dummy.updateMatrix();
        tRoofInst.setMatrixAt(idx, dummy.matrix);
      });
      tRoofInst.instanceMatrix.needsUpdate = true;
      root.add(tRoofInst);
    }
    if (awningList.length > 0) {
      const awnInst = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.1, 1.05), awningStripeMat, awningList.length);
      awningList.forEach((b, idx) => {
        const dirX = Math.sin(b.yaw);
        const dirZ = Math.cos(b.yaw);
        dummy.position.set(b.x + dirX * (b.d * 0.5 + 0.45), 1.65, b.z + dirZ * (b.d * 0.5 + 0.45));
        dummy.rotation.set(0.32, b.yaw, 0);
        dummy.scale.set(b.w * 0.72, 1, 1);
        dummy.updateMatrix();
        awnInst.setMatrixAt(idx, dummy.matrix);
      });
      awnInst.instanceMatrix.needsUpdate = true;
      root.add(awnInst);
    }

    // 2. 8 座实木条纹帆布市集货摊（迎宾大道 & 东市集）
    const stallCounterInst = new THREE.InstancedMesh(new THREE.BoxGeometry(2.15, 0.76, 0.88), woodMaterial, URBAN_STALLS.length);
    const stallPostInst = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.055, 0.065, 2.25, 6), woodMaterial, URBAN_STALLS.length * 4);
    const stallCanopyInst = new THREE.InstancedMesh(createPitchedRoofGeo(THREE, 2.45, 0.65, 1.45), awningStripeMat, URBAN_STALLS.length);
    let spIdx = 0;
    URBAN_STALLS.forEach(([sx, sz, syaw], idx) => {
      dummy.position.set(sx, 0.38, sz);
      dummy.rotation.set(0, syaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stallCounterInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(sx, 2.15, sz);
      dummy.updateMatrix();
      stallCanopyInst.setMatrixAt(idx, dummy.matrix);

      const cs = Math.cos(syaw);
      const sn = Math.sin(syaw);
      for (const [lx, lz] of [[-0.98, -0.45], [0.98, -0.45], [-0.98, 0.45], [0.98, 0.45]]) {
        dummy.position.set(sx + lx * cs + lz * sn, 1.12, sz - lx * sn + lz * cs);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        stallPostInst.setMatrixAt(spIdx++, dummy.matrix);
      }
    });
    stallCounterInst.instanceMatrix.needsUpdate = stallPostInst.instanceMatrix.needsUpdate = stallCanopyInst.instanceMatrix.needsUpdate = true;
    root.add(stallCounterInst, stallPostInst, stallCanopyInst);

    // 3. 南/北城墙女墙垛口 (`z = +54` 与 `z = -55.2`)
    const wallMerlons = [];
    for (let x = -28; x <= 28; x += 2.2) {
      if (Math.abs(x) < 3.6) continue;
      wallMerlons.push([x, 4.05, 53.6], [x, 4.05, 54.4]);
    }
    for (let x = -16; x <= 16; x += 2.4) {
      if (Math.abs(x) < 3.4) continue;
      wallMerlons.push([x, 4.05, -55.2]);
    }
    const wallMerlonInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.85, 0.72, 0.42), stoneMaterial, wallMerlons.length);
    wallMerlons.forEach(([mx, my, mz], idx) => {
      dummy.position.set(mx, my, mz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      wallMerlonInst.setMatrixAt(idx, dummy.matrix);
    });
    wallMerlonInst.instanceMatrix.needsUpdate = true;
    root.add(wallMerlonInst);
  }

  buildRoadsAndPlazas();
  buildCanalEmbankmentsAndBoats();
  buildFourRealmLandmarksAndSmoke();
  buildLampHalos();
  buildHorizonVistaAndTerraces();
  buildRealisticUrbanQuarter();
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
          const r = 0.18 + t * 1.35;
          arr[i * 3] = -5.2 + fountainSprayBase[i * 3] * r;
          arr[i * 3 + 1] = 0.95 + Math.sin(t * Math.PI) * 1.15 * (1 - t * 0.35);
          arr[i * 3 + 2] = 18.4 + fountainSprayBase[i * 3 + 2] * r;
        }
        attr.needsUpdate = true;
      }

      if (chimneySmokePoints) {
        const sAttr = chimneySmokePoints.geometry.attributes.position;
        const sArr = sAttr.array;
        for (let i = 0; i < 32; i += 1) {
          const [ex, ey, ez] = CHIMNEY_EMITTERS[i & 3];
          const phase = ((nowSec * 0.32 + (i >> 2) / 8) % 1);
          sArr[i * 3] = ex + phase * 0.95 + Math.sin(nowSec * 1.3 + i) * 0.22 * phase;
          sArr[i * 3 + 1] = ey + phase * 3.4;
          sArr[i * 3 + 2] = ez - phase * 0.5 + Math.cos(nowSec * 1.1 + i) * 0.18 * phase;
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
        sk.group.position.x = sk.baseX + Math.sin(nowSec * 0.14 + sk.phase) * 9.5 * sk.dir;
        sk.group.position.y = -0.12 + Math.sin(nowSec * 1.5 + sk.phase) * 0.04;
        sk.group.rotation.z = Math.sin(nowSec * 1.2 + sk.phase) * 0.035;
      }
    },
  };
}
