#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/../.."
[[ $(uname -s) == Darwin ]] || { echo 'macOS required' >&2; exit 1; }
arch=$(uname -m)
output="$PWD/build/macos"
rm -rf "$output"
app="$output/爱拼音.app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources/app"
cp deploy/macos/Info.plist "$app/Contents/Info.plist"
cp deploy/macos/AppIcon.icns "$app/Contents/Resources/AppIcon.icns"
swiftc -O deploy/macos/main.swift -framework AppKit -framework WebKit -o "$app/Contents/MacOS/LovePinyin"
npm ci --no-audit --no-fund
uv sync --locked
uv run --locked python -m scripts.sync_standard_audio
uv run --locked python -m scripts.check_bundled_resources
npm run build
uv python install 3.12.12
python_path=$(cd / && uv python find --no-project --managed-python 3.12.12)
python_root=$(dirname "$(dirname "$python_path")")
cp -R "$python_root" "$app/Contents/Resources/python"
uv export --locked --no-default-groups --group voice-build --no-emit-project --quiet -o "$output/requirements.txt"
uv pip install --break-system-packages --python "$app/Contents/Resources/python/bin/python3" --requirements "$output/requirements.txt"
root="$app/Contents/Resources/app"
cp -R server scripts content resources dist "$root/"
mkdir -p "$root/private"
cp -R private/pinyinsound "$root/private/"
cp LICENSE THIRD_PARTY_NOTICES.md "$root/"
find "$root" -name __pycache__ -type d -prune -exec rm -rf {} +
# Both products use the same immutable Python runtime and validated course bank.
play="$output/拼音游戏.app"
cp -cR "$app" "$play"
plist="$play/Contents/Info.plist"
plutil -replace CFBundleIdentifier -string app.lovepinyin.play "$plist"
plutil -replace CFBundleName -string '拼音游戏' "$plist"
plutil -replace CFBundleDisplayName -string '拼音游戏' "$plist"
plutil -replace CFBundleExecutable -string PlayPinyin "$plist"
plutil -replace NSMicrophoneUsageDescription -string '用于小卖部的可选拼读识别，录音仅在本机内存中处理。' "$plist"
mv "$play/Contents/MacOS/LovePinyin" "$play/Contents/MacOS/PlayPinyin"
play_web="$play/Contents/Resources/app/dist"
cp "$play_web/play.html" "$play_web/index.html"
rm "$root/dist/play.html"
icons="$output/Play.iconset"
mkdir -p "$icons"
for size in 16 32 128 256 512; do
  sips -s format png public/play.svg -z "$size" "$size" --out "$icons/icon_${size}x${size}.png" >/dev/null
  sips -s format png public/play.svg -z "$((2*size))" "$((2*size))" --out "$icons/icon_${size}x${size}@2x.png" >/dev/null
done
iconutil -c icns "$icons" -o "$play/Contents/Resources/AppIcon.icns"
/usr/bin/python3 deploy/macos/smoke.py
/usr/bin/python3 deploy/macos/smoke.py play
if [[ "${LP_MAC_APP_ONLY:-0}" == 1 ]]; then exit 0; fi
for product in LovePinyin PlayPinyin; do
  if [[ "$product" == PlayPinyin ]]; then name=拼音游戏; else name=爱拼音; fi
  image="$output/image-$product"
  mkdir -p "$image"
  cp -cR "$output/$name.app" "$image/"
  ln -s /Applications "$image/Applications"
  hdiutil create -quiet -volname "$name" -srcfolder "$image" -ov -format UDZO "$output/$product-$arch.dmg"
  (cd "$output" && shasum -a 256 "$product-$arch.dmg" > "$product-$arch.dmg.sha256")
  echo "Created $output/$product-$arch.dmg"
done
