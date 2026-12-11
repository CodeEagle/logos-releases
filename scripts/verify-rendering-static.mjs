#!/usr/bin/env node
/**
 * 言灵大陆 · 超写实微缩景观渲染管线静态门禁 (`scripts/verify-rendering-static.mjs`)
 *
 * 校验：
 * 1. `web-shell/index.html` 与全部 `web-shell/*.js` 存在、行数 <= 1000 且无第三方工作室/导演商标词；
 * 2. 全部 `web-shell/*.js` 通过 `node --check` ESM 语法检查；
 * 3. `.github/workflows/logos-source-ci.yml` 的 `shellFiles` 数组覆盖磁盘上的每一个 `web-shell/scene3d-*.js` 文件；
 * 4. `scene3d-diorama-post.js` 与 `scene3d-stylized.js` 内全部 GLSL 着色器模板 `{}` 与 `()` 括号平衡；
 * 5. `scene3d-diorama-post.js` 的 `sceneRt` 绝不将 `samples > 0` 与 `DepthTexture` 混用（防止 WebGL2 帧缓冲崩溃）。
 */

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, "..");
const webShellDir = join(repoRoot, "web-shell");
const ciWorkflowPath = join(repoRoot, ".github/workflows/logos-source-ci.yml");

const forbiddenBrandRe = new RegExp(
  [
    "\\u5409\\u535c\\u529b",
    "\\u5bab\\u5d0e\\u9a8f",
    "\\u65b0\\u6d77\\u8bda",
    "\\u7537\\u9e7f",
    "\\u4e45\\u77f3\\u8ba9",
    "ghib" + "li",
    "miya" + "zaki",
    "shin" + "kai",
  ].join("|"),
  "i",
);

// 1. 检查 index.html 与全部 web-shell/*.js 存在性、<= 1000 行上限及语法检查
const indexHtmlPath = join(webShellDir, "index.html");
assert.ok(existsSync(indexHtmlPath), "Missing web-shell/index.html");
const indexLines = readFileSync(indexHtmlPath, "utf8").split(/\r?\n/).length;
assert.ok(indexLines <= 1000, `web-shell/index.html exceeds 1000 lines (${indexLines})`);
assert.doesNotMatch(
  readFileSync(indexHtmlPath, "utf8"),
  forbiddenBrandRe,
  "web-shell/index.html must not contain third-party studio/director trademarks",
);

const jsFiles = readdirSync(webShellDir)
  .filter((name) => name.endsWith(".js"))
  .sort();
assert.ok(jsFiles.length >= 10, `Expected >= 10 JS modules in web-shell, found ${jsFiles.length}`);

for (const name of jsFiles) {
  const fullPath = join(webShellDir, name);
  const src = readFileSync(fullPath, "utf8");
  const lines = src.split(/\r?\n/).length;
  assert.ok(lines <= 1000, `web-shell/${name} exceeds 1000 lines (${lines})`);
  assert.doesNotMatch(src, forbiddenBrandRe, `web-shell/${name} must not contain third-party studio/director trademarks`);

  const chk = spawnSync(process.execPath, ["--check", fullPath], { encoding: "utf8" });
  assert.equal(chk.status, 0, `node --check failed for web-shell/${name}:\n${chk.stderr || chk.stdout}`);
}

// 2. 检查 logos-source-ci.yml 的 shellFiles 数组覆盖磁盘上的每一个 scene3d-*.js
assert.ok(existsSync(ciWorkflowPath), "Missing .github/workflows/logos-source-ci.yml");
const ciYaml = readFileSync(ciWorkflowPath, "utf8");
const shellFilesMatch = ciYaml.match(/const\s+shellFiles\s*=\s*\[([\s\S]*?)\];/);
assert.ok(shellFilesMatch, "Could not locate shellFiles array in .github/workflows/logos-source-ci.yml");

