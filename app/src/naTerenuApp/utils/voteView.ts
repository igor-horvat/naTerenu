/**
 * Moje › GLASANJA and one vote (task 80; PLAN §4.25), pure so it can be tested (utils/__tests__/voteView.test.ts):
 *   - **Glasanja** (screens/VotesScreen): the votes called for me and my children, one row per vote (the API sends one per (vote,
 *     member)), "Imaš pravo glasa" / "Luka ima pravo glasa" or why not in the API's reason; the minors 14-17 whose club's statute lets
 *     minors vote, each a row to the parent's written consent (Pristajem · Ne pristajem: a new MemberConsents row, never an edit);
 *   - **Glasanje** (screens/VoteScreen): THE NOTICE FIRST -- a vote of a body whose electronic voting the statute does not provide for
 *     is ONLY A CONSULTATION and is never called a decision (the API's `Notice`, voteRules.ts `voteNotice`) --, the vote as the page's
 *     answer, my rows on its FROZEN roll, the rules copied at the call with their articles, the board's corrections of my rows, my
 *     objections; **Prigovor na popis** while the vote has not opened (Za koga? when there are several of mine, then the text 5-500).
 * WHO MAY DO WHAT IS THE API'S (VotesMine, VoteMineGet, VoteObjectionAdd): a screen offers what arrived. The reasons' words are the
 * API's REASON_TEXT, held to it by the test (api/src/modules/core/votes/voteRules.ts: one truth).
 */
import type {
    MinorVoteConsentRow, MyVoteRollRow, MyVoteRow, VoteObjectionRow, VoteRollChangeRow, VoteRollReason, VoteRules,
} from '@library/services/votesService';
import type { ToneKind, Toned } from './tone';

type Tr = (key: string, options?: Record<string, unknown>) => string;
export type Lang = 'hr' | 'en';

/** The API's limits of an objection's text (voteRules.ts OBJECTION_MIN / OBJECTION_MAX). */
export const OBJECTION_MIN = 5;
export const OBJECTION_MAX = 500;

/** The reasons a roll row carries (the API's ROLL_REASONS, the table's enum): their words are `votes.reason.<code>`. */
export const REASONS: readonly VoteRollReason[] = ['', 'category', 'no_birth_date', 'minor_under14', 'minor_not_allowed', 'minor_no_consent', 'fee_unpaid', 'corrected'];
export const reasonKey = (r: string): string => `votes.reason.${(REASONS as readonly string[]).includes(r) && r !== '' ? r : 'none'}`;

// ── days and times (Zagreb's) ───────────────────────────────────────────────────────────────────────────────────────────

const valid = (iso: string | null | undefined): Date | null => {
    if (!iso) return null;
    const d = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
    return Number.isNaN(d.getTime()) ? null : d;
};
/** Zagreb's day of an instant as 'YYYY-MM-DD' (en-CA writes it so), and its clock 'HH:MM' (24 h). */
const zagrebDay = (d: Date): string => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
const zagrebClock = (d: Date): string =>
    new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Zagreb', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
/** "12. 1. 2027." / "12/01/2027" (a day, Zagreb's; a bare 'YYYY-MM-DD' is that day). */
export const voteDay = (iso: string | null | undefined, lang: Lang): string => {
    const d = valid(iso);
    if (!d) return '';
    const [y, m, dd] = (iso && iso.length === 10 ? iso : zagrebDay(d)).split('-');
    return lang === 'en' ? `${dd}/${m}/${y}` : `${Number(dd)}. ${Number(m)}. ${y}.`;
};
/** "12. 1. 2027. u 18:00" / "12/01/2027 at 18:00" (an instant, on Zagreb's clock). */
export const voteWhen = (iso: string | null | undefined, lang: Lang): string => {
    const d = valid(iso);
    if (!d) return '';
    return lang === 'en' ? `${voteDay(iso, lang)} at ${zagrebClock(d)}` : `${voteDay(iso, lang)} u ${zagrebClock(d)}`;
};

