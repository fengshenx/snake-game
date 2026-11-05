#!/usr/bin/env python3
"""从绿蛇帧生成换色变体：HSV 色相映射，低饱和像素（白高光/描边）原样保留。

用法:
  python3 tools/recolor_gold.py src/assets/sprites                # 默认金色 _gold
  python3 tools/recolor_gold.py src/assets/sprites --hue 0 --suffix _red
"""
import argparse
import colorsys
import sys
from pathlib import Path

from PIL import Image

FRAMES = ['snake_head', 'snake_body', 'snake_tail']


def recolor(im: Image.Image, hue: float) -> Image.Image:
    out = im.copy()
    px = out.load()
    w, h = out.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            hh, ss, vv = colorsys.rgb_to_hsv(r / 255, g / 255, b / 255)
            if ss < 0.18:  # 白高光 / 灰描边 / 眼白保持
                continue
            nr, ng, nb = colorsys.hsv_to_rgb(hue, min(1, ss * 1.02), vv)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument('sprite_dir', nargs='?', default='src/assets/sprites')
    ap.add_argument('--hue', type=float, default=42.0, help='目标色相（角度，0=红 42=金）')
    ap.add_argument('--suffix', default='_gold')
    args = ap.parse_args()
    sprite_dir = Path(args.sprite_dir)
    for name in FRAMES:
        src = sprite_dir / f'{name}.png'
        dst = sprite_dir / f'{name}{args.suffix}.png'
        recolor(Image.open(src).convert('RGBA'), args.hue / 360.0).save(dst)
        print(f'{src} -> {dst}')


if __name__ == '__main__':
    main()
