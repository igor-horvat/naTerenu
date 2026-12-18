/**
 * What's new (task 37; weAndMe's library/utils/changelogView.ts, after tempoLab's ui/changelogView.ts): the entries of a
 * front end's `assets/changelog.json`, newest first, as the app's NOVOSTI (Postavke › O aplikaciji › Verzija) shows them. A version and
 * each of its over-the-air updates are separate entries (the /changes skill writes them so, ORDERTODO.md §2):
 *
 *   { "version": "0.0.1", "update": 2, "date": "2026-11-23", "changes": … }   0.0.1 update 2
 *   { "version": "0.0.1", "update": 1, "date": "2026-11-22", "changes": … }   0.0.1 update 1
 *   { "version": "0.0.1", "date": "2026-11-11", "changes": … }                0.0.1
 *
 * An update keeps its version's number (`version` is APPVERSION.txt, the store build's version, which an update does not
 * change), so the running code is the FIRST entry with the app's version.
 *
 * `changes` is each file's own: the app's is `{ hr: [...], en: [...] }` (its two languages), the console's one list of
 * lines. These functions never read it.
 *
 * Pure: no React, no React Native, no i18next, so a Vite front end may deep-import it (`@library/utils/changelogView`) and
 * it is not in the utils barrel. Tested by the app's `npm test` (`library/utils/__tests__/changelogView.test.ts`, and
 * `naTerenuApp/__tests__/changelog.test.ts` holds both files to this shape).
 */

/** i18next's `t`, as far as this file uses it. */
type T = (key: string, vars?: Record<string, unknown>) => string;

export interface Release<Changes = string[]> {
    /** The store build's version, exactly APPVERSION.txt's: "0.0.1", also for its updates. */
    version: string;
    /** The update's number (1, 2, …); none for the version itself. */
    update?: number;
    /** YYYY-MM-DD. */
    date: string;
    /** What the user sees and does: the app's in hr and en, the console's one list. */
    changes: Changes;
}

/** The app's What's new: Croatian and English lines (`assets/changelog.json`). */
export type AppChanges = { hr: string[]; en: string[] };

/** The app's key for an update's title (`assets/i18n/app`): "{{version}} update {{n}}" / "{{version}}, ažuriranje {{n}}". */
export const APP_UPDATE_KEY = 'settings.changelogUpdate';

/** A key unique per entry: "0.0.1-2", "0.0.1-0". */
export const releaseKey = (r: Pick<Release, 'version' | 'update'>): string => `${r.version}-${r.update ?? 0}`;

/**
 * "0.0.1 update 2" (hr "0.0.1, ažuriranje 2"), or "0.0.1"; the caller puts a "v" in front. `updateKey` is the caller's
 * own key with `{{version}}` and `{{n}}`; the app uses the default.
 */
export const releaseLabel = (t: T, r: Pick<Release, 'version' | 'update'>, updateKey: string = APP_UPDATE_KEY): string =>
    (r.update ? t(updateKey, { version: r.version, n: r.update }) : r.version);

/** The index of the running code's entry: the first (newest) with the app's version; -1 when none. */
export const currentRelease = (list: readonly Pick<Release, 'version'>[], appVersion: string | null | undefined): number =>
    (appVersion ? list.findIndex((r) => r.version === appVersion) : -1);

/** The app's lines in the reader's language (hr, en), English for any other. */
export const appChangesIn = (changes: AppChanges, lang: string | null | undefined): string[] =>
    (lang === 'hr' ? changes.hr : changes.en);
