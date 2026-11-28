"""Export the repository's PNG art for browsing. Requires Python and Pillow."""

import argparse
from collections import defaultdict
from html import escape
import json
from pathlib import Path
import re
from shutil import copyfile
from textwrap import wrap

from PIL import Image, ImageDraw, ImageFont


ROOT = Path(__file__).resolve().parents[2]
SPRITES = ROOT / "src/assets/sprites"
OFFICE = ROOT / "src/assets/office"
DIRECTIONS = dict(zip(
    ("n", "ne", "e", "se", "s", "sw", "w", "nw", "front", "back"),
    ("north", "north-east", "east", "south-east", "south", "south-west",
     "west", "north-west", "front", "back"),
))
OFFICE_GROUPS = {
    "floors": ("floor_", "mat"),
    "walls": ("wall_", "half_wall_", "front_wall_", "glass"),
    "doors": ("door_", "room_door_", "entrance_door"),
    "seating": ("chair", "task_chair", "armchair", "sofa", "waiting_bench", "bean_bag"),
    "decor": ("sign_", "plant", "globe", "lava_lamp", "standing_lamp", "bug_board"),
    "equipment": ("test_bench", "rack", "device_rack", "tv", "game_console",
                  "arcade", "coffee_machine", "water_cooler", "vending_machine", "printer"),
}


def slug(name):
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")


def read_json(path):
    return json.loads(path.read_text(encoding="utf-8"))


def crop(image, x, y, width, height):
    assert 0 <= x < x + width <= image.width and 0 <= y < y + height <= image.height
    return image.crop((x, y, x + width, y + height))


def page(path, title, body):
    path.write_text(f"""<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)}</title>
<style>
  body {{ background: #171b22; color: #edf0f5; font: 1rem/1.5 system-ui, sans-serif;
          max-width: 80rem; margin: auto; padding: 1rem; }}
  a {{ color: #a6d6ff; }}
  nav, .grid {{ display: flex; flex-wrap: wrap; gap: .75rem; }}
  .card {{ display: grid; align-content: start; justify-items: center; text-align: center;
           gap: .35rem; width: 9rem; padding: .5rem; background: #222833; border-radius: .4rem;
           overflow-wrap: anywhere; }}
  .card img {{ width: 100%; height: 5rem; object-fit: contain; image-rendering: pixelated; }}
  details {{ margin: .5rem 0; }}
  summary {{ cursor: pointer; }}
</style>
<h1>{escape(title)}</h1>
{body}
</html>
""", encoding="utf-8")


def card(label, image, href):
    return (f'<a class="card" href="{escape(href)}">'
            f'<img src="{escape(image)}" alt="" loading="lazy"><span>{escape(label)}</span></a>')


def sprite_sheets(output, sections):
    for metadata in sorted(SPRITES.rglob("*.json")):
        sheet = read_json(metadata)
        source = metadata.with_name(sheet["meta"]["image"])
        name = {"mascot": "claude", "robot": "custom-agent"}.get(metadata.stem, metadata.stem)
        if metadata.parent.name == "reference-robots":
            category, folder = "Reference robots", Path("characters/reference-robots") / name
        elif name in ("effects", "indicators", "screens"):
            category, folder = name.title(), Path("effects") / name
        else:
            category, folder = "Characters", Path("characters") / name
        destination = output / folder
        destination.mkdir(parents=True)
        copyfile(source, destination / source.name)
        copyfile(metadata, destination / metadata.name)

        frames = []
        with Image.open(source) as image:
            for key, entry in sheet["frames"].items():
                box = entry["frame"]
                frames.append((key, crop(image, box["x"], box["y"], box["w"], box["h"])))
        groups = defaultdict(list)
        seen = set()
        preview_tag = {"Reference robots": "idle_s", "Characters": "idle_sw"}.get(category)
        if name == "claude":
            preview_tag = "idle_front"
        for tag in sheet["meta"]["frameTags"]:
            tag_name = tag["name"]
            animation, _, direction = tag_name.rpartition("_")
            if category in {"Characters", "Reference robots"} and direction in DIRECTIONS:
                animation = slug(animation)
                direction = DIRECTIONS[direction]
                path = Path("frames") / animation / direction
                label = f"{animation} · {direction}"
            else:
                path = Path("frames") / slug(tag_name)
                label = slug(tag_name)
            files = frames[tag["from"]:tag["to"] + 1]
            assert len(files) == tag["to"] - tag["from"] + 1 and files
            (destination / path).mkdir(parents=True)
            for index, (key, frame) in enumerate(files):
                frame_path = path / f"{slug(label)}-{index:02d}.png"
                frame.save(destination / frame_path)
                groups[label].append(card(f"Frame {index:02d}", frame_path.as_posix(), frame_path.as_posix()))
                seen.add(key)
                if index == 0 and (preview_tag is None or tag_name == preview_tag):
                    title = name if preview_tag else label
                    sections[category].append((title, folder / frame_path, folder / "index.html"))
        assert len(seen) == len(frames), f"Missing frames in {metadata}"
        links = ('<p><a href="' + '../' * len(folder.parts) + 'index.html">All assets</a> · '
                 f'<a href="{source.name}">Full sprite sheet</a> · '
                 f'<a href="{metadata.name}">Animation metadata</a></p>')
        details = "".join(f'<details><summary>{escape(label)}</summary><div class="grid">'
                          + "".join(cards) + "</div></details>" for label, cards in groups.items())
        page(destination / "index.html", name.replace("-", " ").title(), links + details)


