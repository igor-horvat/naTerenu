/**
 * WHICH CONSOLE THIS BUILD IS (task 75; PLAN §1.2, §1.5, §2.5). One source, two builds:
 *
 *   staff  admin(.dev).naterenu.app -- ours only: our admin (Users.Role 0: Klubovi, Zahtjevi klubova, RNO registar, Ugovori
 *          i paketi, Sportovi) and the platform (Role <= 1). `npm run dev` (5973), `npm run build:*` -> dist/, preview 4973.
 *   klub   klub(.dev).naterenu.app -- a club's board (president, treasurer, secretary): the `club` part of the menu, as it
 *          was; a coach or a team manager gets /app-only. `npm run dev:klub` (5975), `npm run build:klub:*` -> dist-klub/,
 *          preview 4976.
 *
 * `VITE_CONSOLE` IS READ HERE AND NOWHERE ELSE: 'klub' is the clubs' build, unset (or anything else) is ours. Vite writes its
 * value into the bundle at build time, so `IS_KLUB` is a constant there and the bundler drops what the other build has --
 * its routes (router.tsx), its menu (navigation/menu.ts), its screens, its services and its texts (i18n.ts): they are not in
 * the bundle at all (task 75 looked for them in dist/ and dist-klub/). A screen never reads the variable: it asks `IS_KLUB`.
 *
 * Both builds are the API's AppName 'srv' (one source, one version, the same 8-hour session, one version floor):
 * api/src/common/misc/appVersion.ts. The API stays the real boundary: these builds only decide what a browser is shown.
 */
export type ConsoleKind = 'staff' | 'klub';

export const IS_KLUB: boolean = import.meta.env.VITE_CONSOLE === 'klub';

export const CONSOLE: ConsoleKind = IS_KLUB ? 'klub' : 'staff';

/** The other build: where this one sends a person who belongs there (and where admin sends the old /club/... paths). */
export const OTHER_CONSOLE: ConsoleKind = IS_KLUB ? 'staff' : 'klub';

/**
 * THE BUILD'S MARK (task 76): exactly one of the two literals is in a bundle, `naterenu-console:klub` or
 * `naterenu-console:staff` (`IS_KLUB` is a constant there, so the bundler folds the other away). main.tsx puts it on
 * `<html data-console>`, which keeps it in the bundle. `bin/checkSrvBundle.sh` reads it before an archive is packed
 * (`app/bin/exportSrvToAWSgen.sh`) and again before a docroot is touched (`bin/deploySrvVersion.sh`): a "klub" archive with
 * our admin's build inside, or the other way round, is refused on both sides.
 */
export const CONSOLE_MARK: string = IS_KLUB ? 'naterenu-console:klub' : 'naterenu-console:staff';
