#!/usr/bin/env python3
r"""
slice_landscape.py (v4) — חיתוך פנורמות 360° ל-8 פאנלי WebP + סגירת תפר 360° + יישור אופק מדויק ל-0.00°
• סגירת תפר 360° חלקה: יישור גובה הדרגתי בין קצה שמאל לימין + חפיפה ומיזוג רך (ללא קו חיבור וללא מדרגה)
• יישור קו אופק מדויק ל-0.00° (מבודד מאזור התפר במזרח):
  - בחוף הים (coast): מכויל לפי חציון קו המים במערב (אזימוט 216°–324°) כך שהשמש שוקעת למים בול ב-0.00°
  - בשאר הנופים: מכויל לפי תחתית העמק/קו האופק מחוץ לאזור התפר
• שמירה על אזימוט מערב מדויק במרכז התמונה (0° סטייה)
• תמיכה בתיקיית גיבוי חיצונית (--source-dir)

שימוש מומלץ מתוך תיקיית גיבוי חיצונית:
  python slice_landscape.py --all --source-dir "C:\path\to\backup_folder"

שימוש כשהתמונות בתוך תיקיית landscapes/:
  python slice_landscape.py --all

דרישות:
  pip install pillow numpy
"""
import argparse
import os
import sys
import numpy as np
from PIL import Image

DEFAULT_LANDSCAPES = ["negev", "coast", "jerusalem", "galilee", "city"]
EXT_SEARCH_ORDER = [".png", ".webp", ".jpg", ".jpeg"]

# הגדרות יישור אופק לכל נוף:
# u_min..u_max = טווח האופק הנמדד (u=0.50 הוא מערב 270°, u=0/1 הוא התפר במזרח 90°)
# כך ההתאמה של התפר במזרח לעולם לא מטה את גובה קו המים במערב!
LANDSCAPE_LEVEL_PRESETS = {
    "coast":     {"percentile": 50.0, "u_min": 0.35, "u_max": 0.65, "target_alt_deg": 0.0, "extra_deg": 0.0},
    "negev":     {"percentile":  8.0, "u_min": 0.15, "u_max": 0.85, "target_alt_deg": 0.0, "extra_deg": 0.0},
    "jerusalem": {"percentile":  8.0, "u_min": 0.15, "u_max": 0.85, "target_alt_deg": 0.0, "extra_deg": 0.0},
    "galilee":   {"percentile":  8.0, "u_min": 0.15, "u_max": 0.85, "target_alt_deg": 0.0, "extra_deg": 0.0},
    "city":      {"percentile":  8.0, "u_min": 0.15, "u_max": 0.85, "target_alt_deg": 0.0, "extra_deg": 0.0},
}


def fast_top_floodfill(cand: np.ndarray) -> np.ndarray:
    """Flood-Fill מהיר ב-NumPy מלמעלה למטה (כולל גלישה 360° ומעבר מתחת לקשתות/מנופים)."""
    h, w = cand.shape
    sky = np.zeros((h, w), dtype=np.bool_)
    sky[0, :] = cand[0, :]

    def propagate_row(row_c: np.ndarray, seed: np.ndarray) -> np.ndarray:
        if row_c.all():
            return np.ones(w, dtype=np.bool_)
        starts = row_c & ~np.roll(row_c, 1)
        starts[0] = row_c[0]
        run_id = np.cumsum(starts) * row_c
        if row_c[0] and row_c[-1] and run_id[-1] != run_id[0]:
            run_id[run_id == run_id[-1]] = run_id[0]
        seeded_ids = np.unique(run_id[seed])
        return np.isin(run_id, seeded_ids) & row_c

    for y in range(1, h):
        row_c = cand[y]
        if not row_c.any():
            continue
        seed = sky[y - 1] & row_c
        if seed.any():
            sky[y] = propagate_row(row_c, seed)

    for _ in range(3):
        changed = False
        for y in range(h - 2, -1, -1):
            row_c = cand[y]
            if not row_c.any():
                continue
            new_seed = (sky[y + 1] & row_c) & ~sky[y]
            if not new_seed.any():
                continue
            added = propagate_row(row_c, new_seed) & ~sky[y]
            if added.any():
                sky[y] |= added
                changed = True
        if not changed:
            break
        for y in range(1, h):
            row_c = cand[y]
            if not row_c.any():
                continue
            new_seed = (sky[y - 1] & row_c) & ~sky[y]
            if not new_seed.any():
                continue
            sky[y] |= propagate_row(row_c, new_seed)

    return sky


