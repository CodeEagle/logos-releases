#!/usr/bin/env node
/**
 * Safari / WebKit 极限调用栈门禁校验器 (`scripts/verify-safari-stack.mjs`)
 * 在 `node --stack-size=176` (KB) 下实例化真实 `pocketjs.wasm` + `app.qjbc` + `app.pak`，
 * 执行 `web_boot` + `web_present` + 连续 15 帧 `web_advance` / `web_present`（跨越异步水合与 3D 舞台帧），
 * 确保 Safari / iOS WebKit (~370 KB 原生 WASM 栈上限) 绝不触发 `Maximum call stack size exceeded`。
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

function encodePocketRecord(obj) {
  const parts = [];
  const pushU8 = (v) => parts.push(Buffer.from([v & 0xff]));
  const pushU32 = (v) => {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(v >>> 0, 0);
    parts.push(b);
  };
  const pushI64 = (v) => {
    const b = Buffer.alloc(8);
    b.writeUInt32LE(v >>> 0, 0);
    b.writeInt32LE(Math.floor(v / 4294967296), 4);
    parts.push(b);
  };
  const pushRaw = (buf) => {
    pushU32(buf.length);
    parts.push(buf);
  };
  const writeVal = (val) => {
    if (val === null || val === undefined) {
      pushU8(0);
      return;
    }
    if (typeof val === "boolean") {
      pushU8(val ? 2 : 1);
      return;
    }
    if (typeof val === "number") {
      pushU8(3);
      pushI64(val);
      return;
    }
    if (typeof val === "string") {
      pushU8(5);
      pushRaw(Buffer.from(val, "utf8"));
      return;
    }
    if (Array.isArray(val)) {
      pushU8(7);
      pushU32(val.length);
      for (const item of val) writeVal(item);
      return;
    }
    const keys = Object.keys(val);
    pushU8(8);
    pushU32(keys.length);
    for (const k of keys) {
      pushRaw(Buffer.from(k, "utf8"));
      writeVal(val[k]);
    }
  };
  pushU8(177);
  writeVal(obj);
  return Buffer.concat(parts);
}

const webDir = resolve(process.argv[2] || "build/web");
const guestDir = resolve(process.argv[3] || webDir);

const wasmBytes = readFileSync(`${webDir}/engine/pocketjs.wasm`);
const qjbc = readFileSync(`${guestDir}/app.qjbc`);
const pak = readFileSync(`${guestDir}/app.pak`);
const cfg = JSON.parse(readFileSync(`${webDir}/pocket.config.json`, "utf8"));

let nowUs = 1_000_000;
const { instance } = await WebAssembly.instantiate(wasmBytes, {
  env: { __rquickjs_host_now_us: () => nowUs },
  pocket_web_worker: { now_micros: () => nowUs, operation: () => -6 },
  pocket_wechat: { host_emit: () => 1 },
  pocket_web_mesh: { frame: () => 0 },
  pocket_web_text: { measure: () => 0, raster: () => 0 },
});

const ex = instance.exports;
const host = ex.web_create(440, 880, 2, 0, 0);
if (!host) throw new Error("web_create returned 0");

const check = (rc, label) => {
  if (rc === 0) return;
  let detail = "";
  try {
    const ptr = ex.web_result_ptr(host);
    const len = ex.web_result_len(host);
    if (ptr && len) {
      detail = Buffer.from(ex.memory.buffer, ptr, len).toString("utf8");
    }
  } catch {}
  throw new Error(`${label} failed (rc=${rc}): ${detail}`);
};

const withBytes = (buf, fn) => {
  const ptr = ex.web_alloc(buf.length);
  if (!ptr) throw new Error("web_alloc returned 0");
  new Uint8Array(ex.memory.buffer, ptr, buf.length).set(buf);
  try {
    return fn(ptr, buf.length);
  } finally {
    ex.web_free(ptr, buf.length);
  }
};

if (typeof ex.web_set_native_text === "function") {
  check(ex.web_set_native_text(host, 1), "web_set_native_text");
}
const appId = Buffer.from(String(cfg.id || cfg.appId || "com.codeeagle.logos"), "utf8");
const bindingGen = Number(cfg.bindingGeneration || cfg.metadata?.bindingGeneration || 12);
withBytes(appId, (p, l) => check(ex.web_set_identity(host, p, l, bindingGen), "web_set_identity"));
withBytes(qjbc, (qp, ql) =>
  withBytes(pak, (pp, pl) =>
    check(ex.web_boot(host, qp, ql, pp, pl, Number(cfg.tickHz || 60), 2), "web_boot"),
  ),
);
check(ex.web_present(host), "web_present_boot");

const neutralFacts = encodePocketRecord({
  buttons: 0,
  analog: 32896,
  rightAnalog: 32896,
  contacts: [],
  axisDeltas: [],
});
for (let frame = 0; frame < 15; frame += 1) {
  nowUs += 16_667;
  withBytes(neutralFacts, (fp, fl) =>
    check(ex.web_advance(host, fp, fl, 1), `web_advance_${frame}`),
  );
  check(ex.web_present(host), `web_present_${frame}`);
}
console.log(
  `[safari-stack-gate] PASS: web_boot + 15 frames succeeded within 176 KB stack (bindingGen=${bindingGen})!`,
);