const listedShellFiles = new Set(
  Array.from(shellFilesMatch[1].matchAll(/"([^"]+)"/g), (m) => m[1]),
);
const scene3dFilesOnDisk = jsFiles.filter((name) => name.startsWith("scene3d-"));
for (const sf of scene3dFilesOnDisk) {
  assert.ok(
    listedShellFiles.has(sf),
    `logos-source-ci.yml shellFiles array is missing web-shell/${sf} (would 404 in CI/Pages!)`,
  );
}
for (const coreFile of [
  "index.html",
  "manifest.webmanifest",
  "virtual-stick.js",
  "logos-audio.js",
  "logos-speech.js",
  "logos-ambient.js",
]) {
  assert.ok(
    listedShellFiles.has(coreFile),
    `logos-source-ci.yml shellFiles array is missing web-shell/${coreFile}`,
  );
}
for (const sf of listedShellFiles) {
  assert.ok(!sf.toLowerCase().endsWith(".png"), `Binary PNG ${sf} must never be placed in UTF-8 shellFiles`);
}
assert.ok(existsSync(join(webShellDir, "ui-stick-compass.png")), "Missing web-shell/ui-stick-compass.png");
const ambientCatalogPath = join(webShellDir, "ambient/catalog.json");
assert.ok(existsSync(ambientCatalogPath), "Missing web-shell/ambient/catalog.json");
const ambientCatalog = JSON.parse(readFileSync(ambientCatalogPath, "utf8"));
for (const sid of [
  "lw_01_world_law_title",
  "lw_02_mistbridge_lantern_fest",
  "lw_03_edict_weaver_atelier",
  "lw_04_feihualing_moon_courtyard",
  "lw_05_wayfarer_medallion_portrait",
]) {
  assert.ok(ambientCatalog?.scenes?.[sid], `web-shell/ambient/catalog.json missing ${sid}`);
}
assert.match(ciYaml, /web-shell\/ambient/, "logos-source-ci.yml must stage web-shell/ambient directory");
const binaryIconsMatch = ciYaml.match(/for\s*\(\s*const\s+iconFile\s+of\s+\[([\s\S]*?)\]\s*\)/);
assert.ok(binaryIconsMatch && binaryIconsMatch[1].includes('"ui-stick-compass.png"'), "logos-source-ci.yml binary cpSync loop must include ui-stick-compass.png");
const speechLines = readFileSync(join(webShellDir, "logos-speech.js"), "utf8").split(/\r?\n/).length;
assert.ok(speechLines <= 350, `web-shell/logos-speech.js exceeds 350 lines (${speechLines})`);

// 3. 提取 JS 源码中的模板字符串片段，校验 GLSL 着色器的 {} 与 () 括号平衡
function collectTemplateSegments(src) {
  const segments = [];
  let i = 0;
  const n = src.length;

  function skipLineComment() {
    i += 2;
    while (i < n && src[i] !== "\n") i += 1;
  }
  function skipBlockComment() {
    i += 2;
    while (i < n && !(src[i] === "*" && src[i + 1] === "/")) i += 1;
    i += 2;
  }
  function skipQuoted(quote) {
    i += 1;
    while (i < n) {
      if (src[i] === "\\") { i += 2; continue; }
      if (src[i] === quote) { i += 1; break; }
      i += 1;
    }
  }
  function readTemplate() {
    const startLine = src.slice(0, i).split(/\r?\n/).length;
    i += 1; // skip opening backtick
    let rawText = "";
    while (i < n) {
      if (src[i] === "\\") {
        rawText += src.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (src[i] === "`") {
        i += 1;
        break;
      }
      if (src[i] === "$" && src[i + 1] === "{") {
        i += 2;
        let depth = 1;
        while (i < n && depth > 0) {
          const ch = src[i];
          if (ch === "'" || ch === '"') { skipQuoted(ch); continue; }
          if (ch === "`") { readTemplate(); continue; }
          if (ch === "/" && src[i + 1] === "/") { skipLineComment(); continue; }
          if (ch === "/" && src[i + 1] === "*") { skipBlockComment(); continue; }
          if (ch === "{") depth += 1;
          else if (ch === "}") depth -= 1;
          i += 1;
        }
        rawText += " ";
        continue;
      }
      rawText += src[i];
      i += 1;
    }
    segments.push({ line: startLine, text: rawText });
  }

  while (i < n) {
    const ch = src[i];
    if (ch === "'" || ch === '"') { skipQuoted(ch); continue; }
    if (ch === "`") { readTemplate(); continue; }
    if (ch === "/" && src[i + 1] === "/") { skipLineComment(); continue; }
    if (ch === "/" && src[i + 1] === "*") { skipBlockComment(); continue; }
    i += 1;
  }
  return segments;
}

function stripGlslComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n]*/g, "");
}