/** "1/2027" (the number of the year, as the register and the PDF write it). */
export const voteLabel = (no: unknown, year: unknown): string => `${Number(no ?? 0)}/${Number(year ?? 0)}`;
export const voteTitle = (v: Pick<MyVoteRow, 'No' | 'Year' | 'Title'>): string => `${voteLabel(v.No, v.Year)} · ${v.Title}`;

/** "čl. 12" / "Art. 12"; '' stays ''. */
export const articleText = (a: string | null | undefined, lang: Lang): string => {
    const s = (a ?? '').trim();
    return s ? `${lang === 'en' ? 'Art.' : 'čl.'} ${s}` : '';
};

// ── the right to vote ───────────────────────────────────────────────────────────────────────────────────────────────────

type RightRow = Pick<MyVoteRow, 'Name' | 'Eligible' | 'Reason' | 'Casts'> & { Level: MyVoteRow['Level'] | 'proxy' };

/** "Imaš pravo glasa" / "Luka ima pravo glasa" / "Nemaš pravo glasa" / "Luka nema pravo glasa", and its tone (R10: the word says it). */
export function rightWords(r: RightRow, t: Tr): Toned {
    const own = r.Level === 'own';
    const yes = Number(r.Eligible) === 1;
    const key = own ? (yes ? 'votes.rightOwn' : 'votes.noRightOwn') : (yes ? 'votes.right' : 'votes.noRight');
    return { kind: yes ? 'good' : 'bad', word: t(key, { name: r.Name }) };
}

/** Why not (the API's reason in words), and who casts a minor's vote where the statute lets a parent: '' for nothing to add. */
export function rightLine(r: RightRow, t: Tr): string {
    const yes = Number(r.Eligible) === 1;
    if (!yes) return t(reasonKey(r.Reason));
    if (r.Casts === 'guardian') return t('votes.castsGuardian');
    if (r.Reason === 'corrected') return t('votes.reason.corrected');
    return '';
}

// ── Glasanja: the list ──────────────────────────────────────────────────────────────────────────────────────────────────

export interface VoteGroup { vote: MyVoteRow; members: MyVoteRow[] }

/** One group per vote, in the API's order (newest first), my rows in theirs (me first, then the children). */
export function voteGroups(rows: readonly MyVoteRow[]): VoteGroup[] {
    const out: VoteGroup[] = [];
    const at = new Map<number, VoteGroup>();
    for (const r of rows) {
        const g = at.get(r.VoteID);
        if (g) g.members.push(r);
        else { const n = { vote: r, members: [r] }; at.set(r.VoteID, n); out.push(n); }
    }
    for (const g of out) g.members.sort((a, b) => (a.Level === 'own' ? 0 : 1) - (b.Level === 'own' ? 0 : 1));
    return out;
}

/** What the vote's state is in words: cancelled, open for objections until it starts, or under way / over. */
export function voteState(v: Pick<MyVoteRow, 'Status' | 'Open' | 'StartsAt' | 'EndsAt' | 'Phase'>, t: Tr, lang: Lang): { word: string; tone: ToneKind | null } {
    if (v.Status === 'cancelled') return { word: t('votes.stateCancelled'), tone: 'bad' };
    // task 81: a vote with ballots says its phase (an older API sends no Phase: task 80's words)
    if (v.Phase === 'open' && v.EndsAt) return { word: t('votes.stateOpenUntil', { when: voteWhen(v.EndsAt, lang) }), tone: 'good' };
    if (v.Phase === 'finished' && v.EndsAt) return { word: t('votes.stateEnded', { when: voteWhen(v.EndsAt, lang) }), tone: null };
    if (Number(v.Open) === 1) return { word: t('votes.stateOpens', { when: voteWhen(v.StartsAt, lang) }), tone: null };
    return { word: t('votes.stateStarted', { when: voteWhen(v.StartsAt, lang) }), tone: null };
}

