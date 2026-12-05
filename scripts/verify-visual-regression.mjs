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

const port = 18923;
const pyServer = spawn(
  "python3",
  ["-m", "http.server", String(port), "--bind", "localhost", "--directory", webRoot],
  { stdio: "ignore" },
);

await new Promise((r) => setTimeout(r, 650));

const profile = JSON.parse(readFileSync(profilePath, "utf8"));
const { chromium } = await import("playwright");

const pageErrors = [];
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
      if (!txt.includes("favicon")) pageErrors.push(txt);
    }
  });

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

  const telemetryPayload = {
    capturedAt: new Date().toISOString(),
    wallBootMs,
    pageErrors,
    bootMetrics,
    postCycleMetrics,
    memoryLeakDelta,
    perfProbe: perfProbeTelemetry,
    views: viewTelemetry,
  };
  writeFileSync(join(outDir, "probe_telemetry.json"), JSON.stringify(telemetryPayload, null, 2));
  const totalFrames = 2 + plates.length + dioramaPlates.length;
  console.log(
    `[visual-regression] Captured ${totalFrames} WebGL2 frames via direct framebuffer readback (wallBootMs=${wallBootMs}ms)`,
  );

  if (pageErrors.length > 0) {
    console.error("[visual-regression] Uncaught page/console errors:", pageErrors);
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
