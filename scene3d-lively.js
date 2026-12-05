/**
 * 言灵大陆 · 十街区鲜活烟火细节控制器 (`web-shell/scene3d-lively.js`)
 *
 * V5.1 四大实景细节（全共享材质/几何池、距离裁剪与零 GC 更新）：
 * 1. **黑铁工坊打铁火星 (`createBlacksmithForgeRig`)**：呼吸通红炭火床、周期挥击铁锤、红热剑坯与 64 粒抛物线弹跳打铁火星；
 * 2. **水车旋转与浪花飞沫 (`createWatermillsAndWindmills`)**：西溪医馆临河 8 桨大水车 (`-21.6, -3.95`) 与西南林场水车实时旋转 + 水花飞沫粒子；
 * 3. **跨桥环城巡逻商队 (`createPatrollingCaravan`)**：与 Guest `world-caravan.ts` 同步路线的四轮帆布篷车、旋转木辐车轮、满载木箱酒桶金箱与随风摇摆铜灯；
 * 4. **十座街区半开放挑檐敞轩内景 (`createTenDistrictEaveInteriors`)**：十座街区各具风物的挑檐木构敞轩、室内暖光灯笼、GLB 实物陈设与茶烟/药雾/浑天仪动态细节。
 */

import { createMergedStaticClone } from "./scene3d-actors.js?v=v1.0.87-e8dd0fc";
import { mergeStaticSubtreeByMaterial } from "./scene3d-batch.js?v=v1.0.87-e8dd0fc";
import { createPitchedRoofGeo } from "./scene3d-materials.js?v=v1.0.87-e8dd0fc";

export const FORGE_POS = { x: -43.8, y: 0.92, z: 36.8, periodSec: 1.45 };
export const MAIN_WATERMILL_POS = { x: -21.6, y: 1.85, z: -3.95, radius: 2.15, radPerSec: 0.85 };
export const LUMBER_WHEEL_POS = { x: -48.6, y: 1.55, z: 49.4, radius: 1.65, radPerSec: 0.72 };

const CARAVAN_NODES = [
  { x: 0.0, z: 44.5, districtId: "south_gate", pauseSec: 2.4 },
  { x: 0.0, z: 18.0, districtId: "well_plaza", pauseSec: 9.0 },
  { x: 0.0, z: 8.5, districtId: "well_plaza", pauseSec: 0 },
  { x: 28.0, z: 8.5, districtId: "east_market", pauseSec: 0 },
  { x: 28.0, z: 18.5, districtId: "east_market", pauseSec: 10.5 },
  { x: 28.0, z: 8.5, districtId: "east_market", pauseSec: 0 },
  { x: 28.0, z: -8.5, districtId: "cathedral", pauseSec: 0 },
  { x: 28.0, z: -18.5, districtId: "cathedral", pauseSec: 2.2 },
  { x: 28.0, z: -8.5, districtId: "cathedral", pauseSec: 0 },
  { x: 0.0, z: -8.5, districtId: "guild", pauseSec: 0 },
  { x: 0.0, z: -16.5, districtId: "guild", pauseSec: 2.6 },
  { x: 0.0, z: 8.5, districtId: "well_plaza", pauseSec: 0 },
  { x: -26.0, z: 8.5, districtId: "tavern", pauseSec: 0 },
  { x: -26.0, z: 18.5, districtId: "tavern", pauseSec: 9.5 },
  { x: -26.0, z: 8.5, districtId: "tavern", pauseSec: 0 },
  { x: 0.0, z: 8.5, districtId: "well_plaza", pauseSec: 0 },
];

const CARAVAN_SPEED = 3.4;
const ICE_SHORTCUT_NODES = [
  { x: 14.0, z: 0.0, districtId: "ice_canal_bazaar", pauseSec: 12.5 },
  { x: 28.0, z: 0.0, districtId: "east_market", pauseSec: 0 },
  { x: -16.0, z: 0.0, districtId: "tavern", pauseSec: 3.0 },
  { x: 0.0, z: 0.0, districtId: "well_plaza", pauseSec: 0 },
];

function buildWebSegments(nodes, speed) {
  const list = [];
  let t = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    const b = nodes[(i + 1) % nodes.length];
    const dist = Math.hypot(b.x - a.x, b.z - a.z);
    const travelSec = dist / speed;
    const totalSec = a.pauseSec + travelSec;
    list.push({ a, b, travelSec, pauseSec: a.pauseSec, startSec: t, totalSec });
    t += totalSec;
  }
  return list;
}
const CARAVAN_SEGMENTS = buildWebSegments(CARAVAN_NODES, CARAVAN_SPEED);
const ICE_SHORTCUT_SEGMENTS = buildWebSegments(ICE_SHORTCUT_NODES, 4.2);
const CARAVAN_TOTAL_SEC = CARAVAN_SEGMENTS.reduce((s, seg) => s + seg.totalSec, 0);
const ICE_SHORTCUT_TOTAL_SEC = ICE_SHORTCUT_SEGMENTS.reduce((s, seg) => s + seg.totalSec, 0);