/** A word with its tone, or none (R10: the word says it). */
export interface Worded { word: string; kind: ToneKind | null }
/** Task 82: a session's phase and its words (utils/sessionView.ts re-exports them). */
export type SessionPhase = 'called' | 'opened' | 'ended' | 'postponed' | 'cancelled';
type PhaseOf = { Status: string; OpenedAt?: string | null; FinishedAt?: string | null };
/** called (not opened yet), opened, ended; postponed and cancelled as their status says. */
export function sessionPhase(s: PhaseOf): SessionPhase {
    if (s.Status === 'cancelled' || s.Status === 'postponed') return s.Status;
    if (s.FinishedAt) return 'ended';
    return s.OpenedAt ? 'opened' : 'called';
}

/** The session's state in words with its tone (R10: the word says it). */
export function sessionState(s: PhaseOf & { StartsAt: string }, t: Tr, lang: Lang): Worded {
    switch (sessionPhase(s)) {
        case 'cancelled': return { word: t('votes.stateCancelled'), kind: 'bad' };
        case 'postponed': return { word: t('votes.session.statePostponed'), kind: 'warn' };
        case 'ended': return { word: t('votes.session.stateEnded', { when: voteWhen(s.FinishedAt, lang) }), kind: null };
        case 'opened': return { word: t('votes.session.stateOpened'), kind: 'good' };
        default: return { word: t('votes.session.stateCalled', { when: voteWhen(s.StartsAt, lang) }), kind: null };
    }
}

/**
 * A vote's row on Glasanja: "1/2027 · Godišnja skupština"; its line "NK Primjer · Skupština · savjetovanje · otvara se 12. 1. 2027.
 * u 18:00 · prigovor poslan"; the value the right of the one member, or "2 od 3 s pravom glasa" for several (each named on the page).
 */
export function voteRow(g: VoteGroup, t: Tr, lang: Lang): { title: string; line: string; value: string; valueTone: ToneKind | null } {
    const v = g.vote;
    // task 82: a session says so and its own state (called, in progress, ended, postponed)
    const session = v.Mode === 'session';
    const state = session ? sessionState(v, t, lang) : voteState(v, t, lang);
    const line = [
        v.ClubName, t(`votes.body.${v.Body}`), session ? t('votes.session.word') : Number(v.Binding) === 1 ? t('votes.binding') : t('votes.consultation'), state.word,
        g.members.some((m) => Number(m.OpenObjectionID ?? 0) > 0) ? t('votes.objectionSent') : '',
        g.members.some((m) => Number(m.Voted ?? 0) === 1) ? t('votes.votedLine', { n: g.members.filter((m) => Number(m.Voted ?? 0) === 1).length }) : '',
    ].filter(Boolean).join(' · ');
    if (g.members.length === 1) {
        const w = rightWords(g.members[0], t);
        return { title: voteTitle(v), line, value: w.word, valueTone: w.kind };
    }
    const yes = g.members.filter((m) => Number(m.Eligible) === 1).length;
    return { title: voteTitle(v), line, value: t('votes.someRight', { yes, all: g.members.length }), valueTone: yes > 0 ? 'good' : 'bad' };
}

/** What an empty Glasanja says, or null while it loads or has something. */
export const votesEmpty = (loaded: boolean, votes: number, consents: number, t: Tr): string | null =>
    (loaded && votes === 0 && consents === 0 ? t('votes.none') : null);

// ── a minor's written consent ───────────────────────────────────────────────────────────────────────────────────────────

/** "Privola za glasanje: Ana Horvat" with "Dana" / "Nije dana" (the newest row of MemberConsents says). */
export const consentRow = (c: MinorVoteConsentRow, t: Tr): { title: string; line: string; value: string; valueTone: ToneKind } => ({
    title: t('votes.consentRow', { name: `${c.Name} ${c.Surname}`.trim() }),
    line: [c.ClubName, t('votes.consentAge', { age: c.Age })].filter(Boolean).join(' · '),
    value: Number(c.Has) === 1 ? t('votes.consentGiven') : t('votes.consentNot'),
    valueTone: Number(c.Has) === 1 ? 'good' : 'warn',
});

