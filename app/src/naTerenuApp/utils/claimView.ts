/**
 * Kod za povezivanje for one hand (task 60; docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
 * invitations", §6 24, Appendix A.25 items 238–242), worked out here so screens/ClaimScreen only draws it. ONE QUESTION PER
 * SCREEN, each step a level over the code:
 *   the code      typed (or scanned on a phone; the address' code checked at once, as before)
 *   member        "Član iz pisma": the club, the name, the date of birth, to check (or "Već ste povezani …", or nobody may)
 *   who           "Tko ste ovom članu?" Ovo je moje dijete · To sam ja -- SKIPPED when the API allows only one (as before, when
 *                 that one was preselected)
 *   relation      "Ja sam:" mama · tata · skrbnik (a guardian; none preselected, as before)
 *   same          "Je li to isto dijete …?" (a guardian, only when the API offers a match)
 *   ask           THE QUESTION ON THE PAGE before the permanent tie: "Povezati se s članom Luka Horvat (NK Primjer)?" · "Kod
 *                 vrijedi jednom; vezu može ukinuti tajnik kluba." · Odustani · Poveži se ("Potvrdite" tied at once, for good)
 * and it sends exactly the old call (`claimCall`). Who may choose what is the API's (`CanGuardian`, `CanSelf`, `Mine`, `matches`),
 * as before. Tested in utils/__tests__/claimView.test.ts.
 */
import type { ClaimCheck, ClaimRelation } from '@library/services/membersService';

export type ClaimAs = 'guardian' | 'self';
export type ClaimStep = 'member' | 'who' | 'relation' | 'same' | 'ask';

type Claim = ClaimCheck['claim'];
type Match = ClaimCheck['matches'][number];

export const canGuardianOf = (c: Claim | null): boolean => !!c && Number(c.CanGuardian) === 1;
export const canSelfOf = (c: Claim | null): boolean => !!c && Number(c.CanSelf) === 1;
export const isMineOf = (c: Claim | null): boolean => !!c && Number(c.Mine) === 1;

/** One way only: it is chosen already (the old preselection). Both or neither: nothing yet. */
export const presetAs = (c: Claim): ClaimAs | null =>
    (canGuardianOf(c) && !canSelfOf(c) ? 'guardian' : canSelfOf(c) && !canGuardianOf(c) ? 'self' : null);

/** May I go on from the member at all: not tied already, and the API allows one way or the other. */
export const mayGoOn = (c: Claim | null): boolean => !!c && !isMineOf(c) && (canGuardianOf(c) || canSelfOf(c));

/**
 * The steps after the code, in order, for what is known now (`as` = my answer to "Tko ste?", or the preset): the member; "Tko
 * ste?" only when both ways are open; a guardian's "Ja sam" and, with a match, "Isto dijete?"; then the question. Before "Tko
 * ste?" is answered the steps after it are not known yet: the list ends there.
 */
export const claimSteps = (c: Claim | null, matches: readonly Match[], as: ClaimAs | null): ClaimStep[] => {
    if (!c || !mayGoOn(c)) return ['member'];
    const steps: ClaimStep[] = ['member'];
    if (canGuardianOf(c) && canSelfOf(c)) steps.push('who');
    if (!as) return steps;
    if (as === 'guardian') {
        steps.push('relation');
        if (matches.length > 0) steps.push('same');
    }
    steps.push('ask');
    return steps;
};

/** The step after `s` (null on the last, or when it is not known yet). */
export const nextClaimStep = (steps: readonly ClaimStep[], s: ClaimStep): ClaimStep | null => {
    const i = steps.indexOf(s);
    return i >= 0 && i + 1 < steps.length ? steps[i + 1] : null;
};

/** Why Poveži se may not go yet (the old refusals, in their order). Null = ready. */
export const claimReason = (as: ClaimAs | null, relation: ClaimRelation | null, samePerson: number | null, matches: readonly Match[]): string | null => {
    if (!as) return 'app:claim.errAs';
    if (as === 'guardian' && !relation) return 'app:claim.errRelation';
    if (as === 'guardian' && matches.length > 0 && samePerson === null) return 'app:claim.errSame';
    return null;
};

/** The call, exactly as before: `claim(code, as, relation, personID)`. `samePerson` 0 = "Ne" (a new person). */
export const claimCall = (code: string, as: ClaimAs, relation: ClaimRelation | null, samePerson: number | null)
    : [string, ClaimAs, ClaimRelation | undefined, number | undefined] =>
    [code, as, as === 'guardian' ? relation ?? undefined : undefined, as === 'guardian' && samePerson ? samePerson : undefined];

/** The member's check note (A 239): a guardian checks the child, the member checks their own data. */
export const memberNoteKey = (c: Claim): string => (canGuardianOf(c) ? 'app:claim.checkChild' : 'app:claim.checkSelf');
/** "S ovim su članom već povezane druge odrasle osobe …": shown as before, to a guardian-to-be. */
export const showClaimed = (c: Claim): boolean => !isMineOf(c) && Number(c.Claimed) === 1 && canGuardianOf(c);

/** The question on the page (§6, 24): its words and what it says happens. */
export const claimAsk = (c: Claim, as: ClaimAs, t: (key: string, vars?: Record<string, unknown>) => string): { question: string; body: string } => ({
    question: t('app:claim.askTitle', { name: `${c.Name} ${c.Surname ?? ''}`.trim(), club: c.ClubName }),
    body: [t(as === 'self' ? 'app:claim.selfHint' : 'app:claim.guardianHint'), t('app:claim.askBody')].join(' '),
});

/** Što je ovo? of the code's page: the lead and the footnote, as they stood (the code's own hint stays under the field). */
export const CLAIM_WHAT_IS = ['app:claim.lead', 'app:claim.footnote'] as const;
