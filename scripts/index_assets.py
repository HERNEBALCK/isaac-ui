from pathlib import Path, PurePosixPath
from collections import Counter
from functools import lru_cache
from xml.etree import ElementTree as XML
import argparse
import json
import os
import re
import struct
import sys

from PIL import Image


ROOTS = ("resources-dlc3.zh", "resources-dlc3", "resources")
UI = "gfx/ui/"
MENU = UI + "main menu/"
PORTRAIT_IDS = (
    (0, 21), (1, 22), (2, 23), (3, 24), (5, 26), (4, 25),
    (6, 27), (7, 28), (8, 29), (9, 30), (10, 31), (13, 32),
    (14, 33), (15, 34), (16, 35), (18, 36), (19, 37),
)


class Source:
    def __init__(self, game):
        self.game = game.resolve(strict=True)
        self.files = {}
        self.missing = {}
        self.clipped = {}

    @lru_cache(maxsize=None)
    def entries(self, parent):
        if not parent.is_dir():
            return {}
        return {p.name.casefold(): p for p in parent.iterdir()}

    def find(self, relative, roots=ROOTS):
        relative = PurePosixPath(relative.replace(chr(92), "/"))
        if relative.is_absolute() or ".." in relative.parts:
            raise ValueError(f"Invalid game-relative path: {relative}")
        for resource_root in roots:
            current = self.game / resource_root
            for name in relative.parts:
                current = self.entries(current).get(name.casefold())
                if current is None:
                    break
            if current and current.is_file() and current.resolve().is_relative_to(self.game):
                return current
        raise FileNotFoundError(" / ".join(f"{folder}/{relative}" for folder in roots))

    @lru_cache(maxsize=None)
    def xml(self, relative, roots=ROOTS):
        return XML.parse(self.find(relative, roots)).getroot()

    @lru_cache(maxsize=None)
    def atlas(self, relative, roots=ROOTS):
        file = self.find(relative, roots)
        path = file.relative_to(self.game).as_posix()
        if path not in self.files:
            with Image.open(file) as image:
                if image.format != "PNG":
                    raise ValueError(f"Expected PNG: {path}")
                self.files[path] = {"id": len(self.files), "size": list(image.size)}
        return path, self.files[path]

    @lru_cache(maxsize=16)
    def alpha(self, path):
        with Image.open(self.game / path) as image:
            return image.convert("RGBA").getchannel("A")

    def crop(self, relative, rect=None, roots=ROOTS, *, offset=(0, 0), trim=False, source=None):
        path, file = self.atlas(relative, roots)
        sw, sh = file["size"]
        x, y, w, h = rect or (0, 0, sw, sh)
        if x < 0 or y < 0 or w <= 0 or h <= 0 or x >= sw or y >= sh:
            raise ValueError(f"Invalid crop {x,y,w,h} in {path} ({sw}x{sh}) from {source}")
        if x + w > sw or y + h > sh:
            self.clipped[f"{path}:{x},{y},{w},{h}"] = source
            w, h = min(w, sw - x), min(h, sh - y)
        dx, dy = offset
        if trim:
            bounds = self.alpha(path).crop((x, y, x + w, y + h)).getbbox()
            if bounds is None:
                return None
            l, t, r, b = bounds
            x, y, w, h = x + l, y + t, r - l, b - t
            dx, dy = dx + l, dy + t
        return dict(file=file["id"], rect=[x, y, w, h], offset=[dx, dy], source=source or path)

    def attempt(self, key, read):
        try:
            return read()
        except (FileNotFoundError, ValueError, KeyError, IndexError, XML.ParseError) as error:
            self.missing[key] = str(error)
            return None

    @lru_cache(maxsize=None)
    def anm(self, relative, roots=ROOTS):
        return Animation(self, relative, roots)


