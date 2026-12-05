/**
 * 言灵大陆 · V7.0–V7.3「言灵律令·万象改写」、「异界回响铭碑」与「3D 随肩言灵灵宠」实景特效模块 (`web-shell/scene3d-edicts.js`)
 *
 * 1. **❄️ 凝霜踏波律 (`canalIceWalk`)**：在翡翠运河河面 (`z ∈ [-3.9, +3.9]`) 实时凝结 32 枚半透明六角晶冰浮桥，
 *    并在河心 `(6.0, 0.0)` 浮现可点击的发光寒渊冰钓窟；
 * 2. **主角世界律令光环 (`activeEdictAura`)**：寒晶护盾 / 疾风螺旋 / 金色磁阵 / 红莲剑气；
 * 3. **🗿 异界回响铭碑 (`echoBeacons`)**：在玩家铭刻真言的精确 `(x, z)` 坐标升起切角发光青金符文石碑；
 * 4. **🦊 3D 随肩言灵灵宠 (`createSpiritFamiliarRig` / `activeSpiritPet`)**：
 *    - `pet_whisper_fox`（琥珀风语灵狐）、`pet_frost_owl`（寒晶雪鸮灵偶）、`pet_astral_drake`（星辉幼龙灵魄）
 *    - 环绕旅人右肩轻盈振翼盘旋，在视觉回归纯净采样 (`diagnosticClean`) 模式下自动隐藏以保证建筑基准 100% 纯净。
 */

const SPIRIT_PET_THEMES = {
  pet_whisper_fox: {
    coreHex: 0xf59e0b,
    accentHex: 0xfef08a,
    wingScale: 0.78,
    earTilt: 0.34,
    tailScale: 1.22,
  },
  pet_frost_owl: {
    coreHex: 0x38bdf8,
    accentHex: 0xe0f2fe,
    wingScale: 1.28,
    earTilt: 0.18,
    tailScale: 0.85,
  },
  pet_astral_drake: {
    coreHex: 0x34d399,
    accentHex: 0xfde047,
    wingScale: 1.44,
    earTilt: 0.48,
    tailScale: 1.38,
  },
};

