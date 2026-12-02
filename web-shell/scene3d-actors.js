/**
 * 言灵大陆 · KayKit `Rig_Medium` 零克隆共享材质角色实例、距离分级 LOD 与零 GC 刀光丝带 (`web-shell/scene3d-actors.js`)
 *
 * 性能与画质升级：
 * 1. 移除每次克隆角色时的 `material.clone()`，统一通过 `StylizedMaterialPool` 共享手绘青空水彩赛璐珞材质；
 * 2. 主角与决斗首领可选挂载深褐手绘墨线轮廓壳 (`withInkOutline`)，省电模式下可一键隐藏；
 * 3. `updateWithLod(dt, distSq)`：远距 NPC 自动降频骨骼蒙皮计算，节省 CPU 与顶点变换带宽；
 * 4. `WeaponSlashRibbon` 改为固定 `Float32Array` 游标移动，彻底消除每帧 `.clone()` / `unshift()` / `pop()` GC 分配。
 */

export class RiggedActorInstance {
  constructor(THREE, SkeletonUtils, protoScene, clipsByName, scale = 0.82, matPool = null, withInkOutline = false) {
    this.THREE = THREE;
    this.clipsByName = clipsByName;
    this.matPool = matPool;
    this.group = new THREE.Group();
    this.modelRoot = SkeletonUtils.clone(protoScene);
    this.modelRoot.scale.setScalar(scale);
    this.outlineMeshes = [];

    const sourceMeshes = [];
    this.modelRoot.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
        if (matPool) {
          n.material = matPool.getStylizedMaterial(n.material);
        }
        if (withInkOutline && matPool?.sharedOutlineMat) {
          sourceMeshes.push(n);
        }
      }
      if (/^handslot[._]?r$/i.test(n.name)) this.rightHandBone = n;
      if (/^handslot[._]?l$/i.test(n.name)) this.leftHandBone = n;
    });

    for (const m of sourceMeshes) {
      let shell = null;
      if (m.isSkinnedMesh && m.skeleton) {
        shell = new THREE.SkinnedMesh(m.geometry, matPool.sharedOutlineMat);
        shell.bind(m.skeleton, m.bindMatrix);
      } else {
        shell = new THREE.Mesh(m.geometry, matPool.sharedOutlineMat);
      }
      shell.userData = { isOutlineShell: true };
      shell.castShadow = false;
      shell.receiveShadow = false;
      m.parent?.add(shell);
      this.outlineMeshes.push(shell);
    }

    this.group.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);
    this.actions = new Map();
    this.activeClipName = "";
    this.weaponMesh = null;
    this.weaponTipLocal = new THREE.Vector3(0, 1.15, 0);
    this.weaponBaseLocal = new THREE.Vector3(0, 0.12, 0);
    this.lodAccumDt = 0;
    this.lodTick = 0;
  }

  setOutlineVisible(visible) {
    for (const s of this.outlineMeshes) {
      s.visible = visible;
    }
  }

  attachHandItem(slot, itemProto, scale = 1.0) {
    const bone = slot === "left" ? this.leftHandBone : this.rightHandBone;
    if (!bone || !itemProto) return;
    if (slot === "right" && this.weaponMesh) {
      bone.remove(this.weaponMesh);
      this.weaponMesh = null;
    }
    const clone = itemProto.clone(true);
    clone.scale.setScalar(scale);
    clone.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        if (this.matPool) {
          m.material = this.matPool.getStylizedMaterial(m.material);
        }
      }
    });
    bone.add(clone);
    if (slot === "right") {
      this.weaponMesh = clone;
    }
  }

  play(clipName, fadeSec = 0.14) {
    const fallbackOrder = [clipName, "Idle_A", "Walking_A"];
    let clip = null;
    let resolvedName = "";
    for (const candidate of fallbackOrder) {
      if (this.clipsByName.has(candidate)) {
        clip = this.clipsByName.get(candidate);
        resolvedName = candidate;
        break;
      }
    }
    if (!clip || resolvedName === this.activeClipName) return;

    const prevAction = this.actions.get(this.activeClipName);
    let nextAction = this.actions.get(resolvedName);
    if (!nextAction) {
      nextAction = this.mixer.clipAction(clip);
      const oneShot = /^(Melee_|Jump_|Dodge_|Hit_|Death_A$|Ranged_Magic|Interact|Skeletons_Taunt)/.test(
        resolvedName,
      );
      if (oneShot) {
        nextAction.setLoop(this.THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
      }
      this.actions.set(resolvedName, nextAction);
    }
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.play();
    if (prevAction && prevAction !== nextAction) {
      prevAction.crossFadeTo(nextAction, fadeSec, false);
    }
    this.activeClipName = resolvedName;
  }

  sampleWeaponPoints(outBase, outTip) {
    if (!this.weaponMesh) return false;
    outBase.copy(this.weaponBaseLocal);
    outTip.copy(this.weaponTipLocal);
    this.weaponMesh.localToWorld(outBase);
    this.weaponMesh.localToWorld(outTip);
    return true;
  }

  update(dt) {
    this.mixer.update(dt);
  }

  updateWithLod(dt, distSq, ecoMode = false) {
    // 超过 24m 暂停骨骼更新；12m~24m（或省电模式）每 4 帧合批更新一次
    if (distSq > 576) return;
    if (ecoMode || distSq > 144) {
      this.lodAccumDt += dt;
      this.lodTick = (this.lodTick + 1) & 3;
      if (this.lodTick !== 0) return;
      this.mixer.update(this.lodAccumDt);
      this.lodAccumDt = 0;
      return;
    }
    this.mixer.update(dt);
  }
}

