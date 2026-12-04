#!/usr/bin/env python3
"""
言灵大陆 · Nano Banana 2 主视觉 1:1 光学、构图、零杂线、去塑料化与真 3D 视差阻断式门禁
(`scripts/visual_gate_metrics.py`)

执行 6 重定量门禁并生成 3×3 高清对半切分验收大图 (`logos_visual_regression_sheet.png`) + `visual_regression_report.json`：
1. `boot_and_perf`：并发首屏唤醒耗时、已加载 GLB 模型数、3D 三角面规模与合批 Draw Calls；
2. `zero_screen_lines`：扫描全屏行/列高频亮白与漆黑接缝突变脉冲，根除 24m 区块黑线、Z-fighting 条纹与裂纹描边；
3. `anti_plastic_optics`：验证岩石/青石表面高频微凹凸标准差 (`micro_std`) 与自然矿物/草木饱和度分布，拒绝塑料荧光；
4. `canal_water_optics`：验证运河翡翠青绿水体色相优势与 Voronoi 焦散/水底鹅卵石亮度层次；
5. `true_3d_parallax`：验证主视角 `+30°` 镜头旋转真实三维视差像素位移（拒绝 2D 背景贴图假 3D）；
6. `nano_banana2_parity`：核验三大主视角 18 个语义分区与 Nano Banana 2 原稿光度剖面的明暗层级与色度对齐度。
"""

from __future__ import annotations

import colorsys
import json
import math
import sys
from pathlib import Path
from PIL import Image, ImageDraw


def crop_stats(img: Image.Image, box_norm: list[float]) -> dict:
    w, h = img.size
    x0 = max(0, min(w - 2, int(round(box_norm[0] * w))))
    y0 = max(0, min(h - 2, int(round(box_norm[1] * h))))
    x1 = max(x0 + 2, min(w, int(round(box_norm[2] * w))))
    y1 = max(y0 + 2, min(h, int(round(box_norm[3] * h))))
    sub = img.crop((x0, y0, x1, y1)).convert("RGB")
    px = list(sub.getdata())
    n = max(1, len(px))
    mr = sum(p[0] for p in px) / n
    mg = sum(p[1] for p in px) / n
    mb = sum(p[2] for p in px) / n
    lumas = [0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2] for p in px]
    mean_luma = sum(lumas) / n
    var_luma = sum((l - mean_luma) ** 2 for l in lumas) / n
    std_luma = math.sqrt(var_luma)

    # 局部相邻像素高频微纹理梯度
    sw, sh = sub.size
    grad_acc = 0.0
    grad_cnt = 0
    for yy in range(0, sh - 1, 2):
        row_off = yy * sw
        for xx in range(0, sw - 1, 2):
            c0 = lumas[row_off + xx]
            cx = lumas[row_off + xx + 1]
            cy = lumas[row_off + sw + xx]
            grad_acc += 0.5 * (abs(cx - c0) + abs(cy - c0))
            grad_cnt += 1
    micro_grad = grad_acc / max(1, grad_cnt)

    return {
        "rgb": [round(mr, 1), round(mg, 1), round(mb, 1)],
        "luma": round(mean_luma, 1),
        "std_luma": round(std_luma, 2),
        "micro_grad": round(micro_grad, 2),
    }


