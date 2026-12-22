#!/usr/bin/env bash
# Regenerate every naTerenu icon from the brand, and drop each one where it belongs.
#
# There is no source image anywhere in this repo -- the mark (one court of four sports
# since 2026-12-22: football, tennis, basketball, a pool; "NT" on a pitch-green tile from
# task 03 until then) is drawn in code, so the icons are generated rather than stored as
# someone's export that nobody can reproduce. Run this after changing the brand colour or the mark.
#
# icon.png and splash.png are in the app's fingerprint (the runtime version): new ones
# reach a phone only with a new build, never over the air.
#
# Requires Xcode's swift (already needed to build the iOS app) and python3. No
# image library is involved: CoreGraphics draws, python3 assembles the .ico.
#
#   bash bin/GenerateIcons.sh              # generate and install
#   bash bin/GenerateIcons.sh --dry-run    # generate into a temp dir and stop
#
# After running: `npx expo prebuild -p ios` (or android) regenerates the native
# asset catalogues, and the Vite apps pick the favicon up on their next build.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$HERE")"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT

swift "$HERE/GenerateIcons.swift" "$OUT"

# Assemble the multi-size favicon.ico. Entries are stored as PNG, which every
# browser in use understands.
python3 - "$OUT" <<'PY'
import struct, sys, os
out = sys.argv[1]
sizes = [16, 32, 48, 64, 128, 256]
blobs = [(s, open(os.path.join(out, f'fav-{s}.png'), 'rb').read()) for s in sizes]
header = struct.pack('<HHH', 0, 1, len(blobs))          # reserved, type=icon, count
offset = 6 + 16 * len(blobs)
entries = data = b''
for s, b in blobs:
    # 256 is encoded as 0 -- the width and height fields are a single byte each.
    entries += struct.pack('<BBBBHHII', 0 if s == 256 else s, 0 if s == 256 else s,
                           0, 0, 1, 32, len(b), offset)
    data += b
    offset += len(b)
open(os.path.join(out, 'favicon.ico'), 'wb').write(header + entries + data)
print(f'wrote favicon.ico  {len(sizes)} sizes: {sizes}')
PY

if [[ "${1:-}" == "--dry-run" ]]; then
    KEEP="$(mktemp -d)"; cp "$OUT"/* "$KEEP/"; trap - EXIT; rm -rf "$OUT"
    echo; echo "dry run -- nothing installed. Output: $KEEP"
    exit 0
fi

APP="$ROOT/src/naTerenuApp/assets"
if [[ -d "$APP" ]]; then
    for f in icon.png adaptive-icon.png splash.png favicon.png notification-icon.png; do
        cp "$OUT/$f" "$APP/$f"
        echo "  -> src/naTerenuApp/assets/$f"
    done
else
    echo "  (src/naTerenuApp not built yet: the app's icons are skipped)"
fi

# public/ is the source of truth; dist/ is refreshed too so a deploy made before
# the next `npm run build:dev` cannot ship the old icon.
for d in naTerenuWeb naTerenuSrv; do
    for sub in public dist; do
        if [[ -d "$ROOT/src/$d/$sub" ]]; then
            cp "$OUT/favicon.ico" "$ROOT/src/$d/$sub/favicon.ico"
            echo "  -> src/$d/$sub/favicon.ico"
        fi
    done
done

echo
echo "Installed. Now run 'npx expo prebuild -p ios' (and -p android) to regenerate"
echo "the native asset catalogues -- prebuild is what converts assets/icon.png into"
echo "the AppIcon set that actually ships."