/** The consent page's facts: the club, the statute's article that lets minors vote, the text's version. */
export const consentFacts = (c: MinorVoteConsentRow, t: Tr, lang: Lang): [string, string][] => ([
    [t('votes.factClub'), c.ClubName],
    [t('votes.factMinors'), articleText(c.MinorsArticle, lang) || t('votes.noArticle')],
    [t('votes.factVersion'), c.text.Version],
] as [string, string][]).filter(([, v]) => v !== '');

// ── Glasanje: one vote ──────────────────────────────────────────────────────────────────────────────────────────────────

/** The page's answer: the vote's number and title, its state as the line. */
export const voteAnswer = (v: VoteRules, t: Tr, lang: Lang): { value: string; line: string } => {
    const s = voteState(v, t, lang);
    const why = v.Status === 'cancelled' && v.CancelReason ? `: ${v.CancelReason}` : '';
    return { value: voteTitle(v), line: `${v.ClubName} · ${s.word}${why}` };
};

/** My rows on the frozen roll, as Facts: the name, the right in words with its tone; the reason in the next line. */
export function myRollFacts(rows: readonly MyVoteRollRow[], t: Tr): (readonly [string, string, ToneKind | null, string])[] {
    const out: (readonly [string, string, ToneKind | null, string])[] = [];
    for (const r of rows) {
        const w = rightWords(r, t);
        const line = rightLine(r, t);
        const name = r.Level === 'own' ? t('votes.me') : `${r.Name} ${r.Surname}`.trim();
        out.push([name, line ? `${w.word}. ${line}` : w.word, w.kind, `vote-mine-${r.MemberID}`] as const);
    }
    return out;
}

const MAJORITY_KEYS = ['votes_cast', 'present_half', 'all_half', 'present_two_thirds', 'all_two_thirds'];
const QUORUM_KEYS = ['none', 'third', 'half', 'two_thirds'];
const withArt = (text: string, art: string, lang: Lang, t: Tr): string => {
    const a = articleText(art, lang);
    return a ? `${text} (${a})` : `${text} (${t('votes.proposal')})`;
};

/**
 * The rules as they were copied when the vote was called, each with its article -- a kind saved with no article is the app's
 * proposal and says so ("prijedlog aplikacije"). Then the roll's frozen day and the statute's reference.
 */
export function ruleFacts(v: VoteRules, t: Tr, lang: Lang): [string, string][] {
    const facts: [string, string][] = [
        [t('votes.factBody'), t(`votes.body.${v.Body}`)],
        [t('votes.factType'), withArt(t(`votes.type.${v.TypeCode}`), v.TypeArticle, lang, t)],
        [t('votes.factMajority'), MAJORITY_KEYS.includes(v.Majority) ? t(`votes.majority.${v.Majority}`) : v.Majority],
        [t('votes.factQuorum'), withArt(QUORUM_KEYS.includes(v.Quorum) ? t(`votes.quorum.${v.Quorum}`) : v.Quorum, v.QuorumArticle, lang, t)],
        [t('votes.factSecret'), Number(v.Secret) === 1 ? t('votes.secretYes') : t('votes.secretNo')],
        [t('votes.factVoters'), articleText(v.VotersArticle, lang)],
    ];
    if (v.FeeRule && v.FeeRule !== 'none') facts.push([t('votes.factFee'), withArt(t(`votes.fee.${v.FeeRule}`), v.FeeArticle, lang, t)]);
    facts.push([t('votes.factMinors'), Number(v.MinorsVote) === 1 ? withArt(t('votes.minorsYes'), v.MinorsArticle, lang, t) : t('votes.minorsNo')]);
    if (Number(v.ParentVotes) === 1) facts.push([t('votes.factParent'), withArt(t('votes.parentYes'), v.ParentVotesArticle, lang, t)]);
    facts.push([t('votes.factEVote'), Number(v.Binding) === 1 ? withArt(t('votes.eVoteYes'), v.EVoteArticle, lang, t) : t('votes.eVoteNo')]);
    facts.push([t('votes.factRoll'), voteDay(v.RollDate, lang)]);
    if (v.StatuteReference) facts.push([t('votes.factStatute'), v.StatuteReference]);
    return facts.filter(([, x]) => x !== '');
}