def apply_rgb_bleed(rgba: np.ndarray, max_sky_frac: float = 0.68, passes: int = 3) -> np.ndarray:
    """3-Ring RGB Bleed וקטורי אל תוך פיקסלי השמיים השקופים — מונע הילה כחולה או אפורה בקו האופק."""
    h, w, _ = rgba.shape
    out = rgba.copy()
    bleed_h = min(h - 1, int(h * max_sky_frac) + 8)
    valid = out[:bleed_h, :, 3] > 60
    rgb_band = out[:bleed_h, :, :3].astype(np.int32)

    for _ in range(passes):
        v_u = np.roll(valid, 1, axis=0); v_u[0, :] = False
        v_d = np.roll(valid, -1, axis=0); v_d[-1, :] = False
        v_l = np.roll(valid, 1, axis=1)
        v_r = np.roll(valid, -1, axis=1)
        cnt = v_u.astype(np.int32) + v_d.astype(np.int32) + v_l.astype(np.int32) + v_r.astype(np.int32)
        target = (~valid) & (cnt > 0)
        if not target.any():
            break
        for c in range(3):
            ch = rgb_band[:, :, c]
            s = (
                np.roll(ch, 1, axis=0) * v_u +
                np.roll(ch, -1, axis=0) * v_d +
                np.roll(ch, 1, axis=1) * v_l +
                np.roll(ch, -1, axis=1) * v_r
            )
            ch[target] = s[target] // cnt[target]
        valid |= target

    out[:bleed_h, :, :3] = np.clip(rgb_band, 0, 255).astype(np.uint8)
    return out


