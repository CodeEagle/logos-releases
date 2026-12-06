#!/usr/bin/env python3
"""
言灵大陆 · 超写实微缩景观 1:1 光学、移轴景深、合批预算与 8 重定量阻断式门禁
(`scripts/visual_gate_metrics.py`)

执行 Gates G1–G8 定量门禁并生成双验收对比大图：
- `logos_visual_regression_sheet.png`: 三大主视觉 1:1 50/50 对半切分大图 + 首屏 HUD + +30° 视差帧
- `logos_diorama_tiltshift_sheet.png`: 移轴微缩 (`f1.8`) vs 全焦平直 (`f11`) 50/50 对照 + `miniature_pbr` (`f4.0`) + 定量指标横幅
- `visual_regression_report.json`: 全量 G1–G8 定量门禁报告
"""

from __future__ import annotations

import colorsys
import json
import math
import sys
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw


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


def band_sharpness(img: Image.Image, y0_norm: float, y1_norm: float) -> dict:
    w, h = img.size
    y0 = max(0, min(h - 4, int(round(y0_norm * h))))
    y1 = max(y0 + 4, min(h, int(round(y1_norm * h))))
    sub = img.crop((0, y0, w, y1)).convert("RGB")
    sw, sh = sub.size
    px = list(sub.getdata())
    lumas = [0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2] for p in px]

    grad_acc = 0.0
    lap_acc = 0.0
    cnt = 0
    for yy in range(1, sh - 1, 2):
        row_off = yy * sw
        for xx in range(1, sw - 1, 2):
            c = lumas[row_off + xx]
            cl = lumas[row_off + xx - 1]
            cr = lumas[row_off + xx + 1]
            cu = lumas[row_off - sw + xx]
            cd = lumas[row_off + sw + xx]
            grad_acc += 0.5 * (abs(cr - c) + abs(cd - c))
            lap_acc += abs(4.0 * c - cl - cr - cu - cd)
            cnt += 1

    return {
        "micro_grad": round(grad_acc / max(1, cnt), 3),
        "laplacian": round(lap_acc / max(1, cnt), 3),
    }


def band_mad(img_a: Image.Image, img_b: Image.Image, y0_norm: float, y1_norm: float) -> float:
    w, h = img_a.size
    y0 = max(0, min(h - 2, int(round(y0_norm * h))))
    y1 = max(y0 + 2, min(h, int(round(y1_norm * h))))
    crop_a = img_a.crop((0, y0, w, y1)).convert("RGB")
    crop_b = img_b.crop((0, y0, w, y1)).convert("RGB")
    if crop_b.size != crop_a.size:
        crop_b = crop_b.resize(crop_a.size, Image.Resampling.BILINEAR)
    diff = ImageChops.difference(crop_a, crop_b)
    hist = diff.histogram()
    # histogram has 256 bins per channel (R, G, B -> 768 entries)
    total_px = max(1, crop_a.size[0] * crop_a.size[1] * 3)
    weighted = sum((idx % 256) * count for idx, count in enumerate(hist))
    return round(weighted / total_px, 3)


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


def build_comparison_sheet(out_dir: Path, pairs: list[tuple[str, Path, Path]]) -> Path:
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
        "Logos: Wayfarer - Master Target vs Live WebGL2 3D Render (f/11) vs 50/50 Split Parity",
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


