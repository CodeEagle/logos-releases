/**
 * 言灵大陆 · 16 区块立体城邦流式加载、敞门石拱城楼、静态网格预合并与 Layer-1 代理拾取引擎 (`web-shell/scene3d-chunks.js`)
 *
 * V3.0 核心升级：
 * 1. 静态地标同材质网格预合并 (`createMergedStaticClone`)，大幅降低地标建筑 Draw Calls；
 * 2. 街区地标与真名古碑统一采用 Layer-1 隐式代理圆柱体参与射线拾取，彻底告别高模逐三角面遍历；
 * 3. 运河水体实时同步天光天顶/地平线色温 (`uSkyZenith` / `uSkyHorizon`) 与降雨涟漪强度 (`uRainIntensity`)。
 */

import { addInstancedProto, createMergedStaticClone } from "./scene3d-actors.js";
import { createStylizedWaterMesh } from "./scene3d-stylized.js";

const CHUNK_SIZE = 16;
const GRID_MIN = -2;
const GRID_MAX = 1;

const CHUNK_LANDMARK_SPECS = {
  "0,1": {
    districtId: "south_gate",
    buildings: [
      ["world/south_gate.glb", 0, 27.6, 3.15, 0, false],
      ["world/tavern_yellow.glb", -6.3, 19.6, 4.05, 1.42, true],
      ["world/home_blue_b.glb", 6.3, 19.8, 4.25, -1.42, true],
      ["world/market_red.glb", -5.5, 14.8, 3.15, 1.48, true],
      ["world/market_blue.glb", 5.5, 14.9, 3.15, -1.48, true],
      ["world/barracks_blue.glb", 10.6, 22.4, 3.25, -1.05, true],
      ["world/wall_straight.glb", -5.8, 27.6, 2.45, 0, false],
      ["world/wall_straight.glb", 5.8, 27.6, 2.45, 0, false],
      ["world/wall_straight.glb", -10.4, 27.6, 2.45, 0, false],
      ["world/wall_straight.glb", 10.4, 27.6, 2.45, 0, false],
      ["world/tower_yellow.glb", -13.2, 27.2, 3.25, 0.15, true],
      ["world/tower_yellow.glb", 13.2, 27.2, 3.25, -0.15, true],
    ],
    props: {
      "world/flag_gold.glb": [[-3.1, 0, 21.8, 5.2, 0.3], [3.1, 0, 21.8, 5.2, -0.3]],
      "world/flag_crimson.glb": [[-3.2, 0, 15.6, 4.8, 0.5], [3.2, 0, 15.6, 4.8, -0.5]],
      "world/barrel.glb": [[4.4, 0, 16.8, 2.8, 0.2], [-4.5, 0, 20.8, 2.7, 1.1]],
      "world/crate_open.glb": [[-4.3, 0, 16.4, 2.8, 0.6], [4.5, 0, 13.8, 2.7, -0.4]],
      "world/sack.glb": [[-4.7, 0, 14.2, 4.5, 0.3], [4.7, 0, 16.2, 4.5, 1.2]],
      "world/wheelbarrow.glb": [[4.2, 0, 21.2, 3.0, -0.8]],
      "world/tree_canopy.glb": [[9.4, 0, 16.8, 0.88, 0.5], [-9.4, 0, 16.6, 0.86, 2.1], [8.8, 0, 25.4, 0.92, 1.4]],
      "world/bush_round.glb": [[3.8, 0, 23.2, 1.25, 0.3], [-3.8, 0, 23.2, 1.25, 1.4], [7.6, 0, 15.4, 1.2, 0.9]],
      "world/flower_gold.glb": [[-3.8, 0, 17.8, 1.35, 0.4], [3.8, 0, 18.2, 1.35, 1.9]],
    },
  },
  "0,0": {
    districtId: "well_plaza",
    buildings: [
      ["world/well_yellow.glb", -3.1, 8.2, 3.45, 0.35, false],
      ["world/home_red_b.glb", 6.6, 6.8, 4.35, -1.52, true],
      ["world/home_yellow_b.glb", -6.9, 6.4, 4.35, 1.52, true],
      ["world/home_wayfarer.glb", -6.4, 12.2, 4.25, 1.28, true],
      ["world/home_red_a.glb", 6.4, 12.2, 4.25, -1.28, true],
      ["world/chest_gold.glb", -3.6, 10.8, 0.86, 0.65, false],
    ],
    props: {
      "world/flag_azure.glb": [[-4.6, 0, 4.8, 4.8, 0.2], [4.6, 0, 4.8, 4.8, -0.2]],
      "world/barrel.glb": [[4.9, 0, 5.8, 2.7, 0.4], [-4.9, 0, 12.8, 2.7, 1.2]],
      "world/crate_open.glb": [[5.0, 0, 12.6, 2.7, 0.7], [-5.1, 0, 5.9, 2.6, 0.2]],
      "world/sack.glb": [[5.3, 0, 6.3, 4.4, 0.9], [-4.6, 0, 10.4, 4.2, 0.3]],
      "world/waterlily.glb": [[-5.6, -0.2, 2.1, 3.8, 0.4], [5.8, -0.2, 2.2, 3.6, 1.7]],
      "world/waterplant.glb": [[-6.8, -0.18, 2.55, 4.8, 0.5], [6.9, -0.18, 2.55, 4.8, 1.8]],
      "world/tree_canopy.glb": [[8.2, 0, 9.6, 0.86, 0.8], [-8.2, 0, 9.6, 0.84, 2.4]],
      "world/bush_round.glb": [[4.8, 0, 9.8, 1.18, 0.5], [-4.8, 0, 9.6, 1.18, 1.9], [3.8, 0, 14.2, 1.22, 0.2]],
    },
  },
  "1,0": {
    districtId: "east_market",
    buildings: [
      ["world/market_yue.glb", 13.6, 11.4, 3.75, -0.38, true],
      ["world/market_red.glb", 16.8, 6.8, 3.25, -0.95, true],
      ["world/home_yellow_b.glb", 20.6, 8.2, 4.15, -1.65, true],
      ["world/home_red_b.glb", 20.4, 13.6, 4.1, -2.25, true],
      ["world/home_blue_b.glb", 25.8, 10.2, 4.05, -1.5, true],
    ],
    props: {
      "world/flag_gold.glb": [[10.4, 0, 6.4, 4.8, -0.4], [15.2, 0, 4.4, 4.8, 0.2]],
      "world/crate_open.glb": [[17.2, 0, 4.2, 2.8, 0.3], [11.2, 0, 12.6, 2.7, 0.5]],
      "world/sack.glb": [[17.8, 0, 4.6, 4.6, 1.1], [12.0, 0, 12.9, 4.5, 0.4]],
      "world/barrel.glb": [[16.4, 0, 4.3, 2.7, 0.8], [18.4, 0, 10.2, 2.7, 0.2], [15.4, 0, 13.4, 2.6, 1.6]],
      "world/wheelbarrow.glb": [[15.2, 0, 5.4, 3.0, -0.6]],
      "world/waterlily.glb": [[22.4, -0.2, 2.1, 3.8, 0.9], [23.5, -0.2, 1.8, 3.4, 2.1], [9.2, -0.2, 2.2, 3.6, 0.3]],
      "world/waterplant.glb": [[20.8, -0.18, 2.55, 4.8, 0.7], [9.8, -0.18, 2.55, 4.6, 1.9]],
      "world/tree_canopy.glb": [[23.8, 0, 5.8, 0.88, 1.1], [26.5, 0, 14.2, 0.92, 2.5]],
      "world/flower_gold.glb": [[11.4, 0, 6.2, 1.3, 0.6], [18.2, 0, 14.8, 1.35, 1.5]],
    },
  },
  "-1,0": {
    districtId: "tavern",
    buildings: [
      ["world/tavern_red.glb", -12.6, 11.4, 4.15, 0.42, true],
      ["world/home_yellow_b.glb", -7.2, 13.2, 4.05, 2.45, true],
      ["world/home_wayfarer.glb", -16.2, 14.8, 4.05, 0.95, true],
      ["world/market_blue.glb", -9.6, 6.4, 3.05, 0.65, true],
    ],
    props: {
      "world/flag_crimson.glb": [[-10.2, 0, 8.8, 4.8, 0.4]],
      "world/fence_wood.glb": [[-9.2, 0, 11.4, 2.0, 0], [-14.8, 0, 7.6, 2.0, 1.57]],
      "world/barrel.glb": [[-10.2, 0, 10.6, 2.9, 0.3], [-10.6, 0, 11.2, 2.7, 1.2], [-8.2, 0, 4.1, 2.7, 0.7]],
      "world/crate_open.glb": [[-8.8, 0, 4.2, 2.7, 0.4]],
      "world/waterlily.glb": [[-11.8, -0.2, 2.1, 3.8, 0.8], [-12.8, -0.2, 1.9, 3.3, 2.2]],
      "world/waterplant.glb": [[-10.4, -0.18, 2.55, 4.8, 0.4], [-17.2, -0.18, 2.55, 4.8, 1.6]],
      "world/tree_canopy.glb": [[-5.6, 0, 6.2, 0.84, 0.6], [-16.6, 0, 10.6, 0.9, 1.9]],
      "world/flower_blue.glb": [[-7.6, 0, 10.6, 1.3, 0.3], [-13.8, 0, 6.8, 1.3, 1.2]],
    },
  },
  "-2,1": {
    districtId: "blacksmith",
    buildings: [
      ["world/blacksmith_red.glb", -18.4, 19.6, 4.15, 0.58, true],
      ["world/home_red_b.glb", -23.8, 16.8, 4.05, 1.25, true],
      ["world/lumbermill_green.glb", -23.8, 23.4, 3.65, 0.85, true],
    ],
    props: {
      "world/weaponrack.glb": [[-16.2, 0, 19.2, 3.2, 0.5], [-20.8, 0, 17.6, 3.1, 1.1]],
      "world/barrel.glb": [[-21.2, 0, 20.6, 2.8, 0.4], [-17.4, 0, 21.8, 2.7, 1.5]],
      "world/crate_big.glb": [[-21.8, 0, 21.4, 2.8, 0.9]],
      "world/fence_stone.glb": [[-20.6, 0, 14.4, 2.2, 1.57], [-23.0, 0, 14.4, 2.2, 1.57]],
      "world/tree_oak.glb": [[-27.2, 0, 19.8, 1.38, 0.7], [-20.4, 0, 27.2, 1.3, 2.2]],
      "world/tree_pine.glb": [[-27.4, 0, 26.2, 1.42, 1.4]],
      "world/bush_round.glb": [[-19.2, 0, 23.6, 1.25, 0.6], [-25.6, 0, 15.6, 1.28, 1.8]],
    },
  },
  "-1,1": {
    buildings: [
      ["world/windmill_yellow.glb", -10.8, 23.2, 4.35, 0.45, true],
      ["world/home_yellow_a.glb", -14.8, 25.6, 4.0, 0.75, true],
      ["world/grain_field.glb", -10.8, 18.4, 2.2, -0.35, false],
      ["world/grain_field.glb", -14.6, 20.8, 2.15, 0.2, false],
    ],
    props: {
      "world/fence_wood.glb": [[-8.6, 0, 19.8, 2.0, 1.57], [-12.8, 0, 20.4, 2.0, 0.3]],
      "world/wheelbarrow.glb": [[-8.8, 0, 21.2, 3.0, 0.9]],
      "world/sack.glb": [[-9.6, 0, 22.8, 4.6, 0.5], [-10.1, 0, 23.1, 4.4, 1.3]],
      "world/tree_grove.glb": [[-14.8, 0, 28.2, 2.45, 0.9]],
      "world/flower_gold.glb": [[-8.4, 0, 25.0, 1.35, 0.5], [-13.2, 0, 17.8, 1.3, 1.7]],
    },
  },
  "1,1": {
    buildings: [
      ["world/lumbermill_green.glb", 19.8, 22.8, 3.85, -0.65, true],
      ["world/tavern_yellow.glb", 14.8, 19.6, 3.95, -0.85, true],
      ["world/home_yellow_b.glb", 24.2, 17.8, 4.05, -1.45, true],
    ],
    props: {
      "world/fence_wood.glb": [[16.8, 0, 16.8, 2.1, 1.57], [19.4, 0, 16.8, 2.1, 1.57]],
      "world/crate_open.glb": [[17.6, 0, 21.6, 2.7, 0.4], [21.8, 0, 20.4, 2.6, 1.1]],
      "world/wheelbarrow.glb": [[16.8, 0, 20.6, 2.9, -0.5]],
      "world/tree_canopy.glb": [[25.6, 0, 24.8, 0.94, 0.6], [15.4, 0, 25.8, 0.88, 1.8]],
      "world/flower_blue.glb": [[13.2, 0, 22.4, 1.35, 0.4], [22.4, 0, 25.2, 1.3, 1.6]],
    },
  },
  "-2,0": {
    buildings: [
      ["world/home_wayfarer.glb", -21.6, 7.8, 4.1, 0.55, true],
      ["world/home_yellow_b.glb", -24.8, 12.8, 4.05, 1.05, true],
      ["world/grain_field.glb", -19.4, 12.2, 2.1, 0.25, false],
    ],
    props: {
      "world/fence_wood.glb": [[-19.2, 0, 6.2, 2.0, 1.57], [-21.6, 0, 5.6, 2.0, 1.57]],
      "world/barrel.glb": [[-20.2, 0, 8.8, 2.7, 0.5]],
      "world/waterlily.glb": [[-21.5, -0.2, 2.0, 3.6, 0.4], [-24.8, -0.2, 2.2, 3.4, 1.9]],
      "world/waterplant.glb": [[-23.2, -0.18, 2.55, 4.8, 1.1]],
      "world/tree_grove.glb": [[-27.2, 0, 6.4, 2.5, 0.8], [-27.4, 0, 14.4, 2.4, 2.3]],
      "world/flower_gold.glb": [[-23.6, 0, 5.8, 1.35, 0.3], [-22.4, 0, 14.6, 1.3, 1.5]],
    },
  },
  "0,-1": {
    districtId: "guild",
    buildings: [
      ["world/guild_castle.glb", -4.8, -12.4, 3.05, 0.45, true],
      ["world/castle_gold.glb", 4.8, -12.4, 2.75, -0.45, true],
      ["world/barracks_blue.glb", -8.6, -9.4, 3.35, 1.15, true],
    ],
    props: {
      "world/flag_azure.glb": [[-3.6, 0, -6.8, 5.2, 0.2], [3.6, 0, -6.8, 5.2, -0.2]],
      "world/flag_gold.glb": [[-2.6, 0, -10.8, 5.0, 0.1], [2.6, 0, -10.8, 5.0, -0.1]],
      "world/fence_stone.glb": [[-5.4, 0, -6.4, 2.2, 1.57], [5.4, 0, -6.4, 2.2, 1.57]],
      "world/tree_pine.glb": [[-8.2, 0, -15.2, 1.35, 0.4], [8.2, 0, -15.2, 1.35, 1.9]],
      "world/flower_blue.glb": [[-4.4, 0, -7.6, 1.35, 0.6], [4.4, 0, -7.6, 1.35, 1.7]],
    },
  },
  "-1,-1": {
    districtId: "apothecary",
    buildings: [
      ["world/clinic_green.glb", -12.6, -11.6, 4.25, 0.38, true],
      ["world/watermill.glb", -9.2, -2.55, 3.65, 0, true],
      ["world/home_wayfarer.glb", -16.2, -7.4, 4.05, 1.25, true],
    ],
    props: {
      "world/fence_stone.glb": [[-9.6, 0, -11.6, 2.1, 0.2], [-15.2, 0, -11.8, 2.1, -0.2]],
      "world/barrel.glb": [[-10.8, 0, -10.4, 2.6, 0.5], [-7.6, 0, -3.9, 2.6, 1.3]],
      "world/waterlily.glb": [[-11.8, -0.2, -2.0, 3.6, 0.6], [-6.4, -0.2, -2.1, 3.4, 1.8]],
      "world/waterplant.glb": [[-13.4, -0.18, -2.55, 4.8, 0.8]],
      "world/tree_canopy.glb": [[-15.4, 0, -14.4, 0.88, 0.9]],
      "world/flower_blue.glb": [[-10.4, 0, -13.2, 1.35, 0.4], [-14.2, 0, -9.6, 1.3, 1.5]],
    },
  },
  "1,-1": {
    districtId: "cathedral",
    buildings: [
      ["world/shrine_washu.glb", 13.2, -11.8, 4.15, -0.32, true],
      ["world/home_red_b.glb", 19.6, -8.8, 4.05, -1.45, true],
      ["world/clinic_green.glb", 20.2, -14.0, 3.95, -2.1, true],
    ],
    props: {
      "world/flag_crimson.glb": [[10.6, 0, -6.2, 4.8, -0.2], [14.4, 0, -6.2, 4.8, 0.2]],
      "world/fence_stone.glb": [[9.6, 0, -11.2, 2.1, 0.15], [16.8, 0, -6.4, 2.1, 1.57]],
      "world/rock_moss.glb": [[16.4, 0, -12.6, 2.2, 0.8]],
      "world/waterlily.glb": [[18.6, -0.2, -2.0, 3.7, 0.5], [20.2, -0.2, -1.8, 3.4, 1.9]],
      "world/waterplant.glb": [[17.2, -0.18, -2.55, 4.8, 1.2]],
      "world/tree_canopy.glb": [[9.2, 0, -14.4, 0.88, 0.5], [24.6, 0, -7.4, 0.92, 2.4]],
      "world/flower_gold.glb": [[11.2, 0, -13.6, 1.35, 0.4], [17.4, 0, -11.2, 1.3, 1.6]],
    },
  },
  "-2,-1": {
    buildings: [
      ["world/clinic_green.glb", -21.8, -9.6, 4.0, 0.85, true],
      ["world/home_yellow_a.glb", -24.8, -14.2, 3.95, 0.55, true],
      ["world/grain_field.glb", -19.4, -13.4, 2.1, -0.2, false],
    ],
    props: {
      "world/fence_wood.glb": [[-19.2, 0, -6.4, 2.0, 1.57], [-21.8, 0, -6.4, 2.0, 1.57]],
      "world/waterlily.glb": [[-20.8, -0.2, -2.1, 3.6, 1.1]],
      "world/waterplant.glb": [[-22.6, -0.18, -2.55, 4.8, 0.5]],
      "world/tree_grove.glb": [[-27.2, 0, -12.4, 2.45, 0.6], [-18.2, 0, -15.2, 2.25, 1.3]],
      "world/bush_round.glb": [[-23.6, 0, -11.6, 1.25, 0.5], [-20.2, 0, -7.6, 1.2, 1.8]],
    },
  },
  "0,-2": {
    districtId: "camp",
    buildings: [
      ["world/temple_shenzhou.glb", 12.6, -21.8, 4.15, -0.45, true],
      ["world/clinic_green.glb", 6.4, -23.2, 3.85, 0.35, true],
      ["world/well_yellow.glb", 9.6, -19.2, 3.05, 0.4, false],
    ],
    props: {
      "world/tent.glb": [[7.8, 0, -18.2, 3.3, 0.6], [5.4, 0, -19.8, 3.1, 1.2]],
      "world/flag_gold.glb": [[10.8, 0, -18.4, 4.8, -0.3]],
      "world/crate_open.glb": [[8.8, 0, -21.6, 2.6, 0.4]],
      "world/tree_pine.glb": [[9.6, 0, -26.4, 1.38, 0.7], [15.2, 0, -25.8, 1.34, 1.9], [4.2, 0, -17.2, 1.24, 2.5]],
      "world/flower_blue.glb": [[7.4, 0, -25.2, 1.35, 0.3], [14.8, 0, -17.4, 1.35, 1.4]],
    },
  },
  "1,-2": {
    buildings: [
      ["world/archeryrange_green.glb", 20.4, -19.6, 3.65, -0.85, true],
      ["world/temple_shenzhou.glb", 23.8, -24.8, 3.75, -0.65, true],
    ],
    props: {
      "world/tent.glb": [[18.2, 0, -23.6, 3.2, 0.8]],
      "world/weaponrack.glb": [[18.6, 0, -18.2, 3.0, -0.6]],
      "world/rock_moss.glb": [[25.8, 0, -21.2, 2.5, 0.5], [17.4, 0, -26.8, 2.2, 1.7]],
      "world/tree_grove.glb": [[26.4, 0, -17.4, 2.45, 0.4], [21.4, 0, -27.2, 2.5, 1.6]],
      "world/bush_round.glb": [[19.2, 0, -21.8, 1.25, 0.5], [24.2, 0, -18.4, 1.28, 1.5]],
    },
  },
  "-1,-2": {
    districtId: "outpost",
    buildings: [
      ["world/outpost_tower.glb", 0, -25.4, 3.75, 0, true],
      ["world/barracks_blue.glb", -6.2, -20.8, 3.45, 0.75, true],
      ["world/tower_yellow.glb", 6.2, -21.4, 3.35, -0.65, true],
      ["world/wall_straight.glb", -5.2, -26.2, 2.4, 0, false],
      ["world/wall_straight.glb", 5.2, -26.2, 2.4, 0, false],
    ],
    props: {
      "world/flag_azure.glb": [[-2.6, 0, -21.2, 5.0, 0.3], [2.6, 0, -21.2, 5.0, -0.3]],
      "world/tent.glb": [[-3.8, 0, -17.4, 3.1, 0.5]],
      "world/weaponrack.glb": [[-3.6, 0, -21.8, 3.0, 0.6], [3.2, 0, -22.2, 3.0, -0.6]],
      "world/barrel.glb": [[3.6, 0, -20.6, 2.7, 0.4]],
      "world/tree_pine.glb": [[-12.6, 0, -26.8, 1.42, 0.8], [-11.8, 0, -18.8, 1.3, 2.1], [-6.8, 0, -27.4, 1.36, 1.3]],
      "world/bush_round.glb": [[-8.2, 0, -21.6, 1.25, 0.4], [-2.8, 0, -26.8, 1.28, 1.6]],
    },
  },
  "-2,-2": {
    buildings: [
      ["world/outpost_tower.glb", -21.4, -22.8, 3.45, 0.65, true],
      ["world/lumbermill_green.glb", -24.6, -18.2, 3.5, 0.95, true],
    ],
    props: {
      "world/rock_moss.glb": [[-18.6, 0, -25.2, 2.6, 0.8], [-26.4, 0, -21.4, 2.3, 1.9]],
      "world/crate_big.glb": [[-22.2, 0, -19.2, 2.6, 0.3]],
      "world/tree_grove.glb": [[-27.2, 0, -26.8, 2.55, 0.5], [-23.4, 0, -27.2, 2.4, 1.7]],
      "world/tree_pine.glb": [[-17.8, 0, -20.6, 1.32, 2.4], [-27.4, 0, -16.8, 1.36, 0.9]],
      "world/bush_round.glb": [[-20.2, 0, -24.4, 1.28, 0.6], [-25.4, 0, -23.6, 1.25, 1.4]],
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
    contactShadowTex = null,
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
    this.proxyHitGeo = new THREE.CylinderGeometry(1, 1, 1, 8);
    this.proxyHitMat = new THREE.MeshBasicMaterial();
    this.shadowDiscGeo = new THREE.PlaneGeometry(1, 1);
    this.shadowDiscGeo.rotateX(-Math.PI / 2);
    this.shadowDiscMat = contactShadowTex
      ? new THREE.MeshBasicMaterial({
          map: contactShadowTex,
          transparent: true,
          opacity: 0.85,
          depthWrite: false,
        })
      : null;

    this.waterProto = createStylizedWaterMesh(THREE, CHUNK_SIZE, 6.2);
    this.sharedGrassGeo = new THREE.ConeGeometry(0.14, 0.62, 3);
    this.sharedGrassGeo.translate(0, 0.31, 0);
    this.grassUniforms = {
      uTime: { value: 0 },
      uTipColor: { value: new THREE.Color(0xa3e635) },
      uBaseColor: { value: new THREE.Color(0x2f7d32) },
    };
    this.sharedGrassMat = new THREE.ShaderMaterial({
      uniforms: this.grassUniforms,
      vertexShader: `
        uniform float uTime;
        varying float vH;
        varying float vSeed;
        void main() {
          vH = clamp(position.y / 0.62, 0.0, 1.0);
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
          if (vSeed > 0.80) {
            tip = mix(tip, vec3(1.0, 0.94, 0.46), smoothstep(0.65, 0.98, vH));
          } else if (vSeed > 0.68) {
            tip = mix(tip, vec3(0.98, 0.78, 0.90), smoothstep(0.68, 0.98, vH));
          }
          gl_FragColor = vec4(mix(uBaseColor, tip, vH), 1.0);
        }
      `,
    });

    this.chunks = new Map();
    this.buildQueue = [];
    this._initChunkDescriptors();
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

  syncActiveWindow(activeKeys, playerX = 0, playerZ = 9.5, visibleRadius = 11.6) {
    let desiredSet = null;
    if (!this.isMobile && Array.isArray(activeKeys) && activeKeys.length > 0) {
      desiredSet = new Set(activeKeys);
    }
    const loadR = visibleRadius * (this.isMobile ? 1.48 : 1.65);
    const unloadR = visibleRadius * (this.isMobile ? 1.82 : 2.0);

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
      bank.receiveShadow = !this.isMobile;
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
      tile.receiveShadow = !this.isMobile;
      tile.userData = { walkableGround: true };
      entry.groundMeshes.push(tile);
      group.add(tile);
    }

    const grassCount = this.isMobile ? 16 : 30;
    const gm = new THREE.InstancedMesh(this.sharedGrassGeo, this.sharedGrassMat, grassCount);
    const dummy = new THREE.Object3D();
    let seed = (entry.cx + 5) * 1973 + (entry.cz + 5) * 997;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    let guard = 0;
    while (placed < grassCount && guard < 110) {
      guard += 1;
      const gx = entry.minX + 0.9 + rnd() * (CHUNK_SIZE - 1.8);
      const gz = entry.minZ + 0.9 + rnd() * (CHUNK_SIZE - 1.8);
      if (Math.abs(gz) < 5.9 || (Math.abs(gx) < 3.2 && Math.abs(gz) < 26.5)) continue;
      dummy.position.set(gx, 0, gz);
      dummy.rotation.y = rnd() * Math.PI * 2;
      const sc = 0.84 + rnd() * 0.68;
      dummy.scale.set(sc, sc * (0.95 + rnd() * 0.4), sc);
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

    if (this.shadowDiscMat && entry.spec) {
      const aoSpots = [];
      for (const [bPath, bx, bz, bScale] of entry.spec.buildings || []) {
        if (bPath.includes("grain_field") || bPath.includes("wall_")) continue;
        const rad = Math.max(2.2, (bScale || 3.2) * 1.18);
        aoSpots.push([bx, bz, rad]);
      }
      for (const [pPath, pList] of Object.entries(entry.spec.props || {})) {
        if (!pPath.includes("tree_")) continue;
        for (const [tx, , tz, ts] of pList) {
          aoSpots.push([tx, tz, Math.max(2.6, (ts || 1.0) * 2.8)]);
        }
      }
      if (aoSpots.length > 0) {
        const aoInst = new THREE.InstancedMesh(this.shadowDiscGeo, this.shadowDiscMat, aoSpots.length);
        aoSpots.forEach(([sx, sz, sr], idx) => {
          dummy.position.set(sx, 0.016, sz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(sr, 1, sr);
          dummy.updateMatrix();
          aoInst.setMatrixAt(idx, dummy.matrix);
        });
        aoInst.instanceMatrix.needsUpdate = true;
        group.add(aoInst);
      }
    }

    entry.group = group;
    entry.built = true;
    entry.fade = 0.02;
    group.position.y = -0.65;
    this._mountChunk(entry);
    this._ensureChunkGlbAssets(entry);
  }

  _configureSpecialSubmeshes(inst, glbPath) {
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
      } else if (glbPath.includes("south_gate")) {
        if (n.name === "wall_straight_gate_door_left") n.rotation.y = -1.34;
        else if (n.name === "wall_straight_gate_door_right") n.rotation.y = 1.34;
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
        const needsCustomNodes =
          glbPath.includes("windmill") ||
          glbPath.includes("watermill") ||
          glbPath.includes("south_gate");
        const isPrimaryClickable = Boolean(spec.districtId && bIdx === 0);
        if (needsCustomNodes || isPrimaryClickable) {
          let inst;
          if (needsCustomNodes) {
            inst = proto.clone(true);
            this.matPool.applyToObjectTree(inst, { castShadow: !this.isMobile, receiveShadow: !this.isMobile });
            this._configureSpecialSubmeshes(inst, glbPath);
          } else {
            inst = createMergedStaticClone(this.THREE, proto, this.matPool, {
              castShadow: !this.isMobile,
              receiveShadow: !this.isMobile,
            });
          }
          inst.scale.setScalar(bScale);
          inst.position.set(bx, 0, bz);
          inst.rotation.y = bYaw || 0;
          if (isPrimaryClickable) {
            const hitR = Math.max(2.1, bScale * 0.88);
            const hitH = Math.max(3.4, bScale * 1.32);
            const proxy = new this.THREE.Mesh(this.proxyHitGeo, this.proxyHitMat);
            proxy.position.set(bx, hitH * 0.5, bz);
            proxy.scale.set(hitR, hitH, hitR);
            proxy.layers.set(1);
            proxy.userData = { districtId: spec.districtId };
            entry.group.add(proxy);
            entry.clickMeshes.push(proxy);
            if (entry.mounted) this.clickableTargets.push(proxy);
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
          const sway = /(?:tree_|bush_|flower_|flag_|waterplant)/.test(propGlb);
          addInstancedProto(this.THREE, entry.group, proto, transforms, this.matPool, isBigTree, sway);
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

  step(dt, nowSec, perfTier, artStyle, fireflyGlow = 0, windowGlow = 0, rainIntensity = 0, skyUniforms = null) {
    if (this.buildQueue.length > 0) {
      const nextEntry = this.buildQueue.shift();
      nextEntry.queued = false;
      if (nextEntry.targetActive && !nextEntry.built) {
        this._buildChunkBaseGeometry(nextEntry);
      }
    }

    this.waterProto.uniforms.uTime.value = nowSec;
    if (this.waterProto.uniforms.uRainIntensity) {
      this.waterProto.uniforms.uRainIntensity.value = rainIntensity;
    }
    if (skyUniforms) {
      if (this.waterProto.uniforms.uSkyZenith && skyUniforms.uZenith?.value) {
        this.waterProto.uniforms.uSkyZenith.value.copy(skyUniforms.uZenith.value);
      }
      if (this.waterProto.uniforms.uSkyHorizon && skyUniforms.uHorizon?.value) {
        this.waterProto.uniforms.uSkyHorizon.value.copy(skyUniforms.uHorizon.value);
      }
    }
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
          entry.fade = Math.min(1, entry.fade + dt * 2.6);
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
  constructor(THREE, parentGroup, clickableTargets, glowTex, stoneMaterial = null, matPool = null) {
    this.THREE = THREE;
    this.parentGroup = parentGroup;
    this.clickableTargets = clickableTargets;
    this.glowTex = glowTex;
    this.nodes = new Map();
    this.proxyGeo = new THREE.CylinderGeometry(0.78, 0.78, 2.15, 8);
    this.proxyMat = new THREE.MeshBasicMaterial();
    this.plinthGeo = new THREE.CylinderGeometry(0.56, 0.68, 0.24, 8);
    this.pillarGeo = new THREE.CylinderGeometry(0.28, 0.38, 1.12, 8);
    this.collarGeo = new THREE.TorusGeometry(0.32, 0.055, 6, 16);
    this.crystalGeo = new THREE.OctahedronGeometry(0.35, 0);
    this.satGeo = new THREE.OctahedronGeometry(0.1, 0);
    this.ringGeo = new THREE.RingGeometry(0.64, 0.88, 28);
    this.pedestalMat =
      stoneMaterial ||
      (matPool
        ? matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xd6cab4 }))
        : new THREE.MeshBasicMaterial({ color: 0x64748b }));
    this.goldMat = matPool
      ? matPool.getStylizedMaterial(new THREE.MeshBasicMaterial({ color: 0xeab308 }))
      : new THREE.MeshBasicMaterial({ color: 0xeab308 });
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

        const plinth = new THREE.Mesh(this.plinthGeo, this.pedestalMat);
        plinth.position.y = 0.12;
        root.add(plinth);

        const base = new THREE.Mesh(this.pillarGeo, this.pedestalMat);
        base.position.y = 0.72;
        root.add(base);

        const collar = new THREE.Mesh(this.collarGeo, this.goldMat);
        collar.rotation.x = Math.PI / 2;
        collar.position.y = 1.24;
        root.add(collar);

        const crystalMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const crystal = new THREE.Mesh(this.crystalGeo, crystalMat);
        crystal.position.y = 1.68;
        root.add(crystal);

        const proxyHit = new THREE.Mesh(this.proxyGeo, this.proxyMat);
        proxyHit.position.y = 1.08;
        proxyHit.layers.set(1);
        proxyHit.userData = { mysteryId: m.id };
        this.clickableTargets.push(proxyHit);
        root.add(proxyHit);

        const orbitGroup = new THREE.Group();
        orbitGroup.position.y = 1.68;
        for (let s = 0; s < 3; s += 1) {
          const ang = (s / 3) * Math.PI * 2;
          const sat = new THREE.Mesh(this.satGeo, crystalMat);
          sat.position.set(Math.cos(ang) * 0.56, (s - 1) * 0.08, Math.sin(ang) * 0.56);
          orbitGroup.add(sat);
        }
        root.add(orbitGroup);

        const glow = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: this.glowTex,
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.85,
            blending: THREE.AdditiveBlending,
          }),
        );
        glow.position.y = 1.68;
        glow.scale.setScalar(1.72);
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
        node = { root, crystal, crystalMat, orbitGroup, glow, ring, ringMat, solved: false };
        this.nodes.set(m.id, node);
      }
      node.root.visible = true;
      node.solved = Boolean(m.solved);
      const col = node.solved ? 0xfacc15 : 0x38bdf8;
      node.crystalMat.color.setHex(col).multiplyScalar(node.solved ? 1.15 : 1.32);
      node.glow.material.color.setHex(col);
      node.glow.material.opacity = node.solved ? 0.48 : 0.88;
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
      const bob = 1.66 + Math.sin(nowSec * 2.2 + node.root.position.x) * 0.12;
      node.crystal.position.y = bob;
      node.orbitGroup.position.y = bob;
      node.crystal.rotation.y = nowSec * (node.solved ? 0.8 : 1.8);
      node.orbitGroup.rotation.y = -nowSec * (node.solved ? 1.1 : 2.3);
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