class Animation:
    def __init__(self, game, relative, roots):
        self.game, self.relative, self.roots = game, relative, roots
        file = game.find(relative, roots)
        self.path = file.relative_to(game.game).as_posix()
        self.root = game.xml(relative, roots)
        self.animations = {a.get("Name"): a for a in self.root.findall("Animations/Animation")}
        self.layers = {l.get("Id"): l for l in self.root.findall("Content/Layers/Layer")}
        self.sheets = {s.get("Id"): s.get("Path") for s in self.root.findall("Content/Spritesheets/Spritesheet")}

    def layer(self, name, layer):
        return self.animations[name].find(f"LayerAnimations/LayerAnimation[@LayerId='{layer}']")

    def frame(self, name, layer, index=0, *, trim=False, hidden=False):
        frame = self.layer(name, layer)[index]
        label = f"{self.path} / {name}:{layer}:{index}"
        if frame.get("Visible", "true").lower() == "false" and not hidden:
            return None
        x, y, w, h, px, py, ox, oy = [
            int(frame.get(attr, "0")) for attr in
            ("XCrop", "YCrop", "Width", "Height", "XPivot", "YPivot", "XPosition", "YPosition")
        ]
        if not w or not h:
            return None
        sheet = self.sheets[self.layers[str(layer)].get("SpritesheetId")].replace(chr(92), "/")
        relative = os.path.normpath(str(PurePosixPath(self.relative).parent / sheet)).replace(chr(92), "/")
        part = self.game.crop(relative, (x, y, w, h), self.roots, offset=(ox - px, oy - py), trim=trim, source=label)
        if part is not None:
            part["pivot"] = [ox - part["offset"][0], oy - part["offset"][1]]
            part["transform"] = [
                float(frame.get("XScale", 100)), float(frame.get("YScale", 100)),
                float(frame.get("Rotation", 0)), int(frame.get("AlphaTint", 255)),
            ]
        return part

    def still(self):
        def drawable(frame):
            return (frame.get("Visible", "true").lower() != "false"
                    and int(frame.get("Width", 0)) > 0 and int(frame.get("Height", 0)) > 0
                    and int(frame.get("AlphaTint", 255)) > 0)

        default = self.root.find("Animations").get("DefaultAnimation")
        names = dict.fromkeys(("Idle", "IdleClosed", "Closed", default, *self.animations))
        for name in names:
            if name not in self.animations:
                continue
            parts = []
            for layer in self.animations[name].findall("LayerAnimations/LayerAnimation"):
                if layer.get("Visible", "true").lower() == "false":
                    continue
                index = next((i for i, frame in enumerate(layer) if drawable(frame)), None)
                if index is not None:
                    part = self.frame(name, layer.get("LayerId"), index, trim=True)
                    if part:
                        parts.append(part)
            if parts:
                return parts
        raise ValueError(f"No visible pickup frame in {self.path}")


def localized_names(game):
    table = game.xml("stringtable.sta")
    languages = {e.get("name"): int(e.get("index")) - 1 for e in table.find("languages")}
    return {
        cat.get("name"): {
            key.get("name"): [key[i].text or "" for i in (languages["Chinese (Simple)"], languages["English"])]
            for key in cat.findall("key") if len(key) > languages["Chinese (Simple)"]
        }
        for cat in table.findall("category")
    }


def item_name(table, value):
    zh, en = table.get(value.lstrip("#"), ["", value])
    return {"name": zh or en, "english": en}


def index_items(game, names):
    groups = {"collectibles": [], "trinkets": []}
    for item in game.xml("items.xml", ("resources-dlc3",)):
        if item.tag not in ("active", "passive", "familiar", "trinket"):
            continue
        category = "trinkets" if item.tag == "trinket" else "collectibles"
        id = int(item.get("id"))
        relative = f"gfx/items/{category}/{item.get('gfx')}"
        # The native Monkey Paw texture contains three charge states on a 32 px grid.
        rect = (0, 0, 32, 32) if category == "trinkets" and id == 20 else None
        groups[category].append({
            "id": id, **item_name(names, item.get("name")), "type": item.tag,
            "frame": game.attempt(f"{category}:{id}", lambda: game.crop(relative, rect))
        })
    return {key: sorted(items, key=lambda item: item["id"]) for key, items in groups.items()}