function checkBalancedPairs(text, label) {
  const cleaned = stripGlslComments(text);
  let curly = 0;
  let paren = 0;
  for (let k = 0; k < cleaned.length; k += 1) {
    const ch = cleaned[k];
    if (ch === "{") curly += 1;
    else if (ch === "}") curly -= 1;
    else if (ch === "(") paren += 1;
    else if (ch === ")") paren -= 1;
    assert.ok(curly >= 0, `${label}: unexpected closing '}'`);
    assert.ok(paren >= 0, `${label}: unexpected closing ')'`);
  }
  assert.equal(curly, 0, `${label}: unbalanced '{' / '}' (delta=${curly})`);
  assert.equal(paren, 0, `${label}: unbalanced '(' / ')' (delta=${paren})`);
}

const glslHintRe = /\b(void\s+main|gl_FragColor|gl_Position|uniform\s+|varying\s+|attribute\s+|#include\s*<|precision\s+(highp|mediump|lowp))/;
for (const shaderFile of ["scene3d-diorama-post.js", "scene3d-stylized.js"]) {
  const shaderPath = join(webShellDir, shaderFile);
  assert.ok(existsSync(shaderPath), `Missing web-shell/${shaderFile}`);
  const src = readFileSync(shaderPath, "utf8");
  const segments = collectTemplateSegments(src);
  let glslChecked = 0;
  for (const seg of segments) {
    if (glslHintRe.test(seg.text)) {
      checkBalancedPairs(seg.text, `${shaderFile}:${seg.line}`);
      glslChecked += 1;
    }
  }
  assert.ok(glslChecked >= 1, `Expected GLSL shader blocks in web-shell/${shaderFile}, found ${glslChecked}`);
}

// 4. WebGL2 安全红线：scene3d-diorama-post.js 中 sceneRt 绝不混用 samples > 0 与 DepthTexture
const dioramaPostSrc = readFileSync(join(webShellDir, "scene3d-diorama-post.js"), "utf8");
assert.ok(
  /DepthTexture/.test(dioramaPostSrc),
  "scene3d-diorama-post.js must wire THREE.DepthTexture for Depth Contact AO & Hybrid CoC",
);
assert.doesNotMatch(
  dioramaPostSrc,
  /samples\s*:\s*[1-9]\d*/,
  "scene3d-diorama-post.js must NEVER set samples > 0 when attaching DepthTexture to sceneRt",
);
assert.match(
  dioramaPostSrc,
  /samples\s*:\s*0\b/,
  "scene3d-diorama-post.js must explicitly set samples: 0 on sceneRt",
);

// 5. 角色材质与阴影防护：禁止 SkinnedMesh 接收自阴影闪烁，必须启用 cls: "c" 哑光手绘皮肤材质分支
const actorsSrc = readFileSync(join(webShellDir, "scene3d-actors.js"), "utf8");
const stylizedSrc = readFileSync(join(webShellDir, "scene3d-stylized.js"), "utf8");
assert.match(
  actorsSrc,
  /n\.receiveShadow\s*=\s*false[\s\S]*isCharacter\s*:\s*true/,
  "scene3d-actors.js must disable self receiveShadow and pass isCharacter: true",
);
assert.match(
  stylizedSrc,
  /cls\s*:\s*"c"/,
  "scene3d-stylized.js must define dedicated character PBR class 'c'",
);

console.log(
  `[rendering-static-gate] PASS: ${jsFiles.length} web-shell JS modules <= 1000 lines, node --check clean, CI shellFiles complete (${scene3dFilesOnDisk.length} scene3d-* modules), GLSL balanced, sceneRt samples=0 safe.`,
);