def scan_seam_lines_and_chroma(img: Image.Image) -> dict:
    small = img.convert("RGB").resize((344, 192), Image.Resampling.BILINEAR)
    w, h = small.size
    px = list(small.getdata())

    sats = []
    neon_cnt = 0
    dark_crack_cnt = 0
    for r, g, b in px:
        _, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
        sats.append(s)
        if s > 0.86 and v > 0.72:
            neon_cnt += 1
        if v < 0.035:
            dark_crack_cnt += 1

    # 检测下半屏地面/建筑区域是否存在贯穿整行或整列的接缝尖峰线
    y_start = int(h * 0.36)
    row_means = []
    for y in range(y_start, h):
        off = y * w
        row_means.append(sum(0.299 * px[off + x][0] + 0.587 * px[off + x][1] + 0.114 * px[off + x][2] for x in range(w)) / w)
    max_row_spike = 0.0
    for i in range(1, len(row_means) - 1):
        neighbor = 0.5 * (row_means[i - 1] + row_means[i + 1])
        max_row_spike = max(max_row_spike, abs(row_means[i] - neighbor))

    col_means = []
    for x in range(w):
        col_means.append(
            sum(0.299 * px[y * w + x][0] + 0.587 * px[y * w + x][1] + 0.114 * px[y * w + x][2] for y in range(y_start, h))
            / max(1, h - y_start)
        )
    max_col_spike = 0.0
    for i in range(1, len(col_means) - 1):
        neighbor = 0.5 * (col_means[i - 1] + col_means[i + 1])
        max_col_spike = max(max_col_spike, abs(col_means[i] - neighbor))

    total = len(px)
    return {
        "mean_saturation": round(sum(sats) / total, 4),
        "neon_oversat_ratio": round(neon_cnt / total, 4),
        "extreme_dark_crack_ratio": round(dark_crack_cnt / total, 4),
        "max_row_seam_spike": round(max_row_spike, 2),
        "max_col_seam_spike": round(max_col_spike, 2),
    }


def mean_abs_diff(img_a: Image.Image, img_b: Image.Image) -> float:
    a = list(img_a.convert("RGB").resize((344, 192), Image.Resampling.BILINEAR).getdata())
    b = list(img_b.convert("RGB").resize((344, 192), Image.Resampling.BILINEAR).getdata())
    acc = 0.0
    for pa, pb in zip(a, b):
        acc += (abs(pa[0] - pb[0]) + abs(pa[1] - pb[1]) + abs(pa[2] - pb[2])) / 3.0
    return round(acc / max(1, len(a)), 2)