function bridgeDeckHeight(x, z) {
  if (Math.abs(z) >= 4.2) return 0;
  const t = 1 - Math.min(1, Math.abs(z) / 4.2);
  if (Math.abs(x) <= 4.5) return Math.sin(t * Math.PI * 0.5) * 0.82;
  if (Math.abs(x - 28.0) <= 2.35 || Math.abs(x + 32.0) <= 2.35) return Math.sin(t * Math.PI * 0.5) * 0.36;
  return 0;
}

export function sampleWebCaravanPose(timeSec, canalIceWalk = false) {
  const segs = canalIceWalk ? ICE_SHORTCUT_SEGMENTS : CARAVAN_SEGMENTS;
  const totalSec = canalIceWalk ? ICE_SHORTCUT_TOTAL_SEC : CARAVAN_TOTAL_SEC;
  const loopT = ((timeSec % totalSec) + totalSec) % totalSec;
  let seg = segs[0];
  for (const s of segs) {
    if (loopT >= s.startSec && loopT < s.startSec + s.totalSec) {
      seg = s;
      break;
    }
  }
  const local = loopT - seg.startSec;
  const moving = local >= seg.pauseSec;
  const u = moving ? Math.min(1, (local - seg.pauseSec) / Math.max(0.001, seg.travelSec)) : 0;
  const dx = seg.b.x - seg.a.x;
  const dz = seg.b.z - seg.a.z;
  const x = seg.a.x + dx * u;
  const z = seg.a.z + dz * u;
  const y = canalIceWalk ? 0 : bridgeDeckHeight(x, z);
  const isSilkTeaStop =
    !moving &&
    seg.pauseSec > 0 &&
    (seg.a.districtId === "well_plaza" ||
      seg.a.districtId === "east_market" ||
      seg.a.districtId === "tavern" ||
      seg.a.districtId === "ice_canal_bazaar");
  return { x, y, z, yaw: Math.atan2(dx, dz), moving, isSilkTeaStop, isIceBazaar: seg.a.districtId === "ice_canal_bazaar" };
}

const EAVE_SPECS = [
  { id: "south_gate", x: 5.8, z: 46.8, yaw: -0.35, roofHex: 0x8b4513, glb: "weaponrack", extraGlb: "banner_crimson", theme: "gate" },
  { id: "well_plaza", x: 6.4, z: 16.4, yaw: -0.45, roofHex: 0x3b6e8c, glb: "table_study", extraGlb: "chair_wood", theme: "books" },
  { id: "east_market", x: 24.4, z: 24.4, yaw: 0.25, roofHex: 0xb45309, glb: "cargo_stack", extraGlb: "crate_open", theme: "silk" },
  { id: "tavern", x: -23.6, z: 23.8, yaw: 0.32, roofHex: 0x991b1b, glb: "keg_tavern", extraGlb: "stool_wood", theme: "tea_bar" },
  { id: "blacksmith", x: -43.8, z: 36.8, yaw: 0.52, roofHex: 0x44403c, glb: "weaponrack", extraGlb: "barrel", theme: "forge" },
  { id: "guild", x: -8.6, z: -20.8, yaw: 0.18, roofHex: 0x1d4ed8, glb: "crest_sword_shield", extraGlb: "banner_azure", theme: "bounty" },
  { id: "apothecary", x: -24.8, z: -22.6, yaw: 0.28, roofHex: 0x15803d, glb: "sack", extraGlb: "table_study", theme: "herbs" },
  { id: "cathedral", x: 24.6, z: -22.4, yaw: -0.28, roofHex: 0xb91c1c, glb: "shelf_candles", extraGlb: "candle_cluster", theme: "ema" },
  { id: "camp", x: 32.2, z: -42.8, yaw: -0.42, roofHex: 0x0f766e, glb: "candle_cluster", extraGlb: "tent", theme: "armillary" },
  { id: "outpost", x: -6.2, z: -48.4, yaw: 0.24, roofHex: 0x374151, glb: "torch_lit", extraGlb: "crest_sword_shield", theme: "war_map" },
];

function buildWaterwheelMesh(THREE, radius, woodMaterial, ironMat) {
  const wheel = new THREE.Group();
  const rimOuter = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.11, 8, 28), woodMaterial);
  const rimInner = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.68, 0.08, 6, 24), woodMaterial);
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.78, 12), ironMat);
  axle.rotation.x = Math.PI / 2;
  wheel.add(rimOuter, rimInner, axle);

  const spokeGeo = new THREE.BoxGeometry(0.11, radius * 1.96, 0.12);
  for (let i = 0; i < 4; i += 1) {
    const sp = new THREE.Mesh(spokeGeo, woodMaterial);
    sp.rotation.z = (i * Math.PI) / 4;
    wheel.add(sp);
  }
  const paddleGeo = new THREE.BoxGeometry(0.46, 0.09, 0.66);
  for (let i = 0; i < 8; i += 1) {
    const ang = (i * Math.PI) / 4;
    const pad = new THREE.Mesh(paddleGeo, woodMaterial);
    pad.position.set(Math.cos(ang) * (radius + 0.06), Math.sin(ang) * (radius + 0.06), 0);
    pad.rotation.z = ang;
    wheel.add(pad);
  }
  mergeStaticSubtreeByMaterial(THREE, wheel);
  return wheel;
}

