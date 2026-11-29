#!/bin/sh
set -eu

desktop_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
html_dir=$(CDPATH= cd -- "${1:-$desktop_dir/../country-atlas}" && pwd)
stage=$(mktemp -d "${TMPDIR:-/tmp}/country-atlas.XXXXXX")
trap 'rm -rf "$stage"' EXIT
cd "$stage"

# Use the browser example's UI and select the desktop sign-in adapter via its import map.
mkdir resources
cp "$desktop_dir/neutralino.config.json" .
cp "$desktop_dir/device-signin.js" "$desktop_dir/device-signin.css" resources/
for file in brand.css layout.js; do
  if [ -f "$html_dir/$file" ]; then cp "$html_dir/$file" resources/; fi
done
set -- index.html
if [ -f "$html_dir/capitals.html" ]; then set -- "$@" capitals.html; fi
for file do
  if ! grep -q '"@kivacore/signin/core"[[:blank:]]*:' "$html_dir/$file"; then
    printf 'Missing sign-in import map entry in %s\n' "$file" >&2
    exit 1
  fi
  sed -e 's|"@kivacore/signin/core"[[:blank:]]*:|"@kivacore/signin/core": "./device-signin.js", "@atlas/web-signin":|' \
      -e 's|</head>|<link rel="stylesheet" href="./device-signin.css"></head>|' \
    "$html_dir/$file" > "resources/$file"
done

npx --yes @neutralinojs/neu@11.8.0 update
npx --yes @neutralinojs/neu@11.8.0 build --embed-resources

bundle="$stage/Country Atlas.app"
mkdir -p "$bundle/Contents/MacOS" "$bundle/Contents/Resources"
install -m 755 dist/country-atlas/country-atlas-mac_universal "$bundle/Contents/MacOS/country-atlas"
cp "$desktop_dir/Info.plist" "$bundle/Contents/"
if [ -f "$desktop_dir/app-icon.png" ]; then
  cp "$desktop_dir/app-icon.png" atlas.png
else
  curl -fsSL https://brand-kits.kiva.app/kiva/03_Web/android-chrome-512x512.png -o atlas.png
fi
sips -s format icns atlas.png --out "$bundle/Contents/Resources/Atlas.icns" >/dev/null
runtime_version=$(plutil -extract cli.binaryVersion raw neutralino.config.json)
curl -fsSL "https://raw.githubusercontent.com/neutralinojs/neutralinojs/v$runtime_version/LICENSE" \
  -o "$bundle/Contents/Resources/Neutralino-LICENSE.txt"

codesign --force --sign - "$bundle"
codesign --verify --strict --all-architectures "$bundle"
mkdir -p "$desktop_dir/dist"
ditto "$bundle" "$desktop_dir/dist/Country Atlas.app"
ditto -c -k --keepParent "$bundle" "$desktop_dir/dist/Country Atlas-macOS.zip"
printf 'Created %s\n' "$desktop_dir/dist/Country Atlas.app"
