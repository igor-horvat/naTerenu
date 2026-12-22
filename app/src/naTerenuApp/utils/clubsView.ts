/**
 * Moji klubovi for one hand (task 60; docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
 * invitations", Appendix A.24 items 234–237, A.3 item 36, A.22 item 223), worked out here so screens/ClubsScreen,
 * components/ClubInvites and components/MySignupRequests only draw it:
 *   * EACH CLUB WITH A ROLE A TILE THAT ACTS (A 235): "NK Primjer" · "Predsjednik · Trener · Zagreb", "✓ Odabran" in words on the
 *     server's active club (it was a ✓ and a 2 pt border), its status in words when not active ("U pripremi", "Pauziran: samo
 *     čitanje", "Zatvoren"); a tap switches to "Klub" as before; **off exactly when it was** (busy, offline, closed), now with its
 *     reason in words above the tiles (it was silently off);
 *   * THE MEMBERSHIPS AS ROWS (A 236), grouped by club in the API's order, as before: "Luka (U11)" · "članstvo vašeg djeteta",
 *     "bivši član" its value;
 *   * A CLUB'S INVITATION (A 36) a tile → its page (one per invitation): the hint, **Ja sam** (the club's word preselected when it
 *     is one of the three, as before), **Je li to isto dijete?**, **Odbijte · Prihvatite**; it sends exactly the old call
 *     (`inviteDecision`);
 *   * MY SIGN-UP REQUESTS (A 223) as rows → each request's page (the status in words, the club's question, Vaš odgovor klubu,
 *     Otvorite članstvo, Povucite zahtjev asking);
 *   * **Pridruži se drugom klubu** (A 237) the address or short name typed → the club's form (`joinSlug`, the old rule).
 * WHO SEES WHAT IS THE API'S, AS BEFORE: GET /clubs sends the clubs where I hold a role, GET /members/mine my people's
 * memberships (own, full, helper), the invitations only their addressee, the sign-up requests only their sender. Nothing here
 * widens or narrows it. Tested in utils/__tests__/clubsView.test.ts.
 */
import { sportName, type MyClub, type MyClubSport } from '@library/services/clubsService';
import { CLAIM_RELATIONS, type ClaimRelation, type MyMembership, type ReceivedMemberInvite } from '@library/services/membersService';
import type { MySignupRequest } from '@library/services/signupService';
import { rolesOf } from './clubMode';
import { CLUB_STATUS_KEY, MEMBERSHIP_LEVEL_KEY, ROLE_KEY } from './labels';
import { SIGNUP_STATUS_KEY } from './consents';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

// ── the clubs with a role (A 235) ────────────────────────────────────────────────────────────────────────────────────────

/** The words of a club's tile. */
export interface ClubTileView {
    clubID: number;
    /** "✓ Odabran", the status in words, both, or "Klub". */
    label: string;
    value: string;
    /** "Predsjednik · Trener · Zagreb" (the old line's words). */
    context: string;
    /** Off exactly when the old card was: another switch running, offline, or a closed club. */
    disabled: boolean;
    busy: boolean;
}

/** One club's tile. `busyID`: the club being switched to (the old `busy`), null when none. */
export const clubTile = (
    c: MyClub, s: { activeClubID: number | null; offline: boolean; busyID: number | null; sports?: string }, t: Tr,
): ClubTileView => {
    const chosen = c.ClubID === s.activeClubID ? t('app:clubs.chosen') : '';
    const status = c.Status !== 'active' ? t(CLUB_STATUS_KEY[c.Status] ?? 'app:clubStatus.active') : '';
    return {
        clubID: c.ClubID,
        label: [chosen, status].filter(Boolean).join(' · ') || t('app:clubs.tileLabel'),
        value: c.ShortName,
        // Task 69: the club's sports after the roles and the city ("predsjednik · Zagreb · Tenis"), in the reader's language.
        context: [rolesOf(c).map((r) => t(ROLE_KEY[r] ?? 'app:role.unknown')).join(' · '), c.City ?? '', s.sports ?? ''].filter(Boolean).join(' · '),
        disabled: s.busyID !== null || s.offline || c.Status === 'closed',
        busy: s.busyID === c.ClubID,
    };
};

