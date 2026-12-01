#!/usr/bin/env python3
"""Generate a classic DIB-backed Windows ICO from the ReGen application icon.

The Windows resource compiler rejects the prior PNG-backed icon on some SDK
versions (RC2176). This writes standard BITMAPINFOHEADER frames instead.
"""
from __future__ import annotations

import struct
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "main" / "app_icon.png"
OUTPUT = ROOT / "platform" / "windows" / "godot.ico"
SIZES = (16, 32, 48, 64)


def make_dib_frame(source: Image.Image, size: int) -> bytes:
    image = source.resize((size, size), Image.Resampling.LANCZOS).convert("RGBA")
    pixels = image.load()

    # ICO DIB pixel rows are bottom-up and use BGRA byte order.
    xor_bitmap = bytearray()
    for y in range(size - 1, -1, -1):
        for x in range(size):
            red, green, blue, alpha = pixels[x, y]
            xor_bitmap.extend((blue, green, red, alpha))

    # The 1-bit AND mask is DWORD-aligned; bit 1 means transparent.
    mask_stride = ((size + 31) // 32) * 4
    and_mask = bytearray(mask_stride * size)
    for y in range(size):
        for x in range(size):
            if pixels[x, y][3] < 128:
                and_mask[y * mask_stride + x // 8] |= 1 << (7 - (x % 8))

    header = struct.pack(
        "<IIIHHIIIIII",
        40,                 # BITMAPINFOHEADER size
        size,
        size * 2,           # XOR bitmap + AND mask
        1,
        32,
        0,                  # BI_RGB
        len(xor_bitmap),
        0,
        0,
        0,
        0,
    )
    return header + xor_bitmap + and_mask


def main() -> None:
    if not SOURCE.is_file():
        raise SystemExit(f"ReGen source icon not found: {SOURCE}")

    source = Image.open(SOURCE).convert("RGBA")
    if source.width != source.height:
        raise SystemExit("ReGen source icon must be square.")

    frames = [(size, make_dib_frame(source, size)) for size in SIZES]
    offset = 6 + 16 * len(frames)
    directory = []
    image_data = []
    for size, frame in frames:
        directory.append(
            struct.pack(
                "<BBBBHHII",
                size,
                size,
                0,
                0,
                1,
                32,
                len(frame),
                offset,
            )
        )
        image_data.append(frame)
        offset += len(frame)

    icon = struct.pack("<HHH", 0, 1, len(frames)) + b"".join(directory) + b"".join(image_data)
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_bytes(icon)

    # Validate every image entry points to a modern 40-byte DIB header.
    for index, size in enumerate(SIZES):
        entry_offset = 6 + index * 16
        _, _, _, _, planes, bit_count, byte_count, image_offset = struct.unpack_from(
            "<BBBBHHII", icon, entry_offset
        )
        dib_size, dib_width, dib_height = struct.unpack_from("<III", icon, image_offset)
        if (dib_size, dib_width, dib_height, planes, bit_count) != (40, size, size * 2, 1, 32):
            raise SystemExit(f"Generated ICO frame validation failed for {size}px.")
        if byte_count <= 40:
            raise SystemExit(f"Generated ICO frame is unexpectedly empty for {size}px.")

    print(f"Generated Windows ICO: {OUTPUT} ({len(icon)} bytes; sizes: {SIZES})")


if __name__ == "__main__":
    main()
