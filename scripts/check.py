from pathlib import Path
from collections import Counter
from urllib.error import HTTPError
from urllib.request import urlopen
from xml.etree import ElementTree as XML
import os

from index_assets import Source, build


def ids(rows):
    values = [row["id"] for row in rows]
    assert len(set(values)) == len(values), "Duplicate ID"
    return set(values)


def frames(value):
    if isinstance(value, list):
        for part in value:
            yield from frames(part)
    if isinstance(value, dict):
        if "rect" in value:
            yield value
        else:
            for part in value.values():
                yield from frames(part)


game = Source(Path(os.environ["ISAAC_GAME_DIR"]))
catalog = build(game)
assert not catalog["missing"], catalog["missing"]
root = game.game / "resources-dlc3"
item_table = XML.parse(root / "items.xml").getroot()
for name, tags, expected in (
    ("collectibles", {"active", "passive", "familiar"}, 721),
    ("trinkets", {"trinket"}, 188),
):
    assert ids(catalog[name]) == {int(row.get("id")) for row in item_table if row.tag in tags}
    assert len(catalog[name]) == expected and all(row["frame"] for row in catalog[name])

assert next(row for row in catalog["trinkets"] if row["id"] == 20)["frame"]["rect"] == [0, 0, 32, 32]

for kind in ("normal", "tainted"):
    assert len(ids(catalog["portraits"][kind])) == 17
    assert all(row["frame"] for row in catalog["portraits"][kind])
players = {int(row.get("id")) for row in XML.parse(root / "players.xml").getroot()}
assert ids(catalog["portraits"]["normal"]) <= set(range(21)) & players
assert ids(catalog["portraits"]["tainted"]) == set(range(21, 38)) & players

entity_table = XML.parse(root / "entities2.xml").getroot()
entities = {f"5.{row.get('variant', 0)}.{row.get('subtype', 0)}"
            for row in entity_table if row.get("id") == "5"}
assert ids(catalog["pickups"]["entities"]) == entities
assert all(row["parts"] for row in catalog["pickups"]["entities"])
pocket_table = XML.parse(root / "pocketitems.xml").getroot()
pockets = {int(row.get("id")) for row in pocket_table if row.tag in ("card", "rune") and row.get("id") != "0"}
pills = {"pill:" + row.get("subtype") for row in entity_table if row.get("id") == "5" and row.get("variant") == "70"}
assert ids(catalog["pickups"]["pockets"]) == pockets | pills
assert all(row.get("frame") or row.get("parts") for row in catalog["pickups"]["pockets"])

files = {file["id"]: (path, file["size"]) for path, file in catalog["files"].items()}
assert len(files) == len(catalog["files"])
frame_count = 0
for frame in frames(catalog):
    _, (aw, ah) = files[frame["file"]]
    x, y, width, height = frame["rect"]
    assert width > 0 and height > 0 and 0 <= x <= aw - width and 0 <= y <= ah - height, frame
    frame_count += 1

button_index = {row["id"]: row["frame"] for row in catalog["buttons"]}
for key, point in {"coin": (0, 0), "key": (16, 0), "bomb": (0, 16),
                   "gold-key": (16, 16), "gold-bomb": (48, 16)}.items():
    frame = button_index[key]
    x, y, w, h = frame["rect"]
    assert x // 16 * 16 == point[0] and y // 16 * 16 == point[1]
    path, _ = files[frame["file"]]
    alpha = game.alpha(path).crop((x, y, x + w, y + h))
    assert alpha.getbbox() == (0, 0, w, h)
assert len(catalog["difficulty"]) == 4
assert {mark["id"] for mark in catalog["completion"]["marks"]} == {
    "Heart", "Cross", "UpsideDownCross", "Star", "Polaroid", "Negative",
    "MegaSatan", "Greed", "Hush", "Knife", "DadsNote",
}
assert all(len(catalog["map"][key]) == 12 for key in ("visited", "unvisited", "current"))
assert all(char in catalog["numbers"]["chars"] for char in "0123456789.%+-")
font = catalog["challengeFont"]
assert set(font["chars"]) == {chr(code) for code in range(32, 127)}
assert font["chars"][" "]["advance"] > 0
font_frame = font["chars"]["A"]["frame"]
assert {glyph["frame"]["file"] for glyph in font["chars"].values() if glyph["frame"]} == {font_frame["file"]}
assert files[font_frame["file"]][0].casefold() == "resources/font/teammeatfont12_0.png"
assert catalog["popup"]["file"] != catalog["paper"]["seed"]["file"]
assert catalog["border"]["rect"] == [0, 0, 16, 16]
assert ids(catalog["palette"]) == {"ink", "paper-pink", "paper-tan", "heart-red", "soul-blue", "coin-gold"}
assert len({row["hex"] for row in catalog["palette"]}) == 6

test_url = os.environ.get("ISAAC_TEST_URL")
if test_url:
    for frame in [catalog["collectibles"][0]["frame"], *button_index.values(),
                  catalog["portraits"]["tainted"][0]["frame"], catalog["difficulty"][0]["frame"],
                  catalog["popup"], catalog["border"], font_frame]:
        frame_id = frame["file"]
        original = (game.game / files[frame_id][0]).read_bytes()
        with urlopen(f"{test_url}/game/{frame_id}.png", timeout=10) as response:
            assert response.read() == original
    for blocked in ("/game/99999.png", "/game/../resources-dlc3/items.xml", "/assets/manifest.json"):
        try:
            urlopen(test_url + blocked, timeout=10)
        except HTTPError as error:
            assert error.code in (403, 404)
        else:
            raise AssertionError(f"Unindexed path exposed: {blocked}")

types = Counter(row["type"] for row in catalog["pickups"]["pockets"])
print(f"721 collectibles, 188 trinkets, 17 + 17 portraits, {len(entities)} entities, {dict(types)}, {frame_count} in-bounds frames")
print(f"{len(catalog['clipped'])} native rectangles cross sheet bounds; clipped coordinates audited in catalog.clipped")