def index_portraits(game, names):
    players = {int(p.get("id")): p.get("name") for p in game.xml("players.xml", ("resources-dlc3",)).findall("player")}
    groups = {}
    for alt, category in enumerate(("normal", "tainted")):
        anm = game.anm(MENU + ("characterportraitsalt.anm2" if alt else "characterportraits.anm2"))
        portraits = [name for name in anm.animations if name != "00_Random"]
        groups[category] = []
        for name, ids in zip(portraits, PORTRAIT_IDS, strict=True):
            id = ids[alt]
            groups[category].append({
                "id": id, **item_name(names, players[id]),
                "frame": game.attempt(f"portraits:{id}", lambda: anm.frame(name, 0))
            })
    return groups


def index_pockets(game, names, entities):
    anm = game.anm(UI + "ui_cardspills.anm2")
    pockets = []
    drops_by_type = {row["subtype"]: row for row in entities if row["variant"] == 300}
    for row in game.xml("pocketitems.xml", ("resources-dlc3",)):
        if row.tag not in ("card", "rune") or row.get("id") == "0":
            continue
        id = int(row.get("id"))
        subtype = int(row.get("pickup"))
        frame = game.attempt(f"pockets:{id}", lambda: anm.frame("CardFronts", 0, id, trim=True))
        pocket = {
            "id": id, **item_name(names, row.get("name")), "type": row.tag,
            "pickup": subtype, "frame": frame,
        }
        if frame is None:
            ground = drops_by_type[subtype]
            pocket.update(parts=ground["parts"], shared=True)
            if ground["parts"] is None:
                game.missing[f"pockets:{id}"] = game.missing[f'pickups:{ground["id"]}']
        pockets.append(pocket)
    # Pills use colour IDs on the ground and in the pocket. Effect IDs are a separate table.
    for row in entities:
        if row["variant"] == 70:
            pockets.append({**row, "id": f'pill:{row["subtype"]}', "type": "pill", "shared": True})
    return pockets


def index_drops(game, names):
    entities = []
    for row in game.xml("entities2.xml", ("resources-dlc3",)):
        if row.get("id") != "5":
            continue
        variant, subtype = int(row.get("variant", 0)), int(row.get("subtype", 0))
        id = f"5.{variant}.{subtype}"
        filename = "gfx/" + row.get("anm2path", "")
        entities.append({
            "id": id, "variant": variant, "subtype": subtype, "name": row.get("name"),
            "parts": game.attempt(f"pickups:{id}", lambda: game.anm(filename).still()),
        })
    entities.sort(key=lambda row: (row["variant"], row["subtype"]))
    return {"entities": entities, "pockets": index_pockets(game, names, entities)}


def bitmap_font(game, relative, characters):
    file = game.find(relative)
    data = file.read_bytes()
    if not data.startswith(b"BMF\x03"):
        raise ValueError(f"Expected BMFont v3: {file.relative_to(game.game)}")
    blocks, i = {}, 4
    while i < len(data):
        kind, size = struct.unpack_from("<BI", data, i)
        i += 5
        blocks[kind] = data[i:i + size]
        i += size
    height = struct.unpack_from("<H", blocks[2])[0]
    pages = blocks[3].rstrip(b"\0").decode("ascii").split("\0")
    chars = {}
    for code, x, y, w, h, dx, dy, advance, page, _ in struct.iter_unpack("<IHHHHhhhBB", blocks[4]):
        char = chr(code)
        if char in characters:
            chars[char] = {
                "frame": game.crop("font/" + pages[page], (x, y, w, h), source=relative) if w and h else None,
                "advance": advance, "offset": [dx, dy],
            }
    return {"height": height, "chars": chars}


