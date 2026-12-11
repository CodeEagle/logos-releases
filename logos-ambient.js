/**
 * 言灵大陆 · Wave 14 雕花框架轻量 VP9 WebM 锁镜动态底图双缓冲叠化宿主层 (`web-shell/logos-ambient.js`)
 *
 * 职责：
 * 1. 监听来自 PocketJS Guest `host-services.ts` 的可选 `scene3d.command` (`{ type: "ambient_scene", payload }`)、
 *    `logos.ambient.sync` 与 `scene3d.sync` 快照附带的 `ambientSceneId` / `medallionAmbientId`；
 * 2. 维护两路相互独立的 `<video muted loop playsinline>` 双缓冲通道：
 *    - `backdrop` 通道（`16:9`，承载 `lw_01` 浮空碑标题、`lw_02` 雾桥夜灯节、`lw_03` 言灵织法工坊、`lw_04` 飞花令月夜庭院）；
 *    - `medallion` 通道（`512x512` 圆形遮罩，承载 `lw_05` 异乡旅人慢眨眼对话半身像）；
 * 3. 通过 `./ambient/catalog.json` 预检可用资产（或运行时 `registerAssetOverride`），未部署 `.webm` 时绝不发起 404 请求，
 *    零开销回退底层 Three.js WebGL2 3D 山谷与手绘纹章；
 * 4. 在后台标签页 (`document.hidden`)、`eco` 极速省电画质、`prefers-reduced-motion: reduce` 与 `?visualProbe=1` 1:1 光学门禁采样期自动静默挂起。
 */

export const AMBIENT_SCENE_SPECS = Object.freeze({
  lw_01_world_law_title: Object.freeze({
    id: "lw_01_world_law_title",
    shortCode: "lw_01",
    slot: "backdrop",
    aspectRatio: "16:9",
    loopMode: "xfade",
    webm: "./ambient/lw_01_world_law_title.webm",
    mp4: "./ambient/lw_01_world_law_title.mp4",
  }),
  lw_02_mistbridge_lantern_fest: Object.freeze({
    id: "lw_02_mistbridge_lantern_fest",
    shortCode: "lw_02",
    slot: "backdrop",
    aspectRatio: "16:9",
    loopMode: "xfade",
    webm: "./ambient/lw_02_mistbridge_lantern_fest.webm",
    mp4: "./ambient/lw_02_mistbridge_lantern_fest.mp4",
  }),
  lw_03_edict_weaver_atelier: Object.freeze({
    id: "lw_03_edict_weaver_atelier",
    shortCode: "lw_03",
    slot: "backdrop",
    aspectRatio: "16:9",
    loopMode: "pingpong",
    webm: "./ambient/lw_03_edict_weaver_atelier.webm",
    mp4: "./ambient/lw_03_edict_weaver_atelier.mp4",
  }),
  lw_04_feihualing_moon_courtyard: Object.freeze({
    id: "lw_04_feihualing_moon_courtyard",
    shortCode: "lw_04",
    slot: "backdrop",
    aspectRatio: "16:9",
    loopMode: "xfade",
    webm: "./ambient/lw_04_feihualing_moon_courtyard.webm",
    mp4: "./ambient/lw_04_feihualing_moon_courtyard.mp4",
  }),
  lw_05_wayfarer_medallion_portrait: Object.freeze({
    id: "lw_05_wayfarer_medallion_portrait",
    shortCode: "lw_05",
    slot: "medallion",
    aspectRatio: "9:16",
    loopMode: "pingpong",
    webm: "./ambient/lw_05_wayfarer_medallion_portrait.webm",
    mp4: "./ambient/lw_05_wayfarer_medallion_portrait.mp4",
  }),
});

export function isKnownAmbientSceneId(sceneId) {
  return typeof sceneId === "string" && Object.prototype.hasOwnProperty.call(AMBIENT_SCENE_SPECS, sceneId);
}

/**
 * 归一化来自 `scene3d.command`、`logos.ambient.sync` 或 `scene3d.sync` 的场景状态。
 */
