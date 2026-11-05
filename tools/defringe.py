#!/usr/bin/env python3
"""去除透明 PNG 边缘的白底污染（defringe）。

原理：抠图后边缘带像素的 RGB 仍是白底抗锯齿混色，alpha 没变。
把边缘带（透明区向内 band 像素）的 RGB 用最近内部实心像素颜色填充，
alpha 保持不变——白边消失，轮廓平滑度不变。
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image

BAND = 3
DIRS = ((-1, 0), (1, 0), (0, -1), (0, 1))


def roll(a, dy, dx):
    return np.roll(np.roll(a, dy, 0), dx, 1)


def defringe(path: Path) -> None:
    arr = np.array(Image.open(path).convert("RGBA"))
    a = arr[:, :, 3]
    solid = a > 250

    # 内部实心区：从实心区向内腐蚀 BAND 层，之外都是需要修复的边缘带
    interior = solid.copy()
    for _ in range(BAND):
        er = interior.copy()
        for dy, dx in DIRS:
            er &= roll(interior, dy, dx)
        interior = er

    edge_zone = (a > 0) & ~interior
    if not edge_zone.any():
        print(f"{path.name}: 无边缘带，跳过")
        return

    rgb = arr[:, :, :3].copy()
    filled = interior.copy()
    for _ in range(BAND + 2):
        todo = edge_zone & ~filled
        if not todo.any():
            break
        for dy, dx in DIRS:
            m = todo & roll(filled, dy, dx)
            if m.any():
                rgb[m] = roll(rgb, dy, dx)[m]
                filled |= m

    arr[:, :, :3] = rgb
    Image.fromarray(arr).save(path)
    print(f"{path.name}: 修复 {int(edge_zone.sum())} px")


if __name__ == "__main__":
    for p in sys.argv[1:]:
        defringe(Path(p))
