/**
 * 言灵大陆 · 多骨骼归一化角色动画、社交互动剪辑回退、静态 `.glb` 同材质预合并与零 GC 剑气火花 (`web-shell/scene3d-actors.js`)
 */

const BASELINE_HIPS_REST_Y = 0.406;
const normalizedClipCache = new Map();
let actorInstanceOrdinal = 0;

export const CLIP_FALLBACK_ALIASES = {
  Cheer: ["Cheer", "Ranged_Magic_Raise", "Interact"],
  Spellcasting: ["Spellcasting", "Ranged_Magic_Spellcasting"],
  Spellcast_Raise: ["Spellcast_Raise", "Ranged_Magic_Raise"],
  Block: ["Melee_Blocking", "Melee_Block"],
  Melee_Block: ["Melee_Blocking", "Melee_Block"],
  Idle: ["Idle", "Idle_A"],
  Taunt: ["Taunt", "Skeletons_Taunt", "Interact"],
  "1H_Melee_Attack_Slice_Horizontal": ["Melee_1H_Attack_Slice_Horizontal", "Melee_1H_Attack_Slice_Diagonal"],
};

export function lerpAngle(current, target, alpha) {
  const tau = Math.PI * 2;
  const delta = (((target - current) % tau) + tau + Math.PI) % tau - Math.PI;
  return current + delta * Math.max(0, Math.min(1, alpha));
}

export function isDeathClip(clipName) {
  return /^(?:Death_|Skeletons_Death)/.test(String(clipName || ""));
}

export function isOneShotClip(clipName) {
  const name = String(clipName || "");
  if (isDeathClip(name)) return true;
  return /^(?:PickUp$|Throw$|Taunt$|Skeletons_Taunt|Jump_(?!Idle)|Dodge_|Hit_|Melee_(?:.*_)?Attack(?:_|$)|Melee_Block_Hit$|Ranged_Magic_(?:Raise|Shoot|Summon)$|Spellcast_Raise$)/.test(name);
}

export function resolveModelHipsRestY(modelRoot) {
  if (typeof modelRoot?.userData?.hipsRestY === "number" && modelRoot.userData.hipsRestY > 0.05) {
    return modelRoot.userData.hipsRestY;
  }
  let foundY = BASELINE_HIPS_REST_Y;
  if (modelRoot?.traverse) {
    modelRoot.traverse((n) => {
      if (/^hips$/i.test(n.name || "") && typeof n.position?.y === "number" && n.position.y > 0.05) foundY = n.position.y;
    });
  }
  if (modelRoot && modelRoot.userData) modelRoot.userData.hipsRestY = foundY;
  return foundY;
}

export function normalizeClipForActor(clip, modelRoot) {
  if (!clip || !Array.isArray(clip.tracks)) return clip;
  const hipsRestY = resolveModelHipsRestY(modelRoot);
  const cacheKey = `${clip.name}::${hipsRestY.toFixed(4)}`;
  const cached = normalizedClipCache.get(cacheKey);
  if (cached) return cached;

  const hipsScale = hipsRestY / BASELINE_HIPS_REST_Y;
  const scaleNeeded = Math.abs(hipsScale - 1.0) > 0.0015;
  const nextTracks = [];
  for (const track of clip.tracks) {
    const tName = String(track?.name || "");
    if (tName.endsWith(".quaternion")) { nextTracks.push(track); continue; }
    if (tName.endsWith(".scale")) continue;
    if (tName.endsWith(".position") && /^(?:[^./]+[./])*hips\.position$/i.test(tName)) {
      const cloned = typeof track.clone === "function" ? track.clone() : { ...track, values: Float32Array.from(track.values || []) };
      if (scaleNeeded && cloned.values) {
        for (let i = 0; i < cloned.values.length; i += 1) cloned.values[i] *= hipsScale;
      }
      nextTracks.push(cloned);
    }
  }
  const ClipCtor = clip.constructor;
  const normalized =
    typeof ClipCtor === "function" && ClipCtor !== Object
      ? new ClipCtor(clip.name, clip.duration, nextTracks, clip.blendMode)
      : { ...clip, tracks: nextTracks };
  normalizedClipCache.set(cacheKey, normalized);
  return normalized;
}

function hashActorSeed(seedText) {
  const s = String(seedText || `actor_${++actorInstanceOrdinal}`);
  let h1 = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h1 ^= s.charCodeAt(i);
    h1 = Math.imul(h1, 0x01000193);
  }
  const phaseUnit = ((h1 >>> 0) % 10000) / 10000;
  const h2 = Math.imul(h1 ^ 0x9e3779b9, 0x85ebca6b) >>> 0;
  return { phaseUnit, timeScale: Number((0.93 + ((h2 % 10000) / 10000) * 0.14).toFixed(4)) };
}