export function normalizeAmbientPayload(raw) {
  if (!raw || typeof raw !== "object") {
    return { primarySceneId: null, backdropSceneId: null, medallionSceneId: null };
  }
  const inner = raw.type === "ambient_scene" && raw.payload && typeof raw.payload === "object" ? raw.payload : raw;

  let backdropSceneId = isKnownAmbientSceneId(inner.backdropSceneId) ? inner.backdropSceneId : null;
  let medallionSceneId = isKnownAmbientSceneId(inner.medallionSceneId)
    ? inner.medallionSceneId
    : isKnownAmbientSceneId(inner.medallionAmbientId)
      ? inner.medallionAmbientId
      : null;

  const candidatePrimary = isKnownAmbientSceneId(inner.primarySceneId)
    ? inner.primarySceneId
    : isKnownAmbientSceneId(inner.ambientSceneId)
      ? inner.ambientSceneId
      : null;

  if (candidatePrimary) {
    const spec = AMBIENT_SCENE_SPECS[candidatePrimary];
    if (spec.slot === "backdrop" && !backdropSceneId) {
      backdropSceneId = candidatePrimary;
    } else if (spec.slot === "medallion" && !medallionSceneId) {
      medallionSceneId = candidatePrimary;
    }
  }
  if (backdropSceneId === "lw_01_world_law_title") {
    medallionSceneId = null;
  }

  return {
    primarySceneId: backdropSceneId || medallionSceneId || null,
    backdropSceneId,
    medallionSceneId,
  };
}

