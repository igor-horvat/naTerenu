---
dir: /Users/igorhorvat/_mycode/naTerenu
mode: auto
state: done
session: ab54990e-65dd-4a29-b13d-f9715e823417
---
# 42 · File uploads from the phone through XMLHttpRequest (Expo 57's fetch cannot send a `{ uri }` part)

Why: the owner, 2026-11-22, after gFactorScore's first TestFlight build (0.1.1): "check all other projects and create
tasks". There the profile photo never left the phone. Profil → the photo → choose → Odaberi ended with "Nešto je pošlo
po zlu" (Something went wrong), and neither Apache nor the API saw a request. The iPhone's log (Console.app) said:
`[ApiClient] Request failed for POST …/user/profile/me/avatar: [Error: Unsupported FormDataPart implementation]`.

**The cause.** Expo 57 replaces the global `fetch` with its own `expo/fetch` on iOS and Android
(`node_modules/expo/src/winter/runtime.native.ts`: `install('fetch', …)`, unless `EXPO_PUBLIC_USE_RN_FETCH=1`), and
`expo/fetch` cannot send React Native's file part `{ uri, name, type }`: building the body throws "Unsupported
FormDataPart implementation" before a byte leaves the phone (`node_modules/expo/src/winter/fetch/convertFormData.ts`:
"`uri` is not supported for React Native's FormData"). JSON requests are not affected. The console and the site
(browser FormData) are not affected. **This app is on Expo 57.0.33**, and its library's
`app/src/library/providers/ApiClientProvider.tsx` `makeRequest` sends a FormData with `fetch(url, requestConfig)`
exactly as gFactorScore's did (checked from gFactorScore on 2026-11-22, read only). So every file this phone app uploads
fails the same way. Found there (a grep, so check each):
  - `app/src/naTerenuApp/screens/KlubTreasuryScreen/index.tsx` (line 89)
  - `app/src/naTerenuApp/screens/KlubAnnouncementFormScreen/index.tsx` (line 126)
  - `app/src/naTerenuApp/services/chatPhotos.ts` (line 25)
  - `app/src/naTerenuApp/services/profileService.ts` (line 55)

**The fix, done and tested in gFactorScore** (read only, copy from it; its `CHANGELOG.md` `[0.1.1 update 1]` tells
the whole story). React Native's own XMLHttpRequest, which Expo leaves in place, sends such a part from its file, as
React Native uploads always did. Expo's FormData patch keeps the parts as React Native's `getParts()` expects them.
- `~/_mycode/gFactorScore/app/src/library/utils/xhrRequest.ts`: `isNativeFormData` (it has `getParts`), `xhrRequest`
  (the answer shaped like fetch's; no connection = fetch's `TypeError: Network request failed`, the client's timeout =
  an `AbortError`, so `apiErrors.requestError` sorts them as before). RN-free and DOM-free.
- `~/_mycode/gFactorScore/app/src/library/providers/ApiClientProvider.tsx` `makeRequest`: the import, and
  `isNativeFormData(requestConfig.body) ? await xhrRequest(() => new XMLHttpRequest() as unknown as XhrLike, { method,
  url, headers, body: requestConfig.body, signal: controller.signal }) as unknown as Response : await fetch(url,
  requestConfig)`.
- `~/_mycode/gFactorScore/app/src/library/utils/__tests__/xhrRequest.test.ts` (10, a fake XMLHttpRequest): only React
  Native's FormData goes that way; what is sent; a 200 and a 406 answer; no connection; the timeout; an aborted signal;
  the response headers; the sources (makeRequest routes it, no react-native import); and Expo still installing
  `expo/fetch` and still refusing a `{ uri }` part (after an Expo upgrade, that test says whether this is still needed).

What to do:
1. **Check this app first**: Expo's version and `runtime.native.ts` (does it still install `expo/fetch`?), and this
   library's `makeRequest`. List every place the PHONE app sends a FormData with a `{ uri }` part: through `upload`,
   `uploadFiles` or `post` (all through `makeRequest`: the fix covers them), and any `fetch(…, { body: <FormData> })` of
   its own outside `makeRequest` (send those through the client, or through `xhrRequest`). Start from the list above.
   If this app is not affected after all, change nothing and say why.
2. **Port it**: `xhrRequest.ts` unchanged, apart from the app's name in its comment. The `makeRequest` change exactly,
   with no react-native import in the library's API client (the console and the site deep-import it). If this app's
   client differs from gFactorScore's, keep this app's behaviour and route only React Native's FormData.