def remove_sky(rgba: np.ndarray, max_sky_frac: float = 0.62, sky_tol: float = 40.0) -> np.ndarray:
    """מסיר שמיים בצורה מהירה ובטוחה (ללא זליגה לים) + ניקוי זליגת כחול בשוליים."""
    h, w, _ = rgba.shape
    out = rgba.copy()
    alpha = out[:, :, 3]

    if np.mean(alpha[:8, :] < 30) > 0.72:
        return out

    rgb = out[:, :, :3].astype(np.int32)
    top_ref = np.median(rgb[:max(6, h // 96), ::4, :], axis=(0, 1)).astype(np.int32)

    dr = rgb[:, :, 0] - top_ref[0]
    dg = rgb[:, :, 1] - top_ref[1]
    db = rgb[:, :, 2] - top_ref[2]
    dist2 = dr * dr + dg * dg + db * db

    max_row = min(h - 2, int(h * max_sky_frac))
    cand = dist2[:max_row, :] <= int(sky_tol * sky_tol)

    sky_top = fast_top_floodfill(cand)
    sky_mask = np.zeros((h, w), dtype=np.bool_)
    sky_mask[:max_row, :] = sky_top
    out[sky_mask, 3] = 0

    border_h = min(h - 1, max_row + 4)
    sm = sky_mask[:border_h, :]
    near1 = (~sm) & (
        np.roll(sm, 1, axis=0) | np.roll(sm, -1, axis=0) |
        np.roll(sm, 1, axis=1) | np.roll(sm, -1, axis=1)
    )
    near1[0, :] = False
    near1[-1, :] = False

    if near1.any():
        r = rgb[:border_h, :, 0][near1].astype(np.float32)
        g = rgb[:border_h, :, 1][near1].astype(np.float32)
        b = rgb[:border_h, :, 2][near1].astype(np.float32)
        d = np.sqrt((r - top_ref[0]) ** 2 + (g - top_ref[1]) ** 2 + (b - top_ref[2]) ** 2)

        soft = d < 78.0
        if soft.any():
            t = np.clip((d[soft] - 36.0) / 42.0, 0.0, 1.0)
            a_vals = out[:border_h, :, 3][near1].astype(np.float32)
            a_vals[soft] = np.round(a_vals[soft] * t)
            out[:border_h, :, 3][near1] = a_vals.astype(np.uint8)

        blue_spill = (b > r + 6.0) & (b > g + 2.0)
        if blue_spill.any():
            target_b = np.minimum(b, np.maximum(r, g) + 3.0)
            b_new = b.copy()
            b_new[blue_spill] = np.round(b[blue_spill] * 0.18 + target_b[blue_spill] * 0.82)
            out[:border_h, :, 2][near1] = np.clip(b_new, 0, 255).astype(np.uint8)

    return out


def measure_skyline_rows(rgba: np.ndarray) -> np.ndarray:
    """מחזיר לכל עמודה x את שורת קו האופק (הפיקסל האטום העליון ביותר, alpha >= 128)."""
    h, w, _ = rgba.shape
    opaque = rgba[:, :, 3] >= 128
    has_ground = opaque.any(axis=0)
    first_row = np.argmax(opaque, axis=0).astype(np.float32)
    first_row[~has_ground] = h * 0.5
    return first_row


def shift_columns_vertically(rgba: np.ndarray, col_shifts: np.ndarray) -> np.ndarray:
    """מזיז כל עמודה אנכית בערך צף מדויק (אינטרפולציה לינארית, שקוף למעלה ושכפול קרקע למטה)."""
    h, w, _ = rgba.shape
    nz = np.where(np.abs(col_shifts) > 1e-4)[0]
    if nz.size == 0:
        return rgba

    out = rgba.copy()
    ys = np.arange(h, dtype=np.float32)[:, None]
    src_y = ys - col_shifts[nz][None, :]
    y0 = np.floor(src_y).astype(np.int32)
    frac = src_y - y0

    valid_top0 = y0 >= 0
    valid_top1 = (y0 + 1) >= 0
    y0_c = np.clip(y0, 0, h - 1)
    y1_c = np.clip(y0 + 1, 0, h - 1)
    cols = nz[None, :]

    p0 = rgba[y0_c, cols, :].astype(np.float32)
    p1 = rgba[y1_c, cols, :].astype(np.float32)
    p0[~valid_top0, 3] = 0.0
    p1[~valid_top1, 3] = 0.0

    a0 = p0[:, :, 3:4] / 255.0
    a1 = p1[:, :, 3:4] / 255.0
    pm0 = p0[:, :, :3] * a0
    pm1 = p1[:, :, :3] * a1

    f3 = frac[:, :, None]
    a_out = a0 * (1.0 - f3) + a1 * f3
    pm_out = pm0 * (1.0 - f3) + pm1 * f3
    rgb_out = np.where(a_out > 1e-4, pm_out / np.maximum(a_out, 1e-4), 0.0)

    out[:, nz, :3] = np.clip(np.round(rgb_out), 0, 255).astype(np.uint8)
    out[:, nz, 3] = np.clip(np.round(a_out[:, :, 0] * 255.0), 0, 255).astype(np.uint8)
    return out


def close_360_seam(rgba: np.ndarray, overlap_frac: float = 0.045) -> np.ndarray:
    """
    סוגר את תפר ה-360° בין קצה שמאל לימין בצורה רציפה (C1):
    1. מיישר בהדרגה את הפרש גובה קו האופק בין שני הקצוות כדי שלא תהיה מדרגה או אופק כפול.
    2. מבצע חפיפה ומיזוג חלק (smoothstep) במרחב Premultiplied Alpha.
    3. מגלגל חזרה בחצי רוחב החפיפה כך שמרכז התמונה (מערב, u=0.5) נשאר באזימוט מדויק של 0.0°.
    """
    h, w, _ = rgba.shape
    overlap = max(24, min(w // 8, int(round(w * overlap_frac))))
    overlap = overlap + (overlap % 2)

    skyline = measure_skyline_rows(rgba)
    y_head = float(np.median(skyline[:overlap]))
    y_tail = float(np.median(skyline[w - overlap:]))
    dy_raw = y_head - y_tail
    max_shift = h * 0.045
    dy_seam = float(np.clip(dy_raw, -max_shift, max_shift))

    work = rgba
    if abs(dy_seam) >= 0.5:
        taper_w = max(overlap, min(w // 5, int(round(w * 0.10))))
        shifts = np.zeros(w, dtype=np.float32)
        shifts[:overlap] = -0.5 * dy_seam
        t_l = np.linspace(0.0, 1.0, taper_w, dtype=np.float32)
        decay_l = 1.0 - (3.0 * t_l * t_l - 2.0 * t_l * t_l * t_l)
        shifts[overlap:overlap + taper_w] = -0.5 * dy_seam * decay_l

        shifts[w - overlap:] = +0.5 * dy_seam
        t_r = np.linspace(0.0, 1.0, taper_w, dtype=np.float32)
        ramp_r = 3.0 * t_r * t_r - 2.0 * t_r * t_r * t_r
        shifts[w - overlap - taper_w:w - overlap] = +0.5 * dy_seam * ramp_r

        work = shift_columns_vertically(work, shifts)

    w_new = w - overlap
    core = work[:, :w_new, :].copy()
    head = work[:, :overlap, :].astype(np.float32)
    tail = work[:, w - overlap:, :].astype(np.float32)

    t = np.linspace(0.0, 1.0, overlap, dtype=np.float32)
    s = (3.0 * t * t - 2.0 * t * t * t)[None, :, None]

    a_h = head[:, :, 3:4] / 255.0
    a_t = tail[:, :, 3:4] / 255.0
    pm_h = head[:, :, :3] * a_h
    pm_t = tail[:, :, :3] * a_t

    a_mix = a_t * (1.0 - s) + a_h * s
    pm_mix = pm_t * (1.0 - s) + pm_h * s
    rgb_mix = np.where(a_mix > 1e-4, pm_mix / np.maximum(a_mix, 1e-4), 0.0)

    core[:, :overlap, :3] = np.clip(np.round(rgb_mix), 0, 255).astype(np.uint8)
    core[:, :overlap, 3] = np.clip(np.round(a_mix[:, :, 0] * 255.0), 0, 255).astype(np.uint8)

    closed = np.roll(core, -(overlap // 2), axis=1)
    seam_deg = (dy_raw / h) * 180.0
    print(f"    360° seam closed: overlap={overlap}px, edge height match={seam_deg:+.2f}°")
    return closed


def compute_horizon_shift_px(
    rgba: np.ndarray,
    percentile: float = 10.0,
    u_min: float = 0.15,
    u_max: float = 0.85,
    target_alt_deg: float = 0.0,
    extra_deg: float = 0.0,
):
    """מודד את גובה קו האופק בטווח [u_min..u_max] ומחשב הזזה אנכית מדויקת ליישור ל-0.00°."""
    h, w, _ = rgba.shape
    skyline = measure_skyline_rows(rgba)
    x0 = max(0, min(w - 2, int(round(w * u_min))))
    x1 = max(x0 + 2, min(w, int(round(w * u_max))))
    alts_deg = 90.0 - 180.0 * (skyline[x0:x1] / float(h))
    base_alt_deg = float(np.percentile(alts_deg, percentile))

    # מדידת מערב (270° ± 30°) לצורך דיווח ואימות בטרמינל
    wx0, wx1 = int(round(w * 0.41)), int(round(w * 0.59))
    west_alt_before = float(np.median(90.0 - 180.0 * (skyline[wx0:wx1] / float(h))))

    desired_alt = target_alt_deg + extra_deg
    shift_deg = base_alt_deg - desired_alt
    shift_px = shift_deg * (h / 180.0)
    return shift_px, base_alt_deg, desired_alt, west_alt_before


def slice_equirectangular(
    input_path: str,
    output_dir: str,
    panels: int = 8,
    tile_size: int = 1024,
    min_alt: float = -22.0,
    max_alt: float = 22.0,
    ground_top: float = -16.0,
    quality: int = 90,
    skip_sky_removal: bool = False,
    no_seam_close: bool = False,
    no_level_horizon: bool = False,
    horizon_percentile: float = 10.0,
    u_min: float = 0.15,
    u_max: float = 0.85,
    alt_offset_deg: float = 0.0,
):
    os.makedirs(output_dir, exist_ok=True)
    im = Image.open(input_path).convert("RGBA")
    w0, h = im.size
    print(f"\n==> {input_path} ({w0}x{h}) -> {output_dir}/")

    arr = np.array(im)
    if not skip_sky_removal:
        arr = remove_sky(arr)

    if not no_seam_close:
        arr = close_360_seam(arr)

    arr = apply_rgb_bleed(arr)
    h, w, _ = arr.shape

    shift_px = 0.0
    if not no_level_horizon:
        shift_px, base_alt, desired_alt, west_before = compute_horizon_shift_px(
            arr, percentile=horizon_percentile, u_min=u_min, u_max=u_max,
            target_alt_deg=0.0, extra_deg=alt_offset_deg
        )
        max_px = 8.0 * (h / 180.0)
        shift_px = float(np.clip(shift_px, -max_px, max_px))
        applied_deg = -(shift_px * 180.0 / h)
        west_after = west_before + applied_deg
        print(
            f"    Horizon leveled (u={u_min:.2f}..{u_max:.2f}, p{horizon_percentile:.0f}): "
            f"{base_alt:+.2f}° -> {desired_alt:+.2f}° (shift {applied_deg:+.2f}° | West 270° = {west_after:+.2f}°)"
        )
    elif abs(alt_offset_deg) > 1e-4:
        shift_px = -alt_offset_deg * (h / 180.0)
        print(f"    Manual horizon offset: {alt_offset_deg:+.2f}°")

    pad_v = max(4, int(np.ceil(abs(shift_px))) + 4)
    top_pad = np.zeros((pad_v, w, 4), dtype=np.uint8)
    bot_row = arr[-1:, :, :]
    bot_pad = np.repeat(bot_row, pad_v, axis=0)
    arr_v = np.concatenate([top_pad, arr, bot_pad], axis=0)

    padded = np.concatenate([arr_v[:, -2:, :], arr_v, arr_v[:, :2, :]], axis=1)
    im_pad = Image.fromarray(padded, mode="RGBA")

    y_top = pad_v + h * (90.0 - max_alt) / 180.0 - shift_px
    y_bot = pad_v + h * (90.0 - min_alt) / 180.0 - shift_px
    x_step = w / float(panels)

    a = x_step / float(tile_size - 1)
    e = (y_bot - y_top) / float(tile_size - 1)
    total_kb = 0.0

    for i in range(panels):
        x0 = 2.0 + i * x_step
        tile = im_pad.transform(
            (tile_size, tile_size),
            Image.Transform.AFFINE,
            (a, 0.0, x0 - 0.5 * a, 0.0, e, y_top - 0.5 * e),
            resample=Image.Resampling.BICUBIC,
        )
        out_path = os.path.join(output_dir, f"side_{i}.webp")
        tile.save(out_path, "WEBP", quality=quality, method=6)
        total_kb += os.path.getsize(out_path) / 1024.0

    gy_top = int(round(pad_v + h * (90.0 - ground_top) / 180.0 - shift_px))
    gy_bot = int(round(pad_v + h - shift_px))
    gy_top = max(0, min(arr_v.shape[0] - 2, gy_top))
    gy_bot = max(gy_top + 2, min(arr_v.shape[0], gy_bot))
    ground_crop = Image.fromarray(arr_v[gy_top:gy_bot, :, :3], mode="RGB")
    ground_res = ground_crop.resize((2048, 512), Image.Resampling.LANCZOS)
    g_path = os.path.join(output_dir, "ground.webp")
    ground_res.save(g_path, "WEBP", quality=86, method=6)
    total_kb += os.path.getsize(g_path) / 1024.0
    print(f"    OK: {panels} panels + ground.webp ({total_kb / 1024.0:.2f} MB total)")


def run_all_landscapes(source_dir: str, out_base_dir: str, panels: int, tile_size: int, quality: int,
                       no_seam_close: bool = False, no_level_horizon: bool = False):
    found_any = False
    for name in DEFAULT_LANDSCAPES:
        src_path = None
        for ext in EXT_SEARCH_ORDER:
            cand = os.path.join(source_dir, name + ext)
            if os.path.isfile(cand):
                src_path = cand
                break
        if not src_path:
            print(f"[SKIP] No file found for '{name}' in {source_dir}/")
            continue
        found_any = True
        out_dir = os.path.join(out_base_dir, f"{name}_hd")
        preset = LANDSCAPE_LEVEL_PRESETS.get(
            name, {"percentile": 10.0, "u_min": 0.15, "u_max": 0.85, "extra_deg": 0.0}
        )
        slice_equirectangular(
            src_path, out_dir, panels=panels, tile_size=tile_size, quality=quality,
            no_seam_close=no_seam_close, no_level_horizon=no_level_horizon,
            horizon_percentile=preset["percentile"], u_min=preset["u_min"], u_max=preset["u_max"],
            alt_offset_deg=preset["extra_deg"]
        )

    if not found_any:
        print(f"ERROR: No landscape images (negev/coast/jerusalem/galilee/city) found in '{source_dir}'.")
        sys.exit(1)
    print(f"\nALL DONE! All _hd folders are ready in {out_base_dir}/.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Slice 360° landscapes into seamless, 0°-leveled HD WebP panels")
    p.add_argument("input", nargs="?", help="Path to equirectangular image (omit when using --all)")
    p.add_argument("output_dir", nargs="?", help="Output folder, e.g. landscapes/city_hd")
    p.add_argument("--all", action="store_true", help="Slice all 5 landscapes automatically")
    p.add_argument("--source-dir", default=None, help="Folder containing the 5 backup PNGs (defaults to --landscapes-dir)")
    p.add_argument("--landscapes-dir", default="landscapes", help="Output base folder inside project (default: landscapes)")
    p.add_argument("--panels", type=int, default=8)
    p.add_argument("--tile-size", type=int, default=1024)
    p.add_argument("--min-alt", type=float, default=-22.0)
    p.add_argument("--max-alt", type=float, default=22.0)
    p.add_argument("--ground-top", type=float, default=-16.0)
    p.add_argument("--quality", type=int, default=90)
    p.add_argument("--alt-offset", type=float, default=0.0, help="Extra vertical offset in degrees (+ raises horizon)")
    p.add_argument("--skip-sky-removal", action="store_true")
    p.add_argument("--no-seam-close", action="store_true", help="Disable 360° seam closure")
    p.add_argument("--no-level-horizon", action="store_true", help="Disable auto-leveling horizon to 0.00°")
    args = p.parse_args()

    if args.all:
        src_dir = args.source_dir if args.source_dir else args.landscapes_dir
        run_all_landscapes(
            src_dir, args.landscapes_dir, args.panels, args.tile_size, args.quality,
            no_seam_close=args.no_seam_close, no_level_horizon=args.no_level_horizon
        )
    elif args.input and args.output_dir:
        slice_equirectangular(
            args.input, args.output_dir, args.panels, args.tile_size,
            args.min_alt, args.max_alt, args.ground_top, args.quality,
            args.skip_sky_removal, args.no_seam_close, args.no_level_horizon,
            alt_offset_deg=args.alt_offset
        )
    else:
        p.print_help()
        sys.exit(1)
