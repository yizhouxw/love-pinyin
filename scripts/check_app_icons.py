"""Compare the two built apps for one platform, in learning/game order."""

import argparse
import plistlib
from pathlib import Path
from zipfile import ZipFile


def apple_icons(app: Path, game: bool, mac: bool) -> dict[str, bytes]:
    root = app / "Contents" if mac else app
    info = plistlib.loads((root / "Info.plist").read_bytes())
    assert info["CFBundleDisplayName"] == ("拼音游戏" if game else "爱拼音"), app
    if mac:
        icon = root / "Resources" / (info["CFBundleIconFile"] + ".icns")
        return {"macOS": icon.read_bytes()}

    name = "PlayAppIcon" if game else "AppIcon"
    icons = {}
    for key, size, suffix in (("CFBundleIcons", 60, ""), ("CFBundleIcons~ipad", 76, "~ipad")):
        primary = info[key]["CFBundlePrimaryIcon"]
        assert primary["CFBundleIconName"] == name, (app, key)
        stem = f"{name}{size}x{size}"
        assert stem in primary["CFBundleIconFiles"], (app, key)
        icons[key] = (app / f"{stem}@2x{suffix}.png").read_bytes()
    return icons


def android_icons(apk: Path) -> dict[str, bytes]:
    with ZipFile(apk) as archive:
        for api in (26, 33):
            archive.getinfo(f"res/mipmap-anydpi-v{api}/ic_launcher.xml")
        return {
            layer: archive.read(f"res/drawable/ic_launcher_{layer}.xml")
            for layer in ("foreground", "monochrome")
        }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("platform", choices=["macos", "ios", "android"])
    parser.add_argument("learn", type=Path)
    parser.add_argument("play", type=Path)
    args = parser.parse_args()
    if args.platform == "android":
        learn, play = android_icons(args.learn), android_icons(args.play)
    else:
        learn = apple_icons(args.learn, False, args.platform == "macos")
        play = apple_icons(args.play, True, args.platform == "macos")
    for key, image in learn.items():
        assert image and play[key] and image != play[key], f"Missing or duplicate icon: {key}"
        print(f"{key}: distinct packaged icons")
