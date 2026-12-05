# 《言灵大陆：异乡旅人》Nano Banana 2 场景设计原稿 1:1 真 3D 建模与视觉回归契约

本规范对标 `TypewriterKeyboard/docs/IMAGE_TO_3D_MODELING_SOP.md`（Track B 零整盘底图真 3D 架构）与 [`RENDERING_HYPERREAL_DIORAMA_GOAL.md`](../../../Logos/docs/RENDERING_HYPERREAL_DIORAMA_GOAL.md)，锁死三幅 Nano Banana 2 `16:9` 主视觉场景及三幅移轴微缩沙盘（Diorama Tilt-Shift）机位的几何、PBR 粗糙度、水体光学、显存预算与 GitHub Actions 自动化视觉回归阈值（**G1–G8**）。

## 1. 三大核心主视觉机位与 1:1 造景清单（`aperture: "f11"` 全焦基线）

| 机位编号 | 透视相机 `(eye -> lookAt, FOV=42°)` | 核心 3D 几何与自然造景还原项 | 关键光学与去塑料指标 |
| :--- | :--- | :--- | :--- |
| **`view_01_canal_hearth`** | `(-20.2, 4.35, 1.05) -> (-2.2, 1.72, 0.25)` | 拱券石桥（双排雕花望柱栏杆 + 6 尊琥珀铜灯柱）、西岸双株垂柳帘幕 + 胡桃木垂钓栈桥（双木桶 + 弯竹竿 + 浮漂水环）、河岸浅滩卵石带、右岸青石火塘三脚铁釜与半木构石屋 | 浅滩双尺度 Voronoi `d2-d1` 金色水底焦散平滑过渡至深翡翠河心（Beer-Lambert 消光）；石材凹槽 `roughness ~ 0.94` 与湿润棱面 `0.52–0.78` 干湿对比 |
| **`view_02_plaza_guild`** | `(0.6, 5.8, 30.2) -> (0.0, 2.0, 4.2)` | 八角青石镶边广场、双层雕花石盆涌泉 + 6 座陶盆花箱、斜撑梁架半开放木亭 + 垂挂彩幡、带拱肋/木辐轮/双辕杆的四轮篷车、北岸多层石砌台基与王城主阶梯 | 石缝橄榄青苔与泥砂灰浆、墙根 Depth Contact AO、木梁纵向纤维微法线 |
| **`view_03_camp_dusk`** | `(28.2, 3.85, -30.6) -> (29.0, 2.22, -41.5)` | 14 石围砌营火三脚铁釜、3 条半圆围坐原木长凳、双座透暖光帆布帐篷、圆阶石座双环黄铜浑天仪、4 尊镶嵌青金发光符文的青苔巨石碑、暮色松林与花丛 | 暮色暖琥珀天际至靛青远山雾气过渡、黄铜真金属 PMREM 镜面反射、符文局部辉光 |

## 2. 三大移轴微缩沙盘验证机位（`diorama_tiltshift_plates`）

| 机位编号 | 相机参数 `(eye -> lookAt, FOV)` | 光圈 / 风格 (`aperture / artStyle`) | 验证职责与输出帧 |
| :--- | :--- | :--- | :--- |
| **`diorama_canal_f18`** | `(-18.5, 9.8, 18.2) -> (-1.2, 1.4, 0.5)`, `FOV=27°` | `f1.8` · `watercolor` (`hour=15.5`) | 长焦微缩移轴实拍帧 (`05_diorama_canal_tiltshift.png`)：中景焦带 RCAS 超锐利，前景/远景呈现平滑混合深度+倾斜散景虚化 |
| **`diorama_canal_f11_ref`** | `(-18.5, 9.8, 18.2) -> (-1.2, 1.4, 0.5)`, `FOV=27°` | `f11` · `watercolor` (`hour=15.5`) | 同构图全焦平直对照帧 (`06_diorama_canal_flat_f11.png`)：证明中景零额外模糊且上下边缘散景仅由 `f1.8` 光学产生 |
| **`diorama_plaza_f40`** | `(0.8, 12.6, 36.5) -> (0.0, 1.8, 8.0)`, `FOV=28°` | `f4.0` · `miniature_pbr` (`hour=15.5`) | 广场与王城长焦微缩沙盘帧 (`07_diorama_plaza_tiltshift.png`)：晴昼黄金微缩光照 + 平衡 `f4.0` 移轴景深 |

## 3. 八道阻塞式自动化视觉与架构门禁（Gates G1–G8）

1. **G1 · 合批 Draw Calls 与资源池上限**：静态子树按材质合批后，`scene_draw_calls <= 185`，`geometries <= 180`，`textures <= 48`，`loaded_glb_count >= 18`，`scene_triangles >= 12000`。
2. **G2 · 低显存 FBO 与 WebGL2 安全红线**：`est_rt_vram_mb <= 28.0`；`sceneRt` 禁止同时启用 `samples > 0` 与 `DepthTexture`；多视角切换前后无几何体/纹理泄露。
3. **G3 · 首屏极速唤醒与帧耗时探测**：无头 Chromium WebGL2 冷启动 `wall_boot_ms <= 18000`；采集 `runPerfProbe(10)` 帧耗时遥测。
4. **G4 · 超写实微肌理与全屏零杂线**：`05_diorama_canal_tiltshift.png` 焦带微梯度 `focal_micro_grad >= 5.0`；石板/广场 `std_luma >= 4.0 / 3.5`；行/列接缝尖峰 `<= 26.0`，暗裂纹占比 `<= 0.08`，过饱和荧光占比 `<= 0.08`，平均饱和度 `0.10..0.66`。
5. **G5 · 移轴焦带锐度选择性**：对比 `05_diorama_canal_tiltshift.png` 中景焦带（`y ∈ [0.35, 0.68]`）与上下散景边缘带（`y ∈ [0.02, 0.18] ∪ [0.82, 0.98]`），`focal_to_edge_sharpness_ratio >= 1.65`。
6. **G6 · 移轴散景 vs `f11` 光学差分门禁**：对比 `05` (`f1.8`) 与 `06` (`f11`)，上下散景带像素平均绝对差 `tilt_edge_mad >= 3.8`，同时中景焦带 `center_focal_diff` 保持紧凑锐利。
7. **G7 · 翡翠运河光学与真 3D 多角度视差**：`view_01` 运河水体满足翡翠青绿主色相（`G > R+8`, `B > R+4`）且焦散 `std_luma >= 5.0`；绕目标点侧旋 `+30°` 后 `parallax_yaw30_mad >= 14.0`。
8. **G8 · 18 区光度/色度 1:1 对齐与双验收大图**：三主视角（`f11` 采集）18 个语义分区 `overall_18zone_rgb_dist <= 24.0`（单视角均值 `<= 58.0`），自动导出 `logos_visual_regression_sheet.png` 与 `logos_diorama_tiltshift_sheet.png` 至 GitHub Release。