export class WeaponSlashRibbon {
  constructor(THREE, maxSegments = 14) {
    this.THREE = THREE;
    this.maxPoints = maxSegments;
    this.validCount = 0;
    // 预分配扁平顶点缓冲：零对象分配环形平推
    this.positions = new Float32Array(maxSegments * 2 * 3);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.posAttr);
    const indices = [];
    for (let i = 0; i < maxSegments - 1; i += 1) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.activeTimer = 0;
  }

  pulse(colorHex, duration = 0.36) {
    this.material.color.setHex(colorHex);
    this.activeTimer = duration;
  }

  update(dt, actor, tmpBase, tmpTip) {
    if (this.activeTimer > 0) {
      this.activeTimer = Math.max(0, this.activeTimer - dt);
      if (actor && actor.sampleWeaponPoints(tmpBase, tmpTip)) {
        // 原地向后平推 6 个 float（TypedArray.copyWithin 零内存分配！）
        this.positions.copyWithin(6, 0, (this.maxPoints - 1) * 6);
        this.positions[0] = tmpBase.x;
        this.positions[1] = tmpBase.y;
        this.positions[2] = tmpBase.z;
        this.positions[3] = tmpTip.x;
        this.positions[4] = tmpTip.y;
        this.positions[5] = tmpTip.z;
        if (this.validCount < this.maxPoints) {
          this.validCount += 1;
          for (let i = this.validCount; i < this.maxPoints; i += 1) {
            const o = i * 6;
            this.positions[o] = tmpBase.x;
            this.positions[o + 1] = tmpBase.y;
            this.positions[o + 2] = tmpBase.z;
            this.positions[o + 3] = tmpTip.x;
            this.positions[o + 4] = tmpTip.y;
            this.positions[o + 5] = tmpTip.z;
          }
        }
        this.posAttr.needsUpdate = true;
      }
    } else if (this.validCount > 0) {
      this.validCount -= 1;
    }

    if (this.validCount < 2) {
      this.material.opacity = 0;
      return;
    }
    this.material.opacity = Math.min(0.84, this.activeTimer * 2.8 + 0.14);
  }
}