def build_diorama_sheet(out_dir: Path, summary: dict) -> Path:
    tile_w, tile_h = 640, 358
    pad = 18
    banner_h = 74
    sheet_w = pad + 2 * (tile_w + pad)
    sheet_h = banner_h + pad + 2 * (tile_h + 28 + pad)
    sheet = Image.new("RGB", (sheet_w, sheet_h), (14, 18, 25))
    draw = ImageDraw.Draw(sheet)

    draw.rectangle([(0, 0), (sheet_w, banner_h)], fill=(24, 32, 46))
    status_tag = "PASS" if summary["status"] == "passed" else "FAIL"
    status_col = (110, 231, 183) if summary["status"] == "passed" else (252, 165, 165)
    draw.text(
        (pad, 12),
        f"Logos: Wayfarer - Hyper-Real Diorama Tilt-Shift & EASU+RCAS+ContactAO Acceptance [{status_tag}]",
        fill=status_col,
    )
    draw.text(
        (pad, 34),
        (
            f"G1-G3: drawCalls={summary['draw_calls']}/185 | geos={summary['geometries']}/180 | "
            f"tex={summary['textures']}/48 | rtVRAM={summary['est_rt_vram_mb']}MB/28 | boot={summary['wall_boot_ms']}ms"
        ),
        fill=(226, 232, 240),
    )
    draw.text(
        (pad, 52),
        (
            f"G4-G8: focalGrad={summary['focal_micro_grad']}(>=5.0) | focal/edge={summary['focal_to_edge_ratio']}x(>=1.65) | "
            f"tiltEdgeMAD={summary['tilt_edge_mad']}(>=3.8) | centerDiff={summary['center_focal_diff']} | "
            f"yaw30MAD={summary['parallax_yaw30_mad']} | 18z_dRGB={summary['overall_18zone_rgb_dist']}(<=24)"
        ),
        fill=(253, 230, 138),
    )

    p_f18 = out_dir / "05_diorama_canal_tiltshift.png"
    p_f11 = out_dir / "06_diorama_canal_flat_f11.png"
    p_plaza = out_dir / "07_diorama_plaza_tiltshift.png"

    im_f18 = Image.open(p_f18).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
    im_f11 = Image.open(p_f11).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
    im_plaza = Image.open(p_plaza).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)

    split = Image.new("RGB", (tile_w, tile_h))
    half = tile_w // 2
    split.paste(im_f18.crop((0, 0, half, tile_h)), (0, 0))
    split.paste(im_f11.crop((half, 0, tile_w, tile_h)), (half, 0))
    sdraw = ImageDraw.Draw(split)
    sdraw.line([(half, 0), (half, tile_h)], fill=(250, 204, 21), width=3)

    panels = [
        (0, 0, im_f18, "05 Canal Diorama [f/1.8 Tilt-Shift + Contact AO + RCAS]"),
        (0, 1, im_f11, "06 Canal Flat Reference [f/11 Full-Focus Baseline]"),
        (1, 0, split, "50/50 Split: f/1.8 Tilt-Shift (Left) vs f/11 Flat Sharp Ref (Right)"),
        (1, 1, im_plaza, "07 Plaza & Citadel Diorama [f/4.0 miniature_pbr Sunny Preset]"),
    ]
    for r_idx, c_idx, tile_img, caption in panels:
        x0 = pad + c_idx * (tile_w + pad)
        y0 = banner_h + pad + r_idx * (tile_h + 28 + pad)
        draw.text((x0, y0), caption, fill=(226, 232, 240))
        sheet.paste(tile_img, (x0, y0 + 22))

    out_sheet = out_dir / "logos_diorama_tiltshift_sheet.png"
    sheet.save(out_sheet, format="PNG", optimize=True)
    return out_sheet


def build_mobile_hud_sheet(out_dir: Path, g9_summary: dict) -> Path:
    tile_w, tile_h = 330, 715
    pad = 16
    banner_h = 68
    sheet_w = pad + 3 * (tile_w + pad)
    sheet_h = banner_h + pad + tile_h + 28 + pad
    sheet = Image.new("RGB", (sheet_w, sheet_h), (14, 18, 25))
    draw = ImageDraw.Draw(sheet)

    draw.rectangle([(0, 0), (sheet_w, banner_h)], fill=(24, 32, 46))
    status_tag = "PASS" if g9_summary["passed"] else "FAIL"
    status_col = (110, 231, 183) if g9_summary["passed"] else (252, 165, 165)
    draw.text(
        (pad, 12),
        f"G9 Mobile 390x844 DPR=3 (Town + Combat) & Cache-Busting Acceptance [{status_tag}]",
        fill=status_col,
    )
    draw.text(
        (pad, 36),
        (
            f"unver={g9_summary['unversioned_total']} | qjbc={g9_summary['mobile_qjbc']} | "
            f"transp={g9_summary['pocket_transparent_ratio']} | cTransp={g9_summary['center_window_transparent_ratio']} | "
            f"stickOv={g9_summary['stick_hud_overlap_ratio']} | edgeClip={g9_summary['top_band_edge_clip_ratio']} | "
            f"townStd={g9_summary['center_3d_std']} | combatStd={g9_summary['combat_3d_std']}"
        ),
        fill=(226, 232, 240),
    )

    m_boot = out_dir / "08_mobile_390x844_boot.png"
    m_ingame = out_dir / "09_mobile_390x844_ingame_hud.png"
    m_combat = out_dir / "10_mobile_390x844_combat.png"
    for c_idx, (p, cap) in enumerate(
        [
            (m_boot, "08 Mobile 390x844 Splash & Language Select"),
            (m_ingame, "09 Mobile 390x844 Settled South Gate Town + VStick"),
            (m_combat, "10 Mobile 390x844 Combat Arena + Dual Fighters"),
        ]
    ):
        x0 = pad + c_idx * (tile_w + pad)
        y0 = banner_h + pad
        draw.text((x0, y0), cap, fill=(226, 232, 240))
        if p.exists():
            im = Image.open(p).convert("RGB").resize((tile_w, tile_h), Image.Resampling.BICUBIC)
            sheet.paste(im, (x0, y0 + 22))

    out_sheet = out_dir / "logos_mobile_hud_sheet.png"
    sheet.save(out_sheet, format="PNG", optimize=True)
    return out_sheet