def index_options(game):
    anm = game.anm(MENU + "optionsmenu.anm2", ("resources-dlc3.zh", "resources-dlc3", "resources"))
    labels = {
        "Controls": "控制", "SFX": "音效", "Music": "音乐", "MapOpacity": "地图透明度",
        "PenOpacity": "触控笔可见度", "Fullscreen": "全屏", "Filter": "滤镜",
        "Gamma": "亮度", "Popups": "弹窗", "Language": "语言",
        "ActiveCam": "主动镜头", "ExtraHUD": "额外 HUD", "HUDOffset": "HUD 偏移",
        "ChangeController": "更换控制器", "FoundHUD": "属性列表", "Rumble": "震动",
        "ChargeBars": "充能条", "BulletVisibility": "子弹可见度",
    }
    result = []
    for name, label in labels.items():
        frames = [anm.frame(name, k, trim=True) for k in (14, 16) if len(anm.layer(name, k))]
        track = next((k for k in (3, 4) if len(anm.layer(name, k))), 4)
        result.append({
            "id": name, "name": label, "frame": frames[0] if frames else None,
            "cursor": anm.frame(name, 5, trim=True),
            "states": [anm.frame(name, track, i, trim=True, hidden=True) for i in range(len(anm.layer(name, track)))],
        })
    return result


def sample_palette(game, catalog):
    files = {data["id"]: path for path, data in game.files.items()}
    samples = (
        ("ink", "菜单墨色", catalog["difficulty"][0]["cursor"]),
        ("paper-pink", "弹窗纸粉", catalog["popup"]),
        ("paper-tan", "种子纸棕", catalog["paper"]["seed"]),
        ("heart-red", "红心红", catalog["hearts"]["RedHeartFull"]),
        ("soul-blue", "魂心蓝", catalog["hearts"]["BlueHeartFull"]),
        ("coin-gold", "金币金", next(entry["frame"] for entry in catalog["buttons"] if entry["id"] == "coin")),
    )
    palette = []
    for id, name, frame in samples:
        path = files[frame["file"]]
        x, y, width, height = frame["rect"]
        with Image.open(game.game / path) as image:
            pixels = image.convert("RGBA").crop((x, y, x + width, y + height))
            colors = Counter((r, g, b) for r, g, b, a in pixels.getdata()
                             if a == 255 and (r, g, b) != (0, 0, 0))
        rgb = colors.most_common(1)[0][0]
        palette.append({"id": id, "name": name, "hex": "#{:02X}{:02X}{:02X}".format(*rgb), "source": path})
    return palette


