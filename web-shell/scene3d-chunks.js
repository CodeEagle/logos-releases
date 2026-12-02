/**
 * 言灵大陆 · 可见范围 `1.5x ~ 2.0x` 平滑动态区块流式地图、地面点选寻路网格、暖黄窗光与草甸流萤引擎 (`web-shell/scene3d-chunks.js`)
 *
 * 核心特性：
 * 1. **16 区块无缝大地图 (`64m × 64m`, `CHUNK_SIZE = 16m`)**：
 *    覆盖 `cx, cz ∈ {-2, -1, 0, 1}`，每个区块独立持有草甸/石板地形切片、碧波运河切片、桥梁构件、
 *    地标 `.glb` 建筑、屋舍暖黄窗光组件、实例化橡树、随风草叶簇与夜间草甸萤火虫 GPU 粒子群；
 * 2. **严格 `1.65x` 预加载 / `2.0x` 滞回卸载 + 按需 `.glb` 懒加载**；
 * 3. **全区块地面与石拱桥点选自动寻路支持 (`walkableMeshes`)**：实时维护已挂载区块的可行走地面射线网格；
 * 4. **万物真名 3D 秘境碑 (`MysteryAltarsManager`)**：支持 3D 点选与解封金青圣环绽放特效。
 */

import { addInstancedProto } from "./scene3d-actors.js";
import { createStylizedWaterMesh } from "./scene3d-stylized.js";

const CHUNK_SIZE = 16;
const GRID_MIN = -2;
const GRID_MAX = 1;

const CHUNK_LANDMARK_SPECS = {
  "0,1": { districtId: "south_gate", glb: "world/south_gate.glb", x: 0, z: 21.6, scale: 1.25, yaw: 0, trees: [[5.5, 22.5, 1.15]] },
  "0,0": { districtId: "well_plaza", glb: "world/well_plaza.glb", x: 2.2, z: 8.2, scale: 2.85, yaw: 0, extraGlb: { glb: "world/chest_gold.glb", x: 4.2, z: 7.4, scale: 0.85, yaw: -0.6 }, trees: [[6.8, 12.2, 1.1]] },
  "1,0": { districtId: "east_market", glb: "world/market_yue.glb", x: 12.8, z: 9.4, scale: 3.05, yaw: -0.45, eastBridge: true, trees: [[14.5, 5.2, 1.15]] },
  "-1,0": { districtId: "tavern", glb: "world/tavern_red.glb", x: -11.6, z: 9.4, scale: 3.25, yaw: 0.48, westBridge: true, trees: [[-6.5, 13.5, 1.1]] },
  "-2,1": { districtId: "blacksmith", glb: "world/home_wayfarer.glb", x: -18.2, z: 18.2, scale: 3.35, yaw: 0.65, trees: [[-24.5, 22.0, 1.25], [-21.0, 26.5, 1.15]] },
  "0,-1": { districtId: "guild", glb: "world/guild_castle.glb", x: 2.0, z: -10.8, scale: 2.32, yaw: 0, trees: [[6.8, -14.2, 1.15]] },
  "-1,-1": { districtId: "apothecary", glb: "world/clinic_green.glb", x: -11.8, z: -10.2, scale: 3.2, yaw: 0.4, extraGlb: { glb: "world/watermill.glb", x: -8.6, z: -2.4, scale: 2.95, yaw: 0 }, trees: [[-14.5, -14.0, 1.2]] },
  "1,-1": { districtId: "cathedral", glb: "world/shrine_washu.glb", x: 12.6, z: -10.2, scale: 3.2, yaw: -0.4, trees: [[14.2, -5.4, 1.25]] },
  "0,-2": { districtId: "camp", glb: "world/temple_shenzhou.glb", x: 11.8, z: -20.5, scale: 3.3, yaw: -0.5, trees: [[5.2, -25.0, 1.2]] },
  "-1,-2": { districtId: "outpost", glb: "world/outpost_tower.glb", x: -1.5, z: -21.6, scale: 2.88, yaw: 0, trees: [[-9.5, -24.5, 1.25], [-5.2, -27.5, 1.15]] },
  "-2,-2": { glb: "world/rock_moss.glb", x: -22.0, z: -22.0, scale: 2.6, yaw: 0.8, trees: [[-25.5, -25.0, 1.35], [-19.5, -26.5, 1.2]] },
  "1,-2": { glb: "world/rock_moss.glb", x: 22.0, z: -22.5, scale: 2.4, yaw: -0.5, trees: [[24.5, -24.0, 1.3], [19.5, -26.8, 1.18]] },
  "-2,-1": { glb: "world/rock_moss.glb", x: -23.5, z: -9.5, scale: 2.3, yaw: 1.1, trees: [[-26.0, -12.5, 1.3], [-20.5, -6.2, 1.15]] },
  "-2,0": { glb: "world/rock_moss.glb", x: -23.0, z: 8.5, scale: 2.2, yaw: 0.3, trees: [[-25.5, 6.2, 1.28], [-21.5, 12.8, 1.2]] },
  "-1,1": { glb: "world/rock_moss.glb", x: -9.5, z: 22.5, scale: 2.1, yaw: -0.7, trees: [[-12.5, 25.0, 1.22], [-6.8, 19.5, 1.12]] },
  "1,1": { glb: "world/rock_moss.glb", x: 19.5, z: 21.5, scale: 2.3, yaw: 0.9, trees: [[23.5, 24.5, 1.32], [14.5, 24.0, 1.18]] },
};

