import os
import struct
import zlib


def make_png(size: int) -> bytes:
    """Create a crisp RGBA PNG icon with colorful DAW bus bars on a dark studio background."""
    bg = (22, 25, 34, 255)
    border = (59, 130, 246, 255)
    bars = [
        (232, 122, 36, 255),   # DRUM (Orange)
        (46, 158, 107, 255),   # BASS (Green)
        (59, 130, 246, 255),   # GUITAR (Blue)
        (139, 92, 246, 255),   # KEY (Purple)
        (236, 72, 153, 255),   # STRINGS (Pink)
        (20, 184, 166, 255),   # FX (Teal)
    ]

    rows = []
    margin = max(2, size // 12)
    bar_h = max(2, (size - 2 * margin - (len(bars) - 1) * max(1, size // 32)) // len(bars))
    gap = max(1, size // 32)
    lengths = [0.85, 0.55, 0.90, 0.65, 0.75, 0.60]

    for y in range(size):
        row = bytearray([0])  # filter type 0
        for x in range(size):
            px = bg
            if x == 0 or y == 0 or x == size - 1 or y == size - 1:
                px = border
            elif margin <= x < size - margin and margin <= y < size - margin:
                rel_y = y - margin
                idx = rel_y // (bar_h + gap)
                in_bar_y = (rel_y % (bar_h + gap)) < bar_h
                if 0 <= idx < len(bars) and in_bar_y:
                    max_x = margin + int((size - 2 * margin) * lengths[idx])
                    if x < max_x:
                        px = bars[idx]
            row.extend(px)
        rows.append(bytes(row))

    raw = b"".join(rows)

    def chunk(ctype: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + ctype + data + struct.pack(">I", zlib.crc32(ctype + data) & 0xFFFFFFFF)

    ihdr = struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(raw, 9)) + chunk(b"IEND", b"")


def main():
    base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    out_ico = os.path.join(base_dir, "assets", "app.ico")
    imgs = [(64, make_png(64)), (32, make_png(32))]

    header = struct.pack("<HHH", 0, 1, len(imgs))
    entries = bytearray()
    offset = 6 + 16 * len(imgs)
    for sz, png in imgs:
        entries += struct.pack("<BBBBHHII", sz, sz, 0, 0, 1, 32, len(png), offset)
        offset += len(png)

    with open(out_ico, "wb") as f:
        f.write(header + bytes(entries) + b"".join(png for _, png in imgs))
    print(f"Generated {out_ico} ({os.path.getsize(out_ico)} bytes)")


if __name__ == "__main__":
    main()
