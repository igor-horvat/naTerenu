/**
 * Prijavi zabrinutost for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", §4 "the duty to report and the
 * police's 192 on the concern form", Appendix A.28 items 266–267), worked out here so screens/ConcernScreen only draws it:
 *   * **"🚨 Hitni slučajevi: odmah nazovite policiju na 192."** on top as a row (on a phone it dials 192, as before; in a browser it is
 *     text, as before), the duty to report as the answer's line, word for word;
 *   * **Klub** as Choice buttons where there are several, the active club preselected (as before), "Prijavu prima: …" as a line;
 *   * the text typed, and its minimum SAID above **Pošalji prijavu** (it was off and unexplained); the page is the question, so the
 *     send is unasked (§6, 24);
 *   * the sent state as the answer, with who got the notice;
 *   * A FAILED LOAD SAYS SO with a retry (it said "Niste ni u jednom klubu…" after a failure too); "none" only when the API said none.
 * Who may send is the API's (any standing in a club; a helper gets its sentence). Tested in utils/__tests__/concernView.test.ts.
 */
import type { ConcernClub } from '@library/services/chatService';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** The club picked at first: the active one when the list has it, else the first, else none (0). */
export const concernFirstClub = (clubs: readonly ConcernClub[], activeClubID: number): number =>
    (clubs.find((c) => c.ClubID === activeClubID) ?? clubs[0])?.ClubID ?? 0;

/** What the page shows while the clubs load, after a failure (with the API's sentence), with none, or the form. */
export type ConcernLoad = 'loading' | 'failed' | 'none' | 'form';
export const concernLoadState = (clubs: readonly ConcernClub[] | null, failed: boolean): ConcernLoad =>
    (failed ? 'failed' : clubs === null ? 'loading' : clubs.length === 0 ? 'none' : 'form');

/** The Klub choice shows with more than one club (as the chips did). */
export const concernPicksClub = (clubs: readonly ConcernClub[] | null): boolean => (clubs?.length ?? 0) > 1;

/** "Prijavu prima: Ana Horvat (osoba za zaštitu djece u klubu)." or "… prijavu prima predsjednik kluba.". */
export const concernReceiver = (club: Pick<ConcernClub, 'ContactSet' | 'ContactName'>, t: Tr): string =>
    (Number(club.ContactSet) === 1 ? t('app:concern.receiver', { name: club.ContactName }) : t('app:concern.receiverPresident'));

/**
 * Pošalji prijavu is off while no club is picked or the text is shorter than the API's minimum (CHAT_LIMITS.concernMin), and
 * the reason says so in words above it; busy shows its spinner.
 */
export function concernSendReason(clubID: number, text: string, min: number): string | null {
    if (!clubID) return 'app:concern.pickClub';
    if (text.trim().length < min) return 'app:concern.minText';
    return null;
}

/** The sent answer's line: who got the notice. */
export const concernSentLine = (toContact: boolean, club: string, t: Tr): string =>
    (toContact ? t('app:concern.sentToContact', { club }) : t('app:concern.sentToPresident', { club }));

/** Što je ovo?: the old intro (what this form is for, where it goes). */
export const CONCERN_WHAT_IS: readonly string[] = ['app:concern.intro'];