export class RiggedActorInstance {
  constructor(THREE, SkeletonUtils, protoScene, clipsByName, scale = 0.82, matPool = null, withInkOutline = false, actorSeed = "") {
    this.THREE = THREE;
    this.clipsByName = clipsByName;
    this.matPool = matPool;
    this.baseScale = scale;
    this.group = new THREE.Group();
    this.modelRoot = SkeletonUtils.clone(protoScene);
    this.modelRoot.scale.setScalar(scale);
    this.modelRoot.userData = { ...this.modelRoot.userData };
    this.hipsRestY = BASELINE_HIPS_REST_Y;
    this.outlineMeshes = [];
    this.outlineVisible = false;
    this.sharedOutlineMat = matPool?.sharedOutlineMat || null;
    this.flashOutlineMat = withInkOutline
      ? new THREE.MeshBasicMaterial({
          color: 0xffffff, side: THREE.DoubleSide, transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending,
        })
      : null;
    this.flashTimer = 0;
    this.flashDuration = 0.18;
    this.recoilOffset = 0;

    const sourceMeshes = [];
    this.modelRoot.traverse((n) => {
      if (n.isMesh) {
        n.castShadow = true;
        n.receiveShadow = false;
        n.userData.origMat = n.material;
        if (matPool) n.material = matPool.getStylizedMaterial(n.material, { isCharacter: true });
        if (withInkOutline && this.flashOutlineMat) sourceMeshes.push(n);
      }
      if (/^hips$/i.test(n.name) && n.position?.y > 0.05) {
        this.hipsRestY = n.position.y;
        this.modelRoot.userData.hipsRestY = n.position.y;
      }
      if (/^handslot[._]?r$/i.test(n.name)) this.rightHandBone = n;
      if (/^handslot[._]?l$/i.test(n.name)) this.leftHandBone = n;
    });

    for (const m of sourceMeshes) {
      let shell = null;
      if (m.isSkinnedMesh && m.skeleton) {
        shell = new THREE.SkinnedMesh(m.geometry, this.flashOutlineMat);
        shell.bind(m.skeleton, m.bindMatrix);
      } else {
        shell = new THREE.Mesh(m.geometry, this.flashOutlineMat);
      }
      shell.userData = { isOutlineShell: true };
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.visible = false;
      m.parent?.add(shell);
      this.outlineMeshes.push(shell);
    }

    const { phaseUnit, timeScale } = hashActorSeed(actorSeed);
    this.loopPhaseUnit = phaseUnit;
    this.loopTimeScale = timeScale;
    this.targetYaw = 0;
    this.yawSeeded = false;

    this.group.add(this.modelRoot);
    this.mixer = new THREE.AnimationMixer(this.modelRoot);
    this.actions = new Map();
    this.activeClipName = "";
    this.lastFinishedOneShot = "";
    this.oneShotRestTimer = 0;
    this.mixer.addEventListener("finished", (ev) => {
      const finishedName = this.activeClipName;
      if (!finishedName || isDeathClip(finishedName)) return;
      const curAction = this.actions.get(finishedName);
      if (ev?.action && curAction && ev.action !== curAction) return;
      this.lastFinishedOneShot = finishedName;
      this.oneShotRestTimer = 1.05;
      this.play("Idle_A", 0.18, true);
    });

    this.weaponMesh = null;
    this.leftItemMesh = null;
    this.modelKey = "";
    this.appliedTintHex = null;
    this.appliedWeaponSig = "";
    this.weaponTipLocal = new THREE.Vector3(0, 1.38, 0);
    this.weaponBaseLocal = new THREE.Vector3(0, 0.08, 0);
    this.lodAccumDt = 0;
    this.lodTick = 0;
  }

  setOutlineVisible(visible) {
    this.outlineVisible = false;
    if (this.flashTimer <= 0 && !visible) {
      for (const s of this.outlineMeshes) s.visible = false;
    }
  }

  triggerHitFlash(colorHex = 0xffffff, duration = 0.2, recoilDir = 0) {
    this.flashDuration = Math.max(0.06, duration);
    this.flashTimer = this.flashDuration;
    this.recoilOffset = recoilDir * 0.16;
    if (this.flashOutlineMat) {
      this.flashOutlineMat.color.setHex(colorHex);
      this.flashOutlineMat.opacity = 0.88;
      for (const s of this.outlineMeshes) { s.visible = true; s.material = this.flashOutlineMat; }
    }
  }

