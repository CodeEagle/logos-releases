/**
 * 言灵大陆 · 16 区块立体城邦流式加载、多建筑街坊群落、旋转风车水车、暖黄窗光与草甸流萤引擎 (`web-shell/scene3d-chunks.js`)
 *
 * 核心特性：
 * 1. **16 区块高密度奇幻城邦 (`64m × 64m`, `CHUNK_SIZE = 16m`)**：
 *    每个区块独立编排主地标与街坊附属民居/工坊/箭塔/城墙群落、木桶货箱推车围栏等市井陈设、
 *    混合橡树/苍松/灌木花丛/运河睡莲，以及风车扇叶与水车转轮实时旋转动画；
 * 2. **严格 `1.65x` 预加载 / `2.0x` 滞回卸载 + 共享 KayKit 调色板零冗余按需懒加载**；
 * 3. **多屋舍傍晚暖黄窗光 (`SharedWarmWindowKit`) + 夜间草甸萤火虫 GPU 粒子群 (`SharedFireflyKit`)**；
 * 4. **万物真名 3D 秘境碑 (`MysteryAltarsManager`)**：支持 3D 点选与解封金青圣环绽放特效。
 */

import { addInstancedProto } from "./scene3d-actors.js";
import { createStylizedWaterMesh } from "./scene3d-stylized.js";

const CHUNK_SIZE = 16;
const GRID_MIN = -2;
const GRID_MAX = 1;

/**
 * 16 区块立体城镇街坊蓝图：
 * - `buildings`: `[glb, x, z, scale, yaw, hasWarmWindow?]`（首栋在含 `districtId` 时挂载街区点击射线）
 * - `props`: `{ [glb]: [[x, y, z, scale, yaw], ...] }`（区块内自动 `InstancedMesh` 合批渲染）
 */
