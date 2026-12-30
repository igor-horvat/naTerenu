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

/**
 * The vote's consent (task 80; PLAN §4.25 step 6): a parent's written consent that a member aged 14-17 votes. Not on the sign-up
 * form and not one of Privole's switches: signed in Moje › Glasanja (the API's VOTE_PURPOSES; CheckLegalVersions.sh compares).
 */
export const VOTE_PURPOSES = ['minor_vote'] as const;
export type VotePurpose = (typeof VOTE_PURPOSES)[number];

/**
 * Volunteering's consent (task 83; PLAN §4.28 step 3): the legal representative's written consent to a minor's volunteering
 * (Zakon o volonterstvu čl. 12, 13). Signed in Moje › Volontiranje (the API's VOLUNTEER_PURPOSES; CheckLegalVersions.sh compares).
 */
export const VOLUNTEER_PURPOSES = ['volunteering'] as const;
export type VolunteerPurpose = (typeof VOLUNTEER_PURPOSES)[number];

export type AnyPurpose = RequiredPurpose | ConsentPurpose;
export const ALL_PURPOSES: readonly AnyPurpose[] = [...REQUIRED_PURPOSES, ...CONSENT_PURPOSES];