export function createSpiritFamiliarRig(THREE, glowTex) {
  const group = new THREE.Group();
  group.visible = false;

  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.94,
  });
  const accentMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.92,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.68,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const body = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 1), coreMat);
  const earGeo = new THREE.ConeGeometry(0.068, 0.2, 5);
  const leftEar = new THREE.Mesh(earGeo, accentMat);
  leftEar.position.set(-0.09, 0.19, 0.03);
  const rightEar = new THREE.Mesh(earGeo, accentMat);
  rightEar.position.set(0.09, 0.19, 0.03);

  const wingGeo = new THREE.BoxGeometry(0.24, 0.028, 0.13);
  const leftWingPivot = new THREE.Group();
  leftWingPivot.position.set(-0.12, 0.03, -0.02);
  const leftWing = new THREE.Mesh(wingGeo, accentMat);
  leftWing.position.x = -0.11;
  leftWingPivot.add(leftWing);

  const rightWingPivot = new THREE.Group();
  rightWingPivot.position.set(0.12, 0.03, -0.02);
  const rightWing = new THREE.Mesh(wingGeo, accentMat);
  rightWing.position.x = 0.11;
  rightWingPivot.add(rightWing);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.25, 5), accentMat);
  tail.rotation.x = -Math.PI * 0.62;
  tail.position.set(0, -0.04, -0.2);

  const halo = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.31, 20), ringMat);
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = -0.14;

  group.add(body, leftEar, rightEar, leftWingPivot, rightWingPivot, tail, halo);

  let glowSprite = null;
  if (glowTex) {
    glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xfef08a,
        transparent: true,
        opacity: 0.62,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    glowSprite.scale.setScalar(0.76);
    group.add(glowSprite);
  }

  let currentPetId = null;

  return {
    group,
    syncPet(petId, cleanMode = false) {
      const theme = petId ? SPIRIT_PET_THEMES[petId] : null;
      if (!theme || cleanMode) {
        group.visible = false;
        currentPetId = null;
        return;
      }
      group.visible = true;
      if (currentPetId !== petId) {
        currentPetId = petId;
        coreMat.color.setHex(theme.coreHex);
        accentMat.color.setHex(theme.accentHex);
        ringMat.color.setHex(theme.accentHex);
        if (glowSprite) glowSprite.material.color.setHex(theme.coreHex);
        leftWingPivot.scale.setScalar(theme.wingScale);
        rightWingPivot.scale.setScalar(theme.wingScale);
        leftEar.rotation.z = theme.earTilt;
        rightEar.rotation.z = -theme.earTilt;
        tail.scale.setScalar(theme.tailScale);
      }
    },
    update(nowSec, anchorX, anchorY, anchorZ, facingYaw = 0) {
      if (!group.visible) return;
      const bobAngle = nowSec * 2.15;
      const rightX = Math.cos(facingYaw) * 0.56 + Math.cos(bobAngle) * 0.09;
      const rightZ = -Math.sin(facingYaw) * 0.56 + Math.sin(bobAngle) * 0.09;
      const backX = -Math.sin(facingYaw) * 0.18;
      const backZ = -Math.cos(facingYaw) * 0.18;
      group.position.set(
        anchorX + rightX + backX,
        Math.max(0, anchorY) + 1.48 + Math.sin(nowSec * 3.4) * 0.11,
        anchorZ + rightZ + backZ,
      );
      group.rotation.y = facingYaw + Math.sin(nowSec * 1.9) * 0.24;
      const flap = Math.sin(nowSec * 9.2) * 0.44;
      leftWingPivot.rotation.z = flap;
      rightWingPivot.rotation.z = -flap;
      tail.rotation.y = Math.sin(nowSec * 5.4) * 0.28;
      halo.rotation.z = nowSec * 2.6;
    },
  };
}