const CHUNK_LANDMARK_SPECS = {
  "0,1": {
    districtId: "south_gate",
    buildings: [
      ["world/south_gate.glb", 0, 22.8, 1.42, 0, false],
      ["world/wall_straight.glb", -4.8, 22.8, 2.2, 0, false],
      ["world/wall_straight.glb", 4.8, 22.8, 2.2, 0, false],
      ["world/wall_straight.glb", -8.8, 22.8, 2.2, 0, false],
      ["world/wall_straight.glb", 8.8, 22.8, 2.2, 0, false],
      ["world/tower_yellow.glb", -11.2, 22.8, 2.95, 0.15, true],
      ["world/tower_yellow.glb", 11.2, 22.8, 2.95, -0.15, true],
      ["world/barracks_blue.glb", 6.2, 18.4, 2.85, -1.25, true],
    ],
    props: {
      "world/weaponrack.glb": [[4.2, 0, 19.6, 2.8, -0.8], [-4.2, 0, 20.4, 2.8, 0.8]],
      "world/barrel.glb": [[4.6, 0, 17.2, 2.6, 0.2], [-4.5, 0, 21.4, 2.5, 1.1]],
      "world/tree_oak.glb": [[8.6, 0, 26.2, 1.25, 0.5], [-7.8, 0, 26.4, 1.2, 2.1]],
      "world/bush_green.glb": [[3.6, 0, 24.4, 1.8, 0.3], [-3.6, 0, 24.4, 1.7, 1.4], [7.8, 0, 15.8, 1.6, 0.9]],
    },
  },
  "0,0": {
    districtId: "well_plaza",
    buildings: [
      ["world/well_plaza.glb", 0, 8.0, 2.95, 0, false],
      ["world/home_yellow_b.glb", 6.3, 7.6, 3.35, -1.55, true],
      ["world/home_wayfarer.glb", -6.1, 11.8, 3.45, 1.35, true],
      ["world/home_red_a.glb", 5.9, 13.2, 3.3, -1.85, true],
      ["world/chest_gold.glb", -3.8, 10.9, 0.82, 0.65, false],
    ],
    props: {
      "world/barrel.glb": [[4.8, 0, 6.5, 2.5, 0.4], [-4.8, 0, 12.6, 2.6, 1.2]],
      "world/crate_big.glb": [[4.9, 0, 12.4, 2.5, 0.7], [-5.2, 0, 6.6, 2.4, 0.2]],
      "world/waterlily.glb": [[-5.6, -0.2, 2.1, 3.6, 0.4], [5.8, -0.2, 2.2, 3.4, 1.7]],
      "world/tree_oak.glb": [[7.2, 0, 10.6, 1.12, 0.8], [-7.0, 0, 6.4, 1.08, 2.4]],
      "world/bush_green.glb": [[4.6, 0, 10.4, 1.65, 0.5], [-4.7, 0, 9.2, 1.6, 1.9], [3.6, 0, 14.6, 1.75, 0.2]],
    },
  },
  "1,0": {
    districtId: "east_market",
    buildings: [
      ["world/market_yue.glb", 13.6, 11.2, 3.35, -0.38, true],
      ["world/home_yellow_b.glb", 19.8, 7.8, 3.45, -1.65, true],
      ["world/home_yellow_a.glb", 20.2, 13.4, 3.35, -2.25, true],
      ["world/home_red_a.glb", 25.4, 9.8, 3.25, -1.5, true],
    ],
    props: {
      "world/crate_big.glb": [[17.2, 0, 4.2, 2.7, 0.3], [17.8, 0, 4.5, 2.4, 1.1], [11.2, 0, 12.6, 2.6, 0.5]],
      "world/barrel.glb": [[16.4, 0, 4.3, 2.6, 0.8], [18.2, 0, 9.8, 2.6, 0.2], [15.4, 0, 13.2, 2.5, 1.6]],
      "world/wheelbarrow.glb": [[15.2, 0, 5.4, 2.9, -0.6]],
      "world/waterlily.glb": [[22.4, -0.2, 2.1, 3.8, 0.9], [23.5, -0.2, 1.8, 3.2, 2.1], [9.2, -0.2, 2.2, 3.5, 0.3]],
      "world/tree_oak.glb": [[23.8, 0, 5.8, 1.18, 1.1], [26.5, 0, 14.2, 1.25, 2.5]],
      "world/bush_green.glb": [[21.8, 0, 10.8, 1.7, 0.4], [18.2, 0, 14.8, 1.8, 1.5]],
    },
  },
  "-1,0": {
    districtId: "tavern",
    buildings: [
      ["world/tavern_red.glb", -12.6, 11.4, 3.55, 0.42, true],
      ["world/home_yellow_a.glb", -6.8, 12.8, 3.2, 2.45, true],
      ["world/home_wayfarer.glb", -15.4, 14.6, 3.25, 0.95, true],
    ],
    props: {
      "world/fence_wood.glb": [[-9.2, 0, 11.4, 1.9, 0], [-9.2, 0, 13.6, 1.9, 0], [-14.8, 0, 7.6, 1.9, 1.57]],
      "world/barrel.glb": [[-10.2, 0, 10.6, 2.8, 0.3], [-10.6, 0, 11.2, 2.6, 1.2], [-8.2, 0, 4.1, 2.6, 0.7]],
      "world/crate_big.glb": [[-8.8, 0, 4.2, 2.5, 0.4]],
      "world/waterlily.glb": [[-11.8, -0.2, 2.1, 3.6, 0.8], [-12.8, -0.2, 1.9, 3.1, 2.2]],
      "world/tree_oak.glb": [[-5.6, 0, 6.6, 1.08, 0.6], [-15.2, 0, 11.2, 1.15, 1.9]],
      "world/bush_green.glb": [[-7.4, 0, 10.6, 1.65, 0.3], [-13.8, 0, 6.8, 1.7, 1.2]],
    },
  },
  "-2,1": {
    districtId: "blacksmith",
    buildings: [
      ["world/blacksmith_red.glb", -18.4, 19.6, 3.6, 0.58, true],
      ["world/home_wayfarer.glb", -23.6, 16.8, 3.45, 1.25, true],
      ["world/lumbermill_green.glb", -23.8, 23.4, 3.15, 0.85, true],
    ],
    props: {
      "world/weaponrack.glb": [[-16.2, 0, 19.2, 3.0, 0.5], [-20.8, 0, 17.6, 2.9, 1.1]],
      "world/barrel.glb": [[-21.2, 0, 20.6, 2.7, 0.4], [-17.4, 0, 21.8, 2.6, 1.5]],
      "world/crate_big.glb": [[-21.8, 0, 21.4, 2.7, 0.9]],
      "world/fence_stone.glb": [[-20.6, 0, 14.4, 2.1, 1.57], [-23.0, 0, 14.4, 2.1, 1.57]],
      "world/tree_oak.glb": [[-27.2, 0, 19.8, 1.3, 0.7], [-20.4, 0, 27.2, 1.22, 2.2]],
      "world/tree_pine.glb": [[-27.4, 0, 26.2, 1.35, 1.4]],
      "world/bush_green.glb": [[-19.2, 0, 23.6, 1.75, 0.6], [-25.6, 0, 15.6, 1.8, 1.8]],
    },
  },
  "-1,1": {
    buildings: [
      ["world/windmill_yellow.glb", -10.2, 22.8, 3.85, 0.45, true],
      ["world/home_yellow_a.glb", -14.2, 25.6, 3.35, 0.75, true],
      ["world/grain_field.glb", -6.6, 22.6, 2.15, 0.2, false],
      ["world/grain_field.glb", -10.8, 18.4, 2.05, -0.35, false],
    ],
    props: {
      "world/fence_wood.glb": [[-6.8, 0, 19.8, 2.0, 1.57], [-9.2, 0, 16.4, 2.0, 1.57], [-12.8, 0, 20.4, 2.0, 0.3]],
      "world/wheelbarrow.glb": [[-8.4, 0, 21.2, 2.9, 0.9]],
      "world/barrel.glb": [[-12.2, 0, 23.6, 2.6, 0.4]],
      "world/tree_oak.glb": [[-14.8, 0, 28.2, 1.25, 0.9], [-5.4, 0, 26.8, 1.18, 2.1]],
      "world/bush_green.glb": [[-8.2, 0, 25.4, 1.75, 0.5], [-13.2, 0, 17.8, 1.65, 1.7]],
    },
  },
  "1,1": {
    buildings: [
      ["world/lumbermill_green.glb", 19.6, 22.6, 3.35, -0.65, true],
      ["world/home_red_a.glb", 14.8, 19.6, 3.35, -0.85, true],
      ["world/home_yellow_b.glb", 23.8, 17.8, 3.3, -1.45, true],
    ],
    props: {
      "world/fence_wood.glb": [[16.8, 0, 16.8, 2.0, 1.57], [19.2, 0, 16.8, 2.0, 1.57]],
      "world/crate_big.glb": [[17.6, 0, 21.6, 2.6, 0.4], [21.8, 0, 20.4, 2.5, 1.1]],
      "world/wheelbarrow.glb": [[16.8, 0, 20.6, 2.8, -0.5]],
      "world/tree_oak.glb": [[25.6, 0, 24.8, 1.32, 0.6], [15.4, 0, 25.8, 1.24, 1.8], [26.8, 0, 16.8, 1.2, 2.7]],
      "world/bush_green.glb": [[13.2, 0, 22.4, 1.8, 0.4], [22.4, 0, 25.2, 1.75, 1.6]],
    },
  },
  "-2,0": {
    buildings: [
      ["world/home_wayfarer.glb", -21.6, 7.8, 3.4, 0.55, true],
      ["world/home_yellow_b.glb", -24.6, 12.6, 3.35, 1.05, true],
      ["world/grain_field.glb", -19.4, 12.2, 1.95, 0.25, false],
    ],
    props: {
      "world/fence_wood.glb": [[-19.2, 0, 6.2, 2.0, 1.57], [-21.6, 0, 5.6, 2.0, 1.57]],
      "world/barrel.glb": [[-20.2, 0, 8.8, 2.6, 0.5]],
      "world/waterlily.glb": [[-21.5, -0.2, 2.0, 3.6, 0.4], [-24.8, -0.2, 2.2, 3.3, 1.9]],
      "world/tree_oak.glb": [[-27.2, 0, 6.4, 1.28, 0.8], [-27.4, 0, 14.4, 1.22, 2.3], [-18.4, 0, 14.8, 1.12, 1.4]],
      "world/bush_green.glb": [[-23.6, 0, 5.8, 1.75, 0.3], [-22.4, 0, 14.6, 1.7, 1.5]],
    },
  },
  "0,-1": {
    districtId: "guild",
    buildings: [
      ["world/guild_castle.glb", 0, -12.8, 2.68, 0, true],
      ["world/barracks_blue.glb", -6.6, -11.6, 3.05, 0.85, true],
      ["world/tower_yellow.glb", 6.6, -11.6, 3.05, -0.85, true],
      ["world/pillar_decorated.glb", -3.9, -7.2, 0.92, 0.2, false],
      ["world/pillar_decorated.glb", 3.9, -7.2, 0.92, -0.2, false],
    ],
    props: {
      "world/fence_stone.glb": [[-5.2, 0, -6.6, 2.1, 1.57], [5.2, 0, -6.6, 2.1, 1.57]],
      "world/weaponrack.glb": [[-5.2, 0, -10.2, 2.8, 0.7]],
      "world/tree_pine.glb": [[-7.4, 0, -14.8, 1.22, 0.4], [7.4, 0, -14.8, 1.22, 1.9]],
      "world/bush_green.glb": [[-4.6, 0, -14.2, 1.7, 0.6], [4.6, 0, -14.2, 1.7, 1.7]],
    },
  },
  "-1,-1": {
    districtId: "apothecary",
    buildings: [
      ["world/clinic_green.glb", -12.6, -11.4, 3.55, 0.38, true],
      ["world/watermill.glb", -9.2, -2.55, 3.25, 0, true],
      ["world/home_wayfarer.glb", -15.4, -7.4, 3.25, 1.25, true],
    ],
    props: {
      "world/fence_stone.glb": [[-9.6, 0, -11.6, 2.0, 0.2], [-15.2, 0, -11.8, 2.0, -0.2]],
      "world/barrel.glb": [[-10.8, 0, -10.4, 2.5, 0.5], [-7.6, 0, -3.9, 2.5, 1.3]],
      "world/waterlily.glb": [[-11.8, -0.2, -2.0, 3.5, 0.6], [-6.4, -0.2, -2.1, 3.2, 1.8]],
      "world/tree_oak.glb": [[-15.2, 0, -14.4, 1.2, 0.9]],
      "world/tree_pine.glb": [[-7.4, 0, -14.2, 1.18, 2.1]],
      "world/bush_green.glb": [[-10.4, 0, -13.2, 1.8, 0.4], [-14.2, 0, -9.6, 1.65, 1.5]],
    },
  },
  "1,-1": {
    districtId: "cathedral",
    buildings: [
      ["world/shrine_washu.glb", 13.0, -11.8, 3.6, -0.32, true],
      ["world/home_red_a.glb", 19.2, -8.8, 3.3, -1.45, true],
      ["world/clinic_green.glb", 19.8, -13.8, 3.2, -2.1, true],
    ],
    props: {
      "world/fence_stone.glb": [[9.6, 0, -11.2, 2.1, 0.15], [16.8, 0, -6.4, 2.1, 1.57]],
      "world/rock_moss.glb": [[16.4, 0, -12.6, 2.2, 0.8], [9.8, 0, -13.6, 1.9, 2.1]],
      "world/waterlily.glb": [[18.6, -0.2, -2.0, 3.7, 0.5], [20.2, -0.2, -1.8, 3.2, 1.9]],
      "world/tree_pine.glb": [[9.2, 0, -14.4, 1.28, 0.5], [16.6, 0, -14.6, 1.32, 1.7], [24.6, 0, -7.4, 1.25, 2.4]],
      "world/tree_oak.glb": [[25.4, 0, -13.2, 1.22, 0.9]],
      "world/bush_green.glb": [[11.2, 0, -13.6, 1.75, 0.4], [17.4, 0, -11.2, 1.7, 1.6], [22.2, 0, -6.4, 1.8, 0.8]],
    },
  },
  "-2,-1": {
    buildings: [
      ["world/clinic_green.glb", -21.8, -9.6, 3.3, 0.85, true],
      ["world/home_yellow_a.glb", -24.6, -14.2, 3.25, 0.55, true],
      ["world/grain_field.glb", -19.4, -13.4, 2.0, -0.2, false],
    ],
    props: {
      "world/fence_wood.glb": [[-19.2, 0, -6.4, 2.0, 1.57], [-21.8, 0, -6.4, 2.0, 1.57]],
      "world/rock_moss.glb": [[-26.2, 0, -7.2, 2.4, 0.7]],
      "world/waterlily.glb": [[-20.8, -0.2, -2.1, 3.5, 1.1]],
      "world/tree_pine.glb": [[-27.2, 0, -12.4, 1.32, 0.6], [-22.6, 0, -5.2, 1.18, 2.0]],
      "world/tree_oak.glb": [[-18.2, 0, -15.2, 1.18, 1.3]],
      "world/bush_green.glb": [[-23.6, 0, -11.6, 1.75, 0.5], [-20.2, 0, -7.6, 1.65, 1.8]],
    },
  },
  "0,-2": {
    districtId: "camp",
    buildings: [
      ["world/temple_shenzhou.glb", 12.6, -21.8, 3.65, -0.45, true],
      ["world/clinic_green.glb", 6.4, -23.2, 3.2, 0.35, true],
      ["world/pillar_decorated.glb", 9.6, -19.2, 0.85, 0.4, false],
    ],
    props: {
      "world/tent.glb": [[7.8, 0, -18.2, 3.2, 0.6], [5.4, 0, -19.8, 3.0, 1.2]],
      "world/crate_big.glb": [[8.8, 0, -21.6, 2.5, 0.4]],
      "world/rock_moss.glb": [[4.4, 0, -25.4, 2.3, 0.9]],
      "world/tree_pine.glb": [[9.6, 0, -26.4, 1.32, 0.7], [15.2, 0, -25.8, 1.28, 1.9], [4.2, 0, -17.2, 1.18, 2.5]],
      "world/bush_green.glb": [[7.4, 0, -25.2, 1.75, 0.3], [14.8, 0, -17.4, 1.7, 1.4]],
    },
  },
  "1,-2": {
    buildings: [
      ["world/archeryrange_green.glb", 20.4, -19.6, 3.25, -0.85, true],
      ["world/temple_shenzhou.glb", 23.8, -24.8, 3.2, -0.65, true],
    ],
    props: {
      "world/tent.glb": [[18.2, 0, -23.6, 3.1, 0.8]],
      "world/weaponrack.glb": [[18.6, 0, -18.2, 2.9, -0.6]],
      "world/rock_moss.glb": [[25.8, 0, -21.2, 2.5, 0.5], [17.4, 0, -26.8, 2.2, 1.7]],
      "world/tree_pine.glb": [[26.4, 0, -17.4, 1.35, 0.4], [21.4, 0, -27.2, 1.3, 1.6], [26.8, 0, -26.8, 1.38, 2.6]],
      "world/bush_green.glb": [[19.2, 0, -21.8, 1.75, 0.5], [24.2, 0, -18.4, 1.8, 1.5]],
    },
  },
  "-1,-2": {
    districtId: "outpost",
    buildings: [
      ["world/outpost_tower.glb", 0, -23.6, 3.35, 0, true],
      ["world/barracks_blue.glb", -5.8, -20.6, 3.0, 0.75, true],
      ["world/tower_yellow.glb", -9.6, -24.2, 3.05, 0.25, true],
      ["world/wall_straight.glb", -4.6, -25.4, 2.2, 0, false],
      ["world/wall_straight.glb", 4.6, -25.4, 2.2, 0, false],
    ],
    props: {
      "world/tent.glb": [[-3.8, 0, -17.4, 3.0, 0.5]],
      "world/weaponrack.glb": [[-3.6, 0, -21.8, 2.9, 0.6], [3.2, 0, -22.2, 2.9, -0.6]],
      "world/barrel.glb": [[3.6, 0, -20.6, 2.6, 0.4]],
      "world/tree_pine.glb": [[-12.6, 0, -26.8, 1.36, 0.8], [-11.8, 0, -18.8, 1.24, 2.1], [-6.8, 0, -27.4, 1.3, 1.3]],
      "world/bush_green.glb": [[-8.2, 0, -21.6, 1.7, 0.4], [-2.8, 0, -26.8, 1.75, 1.6]],
    },
  },
  "-2,-2": {
    buildings: [
      ["world/outpost_tower.glb", -21.4, -22.8, 3.05, 0.65, true],
      ["world/lumbermill_green.glb", -24.6, -18.2, 3.1, 0.95, true],
    ],
    props: {
      "world/rock_moss.glb": [[-18.6, 0, -25.2, 2.6, 0.8], [-26.4, 0, -21.4, 2.3, 1.9]],
      "world/crate_big.glb": [[-22.2, 0, -19.2, 2.5, 0.3]],
      "world/tree_pine.glb": [
        [-27.2, 0, -26.8, 1.42, 0.5],
        [-23.4, 0, -27.2, 1.34, 1.7],
        [-17.8, 0, -20.6, 1.26, 2.4],
        [-27.4, 0, -16.8, 1.3, 0.9],
      ],
      "world/bush_green.glb": [[-20.2, 0, -24.4, 1.8, 0.6], [-25.4, 0, -23.6, 1.75, 1.4]],
    },
  },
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
    pavingMaterial = null,
    woodMaterial,
    stoneMaterial,
    glowTex,
    clickableTargets,
    walkableMeshes = [],
    loadGlbCached,
    windowKit = null,
    fireflyKit = null,
    isMobile = false,
  }) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.matPool = matPool;
    this.bankMaterial = bankMaterial;
    this.pavingMaterial = pavingMaterial || stoneMaterial;
    this.woodMaterial = woodMaterial;
    this.stoneMaterial = stoneMaterial;
    this.glowTex = glowTex;
    this.clickableTargets = clickableTargets;
    this.walkableMeshes = walkableMeshes;
    this.loadGlbCached = loadGlbCached;
    this.windowKit = windowKit;
    this.fireflyKit = fireflyKit;
    this.isMobile = Boolean(isMobile);
    this.spinningRotors = [];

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
          warmWindows: [],
          clickMeshes: [],
          groundMeshes: [],
        });
      }
    }
  }

  _buildCenterBridges() {
    const { THREE } = this;
    const bridgeRoot = new THREE.Group();
    const segCount = 13;
    const deckInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(6.8, 0.32, 0.62),
      this.pavingMaterial,
      segCount,
    );
    const paraInst = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.36, 0.66, 0.58),
      this.stoneMaterial,
      segCount * 2,
    );
    deckInst.castShadow = deckInst.receiveShadow = true;
    deckInst.userData = { walkableGround: true };
    this.walkableMeshes.push(deckInst);
    paraInst.castShadow = true;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < segCount; i += 1) {
      const z = -3.1 + (i / (segCount - 1)) * 6.2;
      const archT = 1 - Math.min(1, Math.abs(z) / 2.9);
      const y = Math.sin(archT * Math.PI * 0.5) * 0.68;
      dummy.position.set(0, y - 0.12, z);
      dummy.updateMatrix();
      deckInst.setMatrixAt(i, dummy.matrix);
      dummy.position.set(-3.26, y + 0.32, z);
      dummy.updateMatrix();
      paraInst.setMatrixAt(i * 2, dummy.matrix);
      dummy.position.set(3.26, y + 0.32, z);
      dummy.updateMatrix();
      paraInst.setMatrixAt(i * 2 + 1, dummy.matrix);
    }
    deckInst.instanceMatrix.needsUpdate = true;
    paraInst.instanceMatrix.needsUpdate = true;
    bridgeRoot.add(deckInst);
    bridgeRoot.add(paraInst);

    // 石拱桥四角桥头石望柱
    const pierGeo = new THREE.BoxGeometry(0.56, 1.25, 0.56);
    for (const [px, pz] of [[-3.3, 3.2], [3.3, 3.2], [-3.3, -3.2], [3.3, -3.2]]) {
      const post = new THREE.Mesh(pierGeo, this.stoneMaterial);
      post.position.set(px, 0.62, pz);
      post.castShadow = true;
      bridgeRoot.add(post);
    }
    this.parentGroup.add(bridgeRoot);
  }

  syncActiveWindow(activeKeys, playerX = 0, playerZ = 9.5, visibleRadius = 11.6) {
    let desiredSet = null;
    if (!this.isMobile && Array.isArray(activeKeys) && activeKeys.length > 0) {
      desiredSet = new Set(activeKeys);
    }
    const loadR = visibleRadius * (this.isMobile ? 1.42 : 1.65);
    const unloadR = visibleRadius * (this.isMobile ? 1.74 : 2.0);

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
      }
    } else {
      const tile = new THREE.Mesh(new THREE.BoxGeometry(CHUNK_SIZE, 0.8, CHUNK_SIZE), this.bankMaterial);
      tile.position.set(cx, -0.4, cz);
      tile.receiveShadow = true;
      tile.userData = { walkableGround: true };
      entry.groundMeshes.push(tile);
      group.add(tile);
    }

    const grassCount = this.isMobile ? 12 : 24;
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
      const gx = entry.minX + 0.9 + rnd() * (CHUNK_SIZE - 1.8);
      const gz = entry.minZ + 0.9 + rnd() * (CHUNK_SIZE - 1.8);
      if (Math.abs(gz) < 5.8 || (Math.abs(gx) < 2.8 && Math.abs(gz) < 26)) continue;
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
      entry.fireflies = this.fireflyKit.createChunkSwarm(entry, this.isMobile ? 14 : 26);
      group.add(entry.fireflies.points);
    }

    if (this.windowKit && entry.spec?.buildings) {
      const batchedWin = this.windowKit.createForChunkBuildings(entry.spec.buildings);
      if (batchedWin) {
        group.add(batchedWin);
        entry.warmWindows.push(batchedWin);
      }
    }

    entry.group = group;
    entry.built = true;
    entry.fade = 0.02;
    group.position.y = -0.65;
    this._mountChunk(entry);
    this._ensureChunkGlbAssets(entry);
  }

  _registerSpinningSubmeshes(inst) {
    inst.traverse((n) => {
      if (n.name === "building_windmill_top_fan_yellow") {
        this.spinningRotors.push({ node: n, axis: "z", speed: -1.15 });
      } else if (n.name === "building_watermill_wheel_blue") {
        let axis = "x";
        if (n.isMesh && n.geometry) {
          n.geometry.computeBoundingBox();
          const bb = n.geometry.boundingBox;
          if (bb && bb.max.z - bb.min.z < bb.max.x - bb.min.x) {
            axis = "z";
          }
        }
        this.spinningRotors.push({ node: n, axis, speed: 1.35 });
      }
    });
  }

  _ensureChunkGlbAssets(entry) {
    if (entry.glbPopulated || entry.glbLoading || !entry.spec) return;
    entry.glbLoading = true;
    const spec = entry.spec;
    const buildings = spec.buildings || [];
    const propEntries = Object.entries(spec.props || {});

    void (async () => {
      const uniqueGlbs = new Set();
      for (const [glb] of buildings) uniqueGlbs.add(glb);
      for (const [glb] of propEntries) uniqueGlbs.add(glb);

      const loadedMap = new Map();
      await Promise.all(
        Array.from(uniqueGlbs).map(async (glbPath) => {
          const gltf = await this.loadGlbCached(glbPath);
          if (gltf?.scene) loadedMap.set(glbPath, gltf.scene);
        }),
      );
      if (!entry.group) return;

      const batchedBuildings = new Map();
      buildings.forEach(([glbPath, bx, bz, bScale, bYaw], bIdx) => {
        const proto = loadedMap.get(glbPath);
        if (!proto) return;
        const hasRotor = glbPath.includes("windmill") || glbPath.includes("watermill");
        const isPrimaryClickable = Boolean(spec.districtId && bIdx === 0);
        if (hasRotor || isPrimaryClickable) {
          const inst = proto.clone(true);
          inst.scale.setScalar(bScale);
          inst.position.set(bx, 0, bz);
          inst.rotation.y = bYaw || 0;
          this.matPool.applyToObjectTree(inst, { castShadow: !this.isMobile, receiveShadow: !this.isMobile });
          if (hasRotor) this._registerSpinningSubmeshes(inst);
          if (isPrimaryClickable) {
            inst.traverse((m) => {
              if (m.isMesh) {
                m.userData = { districtId: spec.districtId };
                entry.clickMeshes.push(m);
                if (entry.mounted) this.clickableTargets.push(m);
              }
            });
          }
          entry.group.add(inst);
        } else {
          if (!batchedBuildings.has(glbPath)) batchedBuildings.set(glbPath, []);
          batchedBuildings.get(glbPath).push([bx, 0, bz, bScale, bYaw || 0]);
        }
      });
      for (const [bGlb, bTransforms] of batchedBuildings) {
        addInstancedProto(this.THREE, entry.group, loadedMap.get(bGlb), bTransforms, this.matPool, !this.isMobile);
      }

      for (const [propGlb, transforms] of propEntries) {
        const proto = loadedMap.get(propGlb);
        if (proto && transforms.length > 0) {
          const isBigTree = !this.isMobile && propGlb.includes("tree_");
          addInstancedProto(this.THREE, entry.group, proto, transforms, this.matPool, isBigTree);
        }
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

    for (const r of this.spinningRotors) {
      r.node.rotation[r.axis] += dt * r.speed;
    }

    for (const entry of this.chunks.values()) {
      if (!entry.built) continue;
      if (entry.grassMesh) entry.grassMesh.visible = showGrass;
      for (const ww of entry.warmWindows) {
        ww.visible = showWarmWindows;
      }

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
