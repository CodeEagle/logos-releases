/**
 * 言灵大陆 · V7.0–V7.5「言灵律令·万象改写」、「异界回响铭碑」、「3D 随肩灵宠声呐」、「野外奇遇晶簇」与「运河祈愿莲花河灯」实景特效模块
 * (`web-shell/scene3d-edicts.js`)
 *
 * 1. **❄️ 凝霜踏波律 (`canalIceWalk`)**：32 枚六角晶冰浮桥横铺翡翠运河 + 河心 `(6.0, 0.0)` 发光凿冰垂钓窟；
 * 2. **主角世界律令光环 (`activeEdictAura`)**：寒晶护盾 / 疾风螺旋 / 金色磁阵 / 红莲剑气；
 * 3. **🗿 异界回响铭碑 (`echoBeacons`)**：切角发光青金符文石碑；
 * 4. **🦊 3D 随肩言灵灵宠与主动寻宝声呐 (`createSpiritFamiliarRig` / `spiritSonar`)**：
 *    - 琥珀风语灵狐 / 寒晶雪鸮灵偶 / 星辉幼龙灵魄环绕右肩振翼盘旋；
 *    - V7.4 新增 3D 声呐脉冲波纹 (`sonarWaveRing`) + 星芒指北针 (`sonarPointer`)，且灵宠自动朝最近秘宝方位转头倾耳、近距加速振翼；
 * 5. **🌟 六大野外言灵奇遇微晶簇 (`serendipityPool` / `serendipitySpots`)**：
 *    - 在柳湾、古井日晷、东市香料摊、王城石阶、圣堂风铃廊与观星台升起双生旋转星晶簇；
 *    - 视觉回归纯净采样 (`setDiagnosticCleanMode(true)`) 下自动隐藏全部动态装饰，确保基准像素 100% 稳定。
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

  // V7.4 地面声呐扩散脉冲环与秘宝方向星芒指针
  const sonarRoot = new THREE.Group();
  sonarRoot.visible = false;
  const sonarMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.62,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sonarWaveRing = new THREE.Mesh(new THREE.RingGeometry(0.65, 0.82, 28), sonarMat);
  sonarWaveRing.rotation.x = -Math.PI / 2;
  sonarWaveRing.position.y = 0.09;

  const pointerGeo = new THREE.ConeGeometry(0.16, 0.38, 4);
  pointerGeo.rotateX(Math.PI / 2);
  const sonarPointer = new THREE.Mesh(pointerGeo, sonarMat);
  sonarPointer.position.set(0, 0.14, 1.32);
  const sonarPivot = new THREE.Group();
  sonarPivot.add(sonarPointer);
  sonarRoot.add(sonarWaveRing, sonarPivot);

  let currentPetId = null;
  let activeSonar = null;
  let baseEarTilt = 0.3;

  return {
    group,
    sonarRoot,
    syncPet(petId, cleanMode = false, sonar = null) {
      const theme = petId ? SPIRIT_PET_THEMES[petId] : null;
      activeSonar = !cleanMode && sonar && sonar.active ? sonar : null;
      sonarRoot.visible = Boolean(activeSonar && theme && !cleanMode);
      if (!theme || cleanMode) {
        group.visible = false;
        sonarRoot.visible = false;
        currentPetId = null;
        return;
      }
      group.visible = true;
      if (currentPetId !== petId) {
        currentPetId = petId;
        baseEarTilt = theme.earTilt;
        coreMat.color.setHex(theme.coreHex);
        accentMat.color.setHex(theme.accentHex);
        ringMat.color.setHex(theme.accentHex);
        sonarMat.color.setHex(theme.coreHex);
        if (glowSprite) glowSprite.material.color.setHex(theme.coreHex);
        leftWingPivot.scale.setScalar(theme.wingScale);
        rightWingPivot.scale.setScalar(theme.wingScale);
        leftEar.rotation.z = theme.earTilt;
        rightEar.rotation.z = -theme.earTilt;
        tail.scale.setScalar(theme.tailScale);
      }
      if (activeSonar) {
        sonarMat.color.setHex(
          activeSonar.urgency === "hot"
            ? 0xfde047
            : activeSonar.urgency === "warm"
              ? theme.accentHex
              : theme.coreHex,
        );
      }
    },
    update(nowSec, anchorX, anchorY, anchorZ, facingYaw = 0) {
      if (!group.visible) return;
      const bobAngle = nowSec * 2.15;
      const rightX = Math.cos(facingYaw) * 0.56 + Math.cos(bobAngle) * 0.09;
      const rightZ = -Math.sin(facingYaw) * 0.56 + Math.sin(bobAngle) * 0.09;
      const backX = -Math.sin(facingYaw) * 0.18;
      const backZ = -Math.cos(facingYaw) * 0.18;
      const footY = Math.max(0, anchorY);
      group.position.set(
        anchorX + rightX + backX,
        footY + 1.48 + Math.sin(nowSec * 3.4) * 0.11,
        anchorZ + rightZ + backZ,
      );

      // 声呐激活时，灵宠朝最近秘宝方位灵敏转头倾耳，并根据距离热度加快振翼频率
      const lookYaw = activeSonar ? activeSonar.bearingYaw : facingYaw;
      group.rotation.y = lookYaw + Math.sin(nowSec * 2.2) * 0.18;
      const flapSpeed =
        activeSonar?.urgency === "hot" ? 13.8 : activeSonar?.urgency === "warm" ? 10.8 : 8.8;
      const flap = Math.sin(nowSec * flapSpeed) * 0.46;
      leftWingPivot.rotation.z = flap;
      rightWingPivot.rotation.z = -flap;
      const earPerk = activeSonar?.urgency === "hot" ? Math.sin(nowSec * 12) * 0.12 : 0;
      leftEar.rotation.z = baseEarTilt + earPerk;
      rightEar.rotation.z = -(baseEarTilt + earPerk);
      tail.rotation.y = Math.sin(nowSec * 5.4) * 0.28;
      halo.rotation.z = nowSec * 2.6;

      if (sonarRoot.visible && activeSonar) {
        sonarRoot.position.set(anchorX, footY, anchorZ);
        sonarPivot.rotation.y = activeSonar.bearingYaw;
        const cycle = (nowSec * (activeSonar.pulseHz || 1.2)) % 1;
        sonarWaveRing.scale.setScalar(0.85 + cycle * 2.25);
        sonarMat.opacity = Math.max(0.08, (1 - cycle) * 0.72);
        sonarPointer.position.z = 1.24 + Math.sin(nowSec * 5.2) * 0.12;
      }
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
  for (let i = 0; i < iceCount; i += 1) {
    const col = Math.floor(i / 2);
    const row = i % 2;
    const ix = -36.0 + col * 4.8 + (row === 1 ? 2.4 : 0);
    const iz = row === 0 ? -1.85 : 1.85;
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
  const steleBaseGeo = new THREE.CylinderGeometry(0.46, 0.56, 0.18, 6);
  const steleBodyGeo = new THREE.BoxGeometry(0.46, 1.18, 0.24);
  const steleCapGeo = new THREE.ConeGeometry(0.32, 0.34, 4);
  const steleGlyphGeo = new THREE.OctahedronGeometry(0.16, 0);
  for (let i = 0; i < 4; i += 1) {
    const bg = new THREE.Group();
    bg.visible = false;
    const base = new THREE.Mesh(steleBaseGeo, steleBodyMat);
    base.position.y = 0.09;
    const body = new THREE.Mesh(steleBodyGeo, steleBodyMat);
    body.position.y = 0.72;
    const cap = new THREE.Mesh(steleCapGeo, steleBodyMat);
    cap.position.y = 1.48;
    cap.rotation.y = Math.PI / 4;
    const glyph = new THREE.Mesh(steleGlyphGeo, steleRuneMat);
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

  // 5. V7.3–V7.4 3D 随肩言灵灵宠与地面主动寻宝声呐
  const spiritFamiliar = createSpiritFamiliarRig(THREE, glowTex);
  root.add(spiritFamiliar.group, spiritFamiliar.sonarRoot);

  // 6. V7.4 六大野外言灵奇遇微晶簇池（未破译时流金紫晶浮动，破译后静谧翠印）
  const serendipityPool = [];
  const serUnsealedMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });
  const serClearedMat = new THREE.MeshBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.45 });
  const serRingMat = new THREE.MeshBasicMaterial({
    color: 0xc084fc,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.65,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const serPrismGeo = new THREE.OctahedronGeometry(0.26, 0);
  const serSubGemGeo = new THREE.OctahedronGeometry(0.14, 0);
  const serGroundRingGeo = new THREE.RingGeometry(0.42, 0.56, 20);
  for (let i = 0; i < 6; i += 1) {
    const sg = new THREE.Group();
    sg.visible = false;
    const prism = new THREE.Mesh(serPrismGeo, serUnsealedMat);
    prism.position.y = 0.92;
    const subGem = new THREE.Mesh(serSubGemGeo, serUnsealedMat);
    subGem.position.set(0.22, 0.72, 0);
    const groundRing = new THREE.Mesh(serGroundRingGeo, serRingMat);
    groundRing.rotation.x = -Math.PI / 2;
    groundRing.position.y = 0.05;
    sg.add(prism, subGem, groundRing);
    root.add(sg);
    serendipityPool.push({ group: sg, prism, subGem, groundRing });
  }

  // 7. V7.5 翡翠运河漂流祈愿莲花河灯（夜集盛景 + 玩家亲手放流叠加，最多 18 盏）
  const maxLanterns = 18;
  const lotusGeo = new THREE.CylinderGeometry(0.24, 0.13, 0.09, 6);
  const lotusMat = new THREE.MeshBasicMaterial({ color: 0xf43f5e, transparent: true, opacity: 0.92 });
  const flameGeo = new THREE.OctahedronGeometry(0.11, 0);
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.96 });
  const waterHaloGeo = new THREE.RingGeometry(0.22, 0.38, 16);
  waterHaloGeo.rotateX(-Math.PI / 2);
  const waterHaloMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.58,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const lanternLotusInst = new THREE.InstancedMesh(lotusGeo, lotusMat, maxLanterns);
  const lanternFlameInst = new THREE.InstancedMesh(flameGeo, flameMat, maxLanterns);
  const lanternHaloInst = new THREE.InstancedMesh(waterHaloGeo, waterHaloMat, maxLanterns);
  lanternLotusInst.visible = false;
  lanternFlameInst.visible = false;
  lanternHaloInst.visible = false;
  root.add(lanternLotusInst, lanternFlameInst, lanternHaloInst);

  let currentAura = "none";
  let canalIceEnabled = false;
  let activePetId = null;
  let latestSonar = null;
  let latestSerendipitySpots = [];
  let nightFestivalActive = false;
  let riverLanternCount = 0;
  let visibleLanternCount = 0;
  let heroYaw = Math.PI;
  let diagnosticClean = false;

  const AURA_COLORS = {
    frost_ice: [0x38bdf8, 0xe0f2fe],
    feather_wind: [0x34d399, 0xa7f3d0],
    radiant_magnet: [0xfacc15, 0xfef08a],
    blazing_blade: [0xf97316, 0xfde047],
  };

  function syncSerendipityMeshes() {
    for (let i = 0; i < serendipityPool.length; i += 1) {
      const sp = latestSerendipitySpots[i];
      const slot = serendipityPool[i];
      if (sp && !diagnosticClean) {
        slot.group.visible = true;
        slot.group.position.set(sp.x, 0, sp.z);
        slot.prism.material = sp.cleared ? serClearedMat : serUnsealedMat;
        slot.subGem.visible = !sp.cleared;
        slot.groundRing.visible = !sp.cleared;
      } else {
        slot.group.visible = false;
      }
    }
  }

  function syncRiverLanternVisibility() {
    const raw = (nightFestivalActive ? 8 : 0) + riverLanternCount * 2;
    visibleLanternCount = diagnosticClean ? 0 : Math.min(maxLanterns, raw);
    const show = visibleLanternCount > 0;
    lanternLotusInst.count = visibleLanternCount;
    lanternFlameInst.count = visibleLanternCount;
    lanternHaloInst.count = visibleLanternCount;
    lanternLotusInst.visible = show;
    lanternFlameInst.visible = show;
    lanternHaloInst.visible = show;
  }

  return {
    sync(town) {
      if (!town) return;
      canalIceEnabled = Boolean(town.canalIceWalk);
      currentAura = town.activeEdictAura || "none";
      activePetId = town.activeSpiritPet || null;
      latestSonar = town.spiritSonar || null;
      latestSerendipitySpots = Array.isArray(town.serendipitySpots) ? town.serendipitySpots : [];
      nightFestivalActive = Boolean(town.nightFestivalActive);
      riverLanternCount = Number(town.riverLanternCount) || 0;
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

      spiritFamiliar.syncPet(activePetId, diagnosticClean, latestSonar);
      syncSerendipityMeshes();
      syncRiverLanternVisibility();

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
        lanternLotusInst.visible = false;
        lanternFlameInst.visible = false;
        lanternHaloInst.visible = false;
        spiritFamiliar.syncPet(null, true, null);
        for (const s of beaconPool) s.group.visible = false;
        for (const sp of serendipityPool) sp.group.visible = false;
      } else {
        spiritFamiliar.syncPet(activePetId, false, latestSonar);
        syncSerendipityMeshes();
        syncRiverLanternVisibility();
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
      for (let i = 0; i < serendipityPool.length; i += 1) {
        const slot = serendipityPool[i];
        if (!slot.group.visible) continue;
        slot.prism.rotation.y = nowSec * 1.9 + i;
        slot.prism.position.y = 0.92 + Math.sin(nowSec * 2.8 + i) * 0.1;
        slot.subGem.rotation.y = -nowSec * 2.7;
        slot.groundRing.rotation.z = nowSec * 1.4;
      }
      if (lanternLotusInst.visible && visibleLanternCount > 0) {
        const spanX = 72.0;
        for (let i = 0; i < visibleLanternCount; i += 1) {
          const drift = ((i * 4.15 + nowSec * (0.68 + (i % 3) * 0.14)) % spanX) - spanX * 0.5;
          const laneZ = (i % 2 === 0 ? -1.55 : 1.55) + Math.sin(nowSec * 0.9 + i * 1.7) * 0.42;
          const bobY = (canalIceEnabled ? 0.04 : -0.05) + Math.sin(nowSec * 2.4 + i) * 0.025;
          dummy.position.set(drift, bobY, laneZ);
          dummy.rotation.set(0, nowSec * 0.45 + i, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          lanternLotusInst.setMatrixAt(i, dummy.matrix);
          dummy.position.set(drift, bobY + 0.11, laneZ);
          const flicker = 0.9 + Math.sin(nowSec * 7.5 + i * 2.3) * 0.14;
          dummy.scale.set(flicker, flicker * 1.18, flicker);
          dummy.updateMatrix();
          lanternFlameInst.setMatrixAt(i, dummy.matrix);
          dummy.position.set(drift, bobY - 0.02, laneZ);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.setScalar(0.95 + Math.sin(nowSec * 3.1 + i) * 0.1);
          dummy.updateMatrix();
          lanternHaloInst.setMatrixAt(i, dummy.matrix);
        }
        lanternLotusInst.instanceMatrix.needsUpdate = true;
        lanternFlameInst.instanceMatrix.needsUpdate = true;
        lanternHaloInst.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

export function buildDetailedCampfireHearth(
  { THREE, root, dummy, warmLimestoneMat, darkTimberMat, wroughtIronMat, mkMat, glowTex, proxyMat, clickableTargets, animatedFlames, animatedSteam },
  { x, z, cookingSpotId, stoneCount = 10 },
) {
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

  const logGeo = new THREE.CylinderGeometry(0.08, 0.095, 0.92, 6);
  for (let lg = 0; lg < 3; lg += 1) {
    const logMesh = new THREE.Mesh(logGeo, darkTimberMat);
    logMesh.position.set(0, 0.13, 0);
    logMesh.rotation.set(Math.PI / 2, lg * 1.05, 0.14);
    hg.add(logMesh);
  }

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
