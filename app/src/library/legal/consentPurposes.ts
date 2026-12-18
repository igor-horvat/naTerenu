/**
 * THE PURPOSES OF A MEMBER'S CONSENTS (privole; PLAN §3.3 step 3; task 11): the list only. THE TEXTS AND THEIR
 * VERSIONS ARE THE API'S (api/src/common/legal/consentTexts.ts): it serves them with the club's form and with Privole
 * and stamps the version into every consent row, so no front end carries a text or a version of its own.
 *
 * These two lists must equal the API's (`app/bin/CheckLegalVersions.sh` compares them). A screen that names a purpose
 * (a column's title, an alert) has its own i18n key per purpose.
 */

/** The optional purposes, one switch each, in the order the screens show them. */
export const CONSENT_PURPOSES = ['photos_internal', 'public_web', 'social_media', 'live_stream', 'recording_archive', 'results_names'] as const;
export type ConsentPurpose = (typeof CONSENT_PURPOSES)[number];

/** Required to join, and only ever confirmed: the legal-basis notice (not a consent) and the club's rules. */
export const REQUIRED_PURPOSES = ['notice', 'rules'] as const;
export type RequiredPurpose = (typeof REQUIRED_PURPOSES)[number];

export type AnyPurpose = RequiredPurpose | ConsentPurpose;
export const ALL_PURPOSES: readonly AnyPurpose[] = [...REQUIRED_PURPOSES, ...CONSENT_PURPOSES];