function distToChunkBox(px, pz, cx, cz) {
  const minX = cx * CHUNK_SIZE;
  const maxX = minX + CHUNK_SIZE;
  const minZ = cz * CHUNK_SIZE;
  const maxZ = minZ + CHUNK_SIZE;
  const dx = px < minX ? minX - px : px > maxX ? px - maxX : 0;
  const dz = pz < minZ ? minZ - pz : pz > maxZ ? pz - maxZ : 0;
  return Math.hypot(dx, dz);
}

export class ChunkedWorldStreamer {
  constructor({
    THREE,
    parentGroup,
    matPool,
    bankMaterial,
    woodMaterial,
    stoneMaterial,
    glowTex,
    clickableTargets,
    walkableMeshes = [],
    loadGlbCached,
    windowKit = null,
    fireflyKit = null,
  }) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.matPool = matPool;
    this.bankMaterial = bankMaterial;
    this.woodMaterial = woodMaterial;
    this.stoneMaterial = stoneMaterial;
    this.glowTex = glowTex;
    this.clickableTargets = clickableTargets;
    this.walkableMeshes = walkableMeshes;
    this.loadGlbCached = loadGlbCached;
    this.windowKit = windowKit;
    this.fireflyKit = fireflyKit;

    this.waterProto = createStylizedWaterMesh(THREE, CHUNK_SIZE, 6.2);
    this.sharedGrassGeo = new THREE.ConeGeometry(0.14, 0.58, 3);
    this.sharedGrassGeo.translate(0, 0.29, 0);
    this.grassUniforms = {
      uTime: { value: 0 },
      uTipColor: { value: new THREE.Color(0xa3e635) },
      uBaseColor: { value: new THREE.Color(0x15803d) },
    };
    this.sharedGrassMat = new THREE.ShaderMaterial({
      uniforms: this.grassUniforms,
      vertexShader: `
        uniform float uTime;
        varying float vH;
        varying float vSeed;
        void main() {
          vH = clamp(position.y / 0.58, 0.0, 1.0);
          vec4 wb = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
          vSeed = fract(sin(wb.x * 12.9898 + wb.z * 78.233) * 43758.5453);
          vec3 p = position;
          p.x += sin(uTime * 2.4 + wb.x * 0.35 + wb.z * 0.28) * 0.16 * vH * vH;
          p.z += cos(uTime * 1.9 + wb.z * 0.31) * 0.06 * vH * vH;
          gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTipColor;
        uniform vec3 uBaseColor;
        varying float vH;
        varying float vSeed;
        void main() {
          vec3 tip = uTipColor;
          if (vSeed > 0.84) {
            tip = mix(tip, vec3(1.0, 0.94, 0.48), smoothstep(0.68, 0.98, vH));
          } else if (vSeed > 0.74) {
            tip = mix(tip, vec3(0.98, 0.78, 0.90), smoothstep(0.70, 0.98, vH));
          }
          gl_FragColor = vec4(mix(uBaseColor, tip, vH), 1.0);
        }
      `,
    });