  attachHandItem(slot, itemProto, scale = 1.0) {
    const bone = slot === "left" ? this.leftHandBone : this.rightHandBone;
    if (!bone) return;
    if (slot === "right" && this.weaponMesh) { bone.remove(this.weaponMesh); this.weaponMesh = null; }
    if (slot === "left" && this.leftItemMesh) { bone.remove(this.leftItemMesh); this.leftItemMesh = null; }
    if (!itemProto) return;
    const clone = itemProto.clone(true);
    clone.scale.setScalar(scale);
    clone.traverse((m) => {
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = false;
        if (this.matPool) m.material = this.matPool.getStylizedMaterial(m.material, { isCharacter: true });
      }
    });
    bone.add(clone);
    if (slot === "right") this.weaponMesh = clone;
    else this.leftItemMesh = clone;
  }

  applyVisualRecipe(recipe, weaponProtos) {
    if (!recipe) return;
    if (typeof recipe.scale === "number" && recipe.scale !== this.baseScale) {
      this.baseScale = recipe.scale;
      this.modelRoot.scale.setScalar(recipe.scale);
    }
    const hideSet = new Set(recipe.hideParts || []);
    const nextTint = typeof recipe.tintHex === "number" ? recipe.tintHex : null;
    const tintChanged = nextTint !== this.appliedTintHex;
    this.appliedTintHex = nextTint;
    this.modelRoot.traverse((n) => {
      if (hideSet.has(n.name)) n.visible = false;
      if (tintChanged && n.isMesh && !n.userData?.isOutlineShell && this.matPool) {
        n.material = this.matPool.getStylizedMaterial(n.userData?.origMat || n.material, { isCharacter: true, tintHex: nextTint });
      }
    });
    const rKey = recipe.rightItem || "";
    const lKey = recipe.leftItem || "";
    const sig = `${rKey}:${Number(weaponProtos?.has?.(rKey))}|${lKey}:${Number(weaponProtos?.has?.(lKey))}`;
    if (sig !== this.appliedWeaponSig) {
      this.appliedWeaponSig = sig;
      if (rKey && weaponProtos?.has?.(rKey)) this.attachHandItem("right", weaponProtos.get(rKey), recipe.itemScale || 0.88);
      if (lKey && weaponProtos?.has?.(lKey)) this.attachHandItem("left", weaponProtos.get(lKey), recipe.itemScale || 0.88);
    }
  }

  resolveClip(clipName) {
    const aliasCandidates = CLIP_FALLBACK_ALIASES[clipName] || [clipName];
    for (const candidate of [...aliasCandidates, "Idle_A", "Walking_A"]) {
      if (candidate && this.clipsByName.has(candidate)) {
        return { rawClip: this.clipsByName.get(candidate), resolvedName: candidate };
      }
    }
    return { rawClip: null, resolvedName: "" };
  }

  play(clipName, fadeSec = 0.14, fromAutoReturn = false) {
    const { rawClip, resolvedName } = this.resolveClip(clipName);
    if (!rawClip) return;
    if (!fromAutoReturn) {
      if (resolvedName !== this.lastFinishedOneShot) {
        this.lastFinishedOneShot = "";
        this.oneShotRestTimer = 0;
      } else if (this.oneShotRestTimer > 0 && this.activeClipName === "Idle_A") {
        return;
      }
    }
    if (resolvedName === this.activeClipName) return;

    const normClip = normalizeClipForActor(rawClip, this.modelRoot);
    const oneShot = isOneShotClip(resolvedName);
    const prevAction = this.actions.get(this.activeClipName);
    let nextAction = this.actions.get(resolvedName);
    if (!nextAction) {
      nextAction = this.mixer.clipAction(normClip);
      if (oneShot) {
        nextAction.setLoop(this.THREE.LoopOnce, 1);
        nextAction.clampWhenFinished = true;
      } else {
        nextAction.setLoop(this.THREE.LoopRepeat, Infinity);
        nextAction.clampWhenFinished = false;
      }
      this.actions.set(resolvedName, nextAction);
    }
    nextAction.reset();
    nextAction.enabled = true;
    if (oneShot) {
      nextAction.timeScale = 1.0;
    } else {
      nextAction.timeScale = this.loopTimeScale;
      if (normClip.duration > 0.05) nextAction.time = (this.loopPhaseUnit * normClip.duration) % normClip.duration;
    }
    nextAction.play();
    if (prevAction && prevAction !== nextAction) prevAction.crossFadeTo(nextAction, fadeSec, false);
    else this.mixer.update(0.001);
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
    if (this.oneShotRestTimer > 0) this.oneShotRestTimer = Math.max(0, this.oneShotRestTimer - dt);
    this.mixer.update(dt);
    if (this.flashTimer > 0) {
      this.flashTimer = Math.max(0, this.flashTimer - dt);
      const ratio = this.flashTimer / this.flashDuration;
      this.modelRoot.position.z = -Math.abs(this.recoilOffset) * ratio * 0.35;
      this.modelRoot.position.x = this.recoilOffset * ratio;
      this.modelRoot.scale.setScalar(this.baseScale * (1 + ratio * 0.045));
      if (this.flashOutlineMat) this.flashOutlineMat.opacity = ratio * 0.88;
      if (this.flashTimer <= 0) {
        this.modelRoot.position.set(0, 0, 0);
        this.modelRoot.scale.setScalar(this.baseScale);
        if (this.sharedOutlineMat) {
          for (const s of this.outlineMeshes) { s.material = this.sharedOutlineMat; s.visible = this.outlineVisible; }
        }
      }
    }
  }

  updateWithLod(dt, distSq, ecoMode = false) {
    if (this.oneShotRestTimer > 0) this.oneShotRestTimer = Math.max(0, this.oneShotRestTimer - dt);
    if (distSq > 1764) return;
    if (ecoMode || distSq > 324) {
      this.lodAccumDt += dt;
      this.lodTick = (this.lodTick + 1) & 1;
      if (this.lodTick !== 0) return;
      this.mixer.update(this.lodAccumDt);
      this.lodAccumDt = 0;
      return;
    }
    if (this.lodAccumDt > 0) {
      this.mixer.update(dt + this.lodAccumDt);
      this.lodAccumDt = 0;
      return;
    }
    this.mixer.update(dt);
  }
}

export class WeaponSlashRibbon {
  constructor(THREE, maxSegments = 18) {
    this.THREE = THREE;
    this.maxPoints = maxSegments;
    this.validCount = 0;
    this.positions = new Float32Array(maxSegments * 2 * 3);
    this.colors = new Float32Array(maxSegments * 2 * 3);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.colAttr = new THREE.BufferAttribute(this.colors, 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.posAttr);
    this.geometry.setAttribute("color", this.colAttr);
    const indices = [];
    for (let i = 0; i < maxSegments - 1; i += 1) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      color: 0xffffff, vertexColors: true, transparent: true, opacity: 0,
      side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.tintColor = new THREE.Color(0xfde047);
    this.activeTimer = 0;
    this._syncGradientColors(0xfde047);
  }

  _syncGradientColors(colorHex) {
    this.tintColor.setHex(colorHex);
    const tr = this.tintColor.r * 1.25, tg = this.tintColor.g * 1.25, tb = this.tintColor.b * 1.25;
    for (let i = 0; i < this.maxPoints; i += 1) {
      const fade = Math.pow(1 - i / Math.max(1, this.maxPoints - 1), 1.35);
      const o = i * 6;
      this.colors[o] = tr * fade * 0.78;
      this.colors[o + 1] = tg * fade * 0.78;
      this.colors[o + 2] = tb * fade * 0.78;
      this.colors[o + 3] = Math.min(1.5, (tr * 0.65 + 0.55) * fade);
      this.colors[o + 4] = Math.min(1.5, (tg * 0.65 + 0.55) * fade);
      this.colors[o + 5] = Math.min(1.5, (tb * 0.65 + 0.55) * fade);
    }
    this.colAttr.needsUpdate = true;
  }

  pulse(colorHex, duration = 0.42) {
    this._syncGradientColors(colorHex);
    this.activeTimer = duration;
  }

  update(dt, actor, tmpBase, tmpTip) {
    if (this.activeTimer > 0) {
      this.activeTimer = Math.max(0, this.activeTimer - dt);
      if (actor && actor.sampleWeaponPoints(tmpBase, tmpTip)) {
        this.positions.copyWithin(6, 0, (this.maxPoints - 1) * 6);
        this.positions[0] = tmpBase.x; this.positions[1] = tmpBase.y; this.positions[2] = tmpBase.z;
        this.positions[3] = tmpTip.x; this.positions[4] = tmpTip.y; this.positions[5] = tmpTip.z;
        if (this.validCount < this.maxPoints) {
          this.validCount += 1;
          for (let i = this.validCount; i < this.maxPoints; i += 1) {
            const o = i * 6;
            this.positions[o] = tmpBase.x; this.positions[o + 1] = tmpBase.y; this.positions[o + 2] = tmpBase.z;
            this.positions[o + 3] = tmpTip.x; this.positions[o + 4] = tmpTip.y; this.positions[o + 5] = tmpTip.z;
          }
        }
        this.posAttr.needsUpdate = true;
      }
    } else if (this.validCount > 0) {
      this.validCount -= 1;
    }
    this.material.opacity = this.validCount < 2 ? 0 : Math.min(0.96, this.activeTimer * 2.9 + 0.18);
  }
}

