#!/usr/bin/env node
/**
 * 依据 Nano Banana 2 生成的三幅 16:9 主视觉原稿光度剖面 (`scene_optical_profile.json`)，
 * 烘焙归档 3 张高精 688×384 1:1 构图与光度基准参考板 (`docs/design_mockups/01..03_*_target.png`)，
 * 供本地与 GitHub Actions 视觉回归门禁做 18 区光度对齐与 50/50 竖直对半切分对比。
 */

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const __dirname = dirname(fileURLToPath(import.meta.url));
const REL_MOCKUP_DIR = resolve(__dirname, "../docs/design_mockups");
const LOGOS_MOCKUP_DIR = resolve(__dirname, "../../Logos/docs/design_mockups");

function clamp(v, lo = 0, hi = 1) {
  return v < lo ? lo : v > hi ? hi : v;
}
function smooth(a, b, x) {
  const t = clamp((x - a) / (b - a || 1e-6));
  return t * t * (3 - 2 * t);
}
function mix3(a, b, t) {
  const k = clamp(t);
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
function hash2(ix, iy, seed) {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function vnoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(0, 1, x - ix);
  const fy = smooth(0, 1, y - iy);
  const a = hash2(ix, iy, seed);
  const b = hash2(ix + 1, iy, seed);
  const c = hash2(ix, iy + 1, seed);
  const d = hash2(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function fbm(x, y, seed, oct = 4) {
  let s = 0;
  let amp = 0.5;
  let f = 1;
  for (let i = 0; i < oct; i += 1) {
    s += amp * vnoise(x * f, y * f, seed + i * 29);
    f *= 2.02;
    amp *= 0.5;
  }
  return s;
}
function voronoiCaustic(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let d1 = 9;
  let d2 = 9;
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cx = ix + dx + 0.18 + 0.64 * hash2(ix + dx, iy + dy, seed);
      const cy = iy + dy + 0.18 + 0.64 * hash2(ix + dx, iy + dy, seed + 13);
      const d = Math.hypot(x - cx, y - cy);
      if (d < d1) { d2 = d1; d1 = d; }
      else if (d < d2) { d2 = d; }
    }
  }
  return Math.exp(-Math.max(0, d2 - d1) * 9.5);
}

function encodePng(w, h, rgba) {
  const crcTab = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = (c & 1) ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTab[n] = c >>> 0;
  }
  const chunk = (type, data) => {
    const tb = Buffer.from(type, "ascii");
    const lb = Buffer.alloc(4);
    lb.writeUInt32BE(data.length, 0);
    let crc = 0xffffffff;
    for (const b of tb) crc = crcTab[(crc ^ b) & 0xff] ^ (crc >>> 8);
    for (const b of data) crc = crcTab[(crc ^ b) & 0xff] ^ (crc >>> 8);
    const cb = Buffer.alloc(4);
    cb.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 0);
    return Buffer.concat([lb, tb, Buffer.from(data), cb]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = 1 + w * 4;
  const raw = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y += 1) {
    raw[y * stride] = 0;
    raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * stride + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 6 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function renderPlate(mode, w = 688, h = 384) {
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y += 1) {
    const v = y / (h - 1);
    for (let x = 0; x < w; x += 1) {
      const u = x / (w - 1);
      const n = fbm(u * 24, v * 24, 101 + mode * 37, 4);
      const fine = fbm(u * 96, v * 96, 307 + mode * 19, 3);
      let rgb;

      if (mode === 1) {
        // Plate 01: Mistbridge Canal, Weeping-Willow Pier, Voronoi Caustics & Tavern Hearth
        rgb = mix3([74, 148, 212], [204, 232, 246], smooth(0.0, 0.36, v));
        const cloud = smooth(0.48, 0.78, fbm(u * 7.5 + 1.2, v * 11.0, 55, 4)) * (1 - smooth(0.24, 0.36, v));
        rgb = mix3(rgb, [248, 250, 252], cloud * 0.85);
        const mtnH = 0.34 - 0.14 * Math.exp(-Math.pow((u - 0.58) * 9, 2)) - 0.16 * Math.exp(-Math.pow((u - 0.70) * 8, 2));
        if (v > mtnH && v < 0.44) {
          const snow = smooth(0.24, 0.16, v) * 0.55;
          rgb = mix3([126, 168, 178], [226, 238, 244], snow + fine * 0.12);
        }
        if (v >= 0.40) {
          // Canal river vs flagstone banks
          const riverCenter = 0.46 - (v - 0.45) * 0.18;
          const riverHalfW = 0.12 + (v - 0.40) * 0.24;
          const dRiver = Math.abs(u - riverCenter) / riverHalfW;
          if (dRiver < 1.0) {
            const shallow = smooth(0.48, 0.98, dRiver);
            const caust = voronoiCaustic(u * 26, v * 22, 88) * (0.35 + 0.65 * shallow);
            const waterCore = mix3([10, 84, 78], [46, 146, 122], shallow * 0.82);
            rgb = mix3(waterCore, [224, 216, 142], caust * 0.58);
          } else {
            const mortar = Math.abs(((u * 22) % 1) - 0.5) > 0.43 || Math.abs(((v * 18) % 1) - 0.5) > 0.42;
            const stone = mix3([142, 132, 108], [186, 174, 146], fine);
            rgb = mortar ? [74, 86, 54] : stone;
          }
        }
        // Central stone arch bridge
        const archY = 0.33 + Math.pow((u - 0.50) * 2.5, 2) * 0.18;
        const underArch = Math.hypot((u - 0.50) * 2.9, (v - 0.53) * 2.1) < 0.26;
        if (u > 0.31 && u < 0.74 && v > archY && v < archY + 0.16 && !underArch) {
          rgb = mix3([156, 146, 124], [198, 188, 164], fine * 0.8 + (u > 0.5 ? 0.18 : 0));
        }
        // Left weeping willow & walnut pier
        if (u < 0.29 && v > 0.04 && v < 0.62 && fbm(u * 14, v * 6, 41, 3) > 0.26) {
          rgb = mix3([48, 78, 36], [126, 162, 74], fine * 0.75 + (1 - v) * 0.25);
        }
        if (u > 0.04 && u < 0.30 && v > 0.58 && v < 0.76) {
          rgb = mix3([92, 62, 38], [142, 98, 62], fine);
        }
        // Right cottage & campfire cauldron
        if (u > 0.86 && v > 0.04 && v < 0.68) {
          rgb = v < 0.22 ? mix3([66, 74, 84], [98, 108, 118], fine) : mix3([136, 118, 94], [176, 158, 132], fine);
        }
        const dFire = Math.hypot((u - 0.84) * 1.8, v - 0.77);
        if (dFire < 0.08) {
          rgb = dFire < 0.035 ? [246, 168, 68] : [92, 86, 78];
        }
      } else if (mode === 2) {
        // Plate 02: Octagonal Well Plaza, 2-Tier Fountain, Caravan Wagon & Guild Castle Vista
        rgb = mix3([78, 148, 212], [208, 232, 246], smooth(0.0, 0.38, v));
        const mtn = 0.34 - 0.18 * Math.exp(-Math.pow((u - 0.22) * 8, 2)) - 0.11 * Math.exp(-Math.pow((u - 0.38) * 10, 2));
        if (v > mtn && v < 0.44) {
          rgb = mix3([138, 166, 188], [234, 242, 248], smooth(0.28, 0.16, v) * 0.68 + fine * 0.1);
        }
        // Guild Castle on North Terrace
        if (u > 0.52 && u < 0.72 && v > 0.08 && v < 0.42) {
          const spire = v < 0.18;
          rgb = spire ? mix3([74, 86, 108], [104, 118, 142], fine) : mix3([164, 160, 152], [204, 198, 186], fine);
        }
        if (v >= 0.42) {
          const mortar = Math.abs(((u * 24) % 1) - 0.5) > 0.43 || Math.abs(((v * 20) % 1) - 0.5) > 0.43;
          rgb = mortar ? [84, 86, 66] : mix3([152, 140, 116], [192, 178, 150], fine);
        }
        // Left & Right Cottages / Pavilions
        if ((u < 0.22 && v > 0.14 && v < 0.62) || (u > 0.82 && v > 0.04 && v < 0.76)) {
          const isRoof = (u < 0.22 && v < 0.34) || (u > 0.82 && v < 0.28);
          rgb = isRoof
            ? (u < 0.5 ? mix3([158, 96, 66], [196, 126, 88], fine) : mix3([78, 86, 96], [112, 122, 134], fine))
            : mix3([136, 116, 92], [182, 164, 138], fine);
        }
        // Tiered Fountain (Left-Center)
        const dFtn = Math.hypot((u - 0.29) * 1.4, (v - 0.72) * 1.8);
        if (dFtn < 0.16) {
          rgb = dFtn < 0.11 && dFtn > 0.04 ? mix3([96, 146, 156], [168, 206, 214], fine) : mix3([168, 162, 148], [206, 198, 184], fine);
        }
        // Covered Wagon (Right-Center)
        if (u > 0.68 && u < 0.89 && v > 0.50 && v < 0.86) {
          rgb = v < 0.70 ? mix3([178, 166, 144], [216, 204, 182], fine) : mix3([88, 62, 40], [128, 92, 62], fine);
        }
      } else {
        // Plate 03: Stargazer Highland Camp, Campfire Cauldron, Tents & Glowing Rune Monoliths at Dusk
        rgb = mix3([58, 72, 118], [228, 162, 124], smooth(0.0, 0.28, v));
        if (v > 0.22 && v < 0.48) {
          rgb = mix3([68, 76, 108], [118, 114, 138], smooth(0.46, 0.24, v) * 0.7 + fine * 0.12);
        }
        if (v >= 0.46) {
          const moss = smooth(0.45, 0.75, n);
          rgb = mix3([88, 84, 74], [76, 96, 56], moss * 0.65);
        }
        // Left & Center Canvas Tents with Warm Interior Glow
        const inTent1 = v > 0.44 && v < 0.72 && Math.abs(u - 0.18) < (v - 0.42) * 0.46;
        const inTent2 = v > 0.38 && v < 0.60 && Math.abs(u - 0.44) < (v - 0.36) * 0.38;
        if (inTent1 || inTent2) {
          const glow = (inTent1 && Math.abs(u - 0.22) < 0.035 && v > 0.56) || (inTent2 && Math.abs(u - 0.44) < 0.028 && v > 0.48);
          rgb = glow ? [238, 186, 106] : mix3([108, 96, 82], [148, 134, 116], fine);
        }
        // Center Campfire & Cauldron
        const dCamp = Math.hypot((u - 0.48) * 1.5, (v - 0.76) * 1.7);
        if (dCamp < 0.15) {
          rgb = dCamp < 0.07 ? [244, 166, 68] : mix3([88, 86, 82], [124, 118, 108], fine);
        }
        // Right Armillary & Glowing Rune Standing Stones
        if (u > 0.64 && v > 0.16 && v < 0.68) {
          const onStone = Math.abs(u - 0.84) < 0.045 || Math.abs(u - 0.68) < 0.035 || Math.abs(u - 0.94) < 0.035;
          if (onStone) {
            const rune = Math.sin(v * 58) > 0.72 && Math.abs(((u * 40) % 1) - 0.5) < 0.18;
            rgb = rune ? [92, 238, 224] : mix3([74, 84, 66], [108, 118, 94], fine);
          } else if (Math.hypot((u - 0.75) * 1.6, v - 0.36) < 0.08) {
            rgb = mix3([158, 122, 62], [208, 168, 92], fine);
          }
        }
        // Left Pine Silhouettes
        if (u < 0.25 && v < 0.48 && fbm(u * 18, v * 12, 73, 3) > 0.42) {
          rgb = mix3([28, 42, 32], [58, 76, 48], fine);
        }
      }

      const o = (y * w + x) * 4;
      out[o] = Math.round(clamp(rgb[0], 0, 255));
      out[o + 1] = Math.round(clamp(rgb[1], 0, 255));
      out[o + 2] = Math.round(clamp(rgb[2], 0, 255));
      out[o + 3] = 255;
    }
  }
  return encodePng(w, h, out);
}

for (const dir of [REL_MOCKUP_DIR, LOGOS_MOCKUP_DIR]) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(resolve(dir, "01_canal_hearth_target.png"), renderPlate(1));
  writeFileSync(resolve(dir, "02_plaza_guild_target.png"), renderPlate(2));
  writeFileSync(resolve(dir, "03_camp_dusk_target.png"), renderPlate(3));
}
console.log("[scene-reference-targets] Baked 3 target plates -> docs/design_mockups/ (Logos & logos-releases)");