def office_tiles(output, sections):
    tiles = read_json(OFFICE / "tiles.tsj")["tiles"]
    properties = [{prop["name"]: prop["value"] for prop in tile["properties"]} for tile in tiles]
    fronts = {props["front"]: props for props in properties if "front" in props}
    atlas = output / "office/atlas"
    atlas.mkdir(parents=True)
    for name in ("tiles.png", "tiles.tsj"):
        copyfile(OFFICE / name, atlas / name)
    with Image.open(OFFICE / "tiles.png") as image:
        for tile, props in zip(tiles, properties):
            name = props["name"]
            base = fronts.get(name, props)
            asset = base.get("asset", re.sub(r"_(?:sw|se|ne|nw|l|r|lr)$", "", base["name"]))
            category = base.get("category")
            if not category:
                category = next((group for group, prefixes in OFFICE_GROUPS.items()
                                 if asset.startswith(prefixes)), "furniture")
            path = Path("office") / category / slug(asset) / f"{slug(name)}.png"
            (output / path).parent.mkdir(parents=True, exist_ok=True)
            assert not (output / path).exists(), f"Duplicate office tile path {path}"
            crop(image, tile["x"], tile["y"], tile["width"], tile["height"]).save(output / path)
            sections[f"Office · {category.title()}"].append((slug(name), path, path))


def overview(output, sections):
    cols, cell_w, cell_h = 10, 168, 100
    height = sum(34 + cell_h * ((len(items) + cols - 1) // cols) for items in sections.values())
    sheet = Image.new("RGB", (cols * cell_w, height), "#171b22")
    draw = ImageDraw.Draw(sheet)
    heading = ImageFont.load_default(size=18)
    caption = ImageFont.load_default(size=11)
    y = 0
    for category, items in sections.items():
        draw.text((8, y + 7), category, font=heading, fill="#edf0f5")
        y += 34
        for index, (label, path, _) in enumerate(items):
            x = (index % cols) * cell_w
            top = y + (index // cols) * cell_h
            with Image.open(output / path) as source:
                image = source.convert("RGBA")
            scale = min(3, (cell_w - 12) / image.width, 60 / image.height)
            image = image.resize((max(1, int(image.width * scale)), max(1, int(image.height * scale))),
                                 Image.Resampling.NEAREST)
            sheet.paste(image, (x + (cell_w - image.width) // 2, top + 62 - image.height), image)
            for line, text in enumerate(wrap(label, width=25)):
                draw.text((x + cell_w // 2, top + 67 + line * 11), text,
                          font=caption, anchor="mt", fill="#edf0f5")
        y += cell_h * ((len(items) + cols - 1) // cols)
    sheet.save(output / "all-assets.png")


def export(output):
    sections = defaultdict(list)
    sprite_sheets(output, sections)
    office_tiles(output, sections)
    icons = output / "icons"
    icons.mkdir()
    for source in sorted((ROOT / "src-tauri/icons").glob("*.png")):
        path = Path("icons") / source.name
        copyfile(source, output / path)
        sections["App icons"].append((source.stem, path, path))
    ordered = sorted(sections, key=lambda category: (category != "Characters",
                     category != "Reference robots", category))
    sections = {category: sorted(sections[category]) for category in ordered}
    nav = "".join(f'<a href="#{slug(category)}">{escape(category)}</a>' for category in sections)
    content = "".join(f'<h2 id="{slug(category)}">{escape(category)}</h2><div class="grid">'
                      + "".join(card(label, image.as_posix(), href.as_posix()) for label, image, href in items)
                      + "</div>" for category, items in sections.items())
    overview(output, sections)
    page(output / "index.html", "Agentopia art library",
         '<p><a href="all-assets.png">Complete overview PNG</a> · '
         '<a href="office/atlas/tiles.png">Office tile atlas</a></p>'
         f"<nav>{nav}</nav>{content}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("output", nargs="?", type=Path, default=ROOT / "art-library",
                        help="new destination folder (default: art-library in the repository)")
    args = parser.parse_args()
    output = args.output.absolute()
    try:
        output.mkdir(parents=True)
    except FileExistsError:
        parser.error(f"{output} already exists. Choose a new destination.")
    export(output)
    print(f"Open {output / 'index.html'}")


if __name__ == "__main__":
    main()
