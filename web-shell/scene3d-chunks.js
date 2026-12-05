/**
 * 言灵大陆 · V5.0 `144m × 144m` (`6 × 6 = 36` 区块) 广袤山谷流式加载、静态网格预合并与 Layer-1 代理拾取引擎
 * (`web-shell/scene3d-chunks.js`)
 *
 * 与 `src/scene3d/world-colliders.ts` 保持 1:1 精确物理对齐：
 * 1. `36` 个 `24m × 24m` 无缝区块 (`cx, cz ∈ [-3, +2]`, 覆盖 `[-72, +72]`)，面积较旧版扩大超 5 倍；
 * 2. 十大核心街区全部舒展扩建为大型城邦街坊，并补齐外围 26 座松林、麦浪、果园、古石阵与山庄探索区块；
 * 3. 保留同材质静态 `.glb` 预合并与 Layer-1 隐式代理柱拾取，视野扩容同时维持极低 Draw Calls。
 */

import { addInstancedProto, createMergedStaticClone } from "./scene3d-actors.js";
import { createStylizedWaterMesh } from "./scene3d-stylized.js";

const CHUNK_SIZE = 24;
const GRID_MIN = -3;
const GRID_MAX = 2;
const CANAL_HALF_W = 4.2;

const CHUNK_LANDMARK_SPECS = {
  // === 南城门石拱城墙 (0,2) / (-1,2) / (1,2) / (-2,2) ===
  "0,2": {
    buildings: [
      ["world/south_gate.glb", 0, 54.0, 3.55, 0, false],
      ["world/wall_straight.glb", -6.2, 54.0, 2.75, 0, false],
      ["world/wall_straight.glb", 6.2, 54.0, 2.75, 0, false],
      ["world/wall_straight.glb", -11.4, 54.0, 2.75, 0, false],
      ["world/wall_straight.glb", 11.4, 54.0, 2.75, 0, false],
    ],
    props: {
      "world/flag_gold.glb": [[-3.4, 0, 50.8, 5.4, 0.25], [3.4, 0, 50.8, 5.4, -0.25]],
      "world/banner_crimson.glb": [[-4.8, 0, 52.8, 1.45, 0], [4.8, 0, 52.8, 1.45, 0]],
      "world/bush_round.glb": [[-4.8, 0, 57.6, 1.35, 0.4], [4.8, 0, 57.6, 1.35, 1.6]],
      "world/flower_gold.glb": [[-3.8, 0, 58.2, 1.4, 0.6], [3.8, 0, 58.2, 1.4, 1.9]],
    },
  },
  "-1,2": {
    buildings: [
      ["world/tower_yellow.glb", -16.2, 53.6, 3.55, 0.12, true],
      ["world/wall_straight.glb", -20.8, 54.0, 2.75, 0, false],
    ],
    props: {
      "world/tree_canopy.glb": [[-10.6, 0, 58.4, 0.95, 0.7], [-21.4, 0, 59.2, 0.92, 2.1]],
      "world/flower_blue.glb": [[-14.2, 0, 49.4, 1.35, 0.5]],
    },
  },
  "1,2": {
    buildings: [
      ["world/tower_yellow.glb", 16.2, 53.6, 3.55, -0.12, true],
      ["world/wall_straight.glb", 20.8, 54.0, 2.75, 0, false],
      ["world/wall_straight.glb", 25.8, 54.0, 2.75, 0, false],
      ["world/tower_yellow.glb", 30.2, 53.6, 3.6, -0.2, true],
    ],
    props: {
      "world/tree_canopy.glb": [[36.4, 0, 56.8, 0.96, 1.2], [42.8, 0, 52.4, 0.92, 2.4]],
      "world/flower_gold.glb": [[28.4, 0, 49.8, 1.35, 0.9]],
    },
  },
  "-2,2": {
    buildings: [
      ["world/wall_straight.glb", -25.8, 54.0, 2.75, 0, false],
      ["world/tower_yellow.glb", -30.2, 53.6, 3.6, 0.2, true],
    ],
    props: {
      "world/tree_oak.glb": [[-38.6, 0, 56.4, 1.38, 0.8], [-44.2, 0, 52.8, 1.32, 2.0]],
      "world/bush_round.glb": [[-34.2, 0, 50.6, 1.28, 1.1]],
    },
  },
  "-3,2": {
    props: {
      "world/rock_moss.glb": [[-54.0, 0, 48.0, 2.8, 0.5], [-60.4, 0, 54.8, 2.4, 1.8]],
      "world/boulder_sculpted.glb": [[-50.2, 0, 52.8, 1.35, 0.9]],
      "world/tree_forest_broad.glb": [[-62.4, 0, 58.6, 1.35, 0.9], [-51.8, 0, 59.4, 1.25, 2.2]],
      "world/flower_blue.glb": [[-56.2, 0, 51.2, 1.4, 0.4]],
    },
  },
  "2,2": {
    props: {
      "world/tree_forest_tall.glb": [[56.8, 0, 57.4, 1.35, 0.6], [62.2, 0, 50.8, 1.28, 1.9]],
      "world/boulder_sculpted.glb": [[52.6, 0, 55.2, 1.35, 1.1]],
      "world/flower_gold.glb": [[50.4, 0, 51.6, 1.38, 0.8]],
    },
  },

  // === 第 1 街区：南城门迎宾大道 (0,1) ===
  "0,1": {
    districtId: "south_gate",
    buildings: [
      ["world/tavern_yellow.glb", -8.6, 43.5, 4.25, 1.45, true],
      ["world/home_blue_b.glb", 8.6, 43.8, 4.35, -1.45, true],
      ["world/market_red.glb", -7.6, 35.4, 3.35, 1.48, true],
      ["world/market_blue.glb", 7.6, 35.6, 3.35, -1.48, true],
      ["world/barracks_blue.glb", 15.2, 46.5, 3.45, -1.05, true],
    ],
    props: {
      "world/flag_crimson.glb": [[-4.2, 0, 38.6, 5.0, 0.4], [4.2, 0, 38.6, 5.0, -0.4]],
      "world/crate_big.glb": [[-5.2, 0, 38.2, 2.85, 0.25]],
      "world/crate_open.glb": [[5.2, 0, 41.6, 2.85, -0.35], [-5.4, 0, 46.2, 2.7, 0.6]],
      "world/barrel.glb": [[5.6, 0, 38.4, 2.8, 0.3], [-5.8, 0, 39.2, 2.75, 1.2]],
      "world/sack.glb": [[5.4, 0, 42.3, 4.6, 0.8], [-5.0, 0, 45.4, 4.5, 0.2]],
      "world/wheelbarrow.glb": [[5.8, 0, 45.8, 3.1, -0.7]],
      "world/tree_canopy.glb": [[16.8, 0, 36.8, 0.96, 0.5], [-16.8, 0, 36.4, 0.94, 2.1]],
      "world/flower_gold.glb": [[-4.8, 0, 41.8, 1.38, 0.4], [4.8, 0, 39.6, 1.38, 1.7]],
    },
  },
  "-1,1": {
    buildings: [
      ["world/windmill_yellow.glb", -22.4, 42.6, 4.55, 0.45, true],
      ["world/grain_field.glb", -16.8, 32.4, 2.55, -0.3, false],
      ["world/grain_field.glb", -21.2, 35.8, 2.5, 0.2, false],
    ],
    props: {
      "world/fence_wood.glb": [[-14.2, 0, 35.2, 2.2, 1.57], [-19.4, 0, 39.4, 2.2, 0.3]],
      "world/wheelbarrow.glb": [[-17.8, 0, 41.2, 3.1, 0.9]],
      "world/sack.glb": [[-19.6, 0, 43.2, 4.7, 0.5]],
      "world/flower_gold.glb": [[-14.6, 0, 44.8, 1.38, 0.5]],
    },
  },
  "-2,1": {
    districtId: "blacksmith",
    buildings: [
      ["world/blacksmith_red.glb", -41.5, 43.2, 4.35, 0.58, true],
      ["world/home_yellow_a.glb", -28.6, 47.2, 4.15, 0.72, true],
    ],
    props: {
      "world/weaponrack.glb": [[-37.4, 0, 41.8, 3.3, 0.5], [-44.2, 0, 40.2, 3.2, 1.1]],
      "world/crate_big.glb": [[-35.6, 0, 42.4, 2.9, 0.4]],
      "world/cargo_stack.glb": [[-36.2, 0, 44.6, 1.15, 0.3]],
      "world/crest_sword_shield.glb": [[-42.6, 0, 40.8, 1.35, 0.58]],
      "world/barrel.glb": [[-44.8, 0, 43.6, 2.85, 0.4], [-36.8, 0, 44.2, 2.75, 1.4]],
      "world/fence_stone.glb": [[-42.6, 0, 33.4, 2.3, 1.57], [-45.8, 0, 33.4, 2.3, 1.57]],
      "world/bush_round.glb": [[-33.6, 0, 45.6, 1.3, 0.6]],
    },
  },
  "-3,1": {
    buildings: [
      ["world/home_red_b.glb", -49.2, 39.4, 4.2, 1.22, true],
      ["world/lumbermill_green.glb", -48.6, 49.4, 3.85, 0.85, true],
    ],
    props: {
      "world/lumber_stack.glb": [[-52.2, 0, 47.4, 1.4, 0.6]],
      "world/tree_oak.glb": [[-54.8, 0, 41.2, 1.45, 0.7], [-60.4, 0, 34.8, 1.38, 2.1]],
      "world/tree_pine.glb": [[-58.6, 0, 46.8, 1.48, 1.4]],
      "world/rock_moss.glb": [[-56.2, 0, 31.6, 2.4, 0.9]],
    },
  },
  "1,1": {
    buildings: [
      ["world/tavern_yellow.glb", 32.5, 39.5, 4.15, -0.82, true],
      ["world/lumbermill_green.glb", 44.2, 43.6, 3.95, -0.65, true],
    ],
    props: {
      "world/fence_wood.glb": [[35.6, 0, 34.2, 2.2, 1.57], [38.8, 0, 34.2, 2.2, 1.57]],
      "world/crate_open.glb": [[36.4, 0, 41.6, 2.75, 0.4]],
      "world/tree_canopy.glb": [[26.8, 0, 45.2, 0.94, 1.8], [41.6, 0, 33.6, 0.92, 0.7]],
      "world/flower_blue.glb": [[29.4, 0, 35.8, 1.38, 0.4]],
    },
  },
  "2,1": {
    buildings: [
      ["world/home_yellow_b.glb", 51.4, 36.8, 4.2, -1.45, true],
    ],
    props: {
      "world/tree_canopy.glb": [[48.6, 0, 49.2, 0.98, 0.6], [58.4, 0, 42.6, 0.95, 1.9]],
      "world/tree_grove.glb": [[61.2, 0, 31.8, 2.5, 1.2]],
      "world/flower_gold.glb": [[53.8, 0, 42.4, 1.38, 1.5]],
    },
  },

  // === 第 2 / 3 / 4 街区：水井广场 (0,0)、东市集 (1,0/2,0)、龙息酒馆 (-2,0/-1,0) ===
  "0,0": {
    districtId: "well_plaza",
    buildings: [
      ["world/well_yellow.glb", -5.2, 18.4, 3.65, 0.35, false],
      ["world/home_red_b.glb", 9.8, 14.6, 4.45, -1.52, true],
      ["world/home_yellow_b.glb", -10.2, 14.2, 4.45, 1.52, true],
      ["world/home_wayfarer.glb", -9.6, 23.6, 4.35, 1.28, true],
      ["world/home_red_a.glb", 9.6, 23.6, 4.35, -1.28, true],
      ["world/chest_gold.glb", -6.2, 21.4, 0.95, 0.65, false],
    ],
    props: {
      "world/flag_azure.glb": [[-5.8, 0, 7.2, 5.0, 0.2], [5.8, 0, 7.2, 5.0, -0.2]],
      "world/crate_big.glb": [[5.4, 0, 21.2, 2.85, 0.6], [-5.6, 0, 12.2, 2.85, 0.2]],
      "world/barrel.glb": [[6.2, 0, 13.4, 2.8, 0.4], [-6.4, 0, 22.8, 2.8, 1.2]],
      "world/waterlily.glb": [[-8.6, -0.2, 3.1, 4.0, 0.4], [8.8, -0.2, 3.2, 3.8, 1.7]],
      "world/waterplant.glb": [[-10.2, -0.18, 3.65, 5.0, 0.5], [10.4, -0.18, 3.65, 5.0, 1.8]],
      "world/tree_canopy.glb": [[15.6, 0, 19.6, 0.94, 0.8], [-15.8, 0, 19.4, 0.92, 2.4]],
      "world/bush_round.glb": [[6.8, 0, 18.8, 1.25, 0.5], [-7.2, 0, 18.6, 1.25, 1.9]],
    },
  },
  "1,0": {
    districtId: "east_market",
    buildings: [
      ["world/market_yue.glb", 30.4, 23.8, 3.95, -0.38, true],
      ["world/market_red.glb", 35.6, 15.6, 3.45, -0.95, true],
      ["world/market_blue.glb", 21.4, 24.2, 3.35, 0.52, true],
      ["world/home_yellow_b.glb", 42.5, 18.4, 4.3, -1.62, true],
    ],
    props: {
      "world/flag_gold.glb": [[24.8, 0, 12.4, 5.0, -0.4], [32.4, 0, 10.6, 5.0, 0.2]],
      "world/crate_big.glb": [[32.6, 0, 14.2, 2.95, 0.3]],
      "world/cargo_stack.glb": [[27.4, 0, 23.6, 1.18, -0.4], [36.2, 0, 13.6, 1.1, 0.5]],
      "world/sack.glb": [[33.4, 0, 14.8, 4.7, 1.1], [23.8, 0, 22.8, 4.6, 0.4]],
      "world/barrel.glb": [[31.8, 0, 14.3, 2.8, 0.8], [36.8, 0, 19.6, 2.8, 0.2]],
      "world/wheelbarrow.glb": [[29.6, 0, 13.8, 3.1, -0.6]],
      "world/waterlily.glb": [[36.4, -0.2, 3.1, 4.0, 0.9], [20.4, -0.2, 3.2, 3.8, 0.3]],
      "world/waterplant.glb": [[34.8, -0.18, 3.65, 5.0, 0.7], [21.8, -0.18, 3.65, 4.8, 1.9]],
      "world/flower_gold.glb": [[25.4, 0, 14.2, 1.38, 0.6], [34.2, 0, 22.8, 1.4, 1.5]],
    },
  },
  "2,0": {
    buildings: [
      ["world/home_blue_b.glb", 48.2, 26.5, 4.25, -1.5, true],
    ],
    props: {
      "world/tree_forest_broad.glb": [[46.2, 0, 12.4, 1.28, 1.1], [56.8, 0, 20.4, 1.32, 2.5]],
      "world/tree_forest_tall.glb": [[61.4, 0, 12.8, 1.35, 0.7]],
      "world/waterlily.glb": [[51.2, -0.2, 3.1, 3.9, 1.4]],
      "world/flower_blue.glb": [[52.4, 0, 16.8, 1.38, 0.9]],
    },
  },
  "-1,0": {
    buildings: [
      ["world/home_yellow_b.glb", -19.6, 24.4, 4.2, 2.45, true],
      ["world/market_blue.glb", -21.8, 13.8, 3.25, 0.65, true],
    ],
    props: {
      "world/fence_wood.glb": [[-17.4, 0, 21.8, 2.1, 0], [-18.6, 0, 11.4, 2.1, 1.57]],
      "world/barrel.glb": [[-18.2, 0, 9.8, 2.8, 0.7]],
      "world/waterlily.glb": [[-18.8, -0.2, 3.1, 3.9, 0.8]],
      "world/flower_blue.glb": [[-16.4, 0, 15.6, 1.38, 0.3]],
    },
  },
  "-2,0": {
    districtId: "tavern",
    buildings: [
      ["world/tavern_red.glb", -28.4, 23.8, 4.35, 0.42, true],
      ["world/home_wayfarer.glb", -35.2, 25.2, 4.2, 0.95, true],
      ["world/home_wayfarer.glb", -46.5, 16.8, 4.25, 0.55, true],
    ],
    props: {
      "world/flag_crimson.glb": [[-25.4, 0, 16.8, 5.0, 0.4]],
      "world/barrel.glb": [[-24.2, 0, 21.4, 3.05, 0.3], [-24.9, 0, 21.9, 2.85, 1.2]],
      "world/keg_tavern.glb": [[-26.8, 0, 21.6, 1.05, 0.4]],
      "world/table_study.glb": [[-31.2, 0, 22.2, 0.92, 0.4]],
      "world/stool_wood.glb": [[-30.2, 0, 22.4, 1.1, 0], [-32.2, 0, 22.0, 1.1, 1.2]],
      "world/crate_open.glb": [[-23.6, 0, 21.2, 2.85, 0.4]],
      "world/waterlily.glb": [[-38.5, -0.2, 3.1, 3.8, 0.4]],
      "world/waterplant.glb": [[-40.2, -0.18, 3.65, 5.0, 1.1]],
      "world/flower_gold.glb": [[-29.6, 0, 14.8, 1.38, 1.2]],
    },
  },
  "-3,0": {
    buildings: [
      ["world/home_yellow_b.glb", -52.4, 25.4, 4.2, 1.05, true],
      ["world/grain_field.glb", -56.4, 15.8, 2.45, 0.25, false],
    ],
    props: {
      "world/tree_canopy.glb": [[-48.4, 0, 11.8, 0.96, 1.4]],
      "world/tree_grove.glb": [[-62.4, 0, 18.6, 2.6, 0.8]],
      "world/flower_gold.glb": [[-54.6, 0, 11.2, 1.38, 0.5]],
    },
  },

  // === 第 6 / 7 / 8 街区：公会城堡 (0,-1)、瓦殊医馆 (-2,-1)、光明圣堂 (1,-1) ===
  "0,-1": {
    districtId: "guild",
    buildings: [
      ["world/guild_castle.glb", -6.4, -27.2, 3.35, 0.42, true],
      ["world/castle_gold.glb", 6.4, -27.2, 3.05, -0.42, true],
      ["world/barracks_blue.glb", 14.2, -19.6, 3.5, -1.15, true],
    ],
    props: {
      "world/flag_azure.glb": [[-5.2, 0, -13.6, 5.4, 0.2], [5.2, 0, -13.6, 5.4, -0.2]],
      "world/flag_gold.glb": [[-3.8, 0, -21.8, 5.2, 0.1], [3.8, 0, -21.8, 5.2, -0.1]],
      "world/banner_azure.glb": [[-6.8, 0, -21.4, 1.35, 0.25], [6.8, 0, -21.4, 1.35, -0.25]],
      "world/table_banquet.glb": [[-10.4, 0, -18.2, 0.9, 0.4]],
      "world/fence_stone.glb": [[-8.6, 0, -13.2, 2.35, 1.57], [8.6, 0, -13.2, 2.35, 1.57]],
      "world/flower_blue.glb": [[-6.4, 0, -15.6, 1.4, 0.6], [6.4, 0, -15.6, 1.4, 1.7]],
    },
  },
  "-1,-1": {
    buildings: [
      ["world/barracks_blue.glb", -14.2, -19.6, 3.5, 1.15, true],
      ["world/watermill.glb", -21.6, -5.6, 3.85, 0, true],
    ],
    props: {
      "world/waterlily.glb": [[-18.8, -0.2, -3.1, 3.8, 0.6], [-12.4, -0.2, -3.2, 3.6, 1.8]],
      "world/waterplant.glb": [[-20.4, -0.18, -3.65, 5.0, 0.8]],
      "world/tree_pine.glb": [[-16.4, 0, -31.2, 1.42, 0.4]],
    },
  },
  "-2,-1": {
    districtId: "apothecary",
    buildings: [
      ["world/clinic_green.glb", -29.6, -24.8, 4.45, 0.38, true],
      ["world/home_wayfarer.glb", -36.8, -16.8, 4.2, 1.25, true],
    ],
    props: {
      "world/fence_stone.glb": [[-25.2, 0, -24.6, 2.25, 0.2], [-34.6, 0, -24.8, 2.25, -0.2]],
      "world/crate_big.glb": [[-25.4, 0, -21.6, 2.8, 0.4]],
      "world/barrel.glb": [[-26.2, 0, -22.2, 2.75, 0.5]],
      "world/tree_canopy.glb": [[-34.6, 0, -29.4, 0.95, 0.9]],
      "world/flower_blue.glb": [[-26.8, 0, -27.2, 1.38, 0.4], [-32.4, 0, -16.6, 1.35, 1.5]],
    },
  },
  "-3,-1": {
    buildings: [
      ["world/clinic_green.glb", -48.4, -21.6, 4.2, 0.85, true],
      ["world/grain_field.glb", -55.4, -15.4, 2.4, -0.2, false],
    ],
    props: {
      "world/tree_grove.glb": [[-61.8, 0, -22.4, 2.55, 0.6]],
      "world/bush_round.glb": [[-52.6, 0, -18.6, 1.3, 0.5]],
    },
  },
  "1,-1": {
    districtId: "cathedral",
    buildings: [
      ["world/shrine_washu.glb", 29.8, -25.2, 4.35, -0.32, true],
      ["world/home_red_b.glb", 39.4, -18.8, 4.2, -1.45, true],
    ],
    props: {
      "world/flag_crimson.glb": [[24.6, 0, -12.4, 5.0, -0.2], [31.4, 0, -12.4, 5.0, 0.2]],
      "world/rock_moss.glb": [[35.8, 0, -26.8, 2.45, 0.8]],
      "world/waterlily.glb": [[36.6, -0.2, -3.1, 3.9, 0.5]],
      "world/waterplant.glb": [[34.2, -0.18, -3.65, 5.0, 1.2]],
      "world/tree_pine.glb": [[16.4, 0, -31.2, 1.42, 1.9]],
      "world/flower_gold.glb": [[26.2, 0, -28.4, 1.38, 0.4], [34.4, 0, -21.2, 1.35, 1.6]],
    },
  },
  "2,-1": {
    buildings: [
      ["world/clinic_green.glb", 46.8, -26.4, 4.15, -2.1, true],
    ],
    props: {
      "world/tree_canopy.glb": [[49.2, 0, -16.8, 0.98, 2.4], [58.6, 0, -24.2, 0.94, 0.8]],
      "world/flower_gold.glb": [[52.4, 0, -19.6, 1.4, 1.1]],
    },
  },

  // === 第 9 / 10 街区：旅人观星营 (1,-2 / 2,-2) 与 北境哨塔 (0,-2 / -1,-2 / 0,-3) ===
  "1,-2": {
    districtId: "camp",
    buildings: [
      ["world/temple_shenzhou.glb", 31.8, -48.6, 4.35, -0.45, true],
      ["world/clinic_green.glb", 22.4, -49.2, 4.05, 0.35, true],
      ["world/well_yellow.glb", 26.4, -42.4, 3.25, 0.4, false],
    ],
    props: {
      "world/tent.glb": [[23.6, 0, -39.4, 3.45, 0.6], [36.8, 0, -39.8, 3.3, -0.6]],
      "world/crate_big.glb": [[34.6, 0, -41.8, 3.0, 0.3]],
      "world/flag_gold.glb": [[28.4, 0, -38.4, 5.0, -0.3]],
      "world/flower_blue.glb": [[25.4, 0, -46.8, 1.38, 0.3], [35.8, 0, -46.4, 1.38, 1.4]],
    },
  },
  "2,-2": {
    buildings: [
      ["world/archeryrange_green.glb", 45.6, -42.8, 3.85, -0.85, true],
    ],
    props: {
      "world/weaponrack.glb": [[42.4, 0, -39.2, 3.15, -0.6]],
      "world/archery_target.glb": [[47.8, 0, -39.6, 1.35, -0.8], [49.4, 0, -41.2, 1.35, -0.8]],
      "world/rock_moss.glb": [[52.4, 0, -46.8, 2.65, 0.5]],
      "world/tree_grove.glb": [[58.6, 0, -38.4, 2.55, 0.4]],
    },
  },
  "0,-2": {
    districtId: "outpost",
    buildings: [
      ["world/tower_yellow.glb", 10.4, -47.2, 3.65, -0.65, true],
    ],
    props: {
      "world/flag_azure.glb": [[3.6, 0, -43.8, 5.2, -0.3]],
      "world/weaponrack.glb": [[4.8, 0, -49.2, 3.15, -0.6]],
      "world/barrel.glb": [[5.6, 0, -45.6, 2.8, 0.4]],
    },
  },
  "-1,-2": {
    buildings: [
      ["world/barracks_blue.glb", -10.4, -46.8, 3.65, 0.75, true],
    ],
    props: {
      "world/flag_azure.glb": [[-3.6, 0, -43.8, 5.2, 0.3]],
      "world/tent.glb": [[-6.8, 0, -39.6, 3.3, 0.5]],
      "world/weaponrack.glb": [[-4.8, 0, -49.2, 3.15, 0.6]],
      "world/tree_pine.glb": [[-19.8, 0, -42.4, 1.42, 2.1]],
    },
  },
  "-2,-2": {
    buildings: [
      ["world/outpost_tower.glb", -44.6, -48.4, 3.65, 0.65, true],
    ],
    props: {
      "world/tree_pine.glb": [[-34.2, 0, -41.6, 1.4, 0.8], [-41.8, 0, -36.8, 1.36, 1.9]],
      "world/bush_round.glb": [[-38.6, 0, -45.2, 1.3, 0.6]],
    },
  },
  "-3,-2": {
    buildings: [
      ["world/lumbermill_green.glb", -51.2, -39.6, 3.75, 0.95, true],
    ],
    props: {
      "world/tree_grove.glb": [[-61.4, 0, -44.8, 2.6, 0.5]],
      "world/crate_big.glb": [[-48.6, 0, -35.8, 2.75, 0.3]],
    },
  },
  "0,-3": {
    buildings: [
      ["world/outpost_tower.glb", 0, -53.8, 4.05, 0, true],
      ["world/wall_straight.glb", -7.8, -55.2, 2.75, 0, false],
      ["world/wall_straight.glb", 7.8, -55.2, 2.75, 0, false],
      ["world/wall_straight.glb", -14.2, -55.2, 2.75, 0, false],
      ["world/wall_straight.glb", 14.2, -55.2, 2.75, 0, false],
    ],
    props: {
      "world/tree_forest_pine.glb": [[19.6, 0, -54.2, 1.35, 0.7], [-6.8, 0, -59.4, 1.32, 1.3], [6.8, 0, -59.4, 1.32, 2.4]],
    },
  },
  "-1,-3": {
    props: {
      "world/tree_forest_pine.glb": [[-22.8, 0, -53.6, 1.38, 0.8], [-14.6, 0, -60.2, 1.34, 1.9]],
      "world/boulder_sculpted.glb": [[-18.4, 0, -58.6, 1.35, 0.6]],
    },
  },
  "-2,-3": {
    props: {
      "world/rock_moss.glb": [[-39.6, 0, -52.4, 2.75, 0.8]],
      "world/tree_grove.glb": [[-34.8, 0, -59.6, 2.55, 1.4]],
    },
  },
  "-3,-3": {
    props: {
      "world/tree_grove.glb": [[-60.8, 0, -58.8, 2.65, 0.5], [-52.4, 0, -61.2, 2.5, 1.7]],
      "world/tree_pine.glb": [[-56.4, 0, -51.8, 1.48, 0.9]],
    },
  },
  "1,-3": {
    props: {
      "world/tree_pine.glb": [[28.6, 0, -56.8, 1.46, 0.6], [38.4, 0, -58.4, 1.42, 1.8]],
      "world/flower_blue.glb": [[32.4, 0, -53.6, 1.38, 0.4]],
    },
  },
  "2,-3": {
    props: {
      "world/tree_grove.glb": [[56.8, 0, -56.4, 2.6, 0.7]],
      "world/rock_moss.glb": [[50.8, 0, -58.6, 2.45, 1.5]],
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
          opacity: 0.68,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -3,
          polygonOffsetUnits: -4,
        })
      : null;
    this.activeGlbLoads = 0;
    this.pendingGlbQueue = [];
    this.focusX = 0;
    this.focusZ = 18.0;

    this.waterProto = createStylizedWaterMesh(THREE, CHUNK_SIZE + 0.08, CANAL_HALF_W * 2 + 0.32);
    this.sharedLandDepth = CHUNK_SIZE - CANAL_HALF_W;
    this.sharedBankGeo = new THREE.PlaneGeometry(CHUNK_SIZE + 0.08, this.sharedLandDepth + 0.08);
    this.sharedBankGeo.rotateX(-Math.PI / 2);
    this.sharedTileGeo = new THREE.PlaneGeometry(CHUNK_SIZE + 0.08, CHUNK_SIZE + 0.08);
    this.sharedTileGeo.rotateX(-Math.PI / 2);
    this.sharedCanalWallGeo = new THREE.BoxGeometry(CHUNK_SIZE + 0.06, 0.72, 0.24);
    this.sharedCanalBedGeo = new THREE.PlaneGeometry(CHUNK_SIZE + 0.08, CANAL_HALF_W * 2 + 0.4);
    this.sharedCanalBedGeo.rotateX(-Math.PI / 2);
    this.sharedCanalBedMat = new THREE.MeshBasicMaterial({ color: 0x0d3d3b });
    this.sharedWaterSliceGeo = new THREE.PlaneGeometry(CHUNK_SIZE + 0.08, CANAL_HALF_W * 2 + 0.28, 18, 12);
    this.sharedWaterSliceGeo.rotateX(-Math.PI / 2);
    this._tmpDummy = new THREE.Object3D();
    this.maxResidentChunks = this.isMobile ? 12 : 18;
    this.frameSeq = 0;

    this.sharedGrassGeo = new THREE.ConeGeometry(0.14, 0.58, 3);
    this.sharedGrassGeo.translate(0, 0.29, 0);
    this.grassUniforms = {
      uTime: { value: 0 },
      uTipColor: { value: new THREE.Color(0x8cb84b) },
      uBaseColor: { value: new THREE.Color(0x2b5929) },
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
          p.x += sin(uTime * 2.1 + wb.x * 0.35 + wb.z * 0.28) * 0.14 * vH * vH;
          p.z += cos(uTime * 1.7 + wb.z * 0.31) * 0.05 * vH * vH;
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
          if (vSeed > 0.82) {
            tip = mix(tip, vec3(0.96, 0.86, 0.42), smoothstep(0.65, 0.98, vH));
          } else if (vSeed > 0.70) {
            tip = mix(tip, vec3(0.72, 0.84, 0.96), smoothstep(0.68, 0.98, vH));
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
          glbPromise: null,
          fade: 0,
          lastUsedFrame: 0,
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

  _disposeChunkGroup(entry) {
    if (!entry.group) return;
    if (entry.mounted) this._unmountChunk(entry);
    if (this.spinningRotors.length > 0) {
      this.spinningRotors = this.spinningRotors.filter((r) => {
        let p = r.node;
        while (p) {
          if (p === entry.group) return false;
          p = p.parent;
        }
        return true;
      });
    }
    if (entry.fireflies?.points?.geometry) {
      entry.fireflies.points.geometry.dispose();
    }
    for (const ww of entry.warmWindows) {
      ww.geometry?.dispose?.();
    }
    entry.group.traverse((n) => {
      if (n.isInstancedMesh) {
        n.dispose();
      }
    });
    entry.group = null;
    entry.grassMesh = null;
    entry.fireflies = null;
    entry.warmWindows = [];
    entry.clickMeshes = [];
    entry.groundMeshes = [];
    entry.built = false;
    entry.glbPopulated = false;
    entry.glbLoading = false;
    entry.glbPromise = null;
    entry.fade = 0;
  }

  _evictLruChunks() {
    let builtCount = 0;
    const evictable = [];
    for (const entry of this.chunks.values()) {
      if (!entry.built) continue;
      builtCount += 1;
      if (!entry.targetActive && !entry.mounted && !entry.glbLoading) {
        evictable.push(entry);
      }
    }
    if (builtCount <= this.maxResidentChunks || evictable.length === 0) return;
    evictable.sort((a, b) => a.lastUsedFrame - b.lastUsedFrame);
    let excess = builtCount - this.maxResidentChunks;
    for (let i = 0; i < evictable.length && excess > 0; i += 1) {
      this._disposeChunkGroup(evictable[i]);
      excess -= 1;
    }
  }

  syncActiveWindow(activeKeys, playerX = 0, playerZ = 18.0, visibleRadius = 15.5) {
    this.focusX = playerX;
    this.focusZ = playerZ;
    let desiredSet = null;
    if (!this.isMobile && Array.isArray(activeKeys) && activeKeys.length > 0) {
      desiredSet = new Set(activeKeys);
    }
    const loadR = visibleRadius * (this.isMobile ? 1.52 : 1.65);
    const unloadR = visibleRadius * (this.isMobile ? 1.88 : 2.0);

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
    if (this.buildQueue.length > 1) {
      this.buildQueue.sort(
        (a, b) => distToChunkBox(playerX, playerZ, a.cx, a.cz) - distToChunkBox(playerX, playerZ, b.cx, b.cz),
      );
    }
  }

  _buildChunkBaseGeometry(entry) {
    const { THREE } = this;
    const group = new THREE.Group();
    const cx = entry.centerX;
    const cz = entry.centerZ;
    const crossesCanal = entry.cz === 0 || entry.cz === -1;

    if (crossesCanal) {
      const landDepth = this.sharedLandDepth;
      const landZ = entry.cz === 0 ? CANAL_HALF_W + landDepth * 0.5 : -(CANAL_HALF_W + landDepth * 0.5);
      const bank = new THREE.Mesh(this.sharedBankGeo, this.bankMaterial);
      bank.position.set(cx, 0, landZ);
      bank.receiveShadow = !this.isMobile;
      bank.userData = { walkableGround: true };
      entry.groundMeshes.push(bank);
      group.add(bank);

      const canalWall = new THREE.Mesh(this.sharedCanalWallGeo, this.stoneMaterial);
      canalWall.position.set(cx, -0.36, entry.cz === 0 ? CANAL_HALF_W : -CANAL_HALF_W);
      group.add(canalWall);

      if (entry.cz === 0) {
        const bed = new THREE.Mesh(this.sharedCanalBedGeo, this.sharedCanalBedMat);
        bed.position.set(cx, -0.78, 0);
        group.add(bed);

        const waterSlice = new THREE.Mesh(this.sharedWaterSliceGeo, this.waterProto.mesh.material);
        waterSlice.position.set(cx, -0.22, 0);
        group.add(waterSlice);
      }
    } else {
      const tile = new THREE.Mesh(this.sharedTileGeo, this.bankMaterial);
      tile.position.set(cx, 0, cz);
      tile.receiveShadow = !this.isMobile;
      tile.userData = { walkableGround: true };
      entry.groundMeshes.push(tile);
      group.add(tile);
    }

    const grassCount = this.isMobile ? 22 : 42;
    const gm = new THREE.InstancedMesh(this.sharedGrassGeo, this.sharedGrassMat, grassCount);
    const dummy = this._tmpDummy;
    let seed = (entry.cx + 7) * 1973 + (entry.cz + 7) * 997;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    let placed = 0;
    let guard = 0;
    while (placed < grassCount && guard < 140) {
      guard += 1;
      const gx = entry.minX + 1.1 + rnd() * (CHUNK_SIZE - 2.2);
      const gz = entry.minZ + 1.1 + rnd() * (CHUNK_SIZE - 2.2);
      if (Math.abs(gz) < 8.2 || (Math.abs(gx) < 3.8 && Math.abs(gz) < 55.0)) continue;
      dummy.position.set(gx, 0, gz);
      dummy.rotation.set(0, rnd() * Math.PI * 2, 0);
      const sc = 0.86 + rnd() * 0.72;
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
      entry.fireflies = this.fireflyKit.createChunkSwarm(entry, this.isMobile ? 16 : 28);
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
        const rad = Math.max(2.4, (bScale || 3.4) * 1.18);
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
          dummy.position.set(sx, 0.056, sz);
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
        if (n.name === "wall_straight_gate_door_left") n.rotation.y = -1.38;
        else if (n.name === "wall_straight_gate_door_right") n.rotation.y = 1.38;
      }
    });
  }

  _ensureChunkGlbAssets(entry, bypassThrottle = false) {
    if (entry.glbPopulated || entry.glbLoading || !entry.spec) return;
    if (!bypassThrottle && this.activeGlbLoads >= 4) {
      if (!this.pendingGlbQueue.includes(entry)) this.pendingGlbQueue.push(entry);
      return;
    }
    entry.glbLoading = true;
    this.activeGlbLoads += 1;
    const spec = entry.spec;
    const buildings = spec.buildings || [];
    const propEntries = Object.entries(spec.props || {});

    entry.glbPromise = (async () => {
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
            const hitR = Math.max(2.2, bScale * 0.88);
            const hitH = Math.max(3.6, bScale * 1.32);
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
      this.activeGlbLoads = Math.max(0, this.activeGlbLoads - 1);
      if (this.pendingGlbQueue.length > 0) {
        this.pendingGlbQueue.sort(
          (a, b) =>
            distToChunkBox(this.focusX, this.focusZ, a.cx, a.cz) -
            distToChunkBox(this.focusX, this.focusZ, b.cx, b.cz),
        );
        const nxt = this.pendingGlbQueue.shift();
        if (nxt) this._ensureChunkGlbAssets(nxt);
      }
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

  async flushForPose(px, pz, radius = 56) {
    this.syncActiveWindow(null, px, pz, radius);
    while (this.buildQueue.length > 0) {
      const ent = this.buildQueue.shift();
      ent.queued = false;
      if (!ent.built) this._buildChunkBaseGeometry(ent);
    }
    for (const ent of this.chunks.values()) {
      const d = distToChunkBox(px, pz, ent.cx, ent.cz);
      ent.targetActive = d <= radius * 1.45;
      if (ent.targetActive) {
        if (!ent.built) this._buildChunkBaseGeometry(ent);
        this._mountChunk(ent);
        ent.fade = 1;
        ent.group.position.y = 0;
        if (ent.spec && !ent.glbPopulated && !ent.glbLoading) {
          this._ensureChunkGlbAssets(ent, true);
        }
      }
    }
    const waits = [];
    for (const ent of this.chunks.values()) {
      if (ent.glbPromise) waits.push(ent.glbPromise);
    }
    await Promise.all(waits);
  }

  step(dt, nowSec, perfTier, artStyle, fireflyGlow = 0, windowGlow = 0, rainIntensity = 0, skyUniforms = null) {
    this.frameSeq += 1;
    for (let b = 0; b < 2 && this.buildQueue.length > 0; b += 1) {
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
        entry.lastUsedFrame = this.frameSeq;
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
    if ((this.frameSeq & 31) === 0) {
      this._evictLruChunks();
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
