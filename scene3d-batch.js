/**
 * 言灵大陆 · 低内存同材质静态网格合批器与后处理显存估算 (`web-shell/scene3d-batch.js`)
 *
 * 1. `mergeStaticSubtreeByMaterial`:
 *    将静态场景子树中共享同一材质与阴影属性 (`castShadow | receiveShadow`) 的叶子 `Mesh`
 *    预合并为单份非索引 `BufferGeometry`，显著压降 WebGL2 Draw Calls 与游离几何体数量；
 *    自动跳过 Layer-1 点击代理、动态动画节点、可行走地面、`InstancedMesh`/`SkinnedMesh`/`Sprite`/`Points`
 *    及多材质/形变目标网格，并通过引用计数安全释放不再使用的临时与原始几何体。
 * 2. `estimatePostProcessVramMB`:
 *    精确估算 `sceneRt`（含可选半精度浮点色板与 32-bit 深度贴图）及半分辨率 `aoBloomRtA`/`aoBloomRtB`/`bokehRt` 显存占用。
 */

import { bakeAndGroupGeometries } from "./scene3d-actors.js?v=v1.0.125-ff298d2";

const fallbackMatIds = new WeakMap();
let nextFallbackMatId = 1;

function getMaterialKey(material) {
  if (material && typeof material.uuid === "string") {
    return material.uuid;
  }
  let id = fallbackMatIds.get(material);
  if (!id) {
    id = `mat_${nextFallbackMatId++}`;
    fallbackMatIds.set(material, id);
  }
  return id;
}

function normalizeExcludeSet(exclude) {
  if (!exclude) return null;
  if (exclude instanceof Set) return exclude.size > 0 ? exclude : null;
  if (Array.isArray(exclude) || typeof exclude[Symbol.iterator] === "function") {
    const set = new Set(exclude);
    return set.size > 0 ? set : null;
  }
  return null;
}

function shouldSkipSubtree(node, isRoot, excludeSet, skipPredicate) {
  if (!isRoot) {
    if (excludeSet && excludeSet.has(node)) return true;
    if (!node.visible) return true;
    const ud = node.userData;
    if (ud && (ud.dynamicNode || ud.walkableGround || ud.keepUnmerged)) return true;
    if (skipPredicate && skipPredicate(node)) return true;
  } else if (excludeSet && excludeSet.has(node)) {
    return true;
  }
  return false;
}

function isEligibleLeafMesh(node) {
  if (!node.isMesh) return false;
  if (node.isInstancedMesh || node.isSkinnedMesh || node.isSprite || node.isPoints || node.isLine) {
    return false;
  }
  if (node.children && node.children.length > 0) return false;
  if (node.layers && node.layers.mask !== 1) return false;
  const mat = node.material;
  if (!mat || Array.isArray(mat)) return false;
  const geo = node.geometry;
  if (!geo || !geo.getAttribute?.("position")) return false;
  if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return false;
  return true;
}

function isEligibleStaticInstancedMesh(node) {
  if (!node.isInstancedMesh) return false;
  if (node.count <= 0 || node.count > 96) return false;
  if (node.children && node.children.length > 0) return false;
  if (node.layers && node.layers.mask !== 1) return false;
  const ud = node.userData;
  if (ud && (ud.windSway || ud.dynamicNode || ud.walkableGround || ud.keepUnmerged)) return false;
  const mat = node.material;
  if (!mat || mat.isShaderMaterial || Array.isArray(mat)) return false;
  const geo = node.geometry;
  const posAttr = geo?.getAttribute?.("position");
  if (!posAttr) return false;
  if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) return false;
  const origVerts = geo.index ? geo.index.count : posAttr.count;
  return node.count * origVerts <= 6000;
}

function prepareTransformedGeo(THREE, origGeo, matrix) {
  const g = origGeo.index ? origGeo.toNonIndexed() : origGeo.clone();
  if (!g.getAttribute("normal")) {
    g.computeVertexNormals();
  }
  g.applyMatrix4(matrix);
  if (!g.getAttribute("uv")) {
    const posAttr = g.getAttribute("position");
    g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(posAttr.count * 2), 2));
  }
  return g;
}

