/**
 * 言灵大陆 · 3D 跟随镜头防穿墙五向须探针与非对称弹簧臂 (`web-shell/scene3d-camera.js`)
 *
 * 与全城建筑/城墙/敞轩/凉亭/门洞严格对齐：
 * 1. 基于 `CHUNK_LANDMARK_SPECS`、`OUTER_CHUNK_SPECS` 与 `URBAN_TOWNHOUSES` 自动装配零分配 OBB + 圆柱体遮挡体表；
 * 2. 南城门 (`x ∈ [-2.35, +2.35], y < 3.4m`) 保留真拱门洞空间，穿门时镜头顺滑穿过而不卡跳；
 * 3. 五向须射线探测（主轴 + 左右横向 + 上下俯仰）搭配「遇墙瞬收 / 离墙缓放」非对称弹簧阻尼及贴墙微俯抬升，确保角色绝不被房屋遮挡。
 */

const MIN_SAFE_DIST = 2.35;
const WALL_MARGIN = 0.52;
const WHISKER_OFFSETS = [
  [0, 0],
  [0.38, 0],
  [-0.38, 0],
  [0, 0.28],
  [0, -0.2],
];

function intersectRaySlab(origin, dir, minB, maxB, maxT) {
  if (Math.abs(dir) < 1e-6) {
    return origin < minB || origin > maxB ? null : [0, maxT];
  }
  let t0 = (minB - origin) / dir;
  let t1 = (maxB - origin) / dir;
  if (t0 > t1) {
    const tmp = t0;
    t0 = t1;
    t1 = tmp;
  }
  return [t0, t1];
}

function addObbOccluder(list, cx, cz, halfW, halfD, minY, maxY, yaw = 0) {
  const cosY = yaw ? Math.cos(yaw) : 1;
  const sinY = yaw ? Math.sin(yaw) : 0;
  list.push({ kind: "obb", cx, cz, halfW, halfD, minY, maxY, yaw, cosY, sinY });
}

function addCylOccluder(list, cx, cz, radius, minY, maxY) {
  list.push({ kind: "cyl", cx, cz, radius, rSq: radius * radius, minY, maxY });
}

function appendChunkBuildings(list, specs) {
  if (!specs) return;
  for (const chunk of Object.values(specs)) {
    const buildings = chunk?.buildings;
    if (!Array.isArray(buildings)) continue;
    for (const b of buildings) {
      const [relPath, cx, cz, scale = 3.5, yaw = 0] = b;
      if (!relPath || relPath.includes("grain_field") || relPath.includes("chest_gold")) continue;
      if (relPath.includes("south_gate")) {
        addObbOccluder(list, cx - 3.8, cz, 1.45, 1.5, 0, 6.2, 0);
        addObbOccluder(list, cx + 3.8, cz, 1.45, 1.5, 0, 6.2, 0);
        addObbOccluder(list, cx, cz, 3.6, 1.35, 3.4, 6.6, 0);
      } else if (relPath.includes("wall_straight")) {
        addObbOccluder(list, cx, cz, 2.95, 1.28, 0, 5.2, yaw);
      } else if (
        relPath.includes("guild_castle") ||
        relPath.includes("castle_gold") ||
        relPath.includes("temple_shenzhou")
      ) {
        addCylOccluder(list, cx, cz, scale * 0.86, 0, 6.8);
      } else if (
        relPath.includes("windmill") ||
        relPath.includes("tower_") ||
        relPath.includes("outpost_tower")
      ) {
        addCylOccluder(list, cx, cz, scale * 0.68, 0, 6.4);
      } else {
        addCylOccluder(list, cx, cz, Math.max(1.5, scale * 0.62), 0, 4.8);
      }
    }
  }
}

