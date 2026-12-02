/**
 * 言灵大陆 · KayKit `Rig_Medium` 骨骼角色克隆/动画融合器与 3D 刀光丝带 (`web-shell/scene3d-actors.js`)
 *
 * 封装：
 * 1. `RiggedActorInstance`：基于 `SkeletonUtils.clone` 克隆 `.glb` 蒙皮骨骼网格，自动识别 `handslot.r` / `handslot.l`
 *    挂接刀剑斧盾，驱动 `AnimationMixer` 在 `Idle_A` / `Walking_A` / `Running_A` / `Melee_*` / `Hit_*` / `Death_A`
 *    间平滑交叉淡入淡出 (`crossFadeTo`)；
 * 2. `WeaponSlashRibbon`：在攻击帧实时采样右手武器柄部与刃尖世界坐标，构建 14 段双三角形加法混色 3D 刀光拖尾网格。
 */

export class RiggedActorInstance {
  constructor(THREE, SkeletonUtils, protoScene, clipsByName, scale = 0.82) {
    this.THREE = THREE;
    this.clipsByName = clipsByName;
    this.group = new THREE.Group();
    this.modelRoot = SkeletonUtils.clone(protoScene);
    this.modelRoot.scale.setScalar(scale);
    this.modelRoot.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = true;
        if (n.material) {
          n.material = n.material.clone();
          n.material.roughness = Math.min(0.88, Math.max(0.32, n.material.roughness ?? 0.68));
          n.material.envMapIntensity = 0.95;
        }
      }
      if (/^handslot[._]?r$/i.test(n.name)) this.rightHandBone = n;
      if (/^handslot[._]?l$/i.test(n.name)) this.leftHandBone = n;
    });
    this.group.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);
    this.actions = new Map();
    this.activeClipName = "";
    this.weaponMesh = null;
    this.weaponTipLocal = new THREE.Vector3(0, 1.15, 0);
    this.weaponBaseLocal = new THREE.Vector3(0, 0.12, 0);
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
      if (m.isMesh) m.castShadow = true;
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
}

export class WeaponSlashRibbon {
  constructor(THREE, maxSegments = 14) {
    this.THREE = THREE;
    this.maxPoints = maxSegments;
    this.samples = [];
    this.positions = new Float32Array(maxSegments * 2 * 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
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
        this.samples.unshift({ base: tmpBase.clone(), tip: tmpTip.clone() });
        if (this.samples.length > this.maxPoints) this.samples.pop();
      }
    } else if (this.samples.length > 0) {
      this.samples.pop();
    }

    if (this.samples.length < 2) {
      this.material.opacity = 0;
      return;
    }
    this.material.opacity = Math.min(0.82, this.activeTimer * 2.8 + 0.16);
    const last = this.samples[this.samples.length - 1];
    for (let i = 0; i < this.maxPoints; i += 1) {
      const s = this.samples[i] || last;
      const o = i * 6;
      this.positions[o] = s.base.x;
      this.positions[o + 1] = s.base.y;
      this.positions[o + 2] = s.base.z;
      this.positions[o + 3] = s.tip.x;
      this.positions[o + 4] = s.tip.y;
      this.positions[o + 5] = s.tip.z;
    }
    this.geometry.attributes.position.needsUpdate = true;
  }
}