function concatBucketGeometries(THREE, preparedGeos, totalVerts, hasColor, colorSize) {
  const posOut = new Float32Array(totalVerts * 3);
  const normOut = new Float32Array(totalVerts * 3);
  const uvOut = new Float32Array(totalVerts * 2);
  const colOut = hasColor ? new Float32Array(totalVerts * colorSize) : null;

  let vCursor = 0;
  for (let gIdx = 0; gIdx < preparedGeos.length; gIdx += 1) {
    const g = preparedGeos[gIdx];
    const pos = g.getAttribute("position");
    const norm = g.getAttribute("normal");
    const uv = g.getAttribute("uv");
    const col = hasColor ? g.getAttribute("color") : null;
    const count = pos.count;

    for (let i = 0; i < count; i += 1) {
      const pOff = (vCursor + i) * 3;
      posOut[pOff] = pos.getX(i);
      posOut[pOff + 1] = pos.getY(i);
      posOut[pOff + 2] = pos.getZ(i);

      normOut[pOff] = norm ? norm.getX(i) : 0;
      normOut[pOff + 1] = norm ? norm.getY(i) : 1;
      normOut[pOff + 2] = norm ? norm.getZ(i) : 0;

      if (uv) {
        const uOff = (vCursor + i) * 2;
        uvOut[uOff] = uv.getX(i);
        uvOut[uOff + 1] = uv.getY(i);
      }

      if (colOut) {
        const cOff = (vCursor + i) * colorSize;
        colOut[cOff] = col ? col.getX(i) : 1;
        colOut[cOff + 1] = col ? col.getY(i) : 1;
        colOut[cOff + 2] = col ? col.getZ(i) : 1;
        if (colorSize === 4) {
          colOut[cOff + 3] = col && col.itemSize === 4 ? col.getW(i) : 1;
        }
      }
    }

    vCursor += count;
    g.dispose();
  }

  const mergedGeo = new THREE.BufferGeometry();
  mergedGeo.setAttribute("position", new THREE.BufferAttribute(posOut, 3));
  mergedGeo.setAttribute("normal", new THREE.BufferAttribute(normOut, 3));
  mergedGeo.setAttribute("uv", new THREE.BufferAttribute(uvOut, 2));
  if (colOut) {
    mergedGeo.setAttribute("color", new THREE.BufferAttribute(colOut, colorSize));
  }
  mergedGeo.computeBoundingBox();
  mergedGeo.computeBoundingSphere();
  return mergedGeo;
}

