#!/usr/bin/env node
/**
 * 言灵大陆 · GitHub Actions 无头 Chromium WebGL2 3D 场景 1:1 视觉回归与移轴微缩光学门禁
 * (`scripts/verify-visual-regression.mjs`)
 */

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const webRoot = resolve(process.argv[2] || join(repoRoot, "dist-web"));
const outDir = resolve(process.argv[3] || join(repoRoot, "visual-regression-out"));
const profilePath = resolve(repoRoot, "docs/design_mockups/scene_optical_profile.json");

if (!existsSync(join(webRoot, "index.html"))) {
  console.error(`[visual-regression] Missing index.html in webRoot: ${webRoot}`);
  process.exit(1);
}
mkdirSync(outDir, { recursive: true });

function saveDataUrlPng(dataUrl, destPath) {
  const idx = String(dataUrl || "").indexOf(",");
  if (idx < 0) throw new Error(`Invalid PNG dataUrl for ${destPath}`);
  writeFileSync(destPath, Buffer.from(dataUrl.slice(idx + 1), "base64"));
}

async function captureMobileScreenshot(targetPage, destPath, resumeLoop = true) {
  await targetPage.evaluate(() => window.__logosVisualProbe?.setPauseAutoLoop?.(true));
  try {
    await targetPage.screenshot({ path: destPath });
  } finally {
    if (resumeLoop) {
      await targetPage.evaluate(() => window.__logosVisualProbe?.setPauseAutoLoop?.(false));
    }
  }
}

const port = 18923;
const pyServer = spawn(
  "python3",
  ["-m", "http.server", String(port), "--bind", "localhost", "--directory", webRoot],
  { stdio: "ignore" },
);

await new Promise((r) => setTimeout(r, 650));

const profile = JSON.parse(readFileSync(profilePath, "utf8"));
const { chromium } = await import("playwright");

function attachNetworkAudit(page) {
  const requests = [];
  const unversionedCoreRequests = [];
  let qjbcRequestCount = 0;
  let pakRequestCount = 0;
  let wasmRequestCount = 0;
  const corePattern = /\/(app\.qjbc|app\.pak|pocketjs\.wasm|pocket\.config\.json)(\?|$)/;
  page.on("request", (req) => {
    const url = req.url();
    const m = url.match(corePattern);
    if (!m) return;
    requests.push(url);
    const file = m[1];
    if (file === "app.qjbc") qjbcRequestCount += 1;
    else if (file === "app.pak") pakRequestCount += 1;
    else if (file === "pocketjs.wasm") wasmRequestCount += 1;
    if (!/[?&]v=[^&]+/.test(url)) {
      unversionedCoreRequests.push(url);
    }
  });
  return {
    getSummary: () => ({
      requests,
      unversionedCoreRequests,
      qjbcRequestCount,
      pakRequestCount,
      wasmRequestCount,
    }),
  };
}

const pageErrors = [];
const consoleWarnings = [];
const mobilePageErrors = [];
let browser = null;

