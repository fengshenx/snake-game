#!/usr/bin/env python3
"""把 AI 生成的 sprite sheet 裁切成独立透明 PNG。

用法: python3 tools/slice_sheet.py <sheet.jpg> <out_dir> [cols rows frames逗号分隔]
布局: 默认 4x3 网格，row-major，帧名见 FRAMES；奖牌横排用 `3 1 medal_gold,medal_silver,medal_bronze`。
抠图: 从四角 flood-fill 白底 -> alpha 0（物件内部高光不与边缘连通，不受影响）。
"""
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

FRAMES = [
    "snake_head", "snake_body", "snake_tail", "fruit",
    "fruit_gold", "power_slow", "power_x3", "power_shield",
    "stone", "gear_magnet", "gear_axe", "deco_lollipop",
]
KEY = (255, 0, 255)  # 洋红标记背景
PAD = 10


def slice_sheet(src: Path, out_dir: Path, cols: int = 4, rows: int = 3, frames=None) -> None:
    frames = frames or FRAMES
    img = Image.open(src).convert("RGB")
    w, h = img.size
    cw, ch = w // cols, h // rows
    out_dir.mkdir(parents=True, exist_ok=True)

    for idx, name in enumerate(frames):
        cx, cy = (idx % cols) * cw, (idx // cols) * ch
        cell = img.crop((cx, cy, cx + cw, cy + ch)).convert("RGB")

        px = cell.load()
        corners = [(1, 1), (cw - 2, 1), (1, ch - 2), (cw - 2, ch - 2)]
        for xy in corners:
            if px[xy] != KEY:
                ImageDraw.floodfill(cell, xy, KEY, thresh=50)

        rgba = cell.convert("RGBA")
        arr = np.array(rgba)
        bg = (arr[:, :, 0] == KEY[0]) & (arr[:, :, 1] == KEY[1]) & (arr[:, :, 2] == KEY[2])
        arr[bg] = (0, 0, 0, 0)

        # 边缘去白：毛刺是抗锯齿白边，白色成分越重 alpha 越低（只作用于边缘带，护住内部高光）
        solid = ~bg
        work = bg.copy()
        edge = np.zeros_like(bg)
        for _ in range(3):
            near = np.zeros_like(bg)
            for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (1, 1), (-1, 1), (1, -1)):
                near |= np.roll(np.roll(work, dy, 0), dx, 1)
            ring = near & solid & ~work
            edge |= ring
            work |= ring
        avg = arr[:, :, :3].astype(np.float32).mean(axis=2)
        whiteness = np.clip((avg - 222.0) / 32.0, 0, 1)
        a = arr[:, :, 3].astype(np.float32)
        a[edge] *= 1.0 - whiteness[edge]
        arr[:, :, 3] = a.astype(np.uint8)

        rgba = Image.fromarray(arr)
        data = rgba.load()
        bbox = [cw, ch, 0, 0]
        for y in range(ch):
            for x in range(cw):
                if data[x, y][3] > 0:
                    bbox[0] = min(bbox[0], x)
                    bbox[1] = min(bbox[1], y)
                    bbox[2] = max(bbox[2], x)
                    bbox[3] = max(bbox[3], y)

        x0 = max(0, bbox[0] - PAD)
        y0 = max(0, bbox[1] - PAD)
        x1 = min(cw, bbox[2] + PAD + 1)
        y1 = min(ch, bbox[3] + PAD + 1)
        out = rgba.crop((x0, y0, x1, y1))
        dest = out_dir / f"{name}.png"
        out.save(dest)
        print(f"{name}: {out.size[0]}x{out.size[1]}")


if __name__ == "__main__":
    cols = int(sys.argv[3]) if len(sys.argv) > 3 else 4
    rows = int(sys.argv[4]) if len(sys.argv) > 4 else 3
    frames = sys.argv[5].split(",") if len(sys.argv) > 5 else None
    slice_sheet(Path(sys.argv[1]), Path(sys.argv[2]), cols, rows, frames)
