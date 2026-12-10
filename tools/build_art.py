import struct
import sys
import zlib
from pathlib import Path


ROOT = Path(sys.argv[1])
FOREST = (27, 83, 54)
RIM = (64, 120, 71)
CREAM = (255, 248, 223)
YELLOW = (255, 216, 89)
ORANGE = (255, 166, 102)


def segment(x, y, ax, ay, bx, by, width):
    dx, dy = bx - ax, by - ay
    fraction = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
    return (x - ax - fraction * dx) ** 2 + (y - ay - fraction * dy) ** 2 <= width ** 2


def logo(x, y):
    radius = (x - .5) ** 2 + (y - .5) ** 2
    if radius > .479 ** 2:
        return 0, 0, 0, 0
    if segment(x, y, .44, .54, .56, .67, .046) or segment(x, y, .56, .67, .78, .40, .046):
        return *YELLOW, 255
    if segment(x, y, .25, .36, .51, .36, .033) or segment(x, y, .25, .51, .34, .51, .033):
        return *CREAM, 255
    if segment(x, y, .25, .66, .33, .66, .037):
        return *ORANGE, 255
    return (*(RIM if radius > .434 ** 2 else FOREST), 255)


def logo_pixel(x, y, size):
    points = [logo((x + ox) / size, (y + oy) / size) for ox in (.15, .45, .75) for oy in (.15, .45, .75)]
    visible = [point for point in points if point[3]]
    if not visible:
        return 0, 0, 0, 0
    return tuple(sum(point[channel] for point in visible) // len(visible) for channel in range(3)) + (len(visible) * 255 // len(points),)


def chunk(name, data):
    value = name + data
    return struct.pack('>I', len(data)) + value + struct.pack('>I', zlib.crc32(value))


def png(size):
    data = b''.join(b'\0' + bytes(channel for x in range(size) for channel in logo_pixel(x, y, size)) for y in range(size))
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', size, size, 8, 6, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(data, 9)) + chunk(b'IEND', b'')


def ico():
    levels = [16, 24, 32, 48, 64, 128, 256]
    images = [png(size) for size in levels]
    index = bytearray(struct.pack('<HHH', 0, 1, len(levels)))
    offset = 6 + 16 * len(levels)
    for size, image in zip(levels, images):
        index.extend(struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(image), offset))
        offset += len(image)
    return index + b''.join(images)


def bmp(width, height, path, panel):
    rows = bytearray()
    for y in reversed(range(height)):
        for x in range(width):
            mark = (51, 29, 56) if panel else (445, 9, 40)
            logo_x, logo_y, size = mark
            if panel and x >= 164:
                color = (255, 255, 255)
            elif not panel:
                strength = max(0, (x - 280) / 213)
                color = (int(255 - 9 * strength), int(255 - 7 * strength), int(255 - 25 * strength))
            else:
                strength = max(0, 1 - ((x - (0 if panel else width)) ** 2 + (y - height) ** 2) ** .5 / (320 if panel else 420))
                color = (int(18 + 18 * strength), int(50 + 44 * strength), int(37 + 13 * strength))
            if logo_x <= x < logo_x + size and logo_y <= y < logo_y + size:
                red, green, blue, alpha = logo_pixel(x - logo_x, y - logo_y, size)
                color = tuple((dst * (255 - alpha) + src * alpha) // 255 for dst, src in zip(color, (red, green, blue)))
            rows.extend(reversed(color))
        rows.extend(b'\0' * ((-3 * width) % 4))
    header = struct.pack('<2sIHHI', b'BM', 54 + len(rows), 0, 0, 54)
    header += struct.pack('<IiiHHIIIIII', 40, width, height, 1, 24, 0, len(rows), 2835, 2835, 0, 0)
    path.write_bytes(header + rows)


(ROOT / 'payload' / 'app').mkdir(parents=True, exist_ok=True)
(ROOT / 'payload' / 'TaskPlaner.ico').write_bytes(ico())
(ROOT / 'payload' / 'app' / 'icon.png').write_bytes(png(96))
bmp(493, 312, ROOT / 'setup-dialog.bmp', True)
bmp(493, 58, ROOT / 'setup-banner.bmp', False)