/** A correction of one of my rows (the board's, with its reason): "12. 1. 2027. · ima pravo glasa · Plaćeno na vrijeme (tajnik)". */
export const changeLine = (c: VoteRollChangeRow, names: ReadonlyMap<number, string>, t: Tr, lang: Lang): string =>
    [voteDay(c.At, lang), names.get(c.MemberID) ?? '', Number(c.ToEligible) === 1 ? t('votes.changedYes') : t('votes.changedNo'),
        c.Note, c.ByRole ? t(`role.${c.ByRole}`, { defaultValue: c.ByRole }).toLowerCase() : ''].filter(Boolean).join(' · ');

/** An objection's words and tone: open (waits for the board), accepted, refused, withdrawn. */
export const OBJECTION_TONE: Readonly<Record<string, ToneKind | null>> = { open: 'warn', accepted: 'good', refused: 'bad', withdrawn: null };
export const objectionRow = (o: VoteObjectionRow, names: ReadonlyMap<number, string>, t: Tr, lang: Lang):
    { title: string; line: string; value: string; valueTone: ToneKind | null } => ({
    title: t('votes.objectionFor', { name: names.get(o.MemberID) ?? '' }),
    line: [voteDay(o.CreatedAt, lang), o.Text, o.Note ? t('votes.objectionNote', { note: o.Note }) : ''].filter(Boolean).join(' · '),
    value: t(`votes.objection.${o.Status}`, { defaultValue: o.Status }),
    valueTone: OBJECTION_TONE[o.Status] ?? null,
});

/** May this open objection be withdrawn here? Mine, open, while the vote has not opened (VoteObjectionWithdraw decides again). */
export const withdrawShown = (o: VoteObjectionRow, v: Pick<VoteRules, 'Open'>): boolean =>
    o.Status === 'open' && Number(o.Mine ?? 1) === 1 && Number(v.Open) === 1;

/** The members an objection may be made for: mine on the roll, with no open objection, while the vote has not opened. */
export function objectionMembers(v: Pick<VoteRules, 'Open' | 'Status'>, mine: readonly MyVoteRollRow[], objections: readonly VoteObjectionRow[]): MyVoteRollRow[] {
    if (Number(v.Open) !== 1 || v.Status !== 'called') return [];
    const open = new Set(objections.filter((o) => o.Status === 'open').map((o) => o.MemberID));
    return mine.filter((m) => !open.has(m.MemberID));
}

/** Pošalji's reason, or null when the text may go (5-500 characters, trimmed: the API's ObjectionAddDto). */
export const objectionReason = (text: string, t: Tr): string | null => {
    const n = text.trim().length;
    if (n < OBJECTION_MIN) return t('votes.objectionShort', { n: OBJECTION_MIN });
    if (n > OBJECTION_MAX) return t('votes.objectionLong', { n: OBJECTION_MAX });
    return null;
};

/** The names of my rows by MemberID ("Ja" for my own record). */
export const namesOf = (rows: readonly MyVoteRollRow[], t: Tr): Map<number, string> =>
    new Map(rows.map((r) => [r.MemberID, r.Level === 'own' ? t('votes.me') : `${r.Name} ${r.Surname}`.trim()]));

/** Što je ovo? of Glasanja and of a vote: their leads. */
export const VOTES_WHAT_IS: readonly string[] = ['app:votes.whatIs1', 'app:votes.whatIs2', 'app:votes.whatIs3'];
export const VOTE_WHAT_IS: readonly string[] = ['app:votes.whatIsVote1', 'app:votes.whatIsVote2', 'app:votes.whatIs3'];