try {
  browser = await chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });

  const context = await browser.newContext({
    viewport: { width: 1376, height: 768 },
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  page.on("pageerror", (err) => pageErrors.push(String(err?.message || err)));
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      const locUrl = msg.location?.()?.url || "";
      if (!txt.includes("favicon") && !locUrl.includes("anim_social.glb") && !txt.includes("anim_social.glb")) {
        pageErrors.push(txt);
      }
    } else if (msg.type() === "warning") {
      consoleWarnings.push(msg.text());
    }
  });
  const desktopAudit = attachNetworkAudit(page);

  const navStart = Date.now();
  await page.goto(`http://localhost:${port}/index.html?visualProbe=1`, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });

  await page.waitForFunction(
    () => {
      const ov = document.getElementById("boot-overlay");
      return Boolean(ov && ov.classList.contains("hidden") && window.__logosVisualProbe?.isReady?.());
    },
    undefined,
    { timeout: 45000 },
  );
  const wallBootMs = Date.now() - navStart;

  const hudDataUrl = await page.evaluate(() => window.__logosVisualProbe.captureHudComposite());
  saveDataUrlPng(hudDataUrl, join(outDir, "00_boot_gameplay_hud.png"));
  const bootMetrics = await page.evaluate(() => window.__logosVisualProbe.getMetrics());

  const viewTelemetry = {};
  const perfProbeTelemetry = {};
  const plates = profile.nano_banana2_master_plates;

  for (let i = 0; i < plates.length; i += 1) {
    const p = plates[i];
    const caravanOverride =
      p.id === "view_02_plaza_guild"
        ? { x: 4.8, y: 0, z: 19.6, yaw: -2.55, moving: false, isSilkTeaStop: false }
        : null;

    // 18 区光度/色度基线使用 aperture: "f11" 平直全焦，避免移轴散景干扰分区色度基线
    const snapMeta = await page.evaluate(
      async ({ cam, opt, caravan }) => {
        return await window.__logosVisualProbe.captureMasterView({
          eye: cam.eye,
          lookAt: cam.lookAt,
          fov: cam.fov,
          artStyle: opt.artStyle,
          hour: opt.hour,
          weather: opt.weather,
          uTime: opt.uTime,
          aperture: "f11",
          tiltShiftStrength: 0.0,
          warmupFrames: 2,
          caravanOverride: caravan,
          cleanFrame: true,
        });
      },
      { cam: p.camera, opt: p.optics, caravan: caravanOverride },
    );
    const prefix = String(i + 1).padStart(2, "0");
    const slug = p.id.replace(/^view_\d+_/, "");
    const fileName = `${prefix}_${slug}_render.png`;
    saveDataUrlPng(snapMeta.dataUrl, join(outDir, fileName));
    const { dataUrl: _unused, ...cleanMeta } = snapMeta;
    viewTelemetry[p.id] = { ...cleanMeta, file: fileName };

    if (p.id === "view_01_canal_hearth") {
      const perfV1 = await page.evaluate(() => window.__logosVisualProbe.runPerfProbe?.(10) || null);
      if (perfV1) perfProbeTelemetry.view_01_canal_hearth = perfV1;
    }
  }

  // 第 4 张：主视角 01 绕目标点水平环绕 +30° 视差验证帧（同样使用 f11 全焦）
  const p0 = plates[0];
  const dx = p0.camera.eye[0] - p0.camera.lookAt[0];
  const dz = p0.camera.eye[2] - p0.camera.lookAt[2];
  const rad = (30 * Math.PI) / 180;
  const rotEye = [
    p0.camera.lookAt[0] + dx * Math.cos(rad) + dz * Math.sin(rad),
    p0.camera.eye[1],
    p0.camera.lookAt[2] - dx * Math.sin(rad) + dz * Math.cos(rad),
  ];
  const yawSnap = await page.evaluate(
    async ({ eye, lookAt, fov, opt }) => {
      return await window.__logosVisualProbe.captureMasterView({
        eye,
        lookAt,
        fov,
        artStyle: opt.artStyle,
        hour: opt.hour,
        weather: opt.weather,
        uTime: opt.uTime,
        aperture: "f11",
        tiltShiftStrength: 0.0,
        warmupFrames: 2,
        cleanFrame: true,
      });
    },
    { eye: rotEye, lookAt: p0.camera.lookAt, fov: p0.camera.fov, opt: p0.optics },
  );
  saveDataUrlPng(yawSnap.dataUrl, join(outDir, "04_canal_parallax_yaw30.png"));

  // 第 5~7 张：移轴微缩景观对比矩阵（diorama_tiltshift_plates）
  const dioramaPlates = profile.diorama_tiltshift_plates || [];
  for (let i = 0; i < dioramaPlates.length; i += 1) {
    const dp = dioramaPlates[i];
    const snapMeta = await page.evaluate(
      async ({ cam, opt }) => {
        return await window.__logosVisualProbe.captureMasterView({
          eye: cam.eye,
          lookAt: cam.lookAt,
          fov: cam.fov,
          artStyle: opt.artStyle,
          hour: opt.hour,
          weather: opt.weather,
          uTime: opt.uTime,
          aperture: opt.aperture,
          warmupFrames: 2,
          cleanFrame: true,
        });
      },
      { cam: dp.camera, opt: dp.optics },
    );
    const fallbackName = `${String(i + 5).padStart(2, "0")}_${dp.id}.png`;
    const fileName = dp.outputFile || fallbackName;
    saveDataUrlPng(snapMeta.dataUrl, join(outDir, fileName));
    const { dataUrl: _unused, ...cleanMeta } = snapMeta;
    viewTelemetry[dp.id] = { ...cleanMeta, file: fileName, aperture: dp.optics.aperture };

    if (dp.id === "diorama_canal_f18") {
      const preMem = await page.evaluate(() => window.__logosVisualProbe.getMetrics().memory || null);
      const perfDiorama = await page.evaluate(() => window.__logosVisualProbe.runPerfProbe?.(10) || null);
      const postMem = await page.evaluate(() => window.__logosVisualProbe.getMetrics().memory || null);
      if (perfDiorama) {
        perfProbeTelemetry.diorama_canal_f18 = {
          ...perfDiorama,
          cycleMemDelta:
            preMem && postMem
              ? {
                  geometries: (postMem.geometries ?? 0) - (preMem.geometries ?? 0),
                  textures: (postMem.textures ?? 0) - (preMem.textures ?? 0),
                }
              : null,
        };
      }
    }
  }

  const postCycleMetrics = await page.evaluate(() => window.__logosVisualProbe.getMetrics());
  const preMem = bootMetrics?.memory || {};
  const postMem = postCycleMetrics?.memory || {};
  const memoryLeakDelta = {
    geometries: (postMem.geometries ?? 0) - (preMem.geometries ?? 0),
    textures: (postMem.textures ?? 0) - (preMem.textures ?? 0),
  };
  await context.close();

  // G9: 手机竖屏 (390×844, DPR=3, Touch) 真实点击进游戏 + 透明抠像 + 摇杆防遮挡 + 网络无重复无缓存投毒校验
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    userAgent:
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
  });
  const mobilePage = await mobileContext.newPage();
  mobilePage.on("pageerror", (err) => mobilePageErrors.push(String(err?.message || err)));
  mobilePage.on("console", (msg) => {
    if (msg.type() === "error") {
      const txt = msg.text();
      const locUrl = msg.location?.()?.url || "";
      if (!txt.includes("favicon") && !locUrl.includes("anim_social.glb") && !txt.includes("anim_social.glb")) {
        mobilePageErrors.push(txt);
      }
    }
  });
  const mobileAudit = attachNetworkAudit(mobilePage);

  await mobilePage.goto(`http://localhost:${port}/index.html?visualProbe=1`, {
    waitUntil: "domcontentloaded",
    timeout: 45000,
  });
  await mobilePage.waitForFunction(
    () => {
      const ov = document.getElementById("boot-overlay");
      return Boolean(ov && ov.classList.contains("hidden") && window.__logosVisualProbe?.isReady?.());
    },
    undefined,
    { timeout: 45000 },
  );
  await mobilePage.waitForTimeout(350);
  await captureMobileScreenshot(mobilePage, join(outDir, "08_mobile_390x844_boot.png"));

  const startBtnPt = await mobilePage.evaluate(() => {
    const p = document.getElementById("pocket");
    const ctx2d = p?.getContext?.("2d");
    if (!p || !ctx2d || p.width <= 0 || p.height <= 0) return { x: 195, y: 690 };
    const rect = p.getBoundingClientRect();
    const x0 = Math.floor(p.width * 0.15);
    const x1 = Math.floor(p.width * 0.85);
    const y0 = Math.floor(p.height * 0.45);
    const y1 = Math.floor(p.height * 0.92);
    const rw = x1 - x0;
    const rh = y1 - y0;
    const data = ctx2d.getImageData(x0, y0, rw, rh).data;
    // The full-width start CTA spans >50% of viewport width (unlike half-width language seal chips).
    const fullWidthRowsY = [];
    let bestRowSumX = 0;
    let bestRowCnt = 0;
    for (let yy = 0; yy < rh; yy += 2) {
      let minX = rw;
      let maxX = -1;
      let rowSx = 0;
      let rowCnt = 0;
      for (let xx = 0; xx < rw; xx += 2) {
        const idx = (yy * rw + xx) * 4;
        if (data[idx + 3] > 200 && data[idx] > 110 && data[idx + 1] < 55 && data[idx + 2] < 45) {
          if (xx < minX) minX = xx;
          if (xx > maxX) maxX = xx;
          rowSx += x0 + xx;
          rowCnt += 1;
        }
      }
      if (maxX - minX > p.width * 0.5 && rowCnt > 20) {
        fullWidthRowsY.push(y0 + yy);
        bestRowSumX += rowSx;
        bestRowCnt += rowCnt;
      }
    }
    if (fullWidthRowsY.length === 0 || bestRowCnt === 0) return { x: 195, y: 525 };
    const avgY = fullWidthRowsY.reduce((a, b) => a + b, 0) / fullWidthRowsY.length;
    const avgX = bestRowSumX / bestRowCnt;
    return {
      x: rect.left + (avgX / p.width) * rect.width,
      y: rect.top + (avgY / p.height) * rect.height,
    };
  });

  await mobilePage.mouse.click(startBtnPt.x, startBtnPt.y);
  await mobilePage.waitForFunction(
    () => Boolean(document.getElementById("virtual-stick-root")?.classList.contains("visible")),
    undefined,
    { timeout: 15000 },
  );
  await mobilePage.waitForTimeout(450);
  await mobilePage.evaluate(() => window.__logosVisualProbe?.advanceLiveFrames?.(16, 0.05));
  await captureMobileScreenshot(mobilePage, join(outDir, "09_mobile_390x844_ingame_hud.png"));

  const sampleHudCanvasMetrics = () => {
    const p = document.getElementById("pocket");
    const stick = document.getElementById("virtual-stick-root");
    const padEl = document.getElementById("vstick-pad");
    const actions = document.getElementById("vstick-actions");
    const ctx2d = p?.getContext?.("2d");
    const stickRect = (padEl || stick)?.getBoundingClientRect?.()?.toJSON?.() || null;
    const actionsRect = actions?.getBoundingClientRect?.()?.toJSON?.() || null;
    if (!p || !ctx2d || p.width <= 0 || p.height <= 0) {
      return {
        enteredGameplay: Boolean(stick?.classList.contains("visible")),
        pocketTransparentRatio: 0,
        centerWindowTransparentRatio: 0,
        stickRect,
        actionsRect,
        stickHudOverlapRatio: 1,
        topBandEdgeClipRatio: 1,
      };
    }
    const w = p.width;
    const h = p.height;
    const pRect = p.getBoundingClientRect();
    const img = ctx2d.getImageData(0, 0, w, h).data;

    let transp = 0;
    let totalGrid = 0;
    for (let gy = 0; gy < 120; gy += 1) {
      const yy = Math.min(h - 1, Math.floor(((gy + 0.5) / 120) * h));
      for (let gx = 0; gx < 60; gx += 1) {
        const xx = Math.min(w - 1, Math.floor(((gx + 0.5) / 60) * w));
        totalGrid += 1;
        if (img[(yy * w + xx) * 4 + 3] === 0) transp += 1;
      }
    }

    let cTransp = 0;
    let cTotal = 0;
    for (let gy = 0; gy < 50; gy += 1) {
      const yy = Math.min(h - 1, Math.floor((0.28 + ((gy + 0.5) / 50) * 0.34) * h));
      for (let gx = 0; gx < 50; gx += 1) {
        const xx = Math.min(w - 1, Math.floor((0.15 + ((gx + 0.5) / 50) * 0.7) * w));
        cTotal += 1;
        if (img[(yy * w + xx) * 4 + 3] === 0) cTransp += 1;
      }
    }

    let overlapOpaque = 0;
    let overlapTotal = 0;
    if (pRect.width > 0 && pRect.height > 0) {
      for (const boxRect of [stickRect, actionsRect]) {
        if (!boxRect || boxRect.width <= 0 || boxRect.height <= 0) continue;
        const sx0 = Math.max(0, Math.floor(((boxRect.left - pRect.left) / pRect.width) * w));
        const sx1 = Math.min(w, Math.ceil(((boxRect.right - pRect.left) / pRect.width) * w));
        const sy0 = Math.max(0, Math.floor(((boxRect.top - pRect.top) / pRect.height) * h));
        const sy1 = Math.min(h, Math.ceil(((boxRect.bottom - pRect.top) / pRect.height) * h));
        for (let yy = sy0; yy < sy1; yy += 2) {
          for (let xx = sx0; xx < sx1; xx += 2) {
            overlapTotal += 1;
            if (img[(yy * w + xx) * 4 + 3] > 180) overlapOpaque += 1;
          }
        }
      }
    }

    let edgeOpaque = 0;
    let edgeTotal = 0;
    const topMaxY = Math.floor(h * 0.24);
    for (let yy = 0; yy < topMaxY; yy += 2) {
      for (const xx of [1, w - 2]) {
        edgeTotal += 1;
        if (img[(yy * w + xx) * 4 + 3] > 180) edgeOpaque += 1;
      }
    }

    return {
      enteredGameplay: Boolean(stick?.classList.contains("visible")),
      pocketTransparentRatio: Number((transp / Math.max(1, totalGrid)).toFixed(4)),
      centerWindowTransparentRatio: Number((cTransp / Math.max(1, cTotal)).toFixed(4)),
      stickRect,
      actionsRect,
      stickHudOverlapRatio: overlapTotal > 0 ? Number((overlapOpaque / overlapTotal).toFixed(4)) : 1,
      topBandEdgeClipRatio: edgeTotal > 0 ? Number((edgeOpaque / edgeTotal).toFixed(4)) : 1,
    };
  };

  const mobileHudMetrics = await mobilePage.evaluate(sampleHudCanvasMetrics);

  // Locate and tap the bottom-right Portrait NPC Interact Card above #vstick-actions
  const npcCardPt = await mobilePage.evaluate(() => {
    const p = document.getElementById("pocket");
    const actions = document.getElementById("vstick-actions");
    const ctx2d = p?.getContext?.("2d");
    if (!p || !ctx2d || p.width <= 0 || p.height <= 0) return { x: 295, y: 695 };
    const rect = p.getBoundingClientRect();
    const actTop = actions?.getBoundingClientRect?.()?.top ?? rect.top + rect.height * 0.86;
    const yMax = Math.max(0, Math.min(p.height - 1, Math.floor(((actTop - rect.top - 4) / rect.height) * p.height)));
    const yMin = Math.max(0, Math.floor(yMax - p.height * 0.08));
    const xMin = Math.floor(p.width * 0.48);
    const xMax = Math.floor(p.width * 0.97);
    const rw = Math.max(1, xMax - xMin);
    const rh = Math.max(1, yMax - yMin);
    const data = ctx2d.getImageData(xMin, yMin, rw, rh).data;
    let sumX = 0;
    let sumY = 0;
    let cnt = 0;
    for (let yy = 0; yy < rh; yy += 2) {
      for (let xx = 0; xx < rw; xx += 2) {
        if (data[(yy * rw + xx) * 4 + 3] > 180) {
          sumX += xMin + xx;
          sumY += yMin + yy;
          cnt += 1;
        }
      }
    }
    if (cnt === 0) return { x: 295, y: 695 };
    return {
      x: rect.left + (sumX / cnt / p.width) * rect.width,
      y: rect.top + (sumY / cnt / p.height) * rect.height,
    };
  });

  await mobilePage.mouse.click(npcCardPt.x, npcCardPt.y);
  await mobilePage.waitForTimeout(450);
  await mobilePage.evaluate(() => window.__logosVisualProbe?.advanceLiveFrames?.(8, 0.05));
  await captureMobileScreenshot(mobilePage, join(outDir, "11_mobile_390x844_dialogue.png"));

  // Switch to 4th dock tab ("听音演武") to verify settled Mobile 3D Combat Arena
  await mobilePage.mouse.click(335, 815);
  await mobilePage.waitForFunction(
    () => !document.getElementById("virtual-stick-root")?.classList.contains("visible"),
    undefined,
    { timeout: 10000 },
  );
  await mobilePage.waitForTimeout(450);
  await mobilePage.evaluate(() => window.__logosVisualProbe?.advanceLiveFrames?.(16, 0.05));
  await captureMobileScreenshot(mobilePage, join(outDir, "10_mobile_390x844_combat.png"), true);
  const mobileCombatMetrics = await mobilePage.evaluate(sampleHudCanvasMetrics);

  // Switch to 2nd dock tab ("生活") to capture settled Mobile 390x844 Life Chronicle & Kitchen sheet
  await mobilePage.mouse.click(150, 815);
  await mobilePage.waitForTimeout(450);
  await mobilePage.evaluate(() => window.__logosVisualProbe?.advanceLiveFrames?.(8, 0.05));
  await captureMobileScreenshot(mobilePage, join(outDir, "12_mobile_390x844_life.png"), false);
  await mobileContext.close();

  const telemetryPayload = {
    capturedAt: new Date().toISOString(),
    wallBootMs,
    pageErrors,
    consoleWarningsCount: consoleWarnings.length,
    consoleWarningsSample: [...new Set(consoleWarnings)].slice(0, 10),
    bootMetrics,
    postCycleMetrics,
    memoryLeakDelta,
    perfProbe: perfProbeTelemetry,
    views: viewTelemetry,
    networkAudit: {
      desktop: desktopAudit.getSummary(),
      mobile: mobileAudit.getSummary(),
    },
    mobileHud: {
      ...mobileHudMetrics,
      bootFile: "08_mobile_390x844_boot.png",
      ingameFile: "09_mobile_390x844_ingame_hud.png",
      combatFile: "10_mobile_390x844_combat.png",
      dialogueFile: "11_mobile_390x844_dialogue.png",
      lifeFile: "12_mobile_390x844_life.png",
      combatMetrics: {
        topBandEdgeClipRatio: mobileCombatMetrics.topBandEdgeClipRatio,
        centerWindowTransparentRatio: mobileCombatMetrics.centerWindowTransparentRatio,
      },
      pageErrors: mobilePageErrors,
    },
  };
  writeFileSync(join(outDir, "probe_telemetry.json"), JSON.stringify(telemetryPayload, null, 2));
  const totalFrames = 2 + plates.length + dioramaPlates.length;
  console.log(
    `[visual-regression] Captured ${totalFrames} desktop frames + 5 mobile 390x844 HUD/dialogue/combat/life frames (wallBootMs=${wallBootMs}ms)`,
  );

  if (pageErrors.length > 0 || mobilePageErrors.length > 0) {
    console.error("[visual-regression] Uncaught page/console errors:", { pageErrors, mobilePageErrors });
    process.exit(1);
  }
} finally {
  await browser?.close?.();
  pyServer.kill("SIGTERM");
}

const pyRes = spawnSync(
  "python3",
  [resolve(__dirname, "visual_gate_metrics.py"), outDir, resolve(repoRoot, "docs/design_mockups")],
  { stdio: "inherit" },
);
if (pyRes.status !== 0) {
  process.exit(pyRes.status || 1);
}
