#!/usr/bin/env python3
"""
slice_landscape.py — חותך פנורמות 360° (4K/5.5K/8K/16K) ל-8 פאנלי WebP קלים + קרקע
• מהיר במיוחד (וקטורי ב-NumPy — כשניות בודדות לתמונת 5.5K)
• הסרת שמיים בטוחה (מגינה על הים הכחול בחוף הים התיכון) + 3-Ring RGB Bleed נגד הילה כחולה
• התאמת תפרים תת-פיקסלית (AFFINE) — אפס קו חיבור בין הפאנלים

שימוש מומלץ (חותך את כל 5 הנופים בתיקיית landscapes בבת אחת):
  python slice_landscape.py --all

שימוש לתמונה בודדת:
  python slice_landscape.py landscapes/city.png landscapes/city_hd --panels 8 --tile-size 1024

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

    # סריקה כלפי מטה
    for y in range(1, h):
        row_c = cand[y]
        if not row_c.any():
            continue
        seed = sky[y - 1] & row_c
        if seed.any():
            sky[y] = propagate_row(row_c, seed)

    # 3 מעברי הלוך-חזור לטיפול במפתחים/קשתות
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


def remove_sky_and_bleed(rgba: np.ndarray, max_sky_frac: float = 0.62, sky_tol: float = 40.0) -> np.ndarray:
    """מסיר שמיים בצורה מהירה ובטוחה (ללא זליגה לים) + ניקוי הילה כחולה + 3 טבעות RGB Bleed."""
    h, w, _ = rgba.shape
    out = rgba.copy()
    alpha = out[:, :, 3]

    if np.mean(alpha[:8, :] < 30) > 0.72:
        sky_mask = alpha < 12
    else:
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

        # אנטי-אליאסינג טבעי + ניקוי זליגת כחול מקצות הבניינים/עצים/רכסים (וקטורי ומהיר)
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

    # 3-Ring RGB Bleed וקטורי אל תוך הפיקסלים השקופים (מבטל הילה כחולה בקו האופק)
    bleed_h = min(h - 1, int(h * max_sky_frac) + 6)
    valid = (~sky_mask[:bleed_h, :]) & (out[:bleed_h, :, 3] > 60)
    rgb_band = out[:bleed_h, :, :3].astype(np.int32)

    for _ in range(3):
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
):
    os.makedirs(output_dir, exist_ok=True)
    im = Image.open(input_path).convert("RGBA")
    w, h = im.size
    print(f"\n==> {input_path} ({w}x{h}) -> {output_dir}/")

    if not skip_sky_removal:
        arr = remove_sky_and_bleed(np.array(im))
        im = Image.fromarray(arr, mode="RGBA")

    y_top = h * (90.0 - max_alt) / 180.0
    y_bot = h * (90.0 - min_alt) / 180.0
    x_step = w / float(panels)

    # ריפוד 2px משמאל ומימין בגלישה מעגלית 360° + מיפוי AFFINE מדויק למרכזי הפיקסלים (תפר = 0px)
    arr_full = np.array(im)
    padded = np.concatenate([arr_full[:, -2:, :], arr_full, arr_full[:, :2, :]], axis=1)
    im_pad = Image.fromarray(padded, mode="RGBA")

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

    gy_top = int(round(h * (90.0 - ground_top) / 180.0))
    ground_crop = im.crop((0, gy_top, w, h)).convert("RGB")
    ground_res = ground_crop.resize((2048, 512), Image.Resampling.LANCZOS)
    g_path = os.path.join(output_dir, "ground.webp")
    ground_res.save(g_path, "WEBP", quality=86, method=6)
    total_kb += os.path.getsize(g_path) / 1024.0
    print(f"    OK: {panels} panels + ground.webp ({total_kb / 1024.0:.2f} MB total)")


def run_all_landscapes(base_dir: str, panels: int, tile_size: int, quality: int):
    found_any = False
    for name in DEFAULT_LANDSCAPES:
        src_path = None
        for ext in EXT_SEARCH_ORDER:
            cand = os.path.join(base_dir, name + ext)
            if os.path.isfile(cand):
                src_path = cand
                break
        if not src_path:
            print(f"[SKIP] No file found for '{name}' in {base_dir}/")
            continue
        found_any = True
        out_dir = os.path.join(base_dir, f"{name}_hd")
        slice_equirectangular(src_path, out_dir, panels=panels, tile_size=tile_size, quality=quality)

    if not found_any:
        print(f"ERROR: No landscape images found in '{base_dir}/'.")
        sys.exit(1)
    print("\nALL DONE! All _hd folders are ready in landscapes/.")


if __name__ == "__main__":
    p = argparse.ArgumentParser(description="Slice 360° landscapes into Stellarium-style HD WebP panels")
    p.add_argument("input", nargs="?", help="Path to equirectangular image (omit when using --all)")
    p.add_argument("output_dir", nargs="?", help="Output folder, e.g. landscapes/city_hd")
    p.add_argument("--all", action="store_true", help="Slice all 5 landscapes inside landscapes/ automatically")
    p.add_argument("--landscapes-dir", default="landscapes", help="Folder containing the 5 source images (default: landscapes)")
    p.add_argument("--panels", type=int, default=8)
    p.add_argument("--tile-size", type=int, default=1024)
    p.add_argument("--min-alt", type=float, default=-22.0)
    p.add_argument("--max-alt", type=float, default=22.0)
    p.add_argument("--ground-top", type=float, default=-16.0)
    p.add_argument("--quality", type=int, default=90)
    p.add_argument("--skip-sky-removal", action="store_true")
    args = p.parse_args()

    if args.all:
        run_all_landscapes(args.landscapes_dir, args.panels, args.tile_size, args.quality)
    elif args.input and args.output_dir:
        slice_equirectangular(
            args.input, args.output_dir, args.panels, args.tile_size,
            args.min_alt, args.max_alt, args.ground_top, args.quality, args.skip_sky_removal
        )
    else:
        p.print_help()
        sys.exit(1)
