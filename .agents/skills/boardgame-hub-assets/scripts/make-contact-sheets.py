#!/usr/bin/env python3
"""
BoardGameHub Visual Contact Sheet Generator

Generates bright teal-checkerboard contact sheets for transparent token/piece
cutouts (so both black cast-shadow blobs and white fringes pop immediately),
plus thumbnail sheets for Hub covers, tabletop playmats, and card backs.

Usage:
  python3 .agents/skills/boardgame-hub-assets/scripts/make-contact-sheets.py /tmp/bgh-sheets
  python3 .agents/skills/boardgame-hub-assets/scripts/make-contact-sheets.py /tmp/bgh-sheets --game drillers
"""

import argparse
from pathlib import Path
from PIL import Image, ImageDraw


def draw_checkerboard(draw: ImageDraw.ImageDraw, x0: int, y0: int, size: int = 128, step: int = 16):
    for cy in range(0, size, step):
        for cx in range(0, size, step):
            col = (180, 215, 225, 255) if ((cx // step + cy // step) % 2 == 0) else (130, 175, 190, 255)
            draw.rectangle([x0 + cx, y0 + cy, x0 + cx + step - 1, y0 + cy + step - 1], fill=col)


def build_cutout_sheets(pub: Path, out_dir: Path, files: list[Path], prefix: str = "cutouts"):
    if not files:
        return
    per_sheet = 40
    cols = 8
    cell_w, cell_h = 152, 168
    for idx in range(0, len(files), per_sheet):
        batch = files[idx : idx + per_sheet]
        rows = (len(batch) + cols - 1) // cols
        sheet = Image.new("RGBA", (cols * cell_w, rows * cell_h), (40, 120, 140, 255))
        draw = ImageDraw.Draw(sheet)
        for i, p in enumerate(batch):
            r, c = divmod(i, cols)
            x0, y0 = c * cell_w, r * cell_h
            px0, py0 = x0 + 12, y0 + 8
            draw_checkerboard(draw, px0, py0, 128)
            im = Image.open(p).convert("RGBA")
            if im.size != (128, 128):
                im = im.resize((128, 128), Image.Resampling.LANCZOS)
            sheet.alpha_composite(im, (px0, py0))
            rel = p.relative_to(pub)
            label = f"{idx + i + 1}: {rel.parts[0][:6]}/{rel.stem[:14]}"
            draw.rectangle([x0, y0 + 140, x0 + cell_w - 1, y0 + cell_h - 1], fill=(20, 28, 36, 255))
            draw.text((x0 + 4, y0 + 146), label, fill=(245, 248, 255, 255))
        dest = out_dir / f"{prefix}_sheet_{idx // per_sheet + 1}.png"
        sheet.save(dest)
        print(f"Saved {dest} ({len(batch)} items)")


def build_rect_grid(pub: Path, out_dir: Path, files: list[Path], thumb_w: int, thumb_h: int, cols: int, name: str):
    if not files:
        return
    rows = (len(files) + cols - 1) // cols
    cell_w, cell_h = thumb_w + 14, thumb_h + 30
    sheet = Image.new("RGB", (cols * cell_w, rows * cell_h), (18, 22, 28))
    draw = ImageDraw.Draw(sheet)
    for i, p in enumerate(files):
        r, c = divmod(i, cols)
        x0, y0 = c * cell_w + 7, r * cell_h + 6
        im = Image.open(p).convert("RGB").resize((thumb_w, thumb_h), Image.Resampling.LANCZOS)
        sheet.paste(im, (x0, y0))
        rel = p.relative_to(pub)
        draw.text((x0 + 2, y0 + thumb_h + 4), f"{rel.parts[0]}/{rel.stem}"[:28], fill=(235, 240, 248))
    dest = out_dir / f"{name}.png"
    sheet.save(dest)
    print(f"Saved {dest} ({len(files)} items)")


def main():
    parser = argparse.ArgumentParser(description="Generate visual asset contact sheets for BoardGameHub.")
    parser.add_argument("out_dir", help="Scratch output directory (keep outside the git repo!)")
    parser.add_argument("--game", help="Optional single asset folder under public/assets/ (e.g. drillers)")
    args = parser.parse_args()

    pub = Path("public/assets")
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    scan_root = pub / args.game if args.game else pub
    all_webps = sorted(scan_root.rglob("*.webp"))

    cutouts = [
        p for p in all_webps
        if p.parent.name in {"tokens", "mechs", "pieces", "dice", "units", "hunt"}
        and "bg-tabletop" not in p.name
    ]
    playmats = [p for p in all_webps if p.name == "bg-tabletop.webp"]
    card_backs = [p for p in all_webps if "card-back" in p.name]
    cards = [p for p in all_webps if p.parent.name == "cards" and "card-back" not in p.name]
    covers = sorted((pub / "hub").glob("*.webp")) if not args.game else []

    build_cutout_sheets(pub, out_dir, cutouts, "cutouts")
    build_rect_grid(pub, out_dir, covers, 256, 144, 4, "covers_sheet")
    build_rect_grid(pub, out_dir, playmats, 256, 144, 4, "playmats_sheet")
    build_rect_grid(pub, out_dir, card_backs, 160, 224, 5, "card_backs_sheet")
    build_rect_grid(pub, out_dir, cards, 192, 136, 6, "cards_sheet")


if __name__ == "__main__":
    main()
