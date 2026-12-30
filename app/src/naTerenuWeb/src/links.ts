import { config } from '@/environment';
import { CLUB_REQUEST_PATH, CONTACT_EMAIL } from '@/site';

/** The app's own URL scheme for a path: naterenu://invite/<token> (dev / code in the other profiles). */
export const deepLink = (path = ''): string => `${config.appScheme}://${path}`;

/** The app's web build (the `app` host, PLAN §1.5, §2.4): the whole app in a browser. */
export const appWebLink = (path = ''): string => `${config.appWebUrl}/${path}`;

/**
 * "Prijavite klub" (PLAN §2.6, §3.1 step 1): the club request in the app's web build
 * (CLUB_REQUEST_PATH in src/site.ts, task 07); a mail to us if that is ever null.
 */
export const clubRequestLink = (): string =>
    (CLUB_REQUEST_PATH ? appWebLink(CLUB_REQUEST_PATH) : `mailto:${CONTACT_EMAIL}`);

/** true while "Prijavite klub" is still the e-mail placeholder. */
export const clubRequestIsMail = (): boolean => !CLUB_REQUEST_PATH;

/**
 * "Prijava za upravu kluba" (tasks 75, 76): the clubs' console, klub(.dev).naterenu.app, for a club's president, treasurer and
 * secretary. The site has no link to our admin's console.
 */
export const klubLink = (): string => config.klubUrl;