def index_core(game):
    hud = game.anm(UI + "hudpickups.anm2")
    buttons = [
        {"id": id, "name": name, "frame": hud.frame("Idle", 0, i, trim=True)}
        for id, name, i in (("key", "钥匙", 1), ("gold-key", "金钥匙", 3), ("coin", "金币", 0),
                            ("bomb", "炸弹", 2), ("gold-bomb", "金炸弹", 6))
    ]
    diff = game.anm(MENU + "difficultywidget.anm2", ("resources-dlc3.zh",))
    difficulty = [
        {"id": id, "name": name, "frame": diff.frame("AB+", layer, i, trim=True),
         "cursor": diff.frame("AB+", 1, i, trim=True)}
        for i, (id, name, layer) in enumerate((("normal", "普通", 2), ("hard", "困难", 3),
                                                ("greed", "贪婪", 5), ("greedier", "困难贪婪", 7)))
    ]
    heart = game.anm(UI + "ui_hearts.anm2")
    stats = game.anm(UI + "hudstats.anm2")
    boss = UI + "ui_bosshealthbar.png"
    minimap = game.anm(UI + "minimap2.anm2")
    icons = game.anm(UI + "minimap_icons.anm2")
    streak = game.anm(UI + "ui_streak.anm2")
    completion = game.anm(UI + "completion_widget.anm2")
    fortune = game.anm(UI + "ui_fortunepaper.anm2")
    pause = game.anm(UI + "pausescreen.anm2")
    popup = game.anm(UI + "genericpopup.anm2")
    inventory = game.anm(UI + "ui_inventory.anm2")
    catalog = {
        "buttons": buttons,
        "difficulty": difficulty,
        "hearts": {name: heart.frame(name, 0) for name in heart.animations},
        "stats": [
            {"id": id, "name": name, "frame": stats.frame("Icons", 0, i)}
            for id, name, i in (("speed", "移速", 0), ("tears", "射速", 2), ("damage", "伤害", 4),
                                ("range", "射程", 1), ("shotSpeed", "弹速", 3), ("luck", "幸运", 5),
                                ("devil", "恶魔房概率", 6), ("angel", "天使房概率", 7))
        ] + [{"id": "planetarium", "name": "星象房概率", "frame": icons.frame("IconPlanetarium", 0)}],
        "numbers": bitmap_font(game, "font/luaminioutlined.fnt", "0123456789.+%-xX×:/ "),
        "boss": {
            "track": game.crop(boss, (0, 32, 150, 32)), "fill": game.crop(boss, (20, 11, 110, 8)),
            "skull": game.crop(boss, (0, 32, 21, 32)),
        },
        "map": {
            "outline": minimap.frame("RoomOutline", 0),
            **{state: [minimap.frame(anim, 0, i) for i in range(len(minimap.layer(anim, 0)))]
               for state, anim in (("visited", "RoomVisited"), ("unvisited", "RoomUnvisited"), ("current", "RoomCurrent"))},
        },
        "mapIcons": [
            {"id": name, "name": re.sub(r"(?<=[a-z])(?=[A-Z])", " ", name.removeprefix("Icon")),
             "frames": [f for i in range(len(icons.layer(name, 0))) if (f := icons.frame(name, 0, i, trim=True))]}
            for name in icons.animations if icons.layer(name, 0) is not None and len(icons.layer(name, 0))
        ],
        "banners": {
            "streak": streak.frame("TextStay", 0), "subtitle": streak.frame("TextStay", 1),
            "button": streak.frame("TextStay", 1, trim=True),
        },
        "options": index_options(game),
        "completion": {
            "papers": [completion.frame("Idle", 0, i) for i in range(len(completion.layer("Idle", 0)))],
            "marks": [
                {"id": completion.layers[str(i)].get("Name"),
                 "normal": completion.frame("Idle", i, 1), "hard": completion.frame("Idle", i, 2)}
                for i in range(1, 12)
            ],
        },
        "paper": {"paper": fortune.frame("Text3", 0, trim=True),
                  "note": completion.frame("Idle", 0, trim=True),
                  "seed": pause.frame("Idle", 5, trim=True)},
        "popup": popup.frame("Idle", 1, trim=True),
        "border": inventory.frame("Idle", 1),
    }
    catalog["palette"] = sample_palette(game, catalog)
    return catalog


def build(game):
    names = localized_names(game)
    result = {
        **index_items(game, names["Items"]),
        "portraits": index_portraits(game, names["Players"]),
        "pickups": index_drops(game, names["PocketItems"]),
        **index_core(game),
    }
    result["challengeFont"] = game.attempt("font:Team Meat Font 12", lambda: bitmap_font(
        game, "font/teammeatfont12.fnt", {chr(code) for code in range(32, 127)},
    ))
    return {"version": 1, **result, "files": game.files, "missing": game.missing, "clipped": game.clipped}


def main():
    parser = argparse.ArgumentParser(description="Index local Repentance PNG and ANM2 metadata without writing game files.")
    parser.add_argument("game", nargs="?", default=os.environ.get("ISAAC_GAME_DIR"))
    args = parser.parse_args()
    if not args.game:
        parser.error("Set ISAAC_GAME_DIR or pass the game directory.")
    try:
        catalog = build(Source(Path(args.game)))
    except (OSError, ValueError, KeyError, AttributeError, XML.ParseError) as error:
        sys.exit(str(error))
    print(json.dumps(catalog, ensure_ascii=True, separators=(",", ":")))


if __name__ == "__main__":
    main()