3. **The test**: copy it where this project keeps its library tests, with the paths of its source checks adapted (the
   `expo/src/winter` check reads this app's own `node_modules`). The app's `npm test` and `npm run typecheck`, and the
   console's and the site's typecheck, all pass. Every upload screen still builds (an `npx expo export --platform ios`).
4. **JavaScript only**: the fingerprint must not change. Take `npx expo-updates fingerprint:generate` per environment ×
   platform BEFORE the first edit and again after. Put the hashes in the CHANGELOG, and say how it ships under this app's
   rules (over the air to builds that have `expo-updates` and their EAS project, otherwise with the next build). The owner
   publishes; this task does not run `eas update`, `eas build` or a deploy.
5. **The phone checks**: the bug only shows in a native build (the web build uses the browser's FormData). Write them
   into `UPUTE.md` §6 in Croatian, with the app's own labels (checked against its locales): each kind of upload in the
   list (what to tap, that the file arrives, no "Nešto je pošlo po zlu"), and that Console.app on the Mac no longer shows
   `Unsupported FormDataPart implementation`.

Follow this project's `CLAUDE.md` and its rules for tasks:
- what you may run; stop every server and Metro you started;
- `CHANGELOG.md` `[Unreleased]`: JavaScript only, and how it ships;
- `UPUTE.md` §6 (Croatian);
- never change `~/_mycode/gFactorScore` or any other project (read them only).

Done when:
- `xhrRequest.ts`, its test and the `makeRequest` change are in this app, and every phone upload (the list, checked)
  goes through them;
- `npm test` and every typecheck pass, and an iOS export builds;
- the fingerprint is unchanged (before / after in the CHANGELOG);
- CHANGELOG `[Unreleased]` and the `UPUTE.md` §6 phone checks are written.

## Run 2026-11-22 22:47 · DONE
- session: `ab54990e-65dd-4a29-b13d-f9715e823417` → VS Code Past Conversations ("task: 42-phone-file-uploads-through-xmlhttprequest") or `cd /Users/igorhorvat/_mycode/naTerenu && claude --resume ab54990e-65dd-4a29-b13d-f9715e823417`
- log: `tasks/watch.sh 20261122-223502-42-phone-file-uploads-through-xmlhttprequest.jsonl`
- time: 720s · cost: $4.07

Na Terenu had the bug, and it is fixed. All four places where the phone app sends a file now go through React Native's XMLHttpRequest, and the tests, the typechecks and the iOS export pass. I have not tried it on a real phone. That is the one check left for you.

**Step 1, the check.** Na Terenu runs Expo 57.0.33. On iPhone and Android, Expo replaces the normal `fetch` with its own, and nothing in the app turns that off. That `fetch` refuses any file part and throws "Unsupported FormDataPart implementation". It also happens on Na Terenu Code with Metro, not only in store builds. The library's `makeRequest` was the same as gFactorScore's. The four uploads, all through `upload` / `uploadFiles`, so the one fix covers them:
- the profile photo (Profil);
- a bill's photo in Klub › Blagajna (the entry saved, but the photo did not);
- pictures on a Nova obavijest (with a picture the whole announcement failed; without one it went through);
- photos in Poruke.

Nothing else in the app sends a form or a `fetch` with a body of its own. The automated e2e scripts run in a browser, which is why none of them caught this.

**Step 2, the port.** `app/src/library/utils/xhrRequest.ts` is gFactorScore's file, with only its comment changed to name this app. The `makeRequest` change in `ApiClientProvider.tsx` is exactly gFactorScore's, with no react-native import. A browser's FormData (console, site, the app's web build) still goes through `fetch`. One side effect: an announcement without pictures now also goes through XMLHttpRequest.

**Step 3, the tests.** `library/utils/__tests__/xhrRequest.test.ts` has 11 tests: gFactorScore's 10, adapted to this app's error handling and paths, plus one more. The new one checks that all four uploads go through the client and that no app file builds a form or sends a body with `fetch` itself.
- `npm test`: 321 pass, 0 fail (310 before).
- Typechecks of the app, the library, the console and the site all pass.
- The console's build has no react-native in it.
- The iOS export for the development profile builds (1271 modules).
- `bash api/bin/rehearsal.sh`: 226 passed, 0 failed.

**Step 4, the fingerprint.** It is unchanged in all six profile × platform pairs (hashes in the CHANGELOG). Because there is no EAS project or store build yet, the fix goes into the first store build; on Na Terenu Code it comes from Metro now. I ran no `eas` command and deployed nothing.

**Step 5, phone checks.** They are in `UPUTE.md` §6 "Zadatak 42", in Croatian, with the app's own labels:
- each of the four uploads, how to see the file arrived in `api/uploads/…`, and the 201 line in Metro;
- Console.app (and `adb logcat`) no longer showing `Unsupported FormDataPart implementation`;
- the message you should get with no connection.

**Docs and files:**
- `CHANGELOG.md` `[Unreleased]` Task 42, `HRCHANGES.md`: one line under Neobjavljeno.
- `ORDERTODO.md` › Waiting for you › 43, and the task range in it and `CLAUDE.md` is now 02–42.
- `app/CLAUDE.md`: library rule 8 and a row in the Tests table.
- gFactorScore was only read. Its CHANGELOG notes that weAndMe has the same `upload()` on the same Expo, so weAndMe probably has the same bug; I did not touch it.

To check it yourself: `cd ~/_mycode/naTerenu/app/src/naTerenuApp && npm test` should end with 321 pass, then follow the UPUTE checks on Na Terenu Code.

STATUS: DONE