/** A club's sports in the reader's language (task 69: GET /clubs `sports`; Ostalo's typed name as typed): "Tenis · Padel". */
export const clubSportsLine = (sports: readonly MyClubSport[] | undefined, clubID: number, lang: string): string =>
    (sports ?? []).filter((x) => Number(x.ClubID) === Number(clubID)).map((x) => sportName(x, lang)).filter(Boolean).join(' · ');

/** Why the tiles are off, in words, above them (they were silently off): offline, and a closed club among them. */
export const clubsOffReasons = (clubs: readonly Pick<MyClub, 'Status'>[], offline: boolean): string[] => [
    ...(offline && clubs.length > 0 ? ['app:klub.offline'] : []),
    ...(clubs.some((c) => c.Status === 'closed') ? ['app:clubs.closedOff'] : []),
];

// ── the memberships (A 236) ──────────────────────────────────────────────────────────────────────────────────────────────

export interface MembershipClub { ClubID: number; ClubName: string; members: MyMembership[] }

/** My people's memberships by club, in the order the API sent them (as before). */
export const membershipsByClub = (memberships: readonly MyMembership[]): MembershipClub[] => {
    const byClub: MembershipClub[] = [];
    for (const m of memberships) {
        const club = byClub.find((c) => c.ClubID === m.ClubID);
        if (club) club.members.push(m);
        else byClub.push({ ClubID: m.ClubID, ClubName: m.ClubName, members: [m] });
    }
    return byClub;
};

/** A membership's row: "Luka (U11)" · "članstvo vašeg djeteta", "bivši član" its value (the old row's words). */
export const membershipRow = (m: MyMembership, t: Tr): { title: string; line: string; value: string | null } => ({
    title: `${m.Name} (${m.Groups || t('app:memberships.noGroup')})`,
    line: t(MEMBERSHIP_LEVEL_KEY[m.Level] ?? 'app:memberships.own'),
    value: m.HasLeft === 1 ? t('app:member.former') : null,
});

// ── a club's invitation (A 36) ───────────────────────────────────────────────────────────────────────────────────────────

const isClaimRelation = (r: string): r is ClaimRelation => (CLAIM_RELATIONS as readonly string[]).includes(r);
/** An invitation to my own member card (an adult, or a child's own account from 16): nothing to choose. */
export const isSelfInvite = (inv: Pick<ReceivedMemberInvite, 'IsSelf'>): boolean => Number(inv.IsSelf) === 1;

/** Its tile (Početna's, Moji klubovi's, Moja djeca's): "Poziv kluba" · the club · "NK Primjer vas je povezao s članom Luka H.". */
export const clubInviteTile = (inv: ReceivedMemberInvite, t: Tr): { label: string; value: string; context: string } => ({
    label: t('app:home.tile.clubInvite'),
    value: inv.ClubName,
    context: isSelfInvite(inv)
        ? t('app:clubInvite.titleSelf', { club: inv.ClubName, member: inv.MemberName })
        : t('app:clubInvite.title', { club: inv.ClubName, member: inv.MemberName }),
});

/** What I say I am: my pick, else the club's word when it is one of the three (as before), else nothing yet. */
export const inviteRelation = (inv: Pick<ReceivedMemberInvite, 'Relation'>, picked: ClaimRelation | undefined): ClaimRelation | undefined =>
    picked ?? (isClaimRelation(inv.Relation) ? inv.Relation : undefined);

/** Why Prihvatite is off (the old refusals, now said above it): no relation, or "the same child?" not answered. Null = ready. */
export const inviteAcceptReason = (inv: ReceivedMemberInvite, relation: ClaimRelation | undefined, same: boolean | undefined): string | null => {
    if (isSelfInvite(inv)) return null;
    if (!relation) return 'app:clubInvite.errRelation';
    if (inv.MatchPersonID && same === undefined) return 'app:clubInvite.errSame';
    return null;
};

/** The call's arguments, exactly as before: `inviteDecide(InviteID, accept, relation, personID)`. */
export const inviteDecision = (inv: ReceivedMemberInvite, accept: boolean, relation: ClaimRelation | undefined, same: boolean | undefined)
    : { relation: ClaimRelation | undefined; personID: number | undefined } => {
    const self = isSelfInvite(inv);
    const r = self ? undefined : relation;
    return {
        relation: accept ? r : undefined,
        personID: accept && !self && inv.MatchPersonID && same ? inv.MatchPersonID : undefined,
    };
};