def _pick_metric(*candidates, default=None):
    for val in candidates:
        if val is not None:
            return val
    return default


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

    views_tel = telemetry.get("views", {})
    perf_tel = telemetry.get("perfProbe", {})
    boot_mem = telemetry.get("bootMetrics", {}).get("memory", {})
    v1_meta = views_tel.get("view_01_canal_hearth", {})
    d5_meta = views_tel.get("diorama_canal_f18", {})
    perf_v1 = perf_tel.get("view_01_canal_hearth", {})
    perf_d5 = perf_tel.get("diorama_canal_f18", {})

    # Gate 1: Batching, Draw Calls, Geometry & Texture Pool Budget
    loaded_glbs = _pick_metric(v1_meta.get("loadedGlbCount"), default=0)
    triangles = _pick_metric(v1_meta.get("triangles"), perf_v1.get("triangles"), default=0)
    draw_calls = _pick_metric(v1_meta.get("drawCalls"), perf_v1.get("drawCalls"), default=9999)
    geometries = _pick_metric(v1_meta.get("geometries"), perf_v1.get("geometries"), boot_mem.get("geometries"), default=9999)
    textures = _pick_metric(v1_meta.get("textures"), perf_v1.get("textures"), boot_mem.get("textures"), default=9999)

    if loaded_glbs < 18:
        failures.append(f"G1_insufficient_glbs: loadedGlbCount={loaded_glbs} < 18")
    if triangles < 12000:
        failures.append(f"G1_scene_too_sparse: triangles={triangles} < 12000")
    if draw_calls > 185:
        failures.append(f"G1_excessive_draw_calls: drawCalls={draw_calls} > 185")
    if geometries > 180:
        failures.append(f"G1_excessive_geometries: geometries={geometries} > 180")
    if textures > 48:
        failures.append(f"G1_excessive_textures: textures={textures} > 48")

    # Gate 2: Low-Memory FBO Budget & Zero Render-Loop Leak
    post_candidates = [
        v1_meta.get("postStats") or {},
        d5_meta.get("postStats") or {},
        perf_v1,
        perf_d5,
    ]
    rt_vrams = [c.get("estRtVramMB") for c in post_candidates if isinstance(c.get("estRtVramMB"), (int, float))]
    est_rt_vram_mb = round(max(rt_vrams), 2) if rt_vrams else 999.0
    if est_rt_vram_mb > 28.0:
        failures.append(f"G2_rt_vram_exceeded: est_rt_vram_mb={est_rt_vram_mb} > 28.0")

    cycle_delta = perf_d5.get("cycleMemDelta") or {}
    if cycle_delta and (abs(cycle_delta.get("geometries", 0)) > 0 or abs(cycle_delta.get("textures", 0)) > 0):
        failures.append(f"G2_render_cycle_leak: cycleMemDelta={cycle_delta}")

    # Gate 3: Cold Boot Wall-Clock Target
    wall_boot_ms = telemetry.get("wallBootMs", 99999)
    if wall_boot_ms > 18000:
        failures.append(f"G3_boot_too_slow: wallBootMs={wall_boot_ms}ms > 18000ms")

    # Master plates (01-03): Seam lines, Anti-Plastic Chroma & 18-zone RGB parity
    all_zone_dists: list[float] = []
    for plate in profile["nano_banana2_master_plates"]:
        vid = plate["id"]
        img = Image.open(render_files[vid]).convert("RGB")
        line_chroma = scan_seam_lines_and_chroma(img)

        if line_chroma["max_row_seam_spike"] > 26.0:
            failures.append(f"G4_{vid}: row_seam_line_spike={line_chroma['max_row_seam_spike']} > 26.0")
        if line_chroma["max_col_seam_spike"] > 26.0:
            failures.append(f"G4_{vid}: col_seam_line_spike={line_chroma['max_col_seam_spike']} > 26.0")
        if line_chroma["extreme_dark_crack_ratio"] > 0.08:
            failures.append(f"G4_{vid}: extreme_dark_crack_ratio={line_chroma['extreme_dark_crack_ratio']} > 0.08")
        if not (0.10 <= line_chroma["mean_saturation"] <= 0.66):
            failures.append(f"G4_{vid}: unnatural_saturation={line_chroma['mean_saturation']}")
        if line_chroma["neon_oversat_ratio"] > 0.08:
            failures.append(f"G4_{vid}: neon_plastic_oversat_ratio={line_chroma['neon_oversat_ratio']} > 0.08")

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
            failures.append(f"G8_{vid}: mean_zone_rgb_dist={mean_view_dist} > 58.0")

        views_report[vid] = {
            "line_and_chroma": line_chroma,
            "mean_zone_rgb_dist": mean_view_dist,
            "zones": zones_out,
        }

    # Paving micro-texture relief
    v1_flagstone = views_report["view_01_canal_hearth"]["zones"]["flagstone_hearth_right"]
    v2_plaza = views_report["view_02_plaza_guild"]["zones"]["octagonal_plaza_center"]
    if v1_flagstone["std_luma"] < 4.0 or v2_plaza["std_luma"] < 3.5:
        failures.append(
            f"G4_plastic_flat_paving: v1_std={v1_flagstone['std_luma']}, v2_std={v2_plaza['std_luma']}"
        )

    # Gate 4, 5, 6: Diorama Tilt-Shift Plates (05, 06, 07)
    d5_path = out_dir / "05_diorama_canal_tiltshift.png"
    d6_path = out_dir / "06_diorama_canal_flat_f11.png"
    d7_path = out_dir / "07_diorama_plaza_tiltshift.png"
    for p in (d5_path, d6_path, d7_path):
        if not p.exists():
            failures.append(f"G5_missing_diorama_frame: {p.name}")

    focal_micro_grad = 0.0
    focal_to_edge_ratio = 0.0
    laplacian_focal_to_edge_ratio = 0.0
    tilt_edge_mad = 0.0
    center_focal_diff = 0.0
    diorama_report: dict = {}

    if d5_path.exists() and d6_path.exists() and d7_path.exists():
        img05 = Image.open(d5_path).convert("RGB")
        img06 = Image.open(d6_path).convert("RGB")
        img07 = Image.open(d7_path).convert("RGB")

        for did, dim in (("diorama_canal_f18", img05), ("diorama_canal_f11_ref", img06), ("diorama_plaza_f40", img07)):
            lc = scan_seam_lines_and_chroma(dim)
            if lc["max_row_seam_spike"] > 26.0:
                failures.append(f"G4_{did}: row_seam_line_spike={lc['max_row_seam_spike']} > 26.0")
            if lc["max_col_seam_spike"] > 26.0:
                failures.append(f"G4_{did}: col_seam_line_spike={lc['max_col_seam_spike']} > 26.0")
            if lc["extreme_dark_crack_ratio"] > 0.08:
                failures.append(f"G4_{did}: extreme_dark_crack_ratio={lc['extreme_dark_crack_ratio']} > 0.08")
            if lc["neon_oversat_ratio"] > 0.08:
                failures.append(f"G4_{did}: neon_oversat_ratio={lc['neon_oversat_ratio']} > 0.08")
            diorama_report[did] = {"line_and_chroma": lc}

        focal_band = band_sharpness(img05, 0.35, 0.68)
        top_band = band_sharpness(img05, 0.02, 0.18)
        bot_band = band_sharpness(img05, 0.82, 0.98)
        edge_grad = 0.5 * (top_band["micro_grad"] + bot_band["micro_grad"])
        edge_lap = 0.5 * (top_band["laplacian"] + bot_band["laplacian"])

        focal_micro_grad = round(focal_band["micro_grad"], 2)
        focal_to_edge_ratio = round(focal_band["micro_grad"] / max(0.05, edge_grad), 2)
        laplacian_focal_to_edge_ratio = round(focal_band["laplacian"] / max(0.05, edge_lap), 2)

        if focal_micro_grad < 5.0:
            failures.append(f"G4_focal_lacks_micro_detail: focal_micro_grad={focal_micro_grad} < 5.0")
        if focal_to_edge_ratio < 1.65:
            failures.append(
                f"G5_insufficient_tiltshift_selectivity: focal_to_edge_sharpness_ratio={focal_to_edge_ratio} < 1.65 "
                f"(focal={focal_band}, top={top_band}, bot={bot_band})"
            )

        top_mad = band_mad(img05, img06, 0.02, 0.18)
        bot_mad = band_mad(img05, img06, 0.82, 0.98)
        tilt_edge_mad = round(0.5 * (top_mad + bot_mad), 2)
        center_focal_diff = round(band_mad(img05, img06, 0.35, 0.68), 2)

        if tilt_edge_mad < 3.8:
            failures.append(
                f"G6_tiltshift_edge_diff_too_small: tilt_edge_mad={tilt_edge_mad} < 3.8 "
                f"(top={top_mad}, bot={bot_mad})"
            )
        if center_focal_diff > max(7.5, tilt_edge_mad * 0.95):
            failures.append(
                f"G6_center_focal_plane_blurred: center_focal_diff={center_focal_diff} vs tilt_edge_mad={tilt_edge_mad}"
            )

        diorama_report["tiltshift_analysis"] = {
            "focal_band": focal_band,
            "top_oof_band": top_band,
            "bottom_oof_band": bot_band,
            "focal_micro_grad": focal_micro_grad,
            "focal_to_edge_sharpness_ratio": focal_to_edge_ratio,
            "laplacian_focal_to_edge_ratio": laplacian_focal_to_edge_ratio,
            "tilt_edge_mad": tilt_edge_mad,
            "top_edge_mad": top_mad,
            "bottom_edge_mad": bot_mad,
            "center_focal_diff": center_focal_diff,
        }

    # Gate 7: Canal Water Optics, Tonal Hierarchy & True-3D +30 deg Parallax
    v1_water = views_report["view_01_canal_hearth"]["zones"]["canal_water"]
    wr, wg, wb = v1_water["rgb"]
    if not (wg > wr + 8.0 and wb > wr + 4.0):
        failures.append(f"G7_canal_water_not_emerald: rgb={v1_water['rgb']}")
    if v1_water["std_luma"] < 5.0:
        failures.append(f"G7_canal_water_lacks_caustics_or_pebbles: std_luma={v1_water['std_luma']}")

    v1_sky_luma = views_report["view_01_canal_hearth"]["zones"]["sky"]["luma"]
    if v1_sky_luma <= v1_water["luma"] + 15.0:
        failures.append(f"G7_view_01_tonal_inversion: sky={v1_sky_luma}, water={v1_water['luma']}")

    img_v1 = Image.open(render_files["view_01_canal_hearth"])
    img_yaw30 = Image.open(out_dir / "04_canal_parallax_yaw30.png")
    parallax_mad = mean_abs_diff(img_v1, img_yaw30)
    if parallax_mad < 14.0:
        failures.append(f"G7_insufficient_3d_parallax: mad={parallax_mad} < 14.0")

    # Gate 8: Overall 18-Zone Master Parity
    overall_dist = round(sum(all_zone_dists) / max(1, len(all_zone_dists)), 2)
    if overall_dist > 24.0:
        failures.append(f"G8_overall_18zone_rgb_dist_exceeded: {overall_dist} > 24.0")

    # Gate 9: Cache-Busting Network Audit + Mobile 390x844 In-Game HUD & 3D Punch-Through
    g9_failures_before = len(failures)
    net_audit = telemetry.get("networkAudit") or {}
    unversioned_total = 0
    for env_name in ("desktop", "mobile"):
        audit = net_audit.get(env_name)
        if not isinstance(audit, dict):
            failures.append(f"G9_missing_network_audit: {env_name}")
            continue
        unver = audit.get("unversionedCoreRequests") or []
        unversioned_total += len(unver)
        if len(unver) > 0:
            failures.append(f"G9_{env_name}_unversioned_core_requests: {unver}")
        if audit.get("qjbcRequestCount") != 1:
            failures.append(f"G9_{env_name}_qjbc_request_count: {audit.get('qjbcRequestCount')} != 1")
        if audit.get("pakRequestCount") != 1:
            failures.append(f"G9_{env_name}_pak_request_count: {audit.get('pakRequestCount')} != 1")

    mobile_hud = telemetry.get("mobileHud") or {}
    if not mobile_hud.get("enteredGameplay"):
        failures.append("G9_mobile_failed_to_enter_gameplay")
    transp_ratio = float(mobile_hud.get("pocketTransparentRatio", 0.0))
    center_transp = float(mobile_hud.get("centerWindowTransparentRatio", 0.0))
    stick_overlap = float(mobile_hud.get("stickHudOverlapRatio", 1.0))
    edge_clip = float(mobile_hud.get("topBandEdgeClipRatio", 1.0))
    if transp_ratio < 0.45:
        failures.append(f"G9_mobile_pocket_not_transparent: {transp_ratio} < 0.45")
    if center_transp < 0.70:
        failures.append(f"G9_mobile_center_window_occluded: {center_transp} < 0.70")
    if stick_overlap > 0.04:
        failures.append(f"G9_mobile_vstick_hud_overlap: {stick_overlap} > 0.04")
    if edge_clip > 0.05:
        failures.append(f"G9_mobile_top_hud_edge_clip: {edge_clip} > 0.05")

    m_boot_path = out_dir / "08_mobile_390x844_boot.png"
    m_ingame_path = out_dir / "09_mobile_390x844_ingame_hud.png"
    m_combat_path = out_dir / "10_mobile_390x844_combat.png"
    center_3d_stats = {"luma": 0.0, "std_luma": 0.0}
    combat_3d_stats = {"luma": 0.0, "std_luma": 0.0}
    if not m_boot_path.exists():
        failures.append("G9_missing_mobile_boot_frame")
    if not m_ingame_path.exists():
        failures.append("G9_missing_mobile_ingame_frame")
    else:
        center_3d_stats = crop_stats(Image.open(m_ingame_path).convert("RGB"), [0.15, 0.28, 0.85, 0.62])
        if center_3d_stats["luma"] < 35.0 or center_3d_stats["std_luma"] < 15.0:
            failures.append(
                f"G9_mobile_center_3d_blank_or_occluded: luma={center_3d_stats['luma']}, std={center_3d_stats['std_luma']}"
            )
    if not m_combat_path.exists():
        failures.append("G9_missing_mobile_combat_frame")
    else:
        combat_3d_stats = crop_stats(Image.open(m_combat_path).convert("RGB"), [0.08, 0.30, 0.92, 0.72])
        if combat_3d_stats["luma"] < 35.0 or combat_3d_stats["std_luma"] < 14.0:
            failures.append(
                f"G9_mobile_combat_3d_blank_or_occluded: luma={combat_3d_stats['luma']}, std={combat_3d_stats['std_luma']}"
            )
    combat_metrics = mobile_hud.get("combatMetrics") or {}
    if float(combat_metrics.get("topBandEdgeClipRatio", 1.0)) > 0.05:
        failures.append(f"G9_mobile_combat_top_hud_edge_clip: {combat_metrics.get('topBandEdgeClipRatio')} > 0.05")
    if float(combat_metrics.get("centerWindowTransparentRatio", 0.0)) < 0.70:
        failures.append(f"G9_mobile_combat_center_occluded: {combat_metrics.get('centerWindowTransparentRatio')} < 0.70")

    mobile_sheet_path = build_mobile_hud_sheet(
        out_dir,
        {
            "passed": len(failures) == g9_failures_before,
            "unversioned_total": unversioned_total,
            "mobile_qjbc": (net_audit.get("mobile") or {}).get("qjbcRequestCount"),
            "pocket_transparent_ratio": transp_ratio,
            "center_window_transparent_ratio": center_transp,
            "stick_hud_overlap_ratio": stick_overlap,
            "top_band_edge_clip_ratio": edge_clip,
            "center_3d_luma": center_3d_stats["luma"],
            "center_3d_std": center_3d_stats["std_luma"],
            "combat_3d_std": combat_3d_stats["std_luma"],
        },
    )

    sheet_path = build_comparison_sheet(
        out_dir,
        [
            ("View 01 Canal & Hearth", target_files["view_01_canal_hearth"], render_files["view_01_canal_hearth"]),
            ("View 02 Plaza & Guild", target_files["view_02_plaza_guild"], render_files["view_02_plaza_guild"]),
            ("View 03 Camp Dusk Runes", target_files["view_03_camp_dusk"], render_files["view_03_camp_dusk"]),
        ],
    )

    summary_for_sheet = {
        "status": "passed" if not failures else "failed",
        "draw_calls": draw_calls,
        "geometries": geometries,
        "textures": textures,
        "est_rt_vram_mb": est_rt_vram_mb,
        "wall_boot_ms": wall_boot_ms,
        "focal_micro_grad": focal_micro_grad,
        "focal_to_edge_ratio": focal_to_edge_ratio,
        "tilt_edge_mad": tilt_edge_mad,
        "center_focal_diff": center_focal_diff,
        "parallax_yaw30_mad": parallax_mad,
        "overall_18zone_rgb_dist": overall_dist,
    }
    diorama_sheet_path = (
        build_diorama_sheet(out_dir, summary_for_sheet)
        if (d5_path.exists() and d6_path.exists() and d7_path.exists())
        else None
    )

    report = {
        "status": summary_for_sheet["status"],
        "overall_18zone_rgb_dist": overall_dist,
        "parallax_yaw30_mad": parallax_mad,
        "wall_boot_ms": wall_boot_ms,
        "boot_telemetry": telemetry.get("bootMetrics", {}).get("bootTelemetry"),
        "loaded_glb_count": loaded_glbs,
        "scene_triangles": triangles,
        "scene_draw_calls": draw_calls,
        "geometries": geometries,
        "textures": textures,
        "est_rt_vram_mb": est_rt_vram_mb,
        "focal_micro_grad": focal_micro_grad,
        "focal_to_edge_ratio": focal_to_edge_ratio,
        "laplacian_focal_to_edge_ratio": laplacian_focal_to_edge_ratio,
        "tilt_edge_mad": tilt_edge_mad,
        "center_focal_diff": center_focal_diff,
        "memory_leak_delta": telemetry.get("memoryLeakDelta"),
        "perf_probe": perf_tel,
        "comparison_sheet": sheet_path.name,
        "diorama_sheet": diorama_sheet_path.name if diorama_sheet_path else None,
        "mobile_hud_sheet": mobile_sheet_path.name,
        "network_audit": net_audit,
        "mobile_hud": {**mobile_hud, "center_3d_stats": center_3d_stats, "combat_3d_stats": combat_3d_stats},
        "console_warnings_count": telemetry.get("consoleWarningsCount", 0),
        "views": views_report,
        "diorama_views": diorama_report,
        "failures": failures,
    }
    (out_dir / "visual_regression_report.json").write_text(json.dumps(report, indent=2, ensure_ascii=False), "utf-8")

    print(
        f"[visual-gate] status={report['status']} | 18-zone dRGB={overall_dist} | "
        f"drawCalls={draw_calls} | geos={geometries} | tex={textures} | rtVRAM={est_rt_vram_mb}MB | "
        f"focalGrad={focal_micro_grad} | focal/edge={focal_to_edge_ratio}x | tiltMAD={tilt_edge_mad} | "
        f"parallax30={parallax_mad} | boot={wall_boot_ms}ms"
    )
    if failures:
        for f in failures:
            print(f"  [FAIL] {f}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
