#!/usr/bin/env python3
"""从绿蛇帧生成金色变体：HSV 色相映射到金橙，低饱和像素（白高光/描边）原样保留。

用法: python3 tools/recolor_gold.py src/assets/sprites
"""
import colorsys
import sys
from pathlib import Path

from PIL import Image

GOLD_HUE = 42.0 / 360.0  # 金橙
FRAMES = ['snake_head', 'snake_body', 'snake_tail']


def recolor(im: Image.Image) -> Image.Image:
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
            nr, ng, nb = colorsys.hsv_to_rgb(GOLD_HUE, min(1, ss * 1.02), vv)
            px[x, y] = (round(nr * 255), round(ng * 255), round(nb * 255), a)
    return out


def main() -> None:
    sprite_dir = Path(sys.argv[1] if len(sys.argv) > 1 else 'src/assets/sprites')
    for name in FRAMES:
        src = sprite_dir / f'{name}.png'
        dst = sprite_dir / f'{name}_gold.png'
        recolor(Image.open(src).convert('RGBA')).save(dst)
        print(f'{src} -> {dst}')


if __name__ == '__main__':
    main()
