/**
 * The few facts about the product the site shows, in ONE place (task 04). The name is NOT
 * CHECKED yet (PLAN §10 step 1, §9 question 8; the domain naterenu.app is registered), so every line here
 * is a PLACEHOLDER the owner confirms or changes before the site goes public (ORDERTODO.md).
 *
 * NO IMPORTS: vite.config.ts reads this file too (index.html's title and description, the
 * sitemap), and the texts in src/locales/*.json say {{brand}} instead of the name (src/i18n.ts
 * hands it to every t()). The hosts are not here: they are in src/environment/configEnv.*.ts,
 * as the API's are in api/src/configs/hosts.ts. What uses the config is src/links.ts.
 */

/** The product's name as people read it. Identifiers, paths and the database say naTerenu. */
export const BRAND_NAME = 'Na Terenu';

/** The two letters of the PLACEHOLDER mark (the console's icon: "NT" on green). */
export const BRAND_MARK = 'NT';

/**
 * Where a board writes to us, and where "Prijavite klub" goes until the club request exists.
 * naterenu.app is registered (2026-12-09), but no mail is received there yet (RUNBOOK-environments.md §2).
 */
export const CONTACT_EMAIL = 'info@naterenu.app';

/**
 * "Prijavite klub": the club request's path in the app's web build (PLAN §3.1 step 1; task 07:
 * naTerenuApp's ☰ row `clubRequest`, navigation/appTabs.ts). The app asks for an account first.
 * null would turn the button back into a mailto to CONTACT_EMAIL.
 */
export const CLUB_REQUEST_PATH: string | null = 'prijava-kluba';

/**
 * The store listings: null until the app is published (PLAN §10 step 14). The buttons show as
 * disabled "uskoro" rather than hidden, so the place to wire them up is not forgotten.
 */
export const STORES: { appStore: string | null; googlePlay: string | null } = {
    appStore: null,
    googlePlay: null,
};