def rgb_distance(a: list[float], b: list[float]) -> float:
    return round(math.sqrt(((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) / 3.0), 2)


def build_comparison_sheet(out_dir: Path, mockup_dir: Path, pairs: list[tuple[str, Path, Path]]) -> Path:
    tile_w, tile_h = 440, 246
    pad = 16
    header_h = 44
    cols = 3
    rows = len(pairs) + 1
    sheet_w = pad + cols * (tile_w + pad)
    sheet_h = header_h + pad + rows * (tile_h + 28 + pad)
    sheet = Image.new("RGB", (sheet_w, sheet_h), (18, 22, 30))
    draw = ImageDraw.Draw(sheet)

    draw.text(
        (pad, 14),
        "Logos: Wayfarer V6.2 — Nano Banana 2 Master Target vs Live WebGL2 3D Render vs 50/50 Split Parity",
        fill=(254, 243, 199),
    )

    for r_idx, (title, target_p, render_p) in enumerate(pairs):
        tgt = Image.open(target_p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
        ren = Image.open(render_p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
        split = Image.new("RGB", (tile_w, tile_h))
        half = tile_w // 2
        split.paste(tgt.crop((0, 0, half, tile_h)), (0, 0))
        split.paste(ren.crop((half, 0, tile_w, tile_h)), (half, 0))
        sdraw = ImageDraw.Draw(split)
        sdraw.line([(half, 0), (half, tile_h)], fill=(250, 204, 21), width=2)

        y0 = header_h + pad + r_idx * (tile_h + 28 + pad)
        for c_idx, (sub_img, caption) in enumerate(
            [
                (tgt, f"{title} [Target Reference]"),
                (ren, f"{title} [WebGL2 Live 3D]"),
                (split, f"{title} [50/50 Split Parity]"),
            ]
        ):
            x0 = pad + c_idx * (tile_w + pad)
            draw.text((x0, y0), caption, fill=(226, 232, 240))
            sheet.paste(sub_img, (x0, y0 + 22))

    # 底部行：首屏实机 HUD 帧 + +30° 环绕视差帧
    bot_y = header_h + pad + len(pairs) * (tile_h + 28 + pad)
    hud_p = out_dir / "00_boot_gameplay_hud.png"
    yaw_p = out_dir / "04_canal_parallax_yaw30.png"
    for c_idx, (p, cap) in enumerate(
        [
            (hud_p, "00 Fast-Boot Interactive HUD + 3D Stage"),
            (yaw_p, "04 +30 deg Camera Yaw True-3D Parallax Proof"),
            (pairs[0][2], "01 Baseline 0 deg Camera Pose"),
        ]
    ):
        if p.exists():
            im = Image.open(p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
            x0 = pad + c_idx * (tile_w + pad)
            draw.text((x0, bot_y), cap, fill=(167, 243, 208))
            sheet.paste(im, (x0, bot_y + 22))

    out_sheet = out_dir / "logos_visual_regression_sheet.png"
    sheet.save(out_sheet, format="PNG", optimize=True)
    return out_sheet


def main() -> int:
    out_dir = Path(sys.argv[1]).resolve()
    mockup_dir = Path(sys.argv[2]).resolve()

    profile = json.loads((mockup_dir / "scene_optical_profile.json").read_text("utf-8"))
    telemetry = json.loads((out_dir / "probe_telemetry.json").read_text("utf-8"))

    target_files = {
        "view_01_canal_hearth": mockup_dir / "01_canal_hearth_target.png",
        "view_02_plaza_guild": mockup_dir / "02_plaza_guild_target.png",
        "view_03_camp_dusk": mockup_dir / "03_camp_dusk_target.png",
    }
    render_files = {
        "view_01_canal_hearth": out_dir / "01_canal_hearth_render.png",
        "view_02_plaza_guild": out_dir / "02_plaza_guild_render.png",
        "view_03_camp_dusk": out_dir / "03_camp_dusk_render.png",
    }

    failures: list[str] = []
    views_report: dict = {}

    # Gate 1: Fast Boot & Geometry / Draw-Call Health
    wall_boot_ms = telemetry.get("wallBootMs", 99999)
    v1_meta = telemetry.get("views", {}).get("view_01_canal_hearth", {})
    loaded_glbs = v1_meta.get("loadedGlbCount", 0)
    triangles = v1_meta.get("triangles", 0)
    draw_calls = v1_meta.get("drawCalls", 9999)

    if wall_boot_ms > 22000:
        failures.append(f"boot_too_slow: wallBootMs={wall_boot_ms}ms > 22000ms")
    if loaded_glbs < 18:
        failures.append(f"insufficient_glbs: loadedGlbCount={loaded_glbs} < 18")
    if triangles < 12000:
        failures.append(f"scene_too_sparse: triangles={triangles} < 12000")
    if draw_calls > 420:
        failures.append(f"excessive_draw_calls: drawCalls={draw_calls} > 420")

    all_zone_dists: list[float] = []

    for plate in profile["nano_banana2_master_plates"]:
        vid = plate["id"]
        img = Image.open(render_files[vid]).convert("RGB")
        line_chroma = scan_seam_lines_and_chroma(img)

        # Gate 2: Zero Screen Seam / Crack Lines
        if line_chroma["max_row_seam_spike"] > 26.0:
            failures.append(f"{vid}: row_seam_line_spike={line_chroma['max_row_seam_spike']} > 26.0")
        if line_chroma["max_col_seam_spike"] > 26.0:
            failures.append(f"{vid}: col_seam_line_spike={line_chroma['max_col_seam_spike']} > 26.0")
        if line_chroma["extreme_dark_crack_ratio"] > 0.08:
            failures.append(f"{vid}: extreme_dark_crack_ratio={line_chroma['extreme_dark_crack_ratio']} > 0.08")

        # Gate 3: Anti-Plastic Chroma Bounds
        if not (0.10 <= line_chroma["mean_saturation"] <= 0.66):
            failures.append(f"{vid}: unnatural_saturation={line_chroma['mean_saturation']}")
        if line_chroma["neon_oversat_ratio"] > 0.08:
            failures.append(f"{vid}: neon_plastic_oversat_ratio={line_chroma['neon_oversat_ratio']} > 0.08")

        zones_out = {}
        zone_dists = []
        for zname, zspec in plate["zones"].items():
            st = crop_stats(img, zspec["box"])
            dist = rgb_distance(st["rgb"], zspec["target_rgb"])
            st["target_rgb"] = zspec["target_rgb"]
            st["rgb_dist"] = dist
            zones_out[zname] = st
            zone_dists.append(dist)
            all_zone_dists.append(dist)

        mean_view_dist = round(sum(zone_dists) / max(1, len(zone_dists)), 2)
        if mean_view_dist > 58.0:
            failures.append(f"{vid}: mean_zone_rgb_dist={mean_view_dist} > 58.0")

        views_report[vid] = {
            "line_and_chroma": line_chroma,
            "mean_zone_rgb_dist": mean_view_dist,
            "zones": zones_out,
        }

    # Gate 3b: Stone/Flagstone Micro-Texture Relief (non-flat non-plastic)
    v1_flagstone = views_report["view_01_canal_hearth"]["zones"]["flagstone_hearth_right"]
    v2_plaza = views_report["view_02_plaza_guild"]["zones"]["octagonal_plaza_center"]
    if v1_flagstone["std_luma"] < 4.0 or v2_plaza["std_luma"] < 3.5:
        failures.append(
            f"plastic_flat_paving: v1_std={v1_flagstone['std_luma']}, v2_std={v2_plaza['std_luma']}"
        )

    # Gate 4: Canal Emerald Water Hue & Caustic/Pebble Variance
    v1_water = views_report["view_01_canal_hearth"]["zones"]["canal_water"]
    wr, wg, wb = v1_water["rgb"]
    if not (wg > wr + 8.0 and wb > wr + 4.0):
        failures.append(f"canal_water_not_emerald: rgb={v1_water['rgb']}")
    if v1_water["std_luma"] < 5.0:
        failures.append(f"canal_water_lacks_caustics_or_pebbles: std_luma={v1_water['std_luma']}")

    # Gate 5: True-3D +30° Yaw Parallax Verification
    img_v1 = Image.open(render_files["view_01_canal_hearth"])
    img_yaw30 = Image.open(out_dir / "04_canal_parallax_yaw30.png")
    parallax_mad = mean_abs_diff(img_v1, img_yaw30)
    if parallax_mad < 12.0:
        failures.append(f"insufficient_3d_parallax: mad={parallax_mad} < 12.0")

    # Gate 6: Multi-View Tonal Hierarchy Sanity
    v1_sky_luma = views_report["view_01_canal_hearth"]["zones"]["sky"]["luma"]
    if v1_sky_luma <= v1_water["luma"] + 15.0:
        failures.append(f"view_01_tonal_inversion: sky={v1_sky_luma}, water={v1_water['luma']}")

    sheet_path = build_comparison_sheet(
        out_dir,
        mockup_dir,
        [
            ("View 01 Canal & Hearth", target_files["view_01_canal_hearth"], render_files["view_01_canal_hearth"]),
            ("View 02 Plaza & Guild", target_files["view_02_plaza_guild"], render_files["view_02_plaza_guild"]),
            ("View 03 Camp Dusk Runes", target_files["view_03_camp_dusk"], render_files["view_03_camp_dusk"]),
        ],
    )

    overall_dist = round(sum(all_zone_dists) / max(1, len(all_zone_dists)), 2)
    report = {
        "status": "passed" if not failures else "failed",
        "overall_18zone_rgb_dist": overall_dist,
        "parallax_yaw30_mad": parallax_mad,
        "wall_boot_ms": wall_boot_ms,
        "boot_telemetry": telemetry.get("bootMetrics", {}).get("bootTelemetry"),
        "loaded_glb_count": loaded_glbs,
        "scene_triangles": triangles,
        "scene_draw_calls": draw_calls,
        "comparison_sheet": sheet_path.name,
        "views": views_report,
        "failures": failures,
    }
    (out_dir / "visual_regression_report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), "utf-8")

    print(
        f"[visual-gate] status={report['status']} | 18-zone dRGB={overall_dist} | "
        f"parallax30={parallax_mad} | triangles={triangles} | drawCalls={draw_calls} | boot={wall_boot_ms}ms"
    )
    if failures:
        for f in failures:
            print(f"  [FAIL] {f}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