export function createCameraSpringArm({
  chunkBuildingSpecs = null,
  outerChunkSpecs = null,
  urbanTownhouses = null,
} = {}) {
  const occluders = [];

  if (Array.isArray(urbanTownhouses)) {
    for (const th of urbanTownhouses) {
      addObbOccluder(
        occluders,
        th.x,
        th.z,
        th.w * 0.52,
        th.d * 0.52,
        0,
        (th.h1 || 1.65) + (th.h2 || 1.9) + 1.8,
        th.yaw || 0,
      );
    }
  }

  appendChunkBuildings(occluders, chunkBuildingSpecs);
  appendChunkBuildings(occluders, outerChunkSpecs);

  // 核心雕塑与场景遮挡体（主堡核心、广场木构敞轩、双层涌泉石柱、观星帐篷及十座挑檐顶部）
  addObbOccluder(occluders, 0, -27.5, 3.8, 2.6, 0, 9.2, 0);
  addObbOccluder(occluders, -8.35, 18.2, 1.8, 1.2, 0, 4.3, 1.48);
  addObbOccluder(occluders, 8.35, 18.2, 1.8, 1.2, 0, 4.3, -1.48);
  addCylOccluder(occluders, -5.2, 18.4, 1.15, 0, 2.7);
  addCylOccluder(occluders, 32.2, -40.8, 1.6, 0.5, 3.8);
  for (const [tx, tz] of [
    [24.6, -39.1],
    [27.1, -43.5],
    [-6.8, -39.6],
    [21.4, -36.2],
    [36.8, -39.8],
  ]) {
    addCylOccluder(occluders, tx, tz, 1.45, 0, 2.7);
  }
  for (const [ex, ez, eyaw] of [
    [5.8, 46.8, -0.35],
    [6.4, 16.4, -0.45],
    [24.4, 24.4, 0.25],
    [-23.6, 23.8, 0.32],
    [-43.8, 36.8, 0.52],
    [-8.6, -20.8, 0.18],
    [-24.8, -22.6, 0.28],
    [24.6, -22.4, -0.28],
    [36.6, -45.2, -0.68],
    [-6.2, -48.4, 0.24],
  ]) {
    addObbOccluder(occluders, ex, ez, 1.95, 1.42, 2.15, 3.8, eyaw);
  }

  let springInit = false;
  let currentDist = 7.5;
  let lastDiag = {
    occluded: false,
    desiredDist: 7.5,
    resolvedDist: 7.5,
    hitCount: 0,
    occluderCount: occluders.length,
  };

  function castSingleRay(ox, oy, oz, dx, dy, dz, maxT) {
    let bestT = maxT;
    let hit = false;
    for (let i = 0; i < occluders.length; i += 1) {
      const col = occluders[i];
      const ySlab = intersectRaySlab(oy, dy, col.minY, col.maxY, maxT);
      if (!ySlab) continue;
      let tEnter = ySlab[0] > 0 ? ySlab[0] : 0;
      let tExit = ySlab[1] < maxT ? ySlab[1] : maxT;
      if (tEnter > tExit) continue;

      if (col.kind === "cyl") {
        const px = ox - col.cx;
        const pz = oz - col.cz;
        const a = dx * dx + dz * dz;
        if (a < 1e-8) {
          if (px * px + pz * pz > col.rSq) continue;
        } else {
          const halfB = px * dx + pz * dz;
          const c = px * px + pz * pz - col.rSq;
          const discr = halfB * halfB - a * c;
          if (discr < 0) continue;
          const sq = Math.sqrt(discr);
          const h0 = (-halfB - sq) / a;
          const h1 = (-halfB + sq) / a;
          if (h0 > tEnter) tEnter = h0;
          if (h1 < tExit) tExit = h1;
        }
      } else {
        const px = ox - col.cx;
        const pz = oz - col.cz;
        const olx = col.yaw ? px * col.cosY - pz * col.sinY : px;
        const olz = col.yaw ? px * col.sinY + pz * col.cosY : pz;
        const dlx = col.yaw ? dx * col.cosY - dz * col.sinY : dx;
        const dlz = col.yaw ? dx * col.sinY + dz * col.cosY : dz;
        const xs = intersectRaySlab(olx, dlx, -col.halfW, col.halfW, maxT);
        const zs = intersectRaySlab(olz, dlz, -col.halfD, col.halfD, maxT);
        if (!xs || !zs) continue;
        if (xs[0] > tEnter) tEnter = xs[0];
        if (zs[0] > tEnter) tEnter = zs[0];
        if (xs[1] < tExit) tExit = xs[1];
        if (zs[1] < tExit) tExit = zs[1];
      }

      if (tEnter <= tExit && tExit > 0.25 && tEnter > 0.08 && tEnter < bestT) {
        bestT = tEnter;
        hit = true;
      }
    }
    return { t: bestT, hit };
  }

  function resolveFrame({
    playerX,
    playerY,
    playerZ,
    yaw,
    pitch,
    desiredDist,
    lookAhead,
    lookYOffset,
    dt,
    outCamPos,
    outLookPos,
  }) {
    const pivX = playerX;
    const pivY = playerY + 1.42;
    const pivZ = playerZ;
    const horiz = Math.cos(pitch) * desiredDist;
    const sinYaw = Math.sin(yaw);
    const cosYaw = Math.cos(yaw);
    const desX = pivX + sinYaw * horiz;
    const desY = Math.max(1.35, pivY + Math.sin(pitch) * desiredDist);
    const desZ = pivZ + cosYaw * horiz;

    const vx = desX - pivX;
    const vy = desY - pivY;
    const vz = desZ - pivZ;
    const rayLen = Math.hypot(vx, vy, vz);
    const dirX = rayLen > 1e-4 ? vx / rayLen : sinYaw;
    const dirY = rayLen > 1e-4 ? vy / rayLen : 0.3;
    const dirZ = rayLen > 1e-4 ? vz / rayLen : cosYaw;

    // 垂直于视线的前后平面右向基向量，用于横向 + 垂向 5 须偏移探针
    const rx = cosYaw;
    const rz = -sinYaw;

    let minHitT = rayLen;
    let hitCount = 0;
    for (let w = 0; w < WHISKER_OFFSETS.length; w += 1) {
      const [sideOff, upOff] = WHISKER_OFFSETS[w];
      const ox = pivX + rx * (sideOff * 0.45);
      const oy = pivY + upOff * 0.45;
      const oz = pivZ + rz * (sideOff * 0.45);
      const tx = desX + rx * sideOff;
      const ty = desY + upOff;
      const tz = desZ + rz * sideOff;
      const wvx = tx - ox;
      const wvy = ty - oy;
      const wvz = tz - oz;
      const wLen = Math.hypot(wvx, wvy, wvz);
      if (wLen < 0.2) continue;
      const res = castSingleRay(ox, oy, oz, wvx / wLen, wvy / wLen, wvz / wLen, wLen);
      if (res.hit) {
        hitCount += 1;
        if (res.t < minHitT) minHitT = res.t;
      }
    }

    const occluded = hitCount > 0 && minHitT < rayLen;
    const targetDist = occluded
      ? Math.max(MIN_SAFE_DIST, Math.min(rayLen, minHitT - WALL_MARGIN))
      : rayLen;

    const safeDt = Math.max(0.001, Math.min(0.06, dt || 0.016));
    if (!springInit || targetDist < currentDist) {
      springInit = true;
      currentDist = targetDist;
    } else {
      const alphaOut = 1 - Math.exp(-safeDt * 5.2);
      currentDist += (targetDist - currentDist) * alphaOut;
    }
    currentDist = Math.max(MIN_SAFE_DIST, Math.min(rayLen, currentDist));

    const compression = rayLen > 0.1 ? Math.max(0, Math.min(1, 1 - currentDist / rayLen)) : 0;
    const camX = pivX + dirX * currentDist;
    const camY = Math.max(
      Math.max(1.15, playerY + 0.85),
      pivY + dirY * currentDist + compression * 0.68,
    );
    const camZ = pivZ + dirZ * currentDist;

    const effAhead = lookAhead * (1 - compression * 0.65);
    const lookX = playerX - sinYaw * effAhead;
    const lookY = playerY + lookYOffset + compression * 0.14;
    const lookZ = playerZ - cosYaw * effAhead;

    if (outCamPos?.set) outCamPos.set(camX, camY, camZ);
    if (outLookPos?.set) outLookPos.set(lookX, lookY, lookZ);

    lastDiag = {
      occluded,
      desiredDist: Math.round(rayLen * 100) / 100,
      resolvedDist: Math.round(currentDist * 100) / 100,
      hitCount,
      occluderCount: occluders.length,
    };
    return lastDiag;
  }

  function resolveDialogueFrame(town, aspect, _dt, outCamPos, outLookPos) {
    const df = town.dialogueFocus;
    const tx = df.x;
    const ty = df.y || 0;
    const tz = df.z;
    const vx = (town.playerX ?? tx) - tx;
    const vz = (town.playerZ ?? tz + 2) - tz;
    const baseAng = Math.hypot(vx, vz) > 0.25 ? Math.atan2(vx, vz) : 0;
    const isPortrait = aspect < 0.85;
    const desiredDist = isPortrait ? 4.15 : 4.25;
    const camY = ty + (isPortrait ? 1.24 : 1.36);
    const lookY = ty + (isPortrait ? 0.56 : 0.62);
    const origY = ty + 1.12;
    const candOffsets = [0.18, -0.18, 0, 0.48, -0.48, 0.92, -0.92];
    let bestAng = baseAng + 0.18;
    let bestClear = -1;
    for (let i = 0; i < candOffsets.length; i += 1) {
      const ang = baseAng + candOffsets[i];
      const dx = Math.sin(ang) * desiredDist;
      const dy = camY - origY;
      const dz = Math.cos(ang) * desiredDist;
      const rayLen = Math.hypot(dx, dy, dz);
      const res = castSingleRay(tx, origY, tz, dx / rayLen, dy / rayLen, dz / rayLen, rayLen);
      const clear = res.hit ? Math.max(1.85, res.t - WALL_MARGIN) : rayLen;
      if (clear > bestClear) {
        bestClear = clear;
        bestAng = ang;
      }
      if (!res.hit) break;
    }
    const effDist = Math.max(1.85, Math.min(desiredDist, bestClear > 0 ? bestClear : desiredDist));
    if (outCamPos?.set) outCamPos.set(tx + Math.sin(bestAng) * effDist, camY, tz + Math.cos(bestAng) * effDist);
    if (outLookPos?.set) outLookPos.set(tx, lookY, tz);
  }

  return {
    resolveFrame,
    resolveDialogueFrame,
    getDiagnostics: () => lastDiag,
  };
}
