"""Create runtime-sized art from the high-resolution generated sources."""

from math import sqrt
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets-source" / "art"
OUTPUT = ROOT / "public" / "assets" / "art"

# Keep the legacy atlases for the gait-parts utility and other tooling, while
# also shipping a denser 1.5x set for the game renderer. The source art is
# large enough that this is a real detail increase, not a nearest-neighbour
# upscale of the old runtime files.
ACTOR_RUNTIME_SIZE = (800, 816)
ACTOR_HD_SIZE = (1200, 1224)
TOWER_RUNTIME_SIZE = (1024, 682)
TOWER_HD_SIZE = (1536, 1024)


def save_webp(image: Image.Image, name: str, *, quality: int) -> None:
    OUTPUT.mkdir(parents=True, exist_ok=True)
    image.save(
        OUTPUT / name,
        "WEBP",
        quality=quality,
        method=6,
        exact=True,
    )


def save_runtime_sizes(image: Image.Image, name: str, *, quality: int, hd_size: tuple[int, int], runtime_size: tuple[int, int]) -> None:
    save_webp(image.resize(runtime_size, Image.Resampling.LANCZOS), name, quality=quality)
    hd_name = name.removesuffix(".webp") + "-hd.webp"
    save_webp(image.resize(hd_size, Image.Resampling.LANCZOS), hd_name, quality=quality)


def process_terrain() -> None:
    with Image.open(SOURCE / "mistpine-terrain-detailed-source.png") as source:
        terrain = source.convert("RGB")
        terrain = terrain.filter(ImageFilter.UnsharpMask(radius=.8, percent=55, threshold=3))
        save_runtime_sizes(
            terrain,
            "mistpine-terrain.webp",
            quality=90,
            runtime_size=(1280, 720),
            hd_size=(1920, 1080),
        )


def process_raider() -> None:
    with Image.open(SOURCE / "raider-atlas-source.png") as source:
        # The generator returned one extra scanline. Cropping keeps all 16 frames
        # perfectly uniform before the 4x4 atlas is resized to 200x204 cells.
        atlas = source.convert("RGBA").crop((0, 0, 1240, 1268))
        save_runtime_sizes(atlas, "raider-atlas.webp", quality=88, runtime_size=ACTOR_RUNTIME_SIZE, hd_size=ACTOR_HD_SIZE)


def remove_checker_background(source: Image.Image) -> Image.Image:
    """Remove the near-neutral checkerboard occasionally baked by generation.

    Only near-white pixels connected to a canvas edge are cleared, so light
    masks, paper wings and costume details enclosed by the subject are kept.
    """
    rgb = source.convert("RGB")
    width, height = rgb.size
    pixels = rgb.load()
    candidates = Image.new("L", rgb.size, 0)
    candidate_pixels = candidates.load()
    for y in range(height):
        for x in range(width):
            red, green, blue = pixels[x, y]
            # Some of the large creature sheets use a darker neutral checker
            # matte (around RGB 210–225), not the near-white matte used by the
            # human sheets. Treat the whole neutral edge-connected checker as
            # background so it cannot survive as a false contour at runtime.
            if min(red, green, blue) >= 190 and max(red, green, blue) - min(red, green, blue) <= 18:
                candidate_pixels[x, y] = 255

    for x in range(width):
        if candidate_pixels[x, 0] == 255:
            ImageDraw.floodfill(candidates, (x, 0), 128)
        if candidate_pixels[x, height - 1] == 255:
            ImageDraw.floodfill(candidates, (x, height - 1), 128)
    for y in range(height):
        if candidate_pixels[0, y] == 255:
            ImageDraw.floodfill(candidates, (0, y), 128)
        if candidate_pixels[width - 1, y] == 255:
            ImageDraw.floodfill(candidates, (width - 1, y), 128)

    connected = candidates.point(lambda value: 255 if value == 128 else 0)
    edge_ring = connected.filter(ImageFilter.MaxFilter(9))
    alpha = Image.new("L", rgb.size, 255)
    alpha_pixels = alpha.load()
    connected_pixels = connected.load()
    ring_pixels = edge_ring.load()
    for y in range(height):
        for x in range(width):
            if connected_pixels[x, y]:
                alpha_pixels[x, y] = 0
                continue
            if not ring_pixels[x, y]:
                continue
            red, green, blue = pixels[x, y]
            matte = 247
            distance = sqrt((matte - red) ** 2 + (matte - green) ** 2 + (matte - blue) ** 2)
            opacity = min(1.0, distance / 108)
            if opacity >= .995:
                continue
            alpha_pixels[x, y] = round(opacity * 255)
            if opacity > .03:
                corrected = tuple(
                    max(0, min(255, round((channel - matte * (1 - opacity)) / opacity)))
                    for channel in (red, green, blue)
                )
                pixels[x, y] = corrected

    rgba = rgb.convert("RGBA")
    rgba.putalpha(alpha)
    return rgba