    this.chunks = new Map();
    this.buildQueue = [];
    this._initChunkDescriptors();
    this._buildCenterBridges();
  }

  _initChunkDescriptors() {
    for (let cz = GRID_MIN; cz <= GRID_MAX; cz += 1) {
      for (let cx = GRID_MIN; cx <= GRID_MAX; cx += 1) {
        const key = `${cx},${cz}`;
        this.chunks.set(key, {
          key,
          cx,
          cz,
          minX: cx * CHUNK_SIZE,
          minZ: cz * CHUNK_SIZE,
          centerX: cx * CHUNK_SIZE + CHUNK_SIZE * 0.5,
          centerZ: cz * CHUNK_SIZE + CHUNK_SIZE * 0.5,
          spec: CHUNK_LANDMARK_SPECS[key] || null,
          targetActive: false,
          mounted: false,
          built: false,
          queued: false,
          glbPopulated: false,
          glbLoading: false,
          fade: 0,
          group: null,
          grassMesh: null,
          fireflies: null,
          warmWindows: null,
          clickMeshes: [],
          groundMeshes: [],
        });
      }
    }
  }

  _buildCenterBridges() {
    const { THREE } = this;
    const bridgeRoot = new THREE.Group();
    const segCount = 11;
    const deckInst = new THREE.InstancedMesh(new THREE.BoxGeometry(6.8, 0.32, 0.72), this.bankMaterial, segCount);
    const paraInst = new THREE.InstancedMesh(new THREE.BoxGeometry(0.32, 0.58, 0.68), this.stoneMaterial, segCount * 2);
    deckInst.castShadow = deckInst.receiveShadow = true;
    deckInst.userData = { walkableGround: true };
    this.walkableMeshes.push(deckInst);
    paraInst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < segCount; i += 1) {
      const z = -3.1 + (i / (segCount - 1)) * 6.2;
      const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
      const y = Math.sin(archT * Math.PI * 0.5) * 0.68;
      dummy.position.set(0, y - 0.14, z);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(-3.25, y + 0.28, z);
      dummy.updateMatrix();
      paraInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(3.25, y + 0.28, z);
      dummy.updateMatrix();
      paraInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    deckInst.instanceMatrix.needsUpdate = true;
    paraInst.instanceMatrix.needsUpdate = true;
    bridgeRoot.add(deckInst);
    bridgeRoot.add(paraInst);
    this.parentGroup.add(bridgeRoot);
  }

  syncActiveWindow(activeKeys, playerX = 0, playerZ = 9.5, visibleRadius = 11.6) {
    let desiredSet = null;
    if (Array.isArray(activeKeys) && activeKeys.length > 0) {
      desiredSet = new Set(activeKeys);
    }
    const loadR = visibleRadius * 1.65;
    const unloadR = visibleRadius * 2.0;

    for (const entry of this.chunks.values()) {
      if (desiredSet) {
        entry.targetActive = desiredSet.has(entry.key);
      } else {
        const d = distToChunkBox(playerX, playerZ, entry.cx, entry.cz);
        entry.targetActive = entry.targetActive ? d <= unloadR : d <= loadR;
      }

      if (entry.targetActive && !entry.built && !entry.queued) {
        entry.queued = true;
        this.buildQueue.push(entry);
      }
    }
  }

  _buildChunkBaseGeometry(entry) {
    const { THREE } = this;
    const group = new THREE.Group();
    const cx = entry.centerX;
    const cz = entry.centerZ;
    const crossesCanal = entry.cz === 0 || entry.cz === -1;

    if (crossesCanal) {
      const landDepth = 13.0;
      const landZ = entry.cz === 0 ? 9.5 : -9.5;
      const bank = new THREE.Mesh(new THREE.BoxGeometry(CHUNK_SIZE, 0.8, landDepth), this.bankMaterial);
      bank.position.set(cx, -0.4, landZ);
      bank.receiveShadow = true;
      bank.userData = { walkableGround: true };
      entry.groundMeshes.push(bank);
      group.add(bank);

      if (entry.cz === 0) {
        const bed = new THREE.Mesh(
          new THREE.PlaneGeometry(CHUNK_SIZE, 6.4),
          new THREE.MeshBasicMaterial({ color: 0x0b4248 }),
        );
        bed.rotation.x = -Math.PI / 2;
        bed.position.set(cx, -0.76, 0);
        group.add(bed);

        const waterSlice = new THREE.Mesh(
          new THREE.PlaneGeometry(CHUNK_SIZE, 6.2, 8, 4),
          this.waterProto.mesh.material,
        );
        waterSlice.rotation.x = -Math.PI / 2;
        waterSlice.position.set(cx, -0.22, 0);
        group.add(waterSlice);

        if (entry.spec?.eastBridge) {
          const eb = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 6.3), this.woodMaterial);
          eb.position.set(12.5, 0.14, 0);
          eb.castShadow = eb.receiveShadow = true;
          eb.userData = { walkableGround: true };
          entry.groundMeshes.push(eb);
          group.add(eb);
        }
        if (entry.spec?.westBridge) {
          const wb = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.22, 6.3), this.woodMaterial);
          wb.position.set(-15.3, 0.14, 0);
          wb.castShadow = wb.receiveShadow = true;
          wb.userData = { walkableGround: true };
          entry.groundMeshes.push(wb);
          group.add(wb);
        }
      }
    } else {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(CHUNK_SIZE, 0.8, CHUNK_SIZE), this.bankMaterial);
      tile.position.set(cx, -0.4, cz);
      tile.receiveShadow = true;
      tile.userData = { walkableGround: true };
      entry.groundMeshes.push(tile);
      group.add(tile);
    }

    const grassCount = 22;
    const gm = new THREE.InstancedMesh(this.sharedGrassGeo, this.sharedGrassMat, grassCount);
    const dummy = new THREE.Object3D();
    let seed = (entry.cx + 5) * 1973 + (entry.cz + 5) * 997;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    let guard = 0;
    while (placed < grassCount && guard < 90) {
      guard += 1;
      const gx = entry.minX + 1.0 + rnd() * (CHUNK_SIZE - 2.0);
      const gz = entry.minZ + 1.0 + rnd() * (CHUNK_SIZE - 2.0);
      if (Math.abs(gz) < 3.6 || (Math.abs(gx) < 3.4 && Math.abs(gz) < 22)) continue;
      dummy.position.set(gx, 0, gz);
      dummy.rotation.y = rnd() * Math.PI * 2;
      const sc = 0.78 + rnd() * 0.65;
      dummy.scale.set(sc, sc * (0.9 + rnd() * 0.4), sc);
      dummy.updateMatrix();
      gm.setMatrixAt(placed, dummy.matrix);
      placed += 1;
    }
    gm.count = placed;
    gm.instanceMatrix.needsUpdate = true;
    group.add(gm);
    entry.grassMesh = gm;

    if (this.fireflyKit) {
      entry.fireflies = this.fireflyKit.createChunkSwarm(entry, 28);
      group.add(entry.fireflies.points);
    }
    if (this.windowKit && entry.spec?.districtId) {
      entry.warmWindows = this.windowKit.createForLandmark(entry.spec);
      if (entry.warmWindows) group.add(entry.warmWindows);
    }

    entry.group = group;
    entry.built = true;
    entry.fade = 0.02;
    group.position.y = -0.65;
    this._mountChunk(entry);
    this._ensureChunkGlbAssets(entry);
  }

  _ensureChunkGlbAssets(entry) {
    if (entry.glbPopulated || entry.glbLoading || !entry.spec) return;
    entry.glbLoading = true;
    const spec = entry.spec;
    void (async () => {
      const tasks = [this.loadGlbCached(spec.glb)];
      if (spec.extraGlb) tasks.push(this.loadGlbCached(spec.extraGlb.glb));
      if (spec.trees?.length) tasks.push(this.loadGlbCached("world/tree_oak.glb"));

      const [mainGltf, secondGltf, thirdGltf] = await Promise.all(tasks);
      if (!entry.group) return;

      if (mainGltf?.scene) {
        const inst = mainGltf.scene.clone(true);
        inst.scale.setScalar(spec.scale);
        inst.position.set(spec.x, 0, spec.z);
        inst.rotation.y = spec.yaw || 0;
        this.matPool.applyToObjectTree(inst);
        if (spec.districtId) {
          inst.traverse((m) => {
            if (m.isMesh) {
              m.userData = { districtId: spec.districtId };
              entry.clickMeshes.push(m);
              if (entry.mounted) this.clickableTargets.push(m);
            }
          });
        }
        entry.group.add(inst);
      }

      const extraGltf = spec.extraGlb ? secondGltf : null;
      const treeGltf = spec.extraGlb ? thirdGltf : secondGltf;

      if (spec.extraGlb && extraGltf?.scene) {
        const ex = extraGltf.scene.clone(true);
        ex.scale.setScalar(spec.extraGlb.scale);
        ex.position.set(spec.extraGlb.x, -0.08, spec.extraGlb.z);
        ex.rotation.y = spec.extraGlb.yaw || 0;
        this.matPool.applyToObjectTree(ex);
        entry.group.add(ex);
      }

      if (spec.trees?.length && treeGltf?.scene) {
        const transforms = spec.trees.map(([tx, tz, ts]) => [tx, 0, tz, ts, tx * 0.6]);
        addInstancedProto(this.THREE, entry.group, treeGltf.scene, transforms, this.matPool);
      }

      entry.glbPopulated = true;
      entry.glbLoading = false;
    })();
  }

  _mountChunk(entry) {
    if (entry.mounted || !entry.group) return;
    entry.mounted = true;
    this.parentGroup.add(entry.group);
    for (const m of entry.clickMeshes) {
      if (!this.clickableTargets.includes(m)) {
        this.clickableTargets.push(m);
      }
    }
    for (const gm of entry.groundMeshes) {
      if (!this.walkableMeshes.includes(gm)) {
        this.walkableMeshes.push(gm);
      }
    }
  }

  _unmountChunk(entry) {
    if (!entry.mounted || !entry.group) return;
    entry.mounted = false;
    this.parentGroup.remove(entry.group);
    for (const m of entry.clickMeshes) {
      const idx = this.clickableTargets.indexOf(m);
      if (idx >= 0) this.clickableTargets.splice(idx, 1);
    }
    for (const gm of entry.groundMeshes) {
      const idx = this.walkableMeshes.indexOf(gm);
      if (idx >= 0) this.walkableMeshes.splice(idx, 1);
    }
  }

  step(dt, nowSec, perfTier, artStyle, fireflyGlow = 0, windowGlow = 0) {
    if (this.buildQueue.length > 0) {
      const nextEntry = this.buildQueue.shift();
      nextEntry.queued = false;
      if (nextEntry.targetActive && !nextEntry.built) {
        this._buildChunkBaseGeometry(nextEntry);
      }
    }

    this.waterProto.uniforms.uTime.value = nowSec;
    this.grassUniforms.uTime.value = nowSec;
    const isEco = perfTier === "eco";
    const showGrass = !isEco && artStyle !== "miniature_pbr";
    const showFireflies = !isEco && fireflyGlow > 0.015;
    const showWarmWindows = windowGlow > 0.015;

    for (const entry of this.chunks.values()) {
      if (!entry.built) continue;
      if (entry.grassMesh) entry.grassMesh.visible = showGrass;
      if (entry.warmWindows) entry.warmWindows.visible = showWarmWindows;

      if (entry.targetActive) {
        if (!entry.mounted) this._mountChunk(entry);
        if (entry.fade < 1) {
          entry.fade = Math.min(1, entry.fade + dt * 2.4);
          const ease = 1 - Math.pow(1 - entry.fade, 3);
          entry.group.position.y = -(1 - ease) * 0.68;
        } else {
          entry.group.position.y = 0;
        }
      } else if (entry.mounted) {
        entry.fade = Math.max(0, entry.fade - dt * 2.6);
        const ease = entry.fade * entry.fade;
        entry.group.position.y = -(1 - ease) * 0.72;
        if (entry.fade <= 0.01) {
          this._unmountChunk(entry);
        }
      }

      if (entry.fireflies) {
        entry.fireflies.points.visible = showFireflies && entry.mounted;
        entry.fireflies.chunkFadeUniform.value = entry.fade;
      }
    }
  }

  countMountedChunks() {
    let n = 0;
    for (const entry of this.chunks.values()) {
      if (entry.mounted) n += 1;
    }
    return n;
  }
}