function appendVersionQuery(url, rev) {
  if (!url || !rev || /^(?:blob:|data:)/i.test(url)) return url;
  if (/[?&]v=/.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}v=${rev}`;
}

/**
 * 根据 catalog 可用性标记、运行时覆盖表与浏览器编码器支持能力选择零 404 播放源。
 */
export function selectPlayableAmbientUrl(sceneId, { catalogScenes = null, overrides = null, canPlayType = null, rev = "" } = {}) {
  if (!isKnownAmbientSceneId(sceneId)) return null;
  if (overrides && typeof overrides.get === "function" && overrides.has(sceneId)) {
    const customUrl = overrides.get(sceneId);
    return typeof customUrl === "string" && customUrl.length > 0 ? customUrl : null;
  }

  const entry = catalogScenes && typeof catalogScenes === "object" ? catalogScenes[sceneId] : null;
  if (!entry || typeof entry !== "object") return null;

  const checkMime = typeof canPlayType === "function" ? canPlayType : () => "probably";
  const vp9Support = String(checkMime('video/webm; codecs="vp9"') || checkMime("video/webm") || "");
  if (entry.available === true && typeof entry.webm === "string" && entry.webm.length > 0 && vp9Support !== "") {
    return appendVersionQuery(entry.webm, rev);
  }

  const h264Support = String(checkMime('video/mp4; codecs="avc1.42E01E"') || checkMime("video/mp4") || "");
  if (entry.mp4_available === true && typeof entry.mp4 === "string" && entry.mp4.length > 0 && h264Support !== "") {
    return appendVersionQuery(entry.mp4, rev);
  }
  return null;
}

function configureSilentLoopVideo(videoEl, className) {
  videoEl.className = className;
  videoEl.muted = true;
  videoEl.defaultMuted = true;
  videoEl.loop = true;
  videoEl.playsInline = true;
  videoEl.preload = "auto";
  videoEl.setAttribute?.("muted", "");
  videoEl.setAttribute?.("loop", "");
  videoEl.setAttribute?.("playsinline", "");
  videoEl.setAttribute?.("webkit-playsinline", "");
  videoEl.setAttribute?.("aria-hidden", "true");
  videoEl.style.opacity = "0";
  videoEl.style.zIndex = "1";
  return videoEl;
}

function releaseVideoDecoder(videoEl) {
  try {
    videoEl.pause?.();
    videoEl.removeAttribute?.("src");
    if ("src" in videoEl) videoEl.src = "";
    videoEl.load?.();
  } catch {
    // Ignore mock or detached media cleanup errors
  }
}

/**
 * 创建单通道双缓冲 `<video muted loop playsinline>` 零黑帧交叉叠化器。
 */
export function createDoubleBufferedVideoChannel({
  doc,
  container,
  videoClassName,
  fadeMs = 420,
  scheduleTimer = (fn, ms) => setTimeout(fn, ms),
  clearScheduledTimer = (id) => clearTimeout(id),
}) {
  const slotA = configureSilentLoopVideo(doc.createElement("video"), videoClassName);
  const slotB = configureSilentLoopVideo(doc.createElement("video"), videoClassName);
  container.appendChild(slotA);
  container.appendChild(slotB);

  const slots = [slotA, slotB];
  let frontIndex = 0;
  let activeSceneId = null;
  let activeUrl = null;
  let targetSceneId = null;
  let targetUrl = null;
  let transitionToken = 0;
  let cleanupTimer = null;
  let suspended = false;
  let pendingDisposeFn = null;

  function cancelPendingListeners() {
    if (pendingDisposeFn) {
      pendingDisposeFn();
      pendingDisposeFn = null;
    }
    if (cleanupTimer !== null) {
      clearScheduledTimer(cleanupTimer);
      cleanupTimer = null;
    }
  }

  function fadeOutAll() {
    cancelPendingListeners();
    transitionToken += 1;
    const token = transitionToken;
    targetSceneId = null;
    targetUrl = null;
    activeSceneId = null;
    activeUrl = null;
    container.classList?.remove?.("active");
    container.removeAttribute?.("data-scene-id");
    for (const v of slots) {
      v.style.opacity = "0";
      v.style.zIndex = "1";
    }
    cleanupTimer = scheduleTimer(() => {
      if (token !== transitionToken) return;
      cleanupTimer = null;
      for (const v of slots) releaseVideoDecoder(v);
    }, fadeMs + 40);
  }

  function switchTo(sceneId, srcUrl) {
    if (!sceneId || !srcUrl || suspended) {
      if (targetSceneId !== null || activeSceneId !== null) {
        fadeOutAll();
      }
      return { status: "idle", sceneId: null };
    }

    if (sceneId === targetSceneId && srcUrl === targetUrl) {
      const front = slots[frontIndex];
      if (activeSceneId === sceneId && front?.paused) {
        try {
          const p = front.play?.();
          if (p && typeof p.catch === "function") p.catch(() => {});
        } catch {}
      }
      return { status: activeSceneId === sceneId ? "playing" : "loading", sceneId };
    }

    cancelPendingListeners();
    transitionToken += 1;
    const token = transitionToken;
    targetSceneId = sceneId;
    targetUrl = srcUrl;

    const standbyIndex = activeSceneId === null ? frontIndex : 1 - frontIndex;
    const prevIndex = 1 - standbyIndex;
    const standby = slots[standbyIndex];
    const prev = slots[prevIndex];

    standby.muted = true;
    standby.loop = true;
    standby.playsInline = true;
    standby.style.opacity = "0";
    standby.style.zIndex = "2";
    if (prev && prev !== standby) {
      prev.style.zIndex = "1";
    }

    let settled = false;
    const commitCrossfade = () => {
      if (settled || token !== transitionToken) return;
      settled = true;
      cancelPendingListeners();
      frontIndex = standbyIndex;
      activeSceneId = sceneId;
      activeUrl = srcUrl;
      container.classList?.add?.("active");
      container.setAttribute?.("data-scene-id", sceneId);

      try {
        const playPromise = standby.play?.();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {});
        }
      } catch {}

      standby.style.opacity = "1";
      standby.style.zIndex = "2";
      if (prev && prev !== standby) {
        prev.style.opacity = "0";
        prev.style.zIndex = "1";
        cleanupTimer = scheduleTimer(() => {
          if (token !== transitionToken || frontIndex === prevIndex) return;
          cleanupTimer = null;
          releaseVideoDecoder(prev);
        }, fadeMs + 40);
      }
    };

    const handleDecodeError = () => {
      if (settled || token !== transitionToken) return;
      settled = true;
      cancelPendingListeners();
      releaseVideoDecoder(standby);
      if (activeSceneId === null) {
        targetSceneId = null;
        targetUrl = null;
        container.classList?.remove?.("active");
      }
    };

    const onReady = () => commitCrossfade();
    const onError = () => handleDecodeError();
    standby.addEventListener?.("loadeddata", onReady);
    standby.addEventListener?.("canplay", onReady);
    standby.addEventListener?.("error", onError);
    pendingDisposeFn = () => {
      standby.removeEventListener?.("loadeddata", onReady);
      standby.removeEventListener?.("canplay", onReady);
      standby.removeEventListener?.("error", onError);
    };

    standby.src = srcUrl;
    standby.load?.();

    if (typeof standby.readyState === "number" && standby.readyState >= 2) {
      commitCrossfade();
    }
    return { status: settled ? "playing" : "loading", sceneId };
  }

  function setSuspended(nextSuspended) {
    const flag = Boolean(nextSuspended);
    if (flag === suspended) return;
    suspended = flag;
    if (suspended) {
      for (const v of slots) {
        try { v.pause?.(); } catch {}
      }
    } else if (activeSceneId) {
      const front = slots[frontIndex];
      try {
        const p = front?.play?.();
        if (p && typeof p.catch === "function") p.catch(() => {});
      } catch {}
    }
  }

  function getDiagnostics() {
    return {
      frontIndex,
      activeSceneId,
      activeUrl,
      targetSceneId,
      targetUrl,
      suspended,
      transitionToken,
      slots: slots.map((v) => ({
        opacity: v.style?.opacity || "0",
        zIndex: v.style?.zIndex || "1",
        src: v.src || "",
        paused: Boolean(v.paused),
      })),
    };
  }

  function dispose() {
    fadeOutAll();
    cancelPendingListeners();
    for (const v of slots) releaseVideoDecoder(v);
  }

  return {
    slots,
    switchTo,
    fadeOutAll,
    setSuspended,
    getDiagnostics,
    dispose,
  };
}

/**
 * 创建挂载于 `#stage-wrap` 的言灵大陆双通道动态底图宿主控制器。
 */
export function createLogosAmbientController({
  stageWrap,
  rev = "",
  cacheMode = "default",
  doc = globalThis.document,
  win = globalThis.window,
  fetchImpl = globalThis.fetch,
  fadeMs = 420,
  scheduleTimer,
  clearScheduledTimer,
} = {}) {
  if (!stageWrap || !doc) {
    return null;
  }

  const root = doc.createElement("div");
  root.id = "ambient-backdrop-root";
  root.setAttribute?.("aria-hidden", "true");

  const backdropLayer = doc.createElement("div");
  backdropLayer.id = "ambient-backdrop-stage";
  backdropLayer.className = "ambient-backdrop-stage";

  const medallionLayer = doc.createElement("div");
  medallionLayer.id = "ambient-medallion-stage";
  medallionLayer.className = "ambient-medallion-stage";

  root.appendChild(backdropLayer);
  root.appendChild(medallionLayer);

  // 插入在 #scene3d 之后、#pocket 之前，确保严格处于 3D 视口之上且在透明抠像 HUD 画布之下
  const pocketCanvas = typeof stageWrap.querySelector === "function" ? stageWrap.querySelector("#pocket") : null;
  if (pocketCanvas && typeof stageWrap.insertBefore === "function") {
    stageWrap.insertBefore(root, pocketCanvas);
  } else {
    stageWrap.appendChild(root);
  }

  const probeVideo = doc.createElement("video");
  const canPlayType = (mime) => {
    try {
      return typeof probeVideo.canPlayType === "function" ? probeVideo.canPlayType(mime) : "probably";
    } catch {
      return "";
    }
  };

  const backdropChannel = createDoubleBufferedVideoChannel({
    doc,
    container: backdropLayer,
    videoClassName: "ambient-video-slot ambient-backdrop-video",
    fadeMs,
    ...(scheduleTimer ? { scheduleTimer } : {}),
    ...(clearScheduledTimer ? { clearScheduledTimer } : {}),
  });

  const medallionChannel = createDoubleBufferedVideoChannel({
    doc,
    container: medallionLayer,
    videoClassName: "ambient-video-slot ambient-medallion-video",
    fadeMs: Math.min(320, fadeMs),
    ...(scheduleTimer ? { scheduleTimer } : {}),
    ...(clearScheduledTimer ? { clearScheduledTimer } : {}),
  });

  const overrides = new Map();
  let catalogScenes = {};
  let catalogLoaded = false;
  let qualityMode = "auto";
  let desiredState = { primarySceneId: null, backdropSceneId: null, medallionSceneId: null };
  let lastCommandSeq = 0;

  const isReducedMotion = () =>
    Boolean(win?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);

  const isVisualProbeSuppressed = () =>
    Boolean(win?.__logosEnableVisualCapture && !win?.__logosForceAmbientInProbe);

  const shouldSuspendPlayback = () =>
    Boolean(doc.hidden) || qualityMode === "eco" || isReducedMotion() || isVisualProbeSuppressed();

  function applyDesiredState() {
    const blocked = qualityMode === "eco" || isReducedMotion() || isVisualProbeSuppressed();
    const suspendedNow = shouldSuspendPlayback();
    backdropChannel.setSuspended(Boolean(doc.hidden));
    medallionChannel.setSuspended(Boolean(doc.hidden));

    if (desiredState.primarySceneId) {
      root.setAttribute?.("data-ambient-primary", desiredState.primarySceneId);
    } else {
      root.removeAttribute?.("data-ambient-primary");
    }

    if (blocked) {
      backdropChannel.switchTo(null, null);
      medallionChannel.switchTo(null, null);
      root.classList?.toggle?.("ambient-active", false);
      return {
        ok: true,
        suppressed: true,
        desiredState,
      };
    }

    const backdropUrl = desiredState.backdropSceneId
      ? selectPlayableAmbientUrl(desiredState.backdropSceneId, {
          catalogScenes,
          overrides,
          canPlayType,
          rev,
        })
      : null;

    const medallionUrl = desiredState.medallionSceneId
      ? selectPlayableAmbientUrl(desiredState.medallionSceneId, {
          catalogScenes,
          overrides,
          canPlayType,
          rev,
        })
      : null;

    const bRes = backdropChannel.switchTo(desiredState.backdropSceneId, backdropUrl);
    const mRes = medallionChannel.switchTo(desiredState.medallionSceneId, medallionUrl);
    if (suspendedNow) {
      backdropChannel.setSuspended(true);
      medallionChannel.setSuspended(true);
    }
    root.classList?.toggle?.("ambient-active", Boolean(backdropUrl || medallionUrl));
    return {
      ok: true,
      suppressed: false,
      backdropStatus: bRes.status,
      medallionStatus: mRes.status,
      desiredState,
    };
  }

  async function loadCatalog(customCatalogUrl) {
    if (typeof fetchImpl !== "function") return catalogScenes;
    const url = customCatalogUrl || appendVersionQuery("./ambient/catalog.json", rev);
    try {
      const res = await fetchImpl(url, { cache: cacheMode });
      if (res && res.ok) {
        const parsed = await res.json();
        if (parsed && typeof parsed.scenes === "object" && parsed.scenes !== null) {
          catalogScenes = parsed.scenes;
          catalogLoaded = true;
          applyDesiredState();
        }
      }
    } catch {
      // Quiet fallback when running offline without ambient catalog
    }
    return catalogScenes;
  }

  const onVisibilityChange = () => {
    const hidden = Boolean(doc.hidden);
    backdropChannel.setSuspended(hidden);
    medallionChannel.setSuspended(hidden);
    if (!hidden) applyDesiredState();
  };
  doc.addEventListener?.("visibilitychange", onVisibilityChange);

  if (win?.__logosAmbientOverrides && typeof win.__logosAmbientOverrides === "object") {
    for (const [k, v] of Object.entries(win.__logosAmbientOverrides)) {
      if (isKnownAmbientSceneId(k) && typeof v === "string") overrides.set(k, v);
    }
  }

  void loadCatalog();

  return {
    root,
    loadCatalog,
    setCatalogScenes(nextScenes) {
      catalogScenes = nextScenes && typeof nextScenes === "object" ? nextScenes : {};
      catalogLoaded = true;
      return applyDesiredState();
    },
    registerAssetOverride(sceneId, url) {
      if (!isKnownAmbientSceneId(sceneId)) return false;
      if (url === null || url === undefined || url === "") {
        overrides.delete(sceneId);
      } else {
        overrides.set(sceneId, String(url));
      }
      applyDesiredState();
      return true;
    },
    setQualityMode(mode) {
      qualityMode = mode || "auto";
      return applyDesiredState();
    },
    syncFromPayload(payload) {
      if (payload && typeof payload.seq === "number") {
        if (payload.seq < lastCommandSeq) return { ok: true, stale: true };
        lastCommandSeq = payload.seq;
      }
      desiredState = normalizeAmbientPayload(payload);
      return applyDesiredState();
    },
    syncFromCommand(cmd) {
      if (!cmd || cmd.type !== "ambient_scene") return { ok: false };
      return this.syncFromPayload(cmd.payload);
    },
    syncFromSnapshot(snapshot) {
      if (!snapshot || typeof snapshot !== "object") return { ok: false };
      if (!("ambientSceneId" in snapshot) && !("medallionAmbientId" in snapshot)) {
        return { ok: false };
      }
      const next = normalizeAmbientPayload(snapshot);
      if (
        next.primarySceneId === desiredState.primarySceneId &&
        next.backdropSceneId === desiredState.backdropSceneId &&
        next.medallionSceneId === desiredState.medallionSceneId
      ) {
        return { ok: true, unchanged: true };
      }
      desiredState = next;
      return applyDesiredState();
    },
    unlock() {
      if (shouldSuspendPlayback()) return;
      applyDesiredState();
    },
    getDiagnostics() {
      return {
        catalogLoaded,
        qualityMode,
        desiredState,
        lastCommandSeq,
        suppressedByVisualProbe: isVisualProbeSuppressed(),
        backdrop: backdropChannel.getDiagnostics(),
        medallion: medallionChannel.getDiagnostics(),
      };
    },
    dispose() {
      doc.removeEventListener?.("visibilitychange", onVisibilityChange);
      backdropChannel.dispose();
      medallionChannel.dispose();
      root.remove?.();
    },
  };
}