/** The sentence after the answer (as before): declined, my own card tied, or the member tied. */
export const inviteOutcome = (inv: ReceivedMemberInvite, accept: boolean, t: Tr): string => (!accept
    ? t('app:clubInvite.declined')
    : isSelfInvite(inv) ? t('app:clubInvite.acceptedSelf', { club: inv.ClubName }) : t('app:clubInvite.accepted', { member: inv.MemberName, club: inv.ClubName }));

// ── my sign-up requests (A 223) ──────────────────────────────────────────────────────────────────────────────────────────

/** The club asked something and my answer is not in yet (the old card's `asked && !answered`). */
export const signupAsked = (r: Pick<MySignupRequest, 'Status' | 'Question'>): boolean => r.Status === 'open' && !!r.Question;
export const signupAnswered = (r: Pick<MySignupRequest, 'Status' | 'Question' | 'AnswerAt' | 'QuestionAt'>): boolean =>
    signupAsked(r) && !!r.AnswerAt && (!r.QuestionAt || r.AnswerAt >= r.QuestionAt);
export const signupNeedsAnswer = (r: MySignupRequest): boolean => signupAsked(r) && !signupAnswered(r);

/** A status's colour, always beside its word: approved good, refused bad (as the old badge's surfaces), the rest none. */
export const signupTone = (status: string): ToneKind | null => (status === 'approved' ? 'good' : status === 'refused' ? 'bad' : null);

/** The day the old badge showed: the request's while open, else the decision's. */
export const signupDay = (r: Pick<MySignupRequest, 'Status' | 'CreatedAt' | 'DecidedAt'>): string | null =>
    (r.Status === 'open' ? r.CreatedAt : r.DecidedAt ?? r.CreatedAt);

/** A request's row: the name, "NK Primjer · U11", its status in words ("Čeka odgovor kluba") with the day under it. */
export const signupRequestRow = (r: MySignupRequest, t: Tr, day: (v: string | null) => string)
    : { title: string; line: string; value: string; valueLine: string; tone: ToneKind | null; strong: boolean } => ({
    title: `${r.Name} ${r.Surname ?? ''}`.trim(),
    line: [[r.ClubName, r.GroupName].filter(Boolean).join(' · '), signupNeedsAnswer(r) ? t('app:signup.mine.toAnswer') : ''].filter(Boolean).join(' · '),
    value: t(SIGNUP_STATUS_KEY[r.Status] ?? 'app:signup.status.open'),
    valueLine: day(signupDay(r)),
    tone: signupTone(r.Status),
    strong: signupNeedsAnswer(r),
});

/** What the request's page offers (the old card's conditions): answer, open the membership, withdraw. */
export const signupActions = (r: MySignupRequest, canOpenMembership: boolean): { answer: boolean; openMembership: boolean; withdraw: boolean } => ({
    answer: signupNeedsAnswer(r),
    openMembership: r.Status === 'approved' && !!r.MemberID && canOpenMembership,
    withdraw: r.Status === 'open',
});

// ── Pridruži se drugom klubu (A 237) ─────────────────────────────────────────────────────────────────────────────────────

/** The club's /k/<slug> address (or the slug itself) -> the slug, or null (the old rule, word for word). */
export const joinSlug = (v: string): string | null => {
    const m = /\/k\/([a-z0-9-]+)/i.exec(v.trim());
    const slug = (m ? m[1] : v.trim()).toLowerCase();
    return /^(?=.{3,60}$)[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) ? slug : null;
};

// ── Što je ovo? (A 234–236) ──────────────────────────────────────────────────────────────────────────────────────────────

/** The lead (with or without a role), the foot under the clubs, the hint under the memberships: as they stood, each once. */
export const clubsWhatIs = (clubs: number, memberships: number): string[] => [
    clubs > 0 ? 'app:clubs.lead' : 'app:clubs.none',
    ...(clubs > 0 ? ['app:clubs.foot'] : []),
    ...(memberships > 0 ? ['app:clubs.membersFoot'] : []),
];