export function createLivelyTownDetails({
  THREE,
  parentGroup,
  clickableTargets,
  matPool,
  woodMaterial,
  stoneMaterial,
  archTex = null,
  glowTex,
  loadGlbCached,
  isMobile = false,
}) {
  const root = new THREE.Group();
  parentGroup.add(root);

  const ironMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x334155 }));
  const brassMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xd9a441 }));
  const parchmentMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xf7ecd2 }));
  const crimsonClothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xb91c1c }));
  const jadeClothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0x0f766e }));
  const goldClothMat = matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xd97706 }));
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  const hotSteelMat = new THREE.MeshBasicMaterial({ color: 0xff9e2c });

  // =========================================================================
  // 1. 黑铁工坊打铁炉膛、自动挥锤与 64 粒抛物线飞溅火星
  // =========================================================================
  const forgeGroup = new THREE.Group();
  forgeGroup.position.set(FORGE_POS.x, 0, FORGE_POS.z);
  root.add(forgeGroup);

  const hearthBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.88, 1.5), stoneMaterial);
  hearthBase.position.set(-0.45, 0.44, -0.25);
  const coalBed = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.66, 0.22, 12), emberMat);
  coalBed.position.set(-0.45, 0.92, -0.25);
  const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.44), ironMat);
  anvilBase.position.set(0.62, 0.28, 0.28);
  const anvilHorn = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.36), ironMat);
  anvilHorn.position.set(0.62, 0.66, 0.28);
  hearthBase.receiveShadow = anvilBase.receiveShadow = anvilHorn.receiveShadow = !isMobile;
  const hotBlade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.12), hotSteelMat);
  hotBlade.position.set(0.62, 0.81, 0.28);

  const hammerPivot = new THREE.Group();
  hammerPivot.position.set(0.98, 1.16, 0.28);
  hammerPivot.userData = { dynamicNode: true };
  const hammerShaft = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.07, 0.07), woodMaterial);
  hammerShaft.position.set(-0.24, 0, 0);
  const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.28, 0.18), ironMat);
  hammerHead.position.set(-0.48, 0, 0);
  hammerPivot.add(hammerShaft, hammerHead);

  const forgeLight = new THREE.PointLight(0xff7b29, isMobile ? 0 : 3.2, 14, 1.6);
  forgeLight.position.set(0.1, 1.55, 0.1);
  forgeGroup.add(hearthBase, coalBed, anvilBase, anvilHorn, hotBlade, hammerPivot);
  if (!isMobile) forgeGroup.add(forgeLight);
  mergeStaticSubtreeByMaterial(THREE, forgeGroup);
  forgeGroup.userData = { dynamicNode: true };

  const sparkCount = isMobile ? 36 : 64;
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkVel = new Float32Array(sparkCount * 3);
  const sparkLife = new Float32Array(sparkCount);
  const sparkGeo = new THREE.BufferGeometry();
  const sparkPosAttr = new THREE.BufferAttribute(sparkPos, 3);
  sparkGeo.setAttribute("position", sparkPosAttr);
  const sparkMat = new THREE.PointsMaterial({
    color: 0xffb74d,
    map: glowTex,
    size: 0.32,
    transparent: true,
    opacity: 0.95,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const sparkPoints = new THREE.Points(sparkGeo, sparkMat);
  sparkPoints.frustumCulled = false;
  forgeGroup.add(sparkPoints);

  let lastForgeStrikeIndex = -1;
  function triggerForgeSparkBurst() {
    for (let i = 0; i < sparkCount; i += 1) {
      const o = i * 3;
      const theta = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.2;
      sparkPos[o] = 0.62 + (Math.random() - 0.5) * 0.14;
      sparkPos[o + 1] = 0.84 + Math.random() * 0.08;
      sparkPos[o + 2] = 0.28 + (Math.random() - 0.5) * 0.14;
      sparkVel[o] = Math.cos(theta) * spd;
      sparkVel[o + 1] = 2.4 + Math.random() * 3.8;
      sparkVel[o + 2] = Math.sin(theta) * spd;
      sparkLife[i] = 0.38 + Math.random() * 0.55;
    }
    sparkPosAttr.needsUpdate = true;
  }

  // =========================================================================
  // 2. 西溪临河大水车 + 西南伐木水车 + 南郊风车叶片旋转与飞溅水沫
  // =========================================================================
  const canalWheel = buildWaterwheelMesh(THREE, MAIN_WATERMILL_POS.radius, woodMaterial, ironMat);
  canalWheel.position.set(MAIN_WATERMILL_POS.x, MAIN_WATERMILL_POS.y, MAIN_WATERMILL_POS.z);
  canalWheel.userData = { dynamicNode: true };
  root.add(canalWheel);

  const lumberWheel = buildWaterwheelMesh(THREE, LUMBER_WHEEL_POS.radius, woodMaterial, ironMat);
  lumberWheel.position.set(LUMBER_WHEEL_POS.x + 1.8, LUMBER_WHEEL_POS.y, LUMBER_WHEEL_POS.z);
  lumberWheel.rotation.y = Math.PI * 0.35;
  lumberWheel.userData = { dynamicNode: true };
  root.add(lumberWheel);

  const windmillHub = new THREE.Group();
  windmillHub.position.set(-22.4, 4.35, 40.45);
  const sailGeo = new THREE.BoxGeometry(0.36, 2.75, 0.06);
  const sparGeo = new THREE.BoxGeometry(0.09, 3.1, 0.09);
  for (let i = 0; i < 4; i += 1) {
    const arm = new THREE.Group();
    arm.rotation.z = (i * Math.PI) / 2;
    const spar = new THREE.Mesh(sparGeo, woodMaterial);
    spar.position.y = 1.55;
    const sail = new THREE.Mesh(sailGeo, parchmentMat);
    sail.position.set(0.16, 1.72, 0.04);
    arm.add(spar, sail);
    windmillHub.add(arm);
  }
  mergeStaticSubtreeByMaterial(THREE, windmillHub);
  windmillHub.userData = { dynamicNode: true };
  root.add(windmillHub);

  const foamCount = isMobile ? 24 : 44;
  const foamPos = new Float32Array(foamCount * 3);
  const foamPhase = new Float32Array(foamCount);
  for (let i = 0; i < foamCount; i += 1) foamPhase[i] = i / foamCount;
  const foamGeo = new THREE.BufferGeometry();
  const foamAttr = new THREE.BufferAttribute(foamPos, 3);
  foamGeo.setAttribute("position", foamAttr);
  const foamMat = new THREE.PointsMaterial({
    color: 0xe0f2fe,
    map: glowTex,
    size: 0.38,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
  });
  const foamPoints = new THREE.Points(foamGeo, foamMat);
  foamPoints.frustumCulled = false;
  root.add(foamPoints);

  // =========================================================================
  // 3. 跨桥环城巡逻四轮篷车商队
  // =========================================================================
  const caravanGroup = new THREE.Group();
  root.add(caravanGroup);

  const wagonBed = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.24, 3.05), woodMaterial);
  wagonBed.position.y = 0.68;
  wagonBed.castShadow = !isMobile;
  const sideRailL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.46, 2.95), woodMaterial);
  sideRailL.position.set(-0.88, 1.0, 0);
  const sideRailR = sideRailL.clone();
  sideRailR.position.x = 0.88;
  const canopyArch = new THREE.Mesh(
    new THREE.CylinderGeometry(1.02, 1.02, 2.52, 16, 1, false, 0, Math.PI),
    parchmentMat,
  );
  canopyArch.rotation.z = Math.PI / 2;
  canopyArch.rotation.y = Math.PI / 2;
  canopyArch.position.set(0, 1.24, -0.15);
  canopyArch.castShadow = !isMobile;

  const ribGeo = new THREE.TorusGeometry(1.04, 0.036, 6, 18, Math.PI);
  for (let r = 0; r < 5; r += 1) {
    const rib = new THREE.Mesh(ribGeo, woodMaterial);
    rib.position.set(0, 1.24, -1.25 + r * 0.55);
    caravanGroup.add(rib);
  }
  const shaftGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.45, 7);
  for (const sx of [-0.42, 0.42]) {
    const shaft = new THREE.Mesh(shaftGeo, woodMaterial);
    shaft.rotation.x = Math.PI / 2 + 0.14;
    shaft.position.set(sx, 0.56, 2.08);
    caravanGroup.add(shaft);
  }

  const caravanStripe = new THREE.Mesh(new THREE.BoxGeometry(2.08, 0.14, 2.48), goldClothMat);
  caravanStripe.position.set(0, 1.26, -0.15);

  const caravanLantern = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd166,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    }),
  );
  caravanLantern.position.set(0, 1.92, 1.38);
  caravanLantern.scale.setScalar(1.12);

  const wagonWheels = [];
  const wheelGeo = new THREE.TorusGeometry(0.45, 0.075, 8, 20);
  const wheelSpokeGeo = new THREE.BoxGeometry(0.055, 0.88, 0.055);
  for (const [wx, wz] of [[-0.98, 0.96], [0.98, 0.96], [-0.98, -0.96], [0.98, -0.96]]) {
    const wg = new THREE.Group();
    wg.position.set(wx, 0.46, wz);
    const tire = new THREE.Mesh(wheelGeo, ironMat);
    tire.rotation.y = Math.PI / 2;
    wg.add(tire);
    for (let sp = 0; sp < 4; sp += 1) {
      const spoke = new THREE.Mesh(wheelSpokeGeo, woodMaterial);
      spoke.rotation.x = (sp * Math.PI) / 4;
      wg.add(spoke);
    }
    mergeStaticSubtreeByMaterial(THREE, wg);
    wg.userData = { dynamicNode: true };
    wagonWheels.push(wg);
    caravanGroup.add(wg);
  }
  let caravanOverridePose = null;
  const caravanRestHaloMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
  });
  const caravanRestHalo = new THREE.Mesh(
    new THREE.RingGeometry(1.52, 1.98, 32),
    caravanRestHaloMat,
  );
  caravanRestHalo.rotation.x = -Math.PI / 2;
  caravanRestHalo.position.y = 0.06;
  caravanRestHalo.visible = false;
  caravanRestHalo.userData = { dynamicNode: true };

  const wagonHitProxy = new THREE.Mesh(
    new THREE.BoxGeometry(2.35, 2.35, 3.35),
    new THREE.MeshBasicMaterial(),
  );
  wagonHitProxy.position.y = 1.15;
  wagonHitProxy.layers.set(1);
  wagonHitProxy.userData = { npcId: "NPC-CARAVAN-LEAD" };
  if (Array.isArray(clickableTargets)) {
    clickableTargets.push(wagonHitProxy);
  }
  caravanGroup.add(wagonBed, sideRailL, sideRailR, canopyArch, caravanStripe, caravanLantern, caravanRestHalo, wagonHitProxy);
  wagonBed.receiveShadow = sideRailL.receiveShadow = sideRailR.receiveShadow = canopyArch.receiveShadow = caravanStripe.receiveShadow = !isMobile;
  mergeStaticSubtreeByMaterial(THREE, caravanGroup);
  caravanGroup.userData = { dynamicNode: true };

  // =========================================================================
  // 4. 十座街区半开放挑檐敞轩内景
  // =========================================================================
  const eaveEntries = [];
  const steamWisps = [];
  let armillaryInner = null;
  let armillaryOuter = null;
  const emaCards = [];

  const postGeo = new THREE.CylinderGeometry(0.09, 0.1, 2.35, 8);
  const floorGeo = new THREE.BoxGeometry(3.4, 0.14, 2.3);
  const backScreenGeo = new THREE.BoxGeometry(3.2, 1.65, 0.1);
  const tableGeo = new THREE.BoxGeometry(1.35, 0.62, 0.68);
  const roofGeo = createPitchedRoofGeo(THREE, 3.95, 0.92, 2.86);
  const valenceGeo = new THREE.BoxGeometry(3.65, 0.22, 0.06);
  const scrollGeo = new THREE.BoxGeometry(0.76, 0.04, 0.44);
  const hourglassGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.28, 8);
  const posterGeo = new THREE.BoxGeometry(0.42, 0.54, 0.03);
  const boltGeo = new THREE.BoxGeometry(0.42, 1.18, 0.06);
  const barGeo = new THREE.BoxGeometry(1.65, 0.72, 0.62);
  const kettleGeo = new THREE.SphereGeometry(0.22, 10, 8);
  const rackBarGeo = new THREE.BoxGeometry(2.4, 0.08, 0.08);
  const plaqueGeo = new THREE.BoxGeometry(0.28, 0.22, 0.04);
  const sharedEaveGlowMat = new THREE.SpriteMaterial({
    map: glowTex,
    color: 0xffe29a,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
  });

  const eavesStaticGroup = new THREE.Group();
  root.add(eavesStaticGroup);

  for (const spec of EAVE_SPECS) {
    const g = new THREE.Group();
    g.position.set(spec.x, 0, spec.z);
    g.rotation.y = spec.yaw;
    const sg = new THREE.Group();
    sg.position.set(spec.x, 0, spec.z);
    sg.rotation.y = spec.yaw;
    eavesStaticGroup.add(sg);

    const floor = new THREE.Mesh(floorGeo, woodMaterial);
    floor.position.y = 0.07;
    floor.receiveShadow = true;
    sg.add(floor);

    for (const [px, pz] of [[-1.52, -0.98], [1.52, -0.98], [-1.52, 0.98], [1.52, 0.98]]) {
      const post = new THREE.Mesh(postGeo, woodMaterial);
      post.position.set(px, 1.2, pz);
      post.castShadow = !isMobile;
      sg.add(post);
    }

    const roofMat = matPool.getStylizedMaterial(
      Object.assign(
        new THREE.MeshBasicMaterial({
          color: spec.roofHex,
          ...(archTex?.terracottaRoofMap ? { map: archTex.terracottaRoofMap, normalMap: archTex.roofShingleNormal } : {}),
        }),
        { userData: { matClass: "roof" } },
      ),
    );
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.set(0, 2.34, 0);
    roof.castShadow = !isMobile;
    const valence = new THREE.Mesh(valenceGeo, brassMat);
    valence.position.set(0, 2.18, 1.38);
    sg.add(roof, valence);

    if (spec.theme !== "forge") {
      const backScreen = new THREE.Mesh(backScreenGeo, woodMaterial);
      backScreen.position.set(0, 0.92, -1.02);
      sg.add(backScreen);
    }

    const eaveGlow = new THREE.Sprite(sharedEaveGlowMat);
    eaveGlow.position.set(0, 2.02, 0.25);
    eaveGlow.scale.setScalar(1.35);
    eaveGlow.visible = false;
    g.add(eaveGlow);

    // 街区专属半开放室内陈设
    if (spec.theme === "gate" || spec.theme === "books" || spec.theme === "bounty" || spec.theme === "war_map") {
      const desk = new THREE.Mesh(tableGeo, woodMaterial);
      desk.position.set(-0.35, 0.38, -0.15);
      const scroll = new THREE.Mesh(scrollGeo, parchmentMat);
      scroll.position.set(-0.35, 0.72, -0.15);
      const hourglass = new THREE.Mesh(hourglassGeo, brassMat);
      hourglass.position.set(0.12, 0.84, -0.2);
      sg.add(desk, scroll, hourglass);
      if (spec.theme === "bounty") {
        for (let b = 0; b < 3; b += 1) {
          const poster = new THREE.Mesh(posterGeo, parchmentMat);
          poster.position.set(-0.8 + b * 0.62, 1.18, -0.94);
          sg.add(poster);
        }
      }
    } else if (spec.theme === "silk") {
      const counter = new THREE.Mesh(tableGeo, woodMaterial);
      counter.position.set(0.42, 0.38, 0.15);
      sg.add(counter);
      const mats = [crimsonClothMat, goldClothMat, jadeClothMat];
      for (let s = 0; s < 3; s += 1) {
        const bolt = new THREE.Mesh(boltGeo, mats[s]);
        bolt.position.set(-0.95 + s * 0.56, 1.32, -0.62);
        bolt.userData = { dynamicNode: true };
        emaCards.push(bolt);
        g.add(bolt);
      }
    } else if (spec.theme === "tea_bar" || spec.theme === "herbs") {
      const bar = new THREE.Mesh(barGeo, woodMaterial);
      bar.position.set(-0.25, 0.42, 0.05);
      const kettle = new THREE.Mesh(kettleGeo, spec.theme === "tea_bar" ? brassMat : jadeClothMat);
      kettle.position.set(-0.25, 0.94, 0.05);
      sg.add(bar, kettle);
      for (let w = 0; w < 3; w += 1) {
        const wisp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: glowTex,
            color: spec.theme === "tea_bar" ? 0xfff7ed : 0xd9f99d,
            transparent: true,
            opacity: 0.45,
          }),
        );
        wisp.position.set(-0.25, 1.15 + w * 0.25, 0.05);
        wisp.scale.setScalar(0.42);
        steamWisps.push({ sprite: wisp, baseX: -0.25, phase: w * 2.1 + spec.x });
        g.add(wisp);
      }
    } else if (spec.theme === "ema") {
      const rackBar = new THREE.Mesh(rackBarGeo, woodMaterial);
      rackBar.position.set(0, 1.48, -0.35);
      sg.add(rackBar);
      for (let e = 0; e < 5; e += 1) {
        const plaque = new THREE.Mesh(plaqueGeo, parchmentMat);
        plaque.position.set(-0.88 + e * 0.44, 1.28, -0.35);
        plaque.userData = { dynamicNode: true };
        emaCards.push(plaque);
        g.add(plaque);
      }
    } else if (spec.theme === "armillary") {
      const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 0.68, 10), stoneMaterial);
      pedestal.position.set(0, 0.41, 0);
      armillaryOuter = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.045, 8, 24), brassMat);
      armillaryOuter.position.set(0, 1.22, 0);
      armillaryOuter.userData = { dynamicNode: true };
      armillaryInner = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.038, 8, 20), brassMat);
      armillaryInner.position.set(0, 1.22, 0);
      armillaryInner.userData = { dynamicNode: true };
      sg.add(pedestal);
      g.add(armillaryOuter, armillaryInner);
    }

    root.add(g);
    eaveEntries.push({ group: g, x: spec.x, z: spec.z, glb: spec.glb, extraGlb: spec.extraGlb, eaveGlow });
  }
  eavesStaticGroup.traverse((n) => {
    if (n.isMesh && !n.material?.transparent && n.layers?.mask === 1) {
      n.receiveShadow = !isMobile;
    }
  });
  mergeStaticSubtreeByMaterial(THREE, eavesStaticGroup, { disposeMerged: true });

  // 异步挂载真实 GLB 室内陈设与商队货物（零阻塞首屏）
  void (async () => {
    const [
      barrelG, crateOpenG, sackG, chestG, rackG, benchG, lampG, tentG, torchG,
      tableStudyG, chairWoodG, kegTavernG, stoolWoodG, cargoStackG, shelfCandlesG,
      candleClusterG, crestSwordG, bannerCrimsonG, bannerAzureG,
    ] = await Promise.all([
      loadGlbCached("world/barrel.glb"),
      loadGlbCached("world/crate_open.glb"),
      loadGlbCached("world/sack.glb"),
      loadGlbCached("world/chest_gold.glb"),
      loadGlbCached("world/weaponrack.glb"),
      loadGlbCached("world/town_bench.glb"),
      loadGlbCached("world/town_lamp.glb"),
      loadGlbCached("world/tent.glb"),
      loadGlbCached("world/torch_lit.glb"),
      loadGlbCached("world/table_study.glb"),
      loadGlbCached("world/chair_wood.glb"),
      loadGlbCached("world/keg_tavern.glb"),
      loadGlbCached("world/stool_wood.glb"),
      loadGlbCached("world/cargo_stack.glb"),
      loadGlbCached("world/shelf_candles.glb"),
      loadGlbCached("world/candle_cluster.glb"),
      loadGlbCached("world/crest_sword_shield.glb"),
      loadGlbCached("world/banner_crimson.glb"),
      loadGlbCached("world/banner_azure.glb"),
    ]);

    if (barrelG?.scene) {
      const b = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: false });
      b.scale.setScalar(0.85);
      b.position.set(-0.38, 0.8, 0.55);
      caravanGroup.add(b);

      const quench = createMergedStaticClone(THREE, barrelG.scene, matPool, { castShadow: false });
      quench.scale.setScalar(0.95);
      quench.position.set(1.22, 0.08, -0.22);
      forgeGroup.add(quench);
    }
    if (crateOpenG?.scene) {
      const c = createMergedStaticClone(THREE, crateOpenG.scene, matPool, { castShadow: false });
      c.scale.setScalar(0.82);
      c.position.set(0.36, 0.8, 0.42);
      caravanGroup.add(c);
    }
    if (chestG?.scene) {
      const ch = createMergedStaticClone(THREE, chestG.scene, matPool, { castShadow: false });
      ch.scale.setScalar(0.72);
      ch.position.set(0, 0.8, -0.55);
      caravanGroup.add(ch);
    }

    const glbMap = {
      barrel: barrelG,
      crate_open: crateOpenG,
      sack: sackG,
      chest_gold: chestG,
      weaponrack: rackG,
      town_bench: benchG,
      town_lamp: lampG,
      tent: tentG,
      torch_lit: torchG,
      table_study: tableStudyG,
      chair_wood: chairWoodG,
      keg_tavern: kegTavernG,
      stool_wood: stoolWoodG,
      cargo_stack: cargoStackG,
      shelf_candles: shelfCandlesG,
      candle_cluster: candleClusterG,
      crest_sword_shield: crestSwordG,
      banner_crimson: bannerCrimsonG,
      banner_azure: bannerAzureG,
    };
    const staticEaveGroup = new THREE.Group();
    root.add(staticEaveGroup);
    for (const ent of eaveEntries) {
      const anchor = new THREE.Group();
      anchor.position.copy(ent.group.position);
      anchor.rotation.copy(ent.group.rotation);
      anchor.scale.copy(ent.group.scale);
      let hasProps = false;
      const gAsset = glbMap[ent.glb];
      if (gAsset?.scene) {
        const prop = createMergedStaticClone(THREE, gAsset.scene, matPool, { castShadow: !isMobile, receiveShadow: !isMobile });
        prop.scale.setScalar(ent.glb === "tent" ? 0.62 : ent.glb === "table_study" ? 0.68 : 0.88);
        prop.position.set(0.92, 0.14, -0.32);
        anchor.add(prop);
        hasProps = true;
      }
      const exAsset = glbMap[ent.extraGlb];
      if (exAsset?.scene) {
        const extra = createMergedStaticClone(THREE, exAsset.scene, matPool, { castShadow: false, receiveShadow: !isMobile });
        extra.scale.setScalar(ent.extraGlb === "tent" ? 0.56 : 0.84);
        extra.position.set(-1.05, 0.14, 0.46);
        anchor.add(extra);
        hasProps = true;
      }
      if (hasProps) staticEaveGroup.add(anchor);
    }
    mergeStaticSubtreeByMaterial(THREE, staticEaveGroup, { exclude: clickableTargets, disposeMerged: false });
  })();

  return {
    setCaravanOverride(pose = null) {
      caravanOverridePose = pose;
    },
    update(nowSec, dt, playerX, playerZ, windowGlow = 0, isEco = false, canalIceWalk = false) {
      // 1. 铁匠挥锤与飞溅火星（玩家在 52m 视野内时更新粒子）
      const dForgeSq = (playerX - FORGE_POS.x) ** 2 + (playerZ - FORGE_POS.z) ** 2;
      let forgeStruckThisFrame = false;
      const strikeIdx = Math.floor(nowSec / FORGE_POS.periodSec);
      const strikePhase = (nowSec % FORGE_POS.periodSec) / FORGE_POS.periodSec;
      if (strikeIdx !== lastForgeStrikeIndex && strikePhase >= 0.34) {
        lastForgeStrikeIndex = strikeIdx;
        forgeStruckThisFrame = true;
        if (dForgeSq < 2700) triggerForgeSparkBurst();
      }

      if (dForgeSq < 3000) {
        forgeGroup.visible = true;
        const swing =
          strikePhase < 0.34
            ? -0.82 + (strikePhase / 0.34) * 0.92
            : Math.max(-0.82, 0.1 - ((strikePhase - 0.34) / 0.66) * 0.92);
        hammerPivot.rotation.z = swing;
        const pulse = 0.78 + Math.sin(nowSec * 6.5) * 0.22 + (strikePhase >= 0.34 && strikePhase < 0.5 ? 0.35 : 0);
        emberMat.color.setRGB(1.0, 0.28 * pulse, 0.06);
        hotSteelMat.color.setRGB(1.0, 0.48 + pulse * 0.22, 0.12);
        if (!isMobile) forgeLight.intensity = 2.4 + pulse * 1.8;

        for (let i = 0; i < sparkCount; i += 1) {
          if (sparkLife[i] <= 0) continue;
          sparkLife[i] -= dt;
          const o = i * 3;
          sparkVel[o + 1] -= 9.8 * dt;
          sparkPos[o] += sparkVel[o] * dt;
          sparkPos[o + 1] += sparkVel[o + 1] * dt;
          sparkPos[o + 2] += sparkVel[o + 2] * dt;
          if (sparkPos[o + 1] < 0.05) {
            sparkPos[o + 1] = 0.05;
            sparkVel[o + 1] = Math.abs(sparkVel[o + 1]) * 0.38;
            sparkVel[o] *= 0.65;
            sparkVel[o + 2] *= 0.65;
          }
          if (sparkLife[i] <= 0) sparkPos[o + 1] = -8;
        }
        sparkPosAttr.needsUpdate = true;
      } else {
        forgeGroup.visible = false;
      }

      // 2. 水车与风车叶片旋转 + 水花飞沫
      canalWheel.rotation.z = -nowSec * MAIN_WATERMILL_POS.radPerSec;
      lumberWheel.rotation.z = -nowSec * LUMBER_WHEEL_POS.radPerSec;
      windmillHub.rotation.z = -nowSec * 0.52;

      const dMillSq = (playerX - MAIN_WATERMILL_POS.x) ** 2 + (playerZ - MAIN_WATERMILL_POS.z) ** 2;
      if (dMillSq < 2800 && !isEco) {
        foamPoints.visible = true;
        for (let i = 0; i < foamCount; i += 1) {
          const life = (foamPhase[i] + nowSec * 0.95) % 1;
          const ang = -Math.PI * 0.45 + life * 1.35;
          const r = MAIN_WATERMILL_POS.radius + 0.08 + life * 0.32;
          const o = i * 3;
          foamPos[o] = MAIN_WATERMILL_POS.x + Math.cos(ang) * r;
          foamPos[o + 1] = Math.max(-0.18, MAIN_WATERMILL_POS.y + Math.sin(ang) * r - life * life * 1.15);
          foamPos[o + 2] = MAIN_WATERMILL_POS.z + (i % 5 - 2) * 0.14;
        }
        foamAttr.needsUpdate = true;
      } else {
        foamPoints.visible = false;
      }

      // 3. 巡逻商队四轮篷车移动、冰河捷径与河心黑市发光法阵
      const caravan = caravanOverridePose || sampleWebCaravanPose(nowSec, canalIceWalk);
      caravanGroup.position.set(caravan.x, caravan.y || 0, caravan.z);
      caravanGroup.rotation.y = caravan.yaw;
      if (caravan.moving) {
        const spin = nowSec * 4.2;
        for (const wg of wagonWheels) wg.rotation.x = spin;
        caravanLantern.position.x = Math.sin(nowSec * 4.8) * 0.08;
        caravanRestHalo.visible = false;
      } else if (caravan.isSilkTeaStop) {
        const pulse = 0.5 + 0.5 * Math.sin(nowSec * 3.4);
        caravanRestHalo.visible = true;
        caravanRestHaloMat.color.setHex(caravan.isIceBazaar ? 0x38bdf8 : 0xfde047);
        caravanRestHalo.rotation.z = nowSec * 0.9;
        caravanRestHalo.scale.setScalar(0.95 + pulse * 0.12);
        caravanRestHaloMat.opacity = 0.52 + pulse * 0.38;
      } else {
        caravanRestHalo.visible = false;
      }
      caravanLantern.material.opacity = caravan.isSilkTeaStop ? 0.92 : 0.55 + windowGlow * 0.42;

      // 4. 十街区半开放屋檐内景动态（茶烟/药雾袅袅升腾、绘马绸缎微摆、浑天仪自转）
      const cullDistSq = isEco ? 1850 : 3200;
      for (const ent of eaveEntries) {
        const dSq = (playerX - ent.x) ** 2 + (playerZ - ent.z) ** 2;
        ent.group.visible = dSq <= cullDistSq;
        ent.eaveGlow.visible = ent.group.visible && windowGlow > 0.04;
        if (ent.eaveGlow.visible) {
          ent.eaveGlow.material.opacity = 0.32 + windowGlow * 0.62;
        }
      }
      if (!isEco) {
        for (const w of steamWisps) {
          const cycle = (nowSec * 0.55 + w.phase) % 1;
          w.sprite.position.y = 1.05 + cycle * 0.78;
          w.sprite.position.x = w.baseX + Math.sin(nowSec * 1.8 + w.phase) * 0.08;
          w.sprite.material.opacity = Math.sin(cycle * Math.PI) * 0.42;
        }
        const breeze = Math.sin(nowSec * 2.1) * 0.09;
        for (let i = 0; i < emaCards.length; i += 1) {
          emaCards[i].rotation.x = breeze * (i % 2 === 0 ? 1 : -0.8);
        }
        if (armillaryOuter && armillaryInner) {
          armillaryOuter.rotation.y = nowSec * 0.55;
          armillaryInner.rotation.x = nowSec * 0.82;
          armillaryInner.rotation.z = nowSec * 0.35;
        }
      }

      return {
        forgeStruck: forgeStruckThisFrame,
        caravanX: caravan.x,
        caravanZ: caravan.z,
        caravanMoving: caravan.moving,
      };
    },
  };
}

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

/** V10.0 真实二/三层半木构琢石城邦街区、条纹帆布市集摊位与南北城墙女墙垛口 */
export function buildRealisticUrbanQuarter({
  THREE, root, dummy, stoneMaterial, tudorUpperMat, slateRoofMat, terraRoofMat, awningStripeMat, woodMaterial, isMobile = false,
}) {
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