export function createLogosEdictVisuals({ THREE, parentGroup, clickableTargets = [], glowTex, walkableMeshes = [] }) {
  const root = new THREE.Group();
  parentGroup.add(root);

  // 1. 凝霜踏波律：32 块六角晶冰浮桥横铺翡翠运河
  const iceHexGeo = new THREE.CylinderGeometry(2.35, 2.48, 0.14, 6);
  const iceMat = new THREE.MeshBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.72,
  });
  const iceRimGeo = new THREE.RingGeometry(1.95, 2.32, 6);
  iceRimGeo.rotateX(-Math.PI / 2);
  const iceRimMat = new THREE.MeshBasicMaterial({
    color: 0xe0f2fe,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
  });

  const iceCount = 32;
  const iceBridgeInst = new THREE.InstancedMesh(iceHexGeo, iceMat, iceCount);
  const iceRimInst = new THREE.InstancedMesh(iceRimGeo, iceRimMat, iceCount);
  iceBridgeInst.visible = false;
  iceRimInst.visible = false;
  iceBridgeInst.userData = { walkableGround: true };
  walkableMeshes.push(iceBridgeInst);

  const dummy = new THREE.Object3D();
  const iceBaseCoords = [];
  for (let i = 0; i < iceCount; i += 1) {
    const col = Math.floor(i / 2);
    const row = i % 2;
    const ix = -36.0 + col * 4.8 + (row === 1 ? 2.4 : 0);
    const iz = row === 0 ? -1.85 : 1.85;
    iceBaseCoords.push([ix, iz]);
    dummy.position.set(ix, -0.14, iz);
    dummy.rotation.set(0, Math.PI / 6, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    iceBridgeInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(ix, -0.06, iz);
    dummy.updateMatrix();
    iceRimInst.setMatrixAt(i, dummy.matrix);
  }
  iceBridgeInst.instanceMatrix.needsUpdate = true;
  iceRimInst.instanceMatrix.needsUpdate = true;
  root.add(iceBridgeInst, iceRimInst);

  // 2. 主角跟随世界律令光环组
  const auraGroup = new THREE.Group();
  auraGroup.visible = false;
  root.add(auraGroup);

  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x38bdf8,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.78,
    blending: THREE.AdditiveBlending,
  });
  const lowerRing = new THREE.Mesh(new THREE.RingGeometry(0.72, 0.96, 28), ringMat);
  lowerRing.rotation.x = -Math.PI / 2;
  lowerRing.position.y = 0.12;
  const upperRing = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.68, 24), ringMat);
  upperRing.rotation.x = -Math.PI / 2;
  upperRing.position.y = 0.85;
  auraGroup.add(lowerRing, upperRing);

  const shardGeo = new THREE.OctahedronGeometry(0.18, 0);
  const shardMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    transparent: true,
    opacity: 0.9,
  });
  const orbitShards = Array.from({ length: 3 }, () => {
    const m = new THREE.Mesh(shardGeo, shardMat);
    auraGroup.add(m);
    return m;
  });

  // 3. 异界回响铭碑池（最多同时展示 4 座发光切角符文石碑）
  const beaconPool = [];
  const steleBodyMat = new THREE.MeshBasicMaterial({ color: 0x475569 });
  const steleRuneMat = new THREE.MeshBasicMaterial({ color: 0x38f2e6 });
  for (let i = 0; i < 4; i += 1) {
    const bg = new THREE.Group();
    bg.visible = false;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.56, 0.18, 6), steleBodyMat);
    base.position.y = 0.09;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.18, 0.24), steleBodyMat);
    body.position.y = 0.72;
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.34, 4), steleBodyMat);
    cap.position.y = 1.48;
    cap.rotation.y = Math.PI / 4;
    const glyph = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), steleRuneMat);
    glyph.position.y = 1.82;
    const halo = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
      }),
    );
    halo.position.y = 1.82;
    halo.scale.setScalar(1.15);
    bg.add(base, body, cap, glyph, halo);
    root.add(bg);
    beaconPool.push({ group: bg, glyph });
  }

  // 4. V7.1 河心寒渊晶冰窟 (x = 6.0, z = 0.0)
  const iceHoleGroup = new THREE.Group();
  iceHoleGroup.position.set(6.0, -0.02, 0.0);
  iceHoleGroup.visible = false;
  const holeRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.95, 0.14, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
  );
  holeRim.rotation.x = Math.PI / 2;
  const holePool = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 24),
    new THREE.MeshBasicMaterial({ color: 0x0284c7, transparent: true, opacity: 0.92 }),
  );
  holePool.rotation.x = -Math.PI / 2;
  const iceBobber = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.22, 0),
    new THREE.MeshBasicMaterial({ color: 0xfef08a }),
  );
  iceBobber.position.y = 0.28;
  const iceHoleHit = new THREE.Mesh(
    new THREE.CylinderGeometry(1.35, 1.35, 1.4, 12),
    new THREE.MeshBasicMaterial(),
  );
  iceHoleHit.position.y = 0.5;
  iceHoleHit.layers.set(1);
  iceHoleHit.userData = { fishingSpotId: "ice_hole_central" };
  clickableTargets.push(iceHoleHit);
  iceHoleGroup.add(holePool, holeRim, iceBobber, iceHoleHit);
  root.add(iceHoleGroup);

  // 5. V7.3 3D 随肩言灵灵宠（琥珀风语灵狐 / 寒晶雪鸮灵偶 / 星辉幼龙灵魄）
  const spiritFamiliar = createSpiritFamiliarRig(THREE, glowTex);
  root.add(spiritFamiliar.group);

  let currentAura = "none";
  let canalIceEnabled = false;
  let activePetId = null;
  let heroYaw = Math.PI;
  let diagnosticClean = false;

  const AURA_COLORS = {
    frost_ice: [0x38bdf8, 0xe0f2fe],
    feather_wind: [0x34d399, 0xa7f3d0],
    radiant_magnet: [0xfacc15, 0xfef08a],
    blazing_blade: [0xf97316, 0xfde047],
  };

  return {
    sync(town) {
      if (!town) return;
      canalIceEnabled = Boolean(town.canalIceWalk);
      currentAura = town.activeEdictAura || "none";
      activePetId = town.activeSpiritPet || null;
      if (typeof town.playerYaw === "number") heroYaw = town.playerYaw;

      const showIce = canalIceEnabled && !diagnosticClean;
      iceBridgeInst.visible = showIce;
      iceRimInst.visible = showIce;
      iceHoleGroup.visible = showIce;

      const palette = AURA_COLORS[currentAura];
      auraGroup.visible = Boolean(palette) && !diagnosticClean;
      if (palette) {
        ringMat.color.setHex(palette[0]);
        shardMat.color.setHex(palette[1]);
      }

      spiritFamiliar.syncPet(activePetId, diagnosticClean);

      const beacons = Array.isArray(town.echoBeacons) ? town.echoBeacons : [];
      for (let i = 0; i < beaconPool.length; i += 1) {
        const b = beacons[i];
        const slot = beaconPool[i];
        if (b && !diagnosticClean) {
          slot.group.visible = true;
          slot.group.position.set(b.x, 0, b.z);
        } else {
          slot.group.visible = false;
        }
      }
    },
    setDiagnosticCleanMode(clean) {
      diagnosticClean = Boolean(clean);
      if (diagnosticClean) {
        auraGroup.visible = false;
        iceBridgeInst.visible = false;
        iceRimInst.visible = false;
        iceHoleGroup.visible = false;
        spiritFamiliar.syncPet(null, true);
        for (const s of beaconPool) s.group.visible = false;
      } else {
        spiritFamiliar.syncPet(activePetId, false);
      }
    },
    update(nowSec, heroPos) {
      if (heroPos) {
        spiritFamiliar.update(nowSec, heroPos.x, heroPos.y, heroPos.z, heroYaw);
      }
      if (auraGroup.visible && heroPos) {
        auraGroup.position.set(heroPos.x, Math.max(0, heroPos.y), heroPos.z);
        lowerRing.rotation.z = nowSec * 1.6;
        upperRing.rotation.z = -nowSec * 2.2;
        const pulse = currentAura === "radiant_magnet" ? 1.0 + 0.35 * ((nowSec * 1.4) % 1) : 1.0 + 0.08 * Math.sin(nowSec * 3.2);
        lowerRing.scale.setScalar(pulse);
        upperRing.position.y = currentAura === "feather_wind" ? 0.35 + ((nowSec * 0.9) % 1) * 1.15 : 0.78 + Math.sin(nowSec * 2.8) * 0.12;
        for (let i = 0; i < orbitShards.length; i += 1) {
          const ang = nowSec * 2.4 + (i * Math.PI * 2) / 3;
          orbitShards[i].position.set(Math.cos(ang) * 0.88, 1.05 + Math.sin(nowSec * 3.5 + i) * 0.14, Math.sin(ang) * 0.88);
          orbitShards[i].rotation.y = ang;
        }
      }
      if (iceBridgeInst.visible) {
        iceMat.opacity = 0.66 + Math.sin(nowSec * 2.2) * 0.08;
        iceBobber.position.y = 0.28 + Math.sin(nowSec * 3.8) * 0.09;
        iceBobber.rotation.y = nowSec * 2.1;
      }
      for (let i = 0; i < beaconPool.length; i += 1) {
        const slot = beaconPool[i];
        if (!slot.group.visible) continue;
        slot.glyph.rotation.y = nowSec * 1.8 + i;
        slot.glyph.position.y = 1.82 + Math.sin(nowSec * 2.6 + i) * 0.08;
      }
    },
  };
}