export function mergeStaticSubtreeByMaterial(THREE, rootGroup, opts = {}) {
  const { exclude = null, skipPredicate = null, disposeMerged = true } = opts;
  if (!rootGroup) {
    return { mergedMeshes: [], removedCount: 0, savedDrawCalls: 0 };
  }

  const excludeSet = normalizeExcludeSet(exclude);
  rootGroup.updateMatrixWorld(true);
  const invRoot = rootGroup.matrixWorld.clone().invert();
  const relMat = new THREE.Matrix4();
  const baseWorld = new THREE.Matrix4();
  const tmpInstMat = new THREE.Matrix4();

  const geoRefCount = new Map();
  rootGroup.traverse((n) => {
    if (n.geometry) {
      geoRefCount.set(n.geometry, (geoRefCount.get(n.geometry) || 0) + 1);
    }
  });

  const buckets = new Map();
  function walk(node, isRoot) {
    if (shouldSkipSubtree(node, isRoot, excludeSet, skipPredicate)) return;
    if (isEligibleLeafMesh(node) || isEligibleStaticInstancedMesh(node)) {
      const castShadow = Boolean(node.castShadow);
      const receiveShadow = Boolean(node.receiveShadow);
      const mat = node.material;
      const key = `${getMaterialKey(mat)}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mat, castShadow, receiveShadow, meshes: [] };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(node);
    }
    const children = node.children;
    if (children && children.length > 0) {
      for (let i = 0; i < children.length; i += 1) {
        walk(children[i], false);
      }
    }
  }
  walk(rootGroup, true);

  const mergedMeshes = [];
  let removedCount = 0;

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length <= 1) continue;

    const preparedGeos = [];
    let totalVerts = 0;
    let hasColor = false;
    let colorSize = 3;

    for (let i = 0; i < bucket.meshes.length; i += 1) {
      const mesh = bucket.meshes[i];
      const origGeo = mesh.geometry;
      const pushPrepared = (g) => {
        const colAttr = g.getAttribute("color");
        if (colAttr) {
          hasColor = true;
          if (colAttr.itemSize === 4) colorSize = 4;
        }
        totalVerts += g.getAttribute("position").count;
        preparedGeos.push(g);
      };
      if (mesh.isInstancedMesh) {
        baseWorld.multiplyMatrices(invRoot, mesh.matrixWorld);
        for (let instIdx = 0; instIdx < mesh.count; instIdx += 1) {
          mesh.getMatrixAt(instIdx, tmpInstMat);
          relMat.multiplyMatrices(baseWorld, tmpInstMat);
          pushPrepared(prepareTransformedGeo(THREE, origGeo, relMat));
        }
      } else {
        relMat.multiplyMatrices(invRoot, mesh.matrixWorld);
        pushPrepared(prepareTransformedGeo(THREE, origGeo, relMat));
      }
    }

    if (totalVerts <= 0) {
      for (const g of preparedGeos) g.dispose();
      continue;
    }

    const mergedGeo = concatBucketGeometries(THREE, preparedGeos, totalVerts, hasColor, colorSize);
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.name = "static_merged_batch";
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    rootGroup.add(mergedMesh);
    mergedMeshes.push(mergedMesh);

    for (let i = 0; i < bucket.meshes.length; i += 1) {
      const mesh = bucket.meshes[i];
      const origGeo = mesh.geometry;
      mesh.parent?.remove(mesh);
      if (mesh.isInstancedMesh) {
        mesh.dispose?.();
      }
      removedCount += 1;

      const remaining = (geoRefCount.get(origGeo) || 1) - 1;
      geoRefCount.set(origGeo, remaining);
      if (disposeMerged && remaining <= 0 && !origGeo.userData?.keepUnmerged && !origGeo.userData?.sharedGeo) {
        origGeo.dispose?.();
      }
    }
  }

  const savedDrawCalls = Math.max(0, removedCount - mergedMeshes.length);
  return { mergedMeshes, removedCount, savedDrawCalls };
}

export function buildMergedHemisphereBatch(THREE, sourceGroups, existingGroup = null) {
  const group = existingGroup || new THREE.Group();
  if (existingGroup) {
    for (let i = existingGroup.children.length - 1; i >= 0; i -= 1) {
      const child = existingGroup.children[i];
      child.traverse?.((n) => {
        if (n.geometry && !n.geometry.userData?.sharedGeo) {
          n.geometry.dispose?.();
        }
      });
      existingGroup.remove(child);
    }
  }
  if (!Array.isArray(sourceGroups) || sourceGroups.length === 0) {
    return group;
  }

  const buckets = new Map();
  const walkSource = (node, isRoot) => {
    if (shouldSkipSubtree(node, isRoot, null, null)) return;
    if (isEligibleLeafMesh(node)) {
      const castShadow = Boolean(node.castShadow);
      const receiveShadow = Boolean(node.receiveShadow);
      const mat = node.material;
      const key = `${getMaterialKey(mat)}|${castShadow ? 1 : 0}|${receiveShadow ? 1 : 0}`;
      let bucket = buckets.get(key);
      if (!bucket) {
        bucket = { material: mat, castShadow, receiveShadow, meshes: [] };
        buckets.set(key, bucket);
      }
      bucket.meshes.push(node);
    }
    const children = node.children;
    if (children && children.length > 0) {
      for (let i = 0; i < children.length; i += 1) {
        walkSource(children[i], false);
      }
    }
  };

  for (let s = 0; s < sourceGroups.length; s += 1) {
    const src = sourceGroups[s];
    if (!src) continue;
    src.updateMatrixWorld(true);
    walkSource(src, true);
  }

  for (const bucket of buckets.values()) {
    if (bucket.meshes.length === 1) {
      const srcMesh = bucket.meshes[0];
      const origGeo = srcMesh.geometry;
      origGeo.userData = { ...origGeo.userData, sharedGeo: true };
      const single = new THREE.Mesh(origGeo, bucket.material);
      if (typeof srcMesh.matrixWorld?.decompose === "function") {
        srcMesh.matrixWorld.decompose(single.position, single.quaternion, single.scale);
      } else {
        single.applyMatrix4?.(srcMesh.matrixWorld);
      }
      single.castShadow = bucket.castShadow;
      single.receiveShadow = bucket.receiveShadow;
      single.frustumCulled = true;
      single.userData = { mergedChunkBatch: true };
      group.add(single);
      continue;
    }

    const preparedGeos = [];
    let totalVerts = 0;
    let hasColor = false;
    let colorSize = 3;
    for (let i = 0; i < bucket.meshes.length; i += 1) {
      const mesh = bucket.meshes[i];
      const g = prepareTransformedGeo(THREE, mesh.geometry, mesh.matrixWorld);
      const colAttr = g.getAttribute("color");
      if (colAttr) {
        hasColor = true;
        if (colAttr.itemSize === 4) colorSize = 4;
      }
      totalVerts += g.getAttribute("position").count;
      preparedGeos.push(g);
    }
    if (totalVerts <= 0) {
      for (const g of preparedGeos) g.dispose();
      continue;
    }

    const mergedGeo = concatBucketGeometries(THREE, preparedGeos, totalVerts, hasColor, colorSize);
    const mergedMesh = new THREE.Mesh(mergedGeo, bucket.material);
    mergedMesh.name = "static_hemisphere_batch";
    mergedMesh.castShadow = bucket.castShadow;
    mergedMesh.receiveShadow = bucket.receiveShadow;
    mergedMesh.frustumCulled = true;
    mergedMesh.userData = { mergedChunkBatch: true };
    group.add(mergedMesh);
  }

  return group;
}

export class ChunkGlobalPropInstancer {
  constructor(THREE, parentGroup, matPool) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.matPool = matPool;
    this.pools = new Map();
    this._dummy = new THREE.Object3D();
    this._combined = new THREE.Matrix4();
    this._lastSignature = "";
  }

  sync(items, signature = "") {
    if (signature && signature === this._lastSignature) return;
    this._lastSignature = signature;

    const grouped = new Map();
    if (Array.isArray(items)) {
      for (let i = 0; i < items.length; i += 1) {
        const it = items[i];
        if (!it || !it.proto || !Array.isArray(it.transforms) || it.transforms.length === 0) continue;
        const castShadow = Boolean(it.castShadow);
        const gKey = `${it.glbPath}|${castShadow ? 1 : 0}`;
        let entry = grouped.get(gKey);
        if (!entry) {
          entry = { glbPath: it.glbPath, proto: it.proto, castShadow, transforms: [] };
          grouped.set(gKey, entry);
        }
        for (let t = 0; t < it.transforms.length; t += 1) {
          entry.transforms.push(it.transforms[t]);
        }
      }
    }

    const activePoolKeys = new Set();
    const dummy = this._dummy;
    const combined = this._combined;

    for (const entry of grouped.values()) {
      const subGroups = bakeAndGroupGeometries(this.THREE, entry.proto, this.matPool, true);
      const count = entry.transforms.length;
      for (let subIdx = 0; subIdx < subGroups.length; subIdx += 1) {
        const sub = subGroups[subIdx];
        const poolKey = `${entry.glbPath}|${subIdx}|${entry.castShadow ? 1 : 0}`;
        activePoolKeys.add(poolKey);

        let pool = this.pools.get(poolKey);
        if (!pool || pool.capacity < count) {
          if (pool) {
            this.parentGroup.remove(pool.im);
            pool.im.dispose?.();
          }
          const capacity = Math.max(count, pool ? pool.capacity * 2 : 8);
          const im = new this.THREE.InstancedMesh(sub.geometry, sub.material, capacity);
          im.castShadow = entry.castShadow;
          im.receiveShadow = entry.castShadow;
          im.userData = { windSway: true, keepUnmerged: true };
          this.parentGroup.add(im);
          pool = { im, capacity };
          this.pools.set(poolKey, pool);
        }

        const im = pool.im;
        for (let i = 0; i < count; i += 1) {
          const [x, y, z, sx, yaw, sy, sz] = entry.transforms[i];
          dummy.position.set(x, y, z);
          dummy.rotation.set(0, yaw || 0, 0);
          dummy.scale.set(sx, sy ?? sx, sz ?? sx);
          dummy.updateMatrix();
          if (!sub.baked && sub.localMatrix) {
            combined.multiplyMatrices(dummy.matrix, sub.localMatrix);
            im.setMatrixAt(i, combined);
          } else {
            im.setMatrixAt(i, dummy.matrix);
          }
        }
        im.count = count;
        im.visible = count > 0;
        im.instanceMatrix.needsUpdate = true;
        im.computeBoundingSphere?.();
      }
    }

    for (const [poolKey, pool] of this.pools.entries()) {
      if (!activePoolKeys.has(poolKey)) {
        pool.im.count = 0;
        pool.im.visible = false;
      }
    }
  }
}

export function estimatePostProcessVramMB(internalW, internalH, isHalfFloat = true, hasDepthTex = true) {
  const w = Math.max(1, Math.floor(internalW || 1));
  const h = Math.max(1, Math.floor(internalH || 1));
  const bw = Math.max(1, Math.floor(w * 0.5));
  const bh = Math.max(1, Math.floor(h * 0.5));
  const colorBpp = 4 * (isHalfFloat ? 2 : 1);
  const depthBpp = hasDepthTex ? 4 : 0;
  const sceneBytes = w * h * (colorBpp + depthBpp);
  const halfResBytes = 3 * bw * bh * colorBpp;
  return Number(((sceneBytes + halfResBytes) / (1024 * 1024)).toFixed(2));
}