export const TOWN_ANIM_PACKS = ["anims/anim_general.glb", "anims/anim_move.glb"];
export const TOWN_CHAR_FILES = {
  knight: "chars/knight.glb",
  mage: "chars/mage.glb",
  ranger: "chars/ranger.glb",
  rogue_hooded: "chars/rogue_hooded.glb",
};
export const TOWN_WEAPON_FILES = {
  sword: "weapons/sword_1handed.glb",
  shield: "weapons/shield_badge_color.glb",
};
export const TOWN_WORLD_FILES = {
  well_plaza: "world/well_plaza.glb",
  market_yue: "world/market_yue.glb",
  tavern_red: "world/tavern_red.glb",
  home_wayfarer: "world/home_wayfarer.glb",
  guild_castle: "world/guild_castle.glb",
  clinic_green: "world/clinic_green.glb",
  shrine_washu: "world/shrine_washu.glb",
  temple_shenzhou: "world/temple_shenzhou.glb",
  outpost_tower: "world/outpost_tower.glb",
  watermill: "world/watermill.glb",
  south_gate: "world/south_gate.glb",
  chest_gold: "world/chest_gold.glb",
  tree_oak: "world/tree_oak.glb",
  rock_moss: "world/rock_moss.glb",
};

export const COMBAT_ANIM_PACKS = [
  "anims/anim_dodge.glb",
  "anims/anim_melee.glb",
  "anims/anim_magic.glb",
  "anims/anim_special.glb",
];
export const COMBAT_CHAR_FILES = {
  barbarian: "chars/barbarian.glb",
  skeleton_warrior: "chars/skeleton_warrior.glb",
};
export const COMBAT_WEAPON_FILES = {
  axe: "weapons/axe_2handed.glb",
  skeleton_blade: "weapons/skeleton_blade.glb",
};
export const COMBAT_WORLD_FILES = {
  pillar_decorated: "world/pillar_decorated.glb",
  torch_lit: "world/torch_lit.glb",
};

export const TOWN_BUILDING_PLACEMENTS = [
  { districtId: "south_gate", key: "south_gate", x: 0, z: 21.6, scale: 1.25, yaw: 0 },
  { districtId: "well_plaza", key: "well_plaza", x: 0, z: 8.0, scale: 2.9, yaw: 0 },
  { districtId: "east_market", key: "market_yue", x: 13.8, z: 9.8, scale: 3.1, yaw: -0.45 },
  { districtId: "tavern", key: "tavern_red", x: -13.2, z: 9.6, scale: 3.3, yaw: 0.48 },
  { districtId: "blacksmith", key: "home_wayfarer", x: -17.2, z: 17.4, scale: 3.4, yaw: 0.65 },
  { districtId: "guild", key: "guild_castle", x: 0, z: -12.0, scale: 2.35, yaw: 0 },
  { districtId: "apothecary", key: "clinic_green", x: -13.6, z: -10.2, scale: 3.25, yaw: 0.4 },
  { districtId: "cathedral", key: "shrine_washu", x: 13.8, z: -10.2, scale: 3.25, yaw: -0.4 },
  { districtId: "camp", key: "temple_shenzhou", x: 15.2, z: -19.2, scale: 3.4, yaw: -0.55 },
  { districtId: "outpost", key: "outpost_tower", x: 0, z: -21.8, scale: 2.9, yaw: 0 },
];

export const FACTION_HEX = {
  en: 0x60a5fa,
  yue: 0xfbbf24,
  ja: 0x34d399,
  zh: 0x38bdf8,
};

export function addInstancedProto(THREE, parentGroup, proto, transforms, matPool) {
  if (!proto || transforms.length === 0) return;
  const subMeshes = [];
  proto.updateMatrixWorld(true);
  proto.traverse((n) => {
    if (n.isMesh && n.geometry) {
      subMeshes.push({
        geometry: n.geometry,
        material: matPool.getStylizedMaterial(n.material),
        localMatrix: n.matrixWorld.clone(),
      });
    }
  });
  const dummy = new THREE.Object3D();
  const combined = new THREE.Matrix4();
  for (const sub of subMeshes) {
    const im = new THREE.InstancedMesh(sub.geometry, sub.material, transforms.length);
    im.castShadow = true;
    im.receiveShadow = true;
    for (let i = 0; i < transforms.length; i += 1) {
      const [x, y, z, s, yaw] = transforms[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.setScalar(s);
      dummy.updateMatrix();
      combined.multiplyMatrices(dummy.matrix, sub.localMatrix);
      im.setMatrixAt(i, combined);
    }
    im.instanceMatrix.needsUpdate = true;
    parentGroup.add(im);
  }
}
