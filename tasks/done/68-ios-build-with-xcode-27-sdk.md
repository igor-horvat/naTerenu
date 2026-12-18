---
dir: ~/_mycode/naTerenu
mode: auto
state: done
---
# 68 · iOS store builds with the iOS 27 SDK (ITMS-90725)

**Done on 2026-12-09 in an interactive session, not by the runner** (with the domain `naterenu.app` and the Apple Team ID:
`CHANGELOG.md`'s entry of that day). No store build existed, so nothing was cut off. The image list was read again that day
(docs.expo.dev/build-reference/infrastructure): `macos-tahoe-26.6-xcode-27.2` is still the newest 27.x.
Pinned in `eas.json` for `development` and `production` (not
`coding`); eas-cli's own reader gives it for both. The scene plugin is in both variants' config, and `enableSceneSupport` is off.
The fingerprint changed on iOS and Android (the hashes are in the changelog entry). `app/CLAUDE.md` got its line and
`UPUTE.md` §6 got the checks. **The "Done when" checks below wait for the first store build** (`PUBLISHNEWdev.md` A; it needs the
EAS project first, C).

Why: App Store Connect warns ITMS-90725 on every iOS build made with an SDK older than iOS 27: "Starting
April 2027, iOS and iPadOS apps must be built with the iOS 27 SDK or later, included in Xcode 27 or later". eventDrawMe
got it on EventDrawMe Dev 0.2.0 build 3 (2026-11-22) and pinned the image in its task 53 (2026-12-07; read only:
`~/_mycode/eventDrawMe/tasks/done/53-ios-build-with-xcode-27-sdk.md`). A warning until April 2027. The owner decided
on 2026-12-07 that every project gets this draft (`~/_mycode/_docs/BUILD-SCHEMA.md` §6).

The cause, here too (read 2026-12-07): `app/src/naTerenuApp/eas.json` names no `image`, so EAS uses `auto`, which for Expo
SDK 57 (this app: `expo` ~57.0.x) is the `sdk-57` image (Xcode 26.6). The builds by cable already use this Mac's Xcode 27.
EAS images with Xcode 27 (docs.expo.dev/build-reference/infrastructure, modified 2026-11-09, read 2026-12-07):
`macos-tahoe-26.6-xcode-27.2` (27.2), `macos-tahoe-26.6-xcode-27.1` (alias `latest` and `sdk-58`), `macos-tahoe-26.6-xcode-27.0`;
`sdk-57` = `macos-tahoe-26.5-xcode-26.6`. Read the list again before the edit: the name must be exact, and a newer
27.x may be there.

When: before this app's first iOS store build, while it is free. As read on 2026-12-07 it seems to have had none
(`eas.json` › `submit` has no `ascAppId`; `~/_mycode/_docs/BUILD-SCHEMA.md` §5); check `eas build:list` or App Store
Connect first. If a store build is already installed, do it only with the next store build that is needed anyway: the
fingerprint hashes the whole `eas.json`, so this edit gives a new runtime version on iOS AND Android, and the builds
already out get no more fixes over the air.
At the latest before April 2027. If the app moves to Expo SDK 58 first, `auto` already picks an Xcode 27 image and the
`image` line is not needed (and the scene plugin can go).

What to do:
- `app/src/naTerenuApp/eas.json`: `"image": "macos-tahoe-26.6-xcode-27.2"` in the `ios` block of the store profiles `development`, `production`.
  A fixed name, not `latest`, which moves. Not the coding (simulator) profiles.
  Check that eas-cli reads them, with its own reader (as eventDrawMe did; the path is the global eas-cli's):
  ```bash
  node -e 'const {EasJsonAccessor,EasJsonUtils}=require(process.env.HOME+"/.nvm/versions/node/v22.21.1/lib/node_modules/eas-cli/node_modules/@expo/eas-json");(async()=>{const a=EasJsonAccessor.fromProjectPath(process.cwd());for(const p of process.argv.slice(1))console.log(p,(await EasJsonUtils.getBuildProfileAsync(a,"ios",p)).image)})()' development production
  ```
- The scene life cycle: an app built with the iOS 27 SDK and no UIScene manifest is killed at launch on iOS 27.
  `plugins/withSceneLifecycle.js` covers that; check it is in the config of every variant the image is set for
  (`npx expo config --json` with the variant's env: `./plugins/withSceneLifecycle` in `plugins`). Do NOT also turn on
  `expo-build-properties` › `ios.enableSceneSupport` (Expo's own way for SDK 57.0.23+): it rewrites the same
  AppDelegate, so one or the other. Keep the plugin: it is the one tried on iOS 27 iPhones (cable builds, Xcode 27).
- The fingerprint before and after the edit:
  `EXPO_PUBLIC_APP_ENV=development npx expo-updates runtimeversion:resolve --platform ios` (and `android`)
  It must change; write the hashes before and after into the changelog entry.
- `app/CLAUDE.md`: one line by the `eas.json` notes on why the image is pinned and when to drop it (SDK 58), and in
  the scene plugin's note: not both scene ways. `CHANGELOG.md` `[Unreleased]`: a new build, not an update. The phone
  checks below in `UPUTE.md`, in Croatian, where this app's `CLAUDE.md` says a task's checks go.

Done when:
- the EAS build log ("Spin up build environment") names `macos-tahoe-26.6-xcode-27.2` (the store build: `PUBLISHNEWdev.md`);
- App Store Connect's mail for that build has no ITMS-90725;
- the TestFlight build opens on an iPhone on iOS 27 and is not killed at launch, also after closing it fully and
  opening it again; a universal link into the app (`associatedDomains`: this app has them) opens it on its page, both when the app is closed and when it is in the background (with scenes links arrive another way).
