#!/usr/bin/env bash
# Build, install and launch the app on a connected iPhone WITHOUT `expo run:ios`.
#
# A FALLBACK since Expo SDK 57 (2026-10-28): use `npm run ios:device`. Under SDK 55,
# `expo run:ios --device` refused to start without Simulator.app (its
# SimulatorAppPrerequisite runs before the device is even chosen), and Xcode 27 replaced
# Simulator.app with DeviceHub.app. SDK 57's CLI accepts DeviceHub. Building for a phone
# needs neither, so this does what expo run:ios would: xcodebuild, devicectl, Metro.
#
# Run after a prebuild (`npm run ios:device:nosim` does both).
# IOS_DEVICE=<udid or name> picks a phone; default is the first available iPhone.
# Build / install / launch output goes to ios/build/*.log; on a failure only the
# errors are printed. VERBOSE=1 streams everything as before.
set -euo pipefail
cd "$(dirname "$0")/.."

WORKSPACE=$(ls -d ios/*.xcworkspace | head -1)
SCHEME=$(basename "$WORKSPACE" .xcworkspace)
DERIVED=ios/build
mkdir -p "$DERIVED"

# quiet <log name> <command...> — runs the command with its output in a log file,
# and on failure prints the error lines (or the tail) and the log's path.
quiet() {
    local log="$DERIVED/$1.log"; shift
    if [ "${VERBOSE:-}" = 1 ]; then "$@"; return; fi
    if ! "$@" >"$log" 2>&1; then
        echo "  failed — full log: $log" >&2
        grep -E '(error|ERROR):|\*\* BUILD FAILED' "$log" | sort -u | head -30 >&2 || true
        grep -qE '(error|ERROR):' "$log" || tail -20 "$log" >&2
        return 1
    fi
}

DEVICES_JSON=$(mktemp)
trap 'rm -f "$DEVICES_JSON"' EXIT
xcrun devicectl list devices --json-output "$DEVICES_JSON" >/dev/null

UDID=$(node -e '
const want = (process.argv[2] || "").toLowerCase();
const devices = JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).result.devices.filter(d =>
    d.hardwareProperties?.platform === "iOS" && d.hardwareProperties?.reality === "physical");
const pick = want
    ? devices.find(d => d.hardwareProperties.udid.toLowerCase() === want || d.deviceProperties.name.toLowerCase() === want)
    : devices.find(d => d.connectionProperties?.pairingState === "paired" && d.connectionProperties?.tunnelState !== "unavailable");
if (pick) { console.log(pick.hardwareProperties.udid); }
' "$DEVICES_JSON" "${IOS_DEVICE:-}")

if [ -z "$UDID" ]; then
    echo "No connected iPhone found. Plug it in, unlock it, and check: xcrun devicectl list devices" >&2
    exit 1
fi
echo "› Building $SCHEME for $UDID (a minute or more)"

quiet xcodebuild xcodebuild \
    -workspace "$WORKSPACE" \
    -scheme "$SCHEME" \
    -configuration Debug \
    -destination "id=$UDID" \
    -derivedDataPath "$DERIVED" \
    -allowProvisioningUpdates \
    build

APP="$DERIVED/Build/Products/Debug-iphoneos/$SCHEME.app"
BUNDLE_ID=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$APP/Info.plist")

echo "› Installing $BUNDLE_ID"
quiet install xcrun devicectl device install app --device "$UDID" "$APP"
echo "› Launching"
quiet launch xcrun devicectl device process launch --device "$UDID" "$BUNDLE_ID" || \
    echo "  (could not launch — unlock the phone and open WeAndMe Code yourself)"

if lsof -iTCP:8085 -sTCP:LISTEN >/dev/null 2>&1; then
    echo "› Metro is already running on 8085"
else
    exec npx expo start --port 8085 --dev-client
fi