export class MysteryAltarsManager {
  constructor(THREE, parentGroup, clickableTargets, glowTex) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.clickableTargets = clickableTargets;
    this.glowTex = glowTex;
    this.nodes = new Map();
    this.pillarGeo = new THREE.CylinderGeometry(0.28, 0.38, 1.15, 6);
    this.crystalGeo = new THREE.OctahedronGeometry(0.34, 0);
    this.ringGeo = new THREE.RingGeometry(0.62, 0.84, 24);
    this.awakenWave = new THREE.Mesh(
      new THREE.RingGeometry(0.5, 1.1, 36),
      new THREE.MeshBasicMaterial({
        color: 0x34d399,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
      }),
    );
    this.awakenWave.rotation.x = -Math.PI / 2;
    this.waveTimer = 0;
    parentGroup.add(this.awakenWave);
  }

  sync(mysteries) {
    if (!Array.isArray(mysteries)) return;
    const { THREE } = this;
    const activeIds = new Set();
    for (const m of mysteries) {
      activeIds.add(m.id);
      let node = this.nodes.get(m.id);
      if (!node) {
        const root = new THREE.Group();
        root.position.set(m.x, 0, m.z);

        const base = new THREE.Mesh(
          this.pillarGeo,
          new THREE.MeshBasicMaterial({ color: 0x475569 }),
        );
        base.position.y = 0.58;
        base.userData = { mysteryId: m.id };
        this.clickableTargets.push(base);
        root.add(base);

        const crystalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const crystal = new THREE.Mesh(this.crystalGeo, crystalMat);
        crystal.position.y = 1.55;
        crystal.userData = { mysteryId: m.id };
        this.clickableTargets.push(crystal);
        root.add(crystal);

        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
          }),
        );
        glow.position.y = 1.55;
        glow.scale.setScalar(1.65);
        root.add(glow);

        const ringMat = new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.68,
        });
        const ring = new THREE.Mesh(this.ringGeo, ringMat);
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.04;
        root.add(ring);

        this.parentGroup.add(root);
        node = { root, crystal, crystalMat, glow, ring, ringMat, solved: false };
        this.nodes.set(m.id, node);
      }
      node.root.visible = true;
      node.solved = Boolean(m.solved);
      const col = node.solved ? 0xfacc15 : 0x38bdf8;
      node.crystalMat.color.setHex(col);
      node.glow.material.color.setHex(col);
      node.glow.material.opacity = node.solved ? 0.42 : 0.88;
      node.ringMat.color.setHex(node.solved ? 0x34d399 : 0x38bdf8);
    }

    for (const [id, node] of this.nodes.entries()) {
      if (!activeIds.has(id)) {
        node.root.visible = false;
      }
    }
  }

  triggerAwaken(x, z) {
    this.awakenWave.position.set(x, 0.09, z);
    this.waveTimer = 0.85;
  }

  update(nowSec, dt) {
    for (const node of this.nodes.values()) {
      if (!node.root.visible) continue;
      node.crystal.position.y = 1.52 + Math.sin(nowSec * 2.2 + node.root.position.x) * 0.12;
      node.crystal.rotation.y = nowSec * (node.solved ? 0.8 : 1.8);
      node.ring.rotation.z = -nowSec * 0.7;
    }
    if (this.waveTimer > 0) {
      this.waveTimer = Math.max(0, this.waveTimer - dt);
      const p = 1 - this.waveTimer / 0.85;
      this.awakenWave.scale.setScalar(0.8 + p * 5.2);
      this.awakenWave.material.opacity = (1 - p) * 0.92;
    } else {
      this.awakenWave.material.opacity = 0;
    }
  }
}