export class ArenaSparkBurst {
  constructor(THREE, glowTex = null, maxSparks = 36) {
    this.maxSparks = maxSparks;
    this.positions = new Float32Array(maxSparks * 3);
    this.velocities = new Float32Array(maxSparks * 3);
    this.posAttr = new THREE.BufferAttribute(this.positions, 3);
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", this.posAttr);
    this.material = new THREE.PointsMaterial({
      color: 0xfef08a, map: glowTex || null, size: 0.34, transparent: true,
      opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.life = 0;
    this.maxLife = 0.42;
  }

  burst(x, y, z, colorHex = 0xfef08a, speed = 5.4, duration = 0.44) {
    this.material.color.setHex(colorHex);
    this.maxLife = duration;
    this.life = duration;
    for (let i = 0; i < this.maxSparks; i += 1) {
      const o = i * 3;
      const theta = (i / this.maxSparks) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const elev = 0.25 + Math.random() * 0.95;
      const spd = speed * (0.45 + Math.random() * 0.75);
      this.positions[o] = x + (Math.random() - 0.5) * 0.18;
      this.positions[o + 1] = y + (Math.random() - 0.5) * 0.18;
      this.positions[o + 2] = z + (Math.random() - 0.5) * 0.18;
      this.velocities[o] = Math.cos(theta) * spd;
      this.velocities[o + 1] = elev * spd * 0.75;
      this.velocities[o + 2] = Math.sin(theta) * spd;
    }
    this.posAttr.needsUpdate = true;
    this.material.opacity = 0.96;
  }

  update(dt) {
    if (this.life <= 0) { this.material.opacity = 0; return; }
    this.life = Math.max(0, this.life - dt);
    for (let i = 0; i < this.maxSparks; i += 1) {
      const o = i * 3;
      this.velocities[o] *= 0.92;
      this.velocities[o + 1] -= 9.8 * dt;
      this.velocities[o + 2] *= 0.92;
      this.positions[o] += this.velocities[o] * dt;
      this.positions[o + 1] = Math.max(0.04, this.positions[o + 1] + this.velocities[o + 1] * dt);
      this.positions[o + 2] += this.velocities[o + 2] * dt;
    }
    this.posAttr.needsUpdate = true;
    this.material.opacity = (this.life / this.maxLife) * 0.95;
  }
}

const SLASH_HEX_BY_CUE = { slash_holy: 0xfde047, slash_flame: 0xf97316, slash_wind: 0x34d399, slash_frost: 0x38bdf8 };
const BLADE_TRAIL_HEX_BY_ID = { blade_frost_wyrm: 0x38bdf8, blade_silk_aurora: 0xf97316, blade_astral_crown: 0xc084fc };

export function triggerCombatCueVfx({ cueKind, combat, slashRibbon, sparkBurst, playerActor, enemyActor, audioEngine }) {
  const customTrailHex = combat?.activeBladeTrail ? BLADE_TRAIL_HEX_BY_ID[combat.activeBladeTrail] : null;
  const slashHex = SLASH_HEX_BY_CUE[cueKind];
  const clashX = ((combat?.playerX ?? -1.5) + (combat?.enemyX ?? 1.5)) * 0.5;
  const enemyHitX = (combat?.enemyX ?? 1.65) - 0.25;
  const playerHitX = (combat?.playerX ?? -1.65) + 0.2;

  if (slashHex) {
    const finalHex = customTrailHex || slashHex;
    slashRibbon.pulse(finalHex, customTrailHex ? 0.48 : 0.42);
    enemyActor?.triggerHitFlash(finalHex, 0.19, 1);
    sparkBurst?.burst(enemyHitX, 1.15, 0, finalHex, customTrailHex ? 5.4 : 4.8, 0.4);
    audioEngine?.playSlash?.(cueKind);
    return { parryDome: 0, shockwave: 0 };
  }
  if (cueKind === "parry_gold" || cueKind === "parry_perfect") {
    const perfect = cueKind === "parry_perfect";
    const goldHex = perfect ? 0xfef08a : 0xfbbf24;
    slashRibbon.pulse(customTrailHex || goldHex, 0.36);
    playerActor?.triggerHitFlash(goldHex, 0.22, 0);
    enemyActor?.triggerHitFlash(0xffffff, 0.16, 1.2);
    sparkBurst?.burst(clashX, 1.22, 0, goldHex, perfect ? 7.2 : 5.2, perfect ? 0.54 : 0.4);
    audioEngine?.playParryClang?.(perfect);
    return { parryDome: perfect ? 0.54 : 0.36, shockwave: perfect ? 0.35 : 0 };
  }
  if (cueKind === "posture_break") {
    enemyActor?.triggerHitFlash(0xf59e0b, 0.3, 1.5);
    sparkBurst?.burst(enemyHitX, 1.18, 0, 0xfbbf24, 6.6, 0.52);
    audioEngine?.playPostureBreakShatter?.();
    return { parryDome: 0, shockwave: 0.48 };
  }
  if (cueKind === "player_hit") {
    playerActor?.triggerHitFlash(0xef4444, 0.24, -1.2);
    sparkBurst?.burst(playerHitX, 1.08, 0, 0xf87171, 4.2, 0.34);
    audioEngine?.playPlayerHitThud?.();
    return { parryDome: 0, shockwave: 0 };
  }
  if (cueKind === "execution_burst" || cueKind === "ultimate_cast") {
    const burstHex = customTrailHex || 0x38bdf8;
    slashRibbon.pulse(burstHex, 0.58);
    enemyActor?.triggerHitFlash(burstHex, 0.34, 1.8);
    sparkBurst?.burst(enemyHitX, 1.25, 0, burstHex, 8.2, 0.65);
    audioEngine?.playExecutionBoom?.();
    return { parryDome: 0, shockwave: 0.68 };
  }
  return { parryDome: 0, shockwave: 0 };
}

export const TOWN_ANIM_PACKS = ["anims/anim_general.glb", "anims/anim_move.glb", "anims/anim_social.glb"];
export const TOWN_EXTRA_ANIM_PACKS = ["anims/anim_melee.glb", "anims/anim_magic.glb"];
export const TOWN_CHAR_FILES = {
  protagonist_a: "chars/protagonist_a.glb", protagonist_b: "chars/protagonist_b.glb",
  knight: "chars/knight.glb", mage: "chars/mage.glb", ranger: "chars/ranger.glb",
  rogue: "chars/rogue.glb", rogue_hooded: "chars/rogue_hooded.glb",
  helper_a: "chars/helper_a.glb", helper_b: "chars/helper_b.glb",
  hiker: "chars/hiker.glb", witch: "chars/witch.glb",
};
export const TOWN_WEAPON_FILES = {
  sword: "weapons/sword_1handed.glb", shield: "weapons/shield_badge_color.glb",
  staff: "weapons/staff.glb", spellbook: "weapons/spellbook_open.glb",
  bow: "weapons/bow_withString.glb", dagger: "weapons/dagger.glb",
  greatsword: "weapons/sword_2handed_color.glb",
};
export const TOWN_WORLD_FILES = {
  well_plaza: "world/well_plaza.glb", market_yue: "world/market_yue.glb",
  tavern_red: "world/tavern_red.glb", home_wayfarer: "world/home_wayfarer.glb",
  guild_castle: "world/guild_castle.glb", clinic_green: "world/clinic_green.glb",
  shrine_washu: "world/shrine_washu.glb", temple_shenzhou: "world/temple_shenzhou.glb",
  outpost_tower: "world/outpost_tower.glb", watermill: "world/watermill.glb",
  south_gate: "world/south_gate.glb", chest_gold: "world/chest_gold.glb",
  tree_oak: "world/tree_oak.glb", rock_moss: "world/rock_moss.glb",
};

export const COMBAT_ANIM_PACKS = ["anims/anim_dodge.glb", "anims/anim_melee.glb", "anims/anim_magic.glb", "anims/anim_special.glb"];
export const COMBAT_CHAR_FILES = {
  barbarian: "chars/barbarian.glb", black_knight: "chars/black_knight.glb",
  skeleton_warrior: "chars/skeleton_warrior.glb", skeleton_mage: "chars/skeleton_mage.glb",
  skeleton_rogue: "chars/skeleton_rogue.glb",
};
export const COMBAT_WEAPON_FILES = { axe: "weapons/axe_2handed.glb", skeleton_blade: "weapons/skeleton_blade.glb" };
export const COMBAT_WORLD_FILES = { pillar_decorated: "world/pillar_decorated.glb", torch_lit: "world/torch_lit.glb" };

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

export const FACTION_HEX = { en: 0x60a5fa, yue: 0xfbbf24, ja: 0x34d399, zh: 0x38bdf8 };
const mergedProtoCache = new WeakMap();

function mergeNonIndexedGroup(THREE, geos) {
  if (geos.length === 1) return geos[0];
  let totalVerts = 0, hasUv = false, hasColor = false, colorSize = 3;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    if (!pos) return null;
    totalVerts += pos.count;
    if (g.getAttribute("uv")) hasUv = true;
    const col = g.getAttribute("color");
    if (col) { hasColor = true; colorSize = col.itemSize; }
  }
  const posOut = new Float32Array(totalVerts * 3);
  const normOut = new Float32Array(totalVerts * 3);
  const uvOut = hasUv ? new Float32Array(totalVerts * 2) : null;
  const colOut = hasColor ? new Float32Array(totalVerts * colorSize) : null;

  let vCursor = 0;
  for (const g of geos) {
    const pos = g.getAttribute("position");
    if (!g.getAttribute("normal")) g.computeVertexNormals();
    const norm = g.getAttribute("normal"), uv = g.getAttribute("uv"), col = g.getAttribute("color");
    const count = pos.count;
    for (let i = 0; i < count; i += 1) {
      const pOff = (vCursor + i) * 3;
      posOut[pOff] = pos.getX(i); posOut[pOff + 1] = pos.getY(i); posOut[pOff + 2] = pos.getZ(i);
      normOut[pOff] = norm ? norm.getX(i) : 0; normOut[pOff + 1] = norm ? norm.getY(i) : 1; normOut[pOff + 2] = norm ? norm.getZ(i) : 0;
      if (uvOut) {
        const uOff = (vCursor + i) * 2;
        uvOut[uOff] = uv ? uv.getX(i) : 0; uvOut[uOff + 1] = uv ? uv.getY(i) : 0;
      }
      if (colOut) {
        const cOff = (vCursor + i) * colorSize;
        colOut[cOff] = col ? col.getX(i) : 1; colOut[cOff + 1] = col ? col.getY(i) : 1; colOut[cOff + 2] = col ? col.getZ(i) : 1;
        if (colorSize === 4) colOut[cOff + 3] = col && col.itemSize === 4 ? col.getW(i) : 1;
      }
    }
    vCursor += count;
    g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  merged.setAttribute("position", new THREE.BufferAttribute(posOut, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normOut, 3));
  if (uvOut) merged.setAttribute("uv", new THREE.BufferAttribute(uvOut, 2));
  if (colOut) merged.setAttribute("color", new THREE.BufferAttribute(colOut, colorSize));
  merged.computeBoundingSphere();
  return merged;
}

export function bakeAndGroupGeometries(THREE, proto, matPool, windSway = false) {
  let cacheEntry = mergedProtoCache.get(proto);
  const modeKey = windSway ? "sway" : "static";
  if (cacheEntry && cacheEntry[modeKey]) return cacheEntry[modeKey];

  proto.updateMatrixWorld(true);
  const invRoot = new THREE.Matrix4().copy(proto.matrixWorld).invert();
  const relMat = new THREE.Matrix4();
  const buckets = new Map(), fallbackList = [];

  proto.traverse((n) => {
    if (!n.isMesh || !n.geometry || n.isSkinnedMesh) return;
    const forceDoubleSide = /^(KeepRoof|MainRoof|BridgeMasonry|SkiffHull|SkiffCanopy)$/.test(n.name || "");
    const matOpts = windSway || forceDoubleSide
      ? { ...(windSway ? { windSway: true } : {}), ...(forceDoubleSide ? { doubleSide: true } : {}) }
      : null;
    const styledMat = matPool ? matPool.getStylizedMaterial(n.material, matOpts) : n.material;
    relMat.multiplyMatrices(invRoot, n.matrixWorld);
    if (Array.isArray(styledMat)) {
      n.geometry.userData = { ...n.geometry.userData, sharedGeo: true };
      fallbackList.push({ geometry: n.geometry, material: styledMat, localMatrix: relMat.clone(), baked: false });
      return;
    }
    const gClone = n.geometry.index ? n.geometry.toNonIndexed() : n.geometry.clone();
    gClone.applyMatrix4(relMat);
    if (!buckets.has(styledMat)) buckets.set(styledMat, []);
    buckets.get(styledMat).push(gClone);
  });

  const groups = [...fallbackList];
  for (const [material, geos] of buckets.entries()) {
    const mergedGeo = mergeNonIndexedGroup(THREE, geos);
    for (const g of geos) g.dispose();
    if (mergedGeo) {
      mergedGeo.userData = { ...mergedGeo.userData, sharedGeo: true };
      groups.push({ geometry: mergedGeo, material, localMatrix: null, baked: true });
    }
  }
  if (!cacheEntry) { cacheEntry = {}; mergedProtoCache.set(proto, cacheEntry); }
  cacheEntry[modeKey] = groups;
  return groups;
}

export function createMergedStaticClone(THREE, proto, matPool, { castShadow = true, receiveShadow = true } = {}) {
  const group = new THREE.Group();
  for (const item of bakeAndGroupGeometries(THREE, proto, matPool, false)) {
    const m = new THREE.Mesh(item.geometry, item.material);
    m.castShadow = castShadow;
    m.receiveShadow = receiveShadow;
    if (!item.baked && item.localMatrix) m.applyMatrix4(item.localMatrix);
    group.add(m);
  }
  return group;
}

export function addInstancedProto(THREE, parentGroup, proto, transforms, matPool, castShadows = true, windSway = false) {
  if (!proto || transforms.length === 0) return;
  const groups = bakeAndGroupGeometries(THREE, proto, matPool, windSway);
  const dummy = new THREE.Object3D(), combined = new THREE.Matrix4();
  for (const sub of groups) {
    const im = new THREE.InstancedMesh(sub.geometry, sub.material, transforms.length);
    im.castShadow = castShadows;
    im.receiveShadow = castShadows;
    im.userData = { ...im.userData, windSway: Boolean(windSway) };
    for (let i = 0; i < transforms.length; i += 1) {
      const [x, y, z, sx, yaw, sy, sz] = transforms[i];
      dummy.position.set(x, y, z);
      dummy.rotation.set(0, yaw || 0, 0);
      dummy.scale.set(sx, sy ?? sx, sz ?? sx);
      dummy.updateMatrix();
      if (!sub.baked && sub.localMatrix) { combined.multiplyMatrices(dummy.matrix, sub.localMatrix); im.setMatrixAt(i, combined); }
      else im.setMatrixAt(i, dummy.matrix);
    }
    im.instanceMatrix.needsUpdate = true;
    parentGroup.add(im);
  }
}

export const OUTER_CHUNK_SPECS = {
  "-1,-1": {
    buildings: [["world/barracks_blue.glb", -14.2, -19.6, 3.5, 1.15, true], ["world/watermill.glb", -21.6, -5.6, 3.85, 0, true]],
    props: { "world/waterlily.glb": [[-18.8, -0.2, -3.1, 3.8, 0.6], [-12.4, -0.2, -3.2, 3.6, 1.8]], "world/waterplant.glb": [[-20.4, -0.18, -3.65, 5.0, 0.8]], "world/tree_pine.glb": [[-16.4, 0, -31.2, 1.42, 0.4]] },
  },
  "-2,-1": {
    districtId: "apothecary",
    buildings: [["world/clinic_green.glb", -29.6, -24.8, 4.45, 0.38, true], ["world/home_wayfarer.glb", -36.8, -16.8, 4.2, 1.25, true]],
    props: { "world/fence_stone.glb": [[-25.2, 0, -24.6, 2.25, 0.2], [-34.6, 0, -24.8, 2.25, -0.2]], "world/crate_big.glb": [[-25.4, 0, -21.6, 2.8, 0.4]], "world/barrel.glb": [[-26.2, 0, -22.2, 2.75, 0.5]], "world/tree_canopy.glb": [[-34.6, 0, -29.4, 0.95, 0.9]], "world/flower_blue.glb": [[-26.8, 0, -27.2, 1.38, 0.4], [-32.4, 0, -16.6, 1.35, 1.5]] },
  },
  "-3,-1": {
    buildings: [["world/clinic_green.glb", -48.4, -21.6, 4.2, 0.85, true], ["world/grain_field.glb", -55.4, -15.4, 2.4, -0.2, false]],
    props: { "world/tree_grove.glb": [[-61.8, 0, -22.4, 2.55, 0.6]], "world/bush_round.glb": [[-52.6, 0, -18.6, 1.3, 0.5]] },
  },
  "1,-1": {
    districtId: "cathedral",
    buildings: [["world/shrine_washu.glb", 29.8, -25.2, 4.35, -0.32, true], ["world/home_red_b.glb", 39.4, -18.8, 4.2, -1.45, true]],
    props: { "world/flag_crimson.glb": [[24.6, 0, -12.4, 5.0, -0.2], [31.4, 0, -12.4, 5.0, 0.2]], "world/rock_moss.glb": [[35.8, 0, -26.8, 2.45, 0.8]], "world/waterlily.glb": [[36.6, -0.2, -3.1, 3.9, 0.5]], "world/waterplant.glb": [[34.2, -0.18, -3.65, 5.0, 1.2]], "world/tree_pine.glb": [[16.4, 0, -31.2, 1.42, 1.9]], "world/flower_gold.glb": [[26.2, 0, -28.4, 1.38, 0.4], [34.4, 0, -21.2, 1.35, 1.6]] },
  },
  "2,-1": {
    buildings: [["world/clinic_green.glb", 46.8, -26.4, 4.15, -2.1, true]],
    props: { "world/tree_canopy.glb": [[49.2, 0, -16.8, 0.98, 2.4], [58.6, 0, -24.2, 0.94, 0.8]], "world/flower_gold.glb": [[52.4, 0, -19.6, 1.4, 1.1]] },
  },
  "1,-2": {
    districtId: "camp",
    buildings: [["world/temple_shenzhou.glb", 31.8, -48.6, 4.35, -0.45, true], ["world/clinic_green.glb", 22.4, -49.2, 4.05, 0.35, true], ["world/well_yellow.glb", 21.2, -43.8, 3.25, 0.4, false]],
    props: { "world/tent.glb": [[21.4, 0, -36.2, 3.3, 0.65], [36.8, 0, -39.8, 3.3, -0.6]], "world/crate_big.glb": [[34.6, 0, -41.8, 3.0, 0.3]], "world/flag_gold.glb": [[21.8, 0, -41.6, 5.0, -0.3]], "world/flower_blue.glb": [[25.4, 0, -46.8, 1.38, 0.3], [35.8, 0, -46.4, 1.38, 1.4]] },
  },
  "2,-2": {
    buildings: [["world/archeryrange_green.glb", 45.6, -42.8, 3.85, -0.85, true]],
    props: { "world/weaponrack.glb": [[42.4, 0, -39.2, 3.15, -0.6]], "world/archery_target.glb": [[47.8, 0, -39.6, 1.35, -0.8], [49.4, 0, -41.2, 1.35, -0.8]], "world/rock_moss.glb": [[52.4, 0, -46.8, 2.65, 0.5]], "world/tree_grove.glb": [[58.6, 0, -38.4, 2.55, 0.4]] },
  },
  "0,-2": {
    districtId: "outpost",
    buildings: [["world/tower_yellow.glb", 10.4, -47.2, 3.65, -0.65, true]],
    props: { "world/flag_azure.glb": [[3.6, 0, -43.8, 5.2, -0.3]], "world/weaponrack.glb": [[4.8, 0, -49.2, 3.15, -0.6]], "world/barrel.glb": [[5.6, 0, -45.6, 2.8, 0.4]] },
  },
  "-1,-2": {
    buildings: [["world/barracks_blue.glb", -10.4, -46.8, 3.65, 0.75, true]],
    props: { "world/flag_azure.glb": [[-3.6, 0, -43.8, 5.2, 0.3]], "world/tent.glb": [[-6.8, 0, -39.6, 3.3, 0.5]], "world/weaponrack.glb": [[-4.8, 0, -49.2, 3.15, 0.6]], "world/tree_pine.glb": [[-19.8, 0, -42.4, 1.42, 2.1]] },
  },
  "-2,-2": {
    buildings: [["world/outpost_tower.glb", -44.6, -48.4, 3.65, 0.65, true]],
    props: { "world/tree_pine.glb": [[-34.2, 0, -41.6, 1.4, 0.8], [-41.8, 0, -36.8, 1.36, 1.9]], "world/bush_round.glb": [[-38.6, 0, -45.2, 1.3, 0.6]] },
  },
  "-3,-2": {
    buildings: [["world/lumbermill_green.glb", -51.2, -39.6, 3.75, 0.95, true]],
    props: { "world/tree_grove.glb": [[-61.4, 0, -44.8, 2.6, 0.5]], "world/crate_big.glb": [[-48.6, 0, -35.8, 2.75, 0.3]] },
  },
  "0,-3": {
    buildings: [["world/outpost_tower.glb", 0, -53.8, 4.05, 0, true], ["world/wall_straight.glb", -7.8, -55.2, 2.75, 0, false], ["world/wall_straight.glb", 7.8, -55.2, 2.75, 0, false], ["world/wall_straight.glb", -14.2, -55.2, 2.75, 0, false], ["world/wall_straight.glb", 14.2, -55.2, 2.75, 0, false]],
    props: { "world/tree_forest_pine.glb": [[19.6, 0, -54.2, 1.35, 0.7], [-6.8, 0, -59.4, 1.32, 1.3], [6.8, 0, -59.4, 1.32, 2.4]] },
  },
  "-1,-3": { props: { "world/tree_forest_pine.glb": [[-22.8, 0, -53.6, 1.38, 0.8], [-14.6, 0, -60.2, 1.34, 1.9]], "world/boulder_sculpted.glb": [[-18.4, 0, -58.6, 1.35, 0.6]] } },
  "-2,-3": { props: { "world/rock_moss.glb": [[-39.6, 0, -52.4, 2.75, 0.8]], "world/tree_grove.glb": [[-34.8, 0, -59.6, 2.55, 1.4]] } },
  "-3,-3": { props: { "world/tree_grove.glb": [[-60.8, 0, -58.8, 2.65, 0.5], [-52.4, 0, -61.2, 2.5, 1.7]], "world/tree_pine.glb": [[-56.4, 0, -51.8, 1.48, 0.9]] } },
  "1,-3": { props: { "world/tree_pine.glb": [[28.6, 0, -56.8, 1.46, 0.6], [38.4, 0, -58.4, 1.42, 1.8]], "world/flower_blue.glb": [[32.4, 0, -53.6, 1.38, 0.4]] } },
  "2,-3": { props: { "world/tree_grove.glb": [[56.8, 0, -56.4, 2.6, 0.7]], "world/rock_moss.glb": [[50.8, 0, -58.6, 2.45, 1.5]] } },
};

const STROLLER_TINTS = [0xf5ece0, 0xe3ecf5, 0xede3db, 0xe4efe6];
const NPC_RECIPES_BY_ID = {
  "NPC-01": { rightItem: "sword", leftItem: "shield", scale: 0.82 },
  "NPC-02": { leftItem: "spellbook", tintHex: 0xf4eee4, scale: 0.78 },
  "NPC-12": { tintHex: 0xf3e4cf, scale: 0.77 },
  "NPC-04": { tintHex: 0xf6dfdb, scale: 0.78 },
  "NPC-06": { hideParts: ["Knight_Helmet", "Knight_HelmetVisor", "Knight_Cape"], rightItem: "greatsword", tintHex: 0xecd2bc, scale: 0.84 },
  "NPC-08": { rightItem: "staff", leftItem: "spellbook", tintHex: 0xdfe8f6, scale: 0.80 },
  "NPC-15": { rightItem: "staff", tintHex: 0xe3f1e5, scale: 0.78 },
  "NPC-18": { hideParts: ["Witch_Hat", "Witch_Glasses"], leftItem: "spellbook", tintHex: 0xf8efe2, scale: 0.78 },
  "NPC-20": { leftItem: "bow", tintHex: 0xdae8f5, scale: 0.80 },
  "NPC-22": { rightItem: "greatsword", tintHex: 0xded9e8, scale: 0.82 },
  "NPC-CARAVAN-LEAD": { rightItem: "staff", tintHex: 0xf2e4cc, scale: 0.80 },
  "NPC-CARAVAN-GUARD": { rightItem: "dagger", leftItem: "shield", tintHex: 0xdce6df, scale: 0.79 },
};

export function resolveNpcAppearanceRecipe(npc) {
  if (NPC_RECIPES_BY_ID[npc.id]) return NPC_RECIPES_BY_ID[npc.id];
  let hash = 0;
  for (let i = 0; i < npc.id.length; i += 1) hash = (hash * 31 + npc.id.charCodeAt(i)) | 0;
  const idx = Math.abs(hash);
  return {
    tintHex: STROLLER_TINTS[idx % STROLLER_TINTS.length],
    scale: 0.75 + (idx % 5) * 0.015,
    leftItem: npc.model === "protagonist_b" && idx % 2 === 0 ? "spellbook" : undefined,
  };
}

export function syncTownNpcActorEntry(ctx, npc, nearPlayer, dialogueFocus) {
  const {
    THREE, SkeletonUtils, townGroup, matPool, charProtos, weaponProtos, clipsByName, clickableTargets,
    npcProxyHitGeo, npcProxyHitMat, charShadowGeo, charShadowMat, getOrCreateNpcBillboardMaterial, townNpcActors, cameraPos,
  } = ctx;
  let actor = townNpcActors.get(npc.id);
  const desiredModel = charProtos.has(npc.model) ? npc.model : null;
  if (actor && desiredModel && actor.modelKey !== desiredModel) {
    townGroup.remove(actor.group);
    townNpcActors.delete(npc.id);
    for (let i = clickableTargets.length - 1; i >= 0; i -= 1) {
      if (clickableTargets[i]?.userData?.npcId === npc.id) clickableTargets.splice(i, 1);
    }
    actor = null;
  }
  const recipe = resolveNpcAppearanceRecipe(npc);
  if (!actor && charProtos.size > 0) {
    const resolvedKey = desiredModel || (charProtos.has("ranger") ? "ranger" : "knight");
    const proto = charProtos.get(resolvedKey);
    if (proto) {
      actor = new RiggedActorInstance(THREE, SkeletonUtils, proto, clipsByName, recipe.scale || 0.78, matPool, false, npc.id);
      actor.modelKey = resolvedKey;
      actor.targetYaw = npc.yaw;
      actor.group.rotation.y = npc.yaw;
      actor.yawSeeded = true;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.42, 0.56, 20),
        new THREE.MeshBasicMaterial({ color: FACTION_HEX[npc.lang] || 0x60a5fa, side: THREE.DoubleSide, transparent: true, opacity: 0.65 }),
      );
      halo.rotation.x = -Math.PI / 2; halo.position.y = 0.04;
      const npcShadow = new THREE.Mesh(charShadowGeo, charShadowMat); npcShadow.position.y = 0.03;
      actor.group.add(halo, npcShadow);
      actor.halo = halo; actor.tagSprite = null;
      const npcProxy = new THREE.Mesh(npcProxyHitGeo, npcProxyHitMat);
      npcProxy.position.y = 1.05; npcProxy.layers.set(1); npcProxy.userData = { npcId: npc.id };
      clickableTargets.push(npcProxy); actor.group.add(npcProxy);
      townGroup.add(actor.group); townNpcActors.set(npc.id, actor);
    }
  }
  if (!actor) return;
  actor.applyVisualRecipe(recipe, weaponProtos);
  actor.group.visible = true;
  actor.group.position.set(npc.x, npc.y || 0, npc.z);
  actor.targetYaw = npc.yaw;
  if (!actor.yawSeeded) { actor.group.rotation.y = npc.yaw; actor.yawSeeded = true; }
  else actor.group.rotation.y = lerpAngle(actor.group.rotation.y, npc.yaw, 0.28);
  actor.play(npc.clip || "Idle_A", 0.18);
  const cdx = actor.group.position.x - cameraPos.x, cdz = actor.group.position.z - cameraPos.z;
  if (!dialogueFocus && nearPlayer && (cdx * cdx + cdz * cdz) >= 10.24) {
    if (!actor.tagSprite) {
      const tagSprite = new THREE.Sprite(getOrCreateNpcBillboardMaterial(THREE, npc.label, npc.lang, npc.barkPreview));
      tagSprite.position.set(0, 2.15, 0); tagSprite.scale.set(1.38, 0.39, 1);
      tagSprite.userData = { npcId: npc.id }; clickableTargets.push(tagSprite);
      actor.group.add(tagSprite); actor.tagSprite = tagSprite;
    } else {
      actor.tagSprite.visible = true;
      actor.tagSprite.material = getOrCreateNpcBillboardMaterial(THREE, npc.label, npc.lang, npc.barkPreview);
    }
  } else if (actor.tagSprite) {
    actor.tagSprite.visible = false;
  }
}