def process_enemy(name: str, *, extract_checker: bool) -> None:
    with Image.open(SOURCE / f"{name}-atlas-source.png") as source:
        atlas = remove_checker_background(source) if extract_checker else source.convert("RGBA")
        width = atlas.width - atlas.width % 4
        height = atlas.height - atlas.height % 4
        atlas = atlas.crop((0, 0, width, height))
        save_runtime_sizes(atlas, f"{name}-atlas.webp", quality=88, runtime_size=ACTOR_RUNTIME_SIZE, hd_size=ACTOR_HD_SIZE)


def process_crossbow() -> None:
    with Image.open(SOURCE / "crossbow-atlas-source.png") as source:
        # 4x2 atlas: 256x341 legacy cells plus a denser 384x512 game atlas.
        atlas = source.convert("RGBA")
        save_runtime_sizes(atlas, "crossbow-atlas.webp", quality=88, runtime_size=TOWER_RUNTIME_SIZE, hd_size=TOWER_HD_SIZE)


def process_tower(name: str, *, extract_checker: bool) -> None:
    with Image.open(SOURCE / f"{name}-atlas-source.png") as source:
        atlas = remove_checker_background(source) if extract_checker else source.convert("RGBA")
        width = atlas.width - atlas.width % 4
        height = atlas.height - atlas.height % 2
        atlas = atlas.crop((0, 0, width, height))
        save_runtime_sizes(atlas, f"{name}-atlas.webp", quality=88, runtime_size=TOWER_RUNTIME_SIZE, hd_size=TOWER_HD_SIZE)


def process_unit(name: str, *, extract_checker: bool) -> None:
    with Image.open(SOURCE / f"{name}-atlas-source.png") as source:
        atlas = remove_checker_background(source) if extract_checker else source.convert("RGBA")
        width = atlas.width - atlas.width % 4
        height = atlas.height - atlas.height % 4
        atlas = atlas.crop((0, 0, width, height))
        save_runtime_sizes(atlas, f"{name}-atlas.webp", quality=88, runtime_size=ACTOR_RUNTIME_SIZE, hd_size=ACTOR_HD_SIZE)


if __name__ == "__main__":
    process_terrain()
    process_raider()
    process_enemy("runner", extract_checker=True)
    process_enemy("shield", extract_checker=False)
    process_enemy("shaman", extract_checker=True)
    process_enemy("wing", extract_checker=True)
    process_enemy("brute", extract_checker=True)
    process_crossbow()
    process_tower("rune", extract_checker=True)
    process_tower("bombard", extract_checker=False)
    process_tower("barracks", extract_checker=True)
    process_unit("hero", extract_checker=False)
    process_unit("soldier", extract_checker=True)
    for output in sorted(OUTPUT.glob("*.webp")):
        with Image.open(output) as image:
            print(f"{output.name}: {image.size[0]}x{image.size[1]} · {output.stat().st_size / 1024:.0f} KiB")
