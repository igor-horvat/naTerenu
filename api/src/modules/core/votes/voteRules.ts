/**
 * VOTES 1: THE CLUB'S RULES FROM ITS STATUTE, THE KINDS OF DECISION AND THE VOTER ROLL (task 80; PLAN §4.25) -- the pure rules.
 *
 * THE PROCS DECIDE (mysql/proc/Votes/): who may type, confirm, call, correct and object (VoteBoardAccess, MemberAccessCheck), and
 * who is on a roll and why not (VoteRollFill). This file holds THE TWINS the specs hold them to (votes.spec.ts reads the SQL,
 * votes.db.spec.ts runs VoteRollFill against rollEntry on random members) and what the screens and the PDF say:
 *   - DEFAULT_BODIES / DEFAULT_DECISION_TYPES: a new draft's starting point -- PROPOSALS WITH THEIR SOURCE, NOT LAW (the law sets the
 *     assembly's powers, Zakon o udrugama čl. 16-18; quorum, majorities, proxies, secret ballots and electronic sessions are left to the
 *     statute: RESEARCH §5.2). A kind saved with no article shows "prijedlog aplikacije" everywhere.
 *   - statuteRefusal: what the API refuses before the proc (42255 the rules do not fit together, 42256 a rule that ALLOWS something
 *     names no article).
 *   - rollEntry / ageOn: VoteRollFill's rule, in its order.
 *   - voteNotice: THE SENTENCE EVERY SCREEN AND PAPER STARTS WITH -- a vote of a body whose electronic voting the statute does not
 *     provide for is ONLY A CONSULTATION and is never called a decision (Zakon o udrugama čl. 13(3); RESEARCH §5.2 conclusion 1).
 * The app's twin of what a member sees is app/src/naTerenuApp/src/utils/voteView.ts.
 */

export const BODIES = ['assembly', 'board', 'supervisory'] as const;
export type Body = (typeof BODIES)[number];
export const LIST_BODIES = ['board', 'supervisory'] as const;
export const DECISION_TYPES = ['annual_report', 'financial_report', 'election', 'statute_change', 'fee', 'other'] as const;
export type DecisionType = (typeof DECISION_TYPES)[number];
export const MAJORITIES = ['votes_cast', 'present_half', 'all_half', 'present_two_thirds', 'all_two_thirds'] as const;
export type Majority = (typeof MAJORITIES)[number];
export const QUORUMS = ['none', 'third', 'half', 'two_thirds'] as const;
export type Quorum = (typeof QUORUMS)[number];
export const CATEGORIES = ['active', 'supporting', 'honorary', 'executive'] as const;
export type Category = (typeof CATEGORIES)[number];
export const FEE_RULES = ['none', 'membership', 'any'] as const;
export type FeeRule = (typeof FEE_RULES)[number];
export const ROLL_REASONS = ['', 'category', 'no_birth_date', 'minor_under14', 'minor_not_allowed', 'minor_no_consent', 'fee_unpaid', 'corrected'] as const;
export type RollReason = (typeof ROLL_REASONS)[number];
export type Lang = 'hr' | 'en';

export const TITLE_MIN = 3;
export const TITLE_MAX = 200;
export const ARTICLE_MAX = 30;
export const REFERENCE_MAX = 120;
export const NOTE_MIN = 3;
export const NOTE_MAX = 300;
export const OBJECTION_MIN = 5;
export const OBJECTION_MAX = 500;
export const BODY_MEMBERS_MAX = 30;
export const PROXY_LIMIT_MAX = 20;
/** A vote opens at most this many days after it is called (ClubVoteCreate: 118230). */
export const START_MAX_DAYS = 180;

// ---- task 81: binding votes (PLAN §4.26) ------------------------------------------------------------------------------------
/** The statute's notice period of a body: the start at least this many days after the call (StatuteBodies.NoticeDays; 118246). */
export const NOTICE_DAYS_MAX = 90;
/** Task 82 (PLAN §4.27): a tie by the statute (not adopted | a repeated round | the chair decides), the wait for a quorum and its lower quorum. */
export const TIE_RULES = ['not_adopted', 'repeat', 'chair'] as const;
export type TieRule = (typeof TIE_RULES)[number];
export const WAIT_QUORUMS = ['none', 'third', 'half'] as const;
export type WaitQuorum = (typeof WAIT_QUORUMS)[number];
export const WAIT_MINUTES_MAX = 240;
/** The end: more than an hour after the start (118247) ... */
export const END_MIN_HOURS = 1;
/** ... and at most this many days after it (118247). */
export const END_MAX_DAYS = 30;
export const PROPOSALS_MAX = 10;
export const PROPOSAL_TITLE_MIN = 3;
export const PROPOSAL_TITLE_MAX = 200;
export const PROPOSAL_TEXT_MAX = 5000;
export const OPTIONS_MAX = 30;
export const OPTION_LABEL_MAX = 120;
export const PROPOSAL_KINDS = ['yes_no', 'choice', 'election'] as const;
export type ProposalKind = (typeof PROPOSAL_KINDS)[number];
export const ANSWERS = ['for', 'against', 'abstain', 'option'] as const;
export type Answer = (typeof ANSWERS)[number];
/** Fewer people than this with the right to vote and a secret vote's secrecy cannot be promised: the screens warn (SmallGroup). */
export const MIN_SECRET = 5;
/** Files a vote may carry (VoteFileAdd: 118264), each at most decisionRules' MAX_FILE_BYTES. */
export const VOTE_FILES_MAX = 10;
/** The board's reminder: at most once in this many hours (VoteRemind: 118260). */
export const REMIND_GAP_HOURS = 6;
/** A receipt: 12 hex characters in three groups (VoteCast: RANDOM_BYTES(6)). */
export const RECEIPT_RE = /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/;

/** A proposal as the call sends it (ClubVoteCreate's _Proposals). */
export interface ProposalInput { Title: string; Text: string; Kind: ProposalKind; Seats: number; Options: readonly string[] }

/**
 * ClubVoteCreate's 118248, as a twin: 1..10 proposals; a title of 3..200 and a text of at most 5000 characters; yes_no no options, a
 * choice 2..30 of them, an election 1..30 candidates and 1..that many seats; an option of 1..120 characters.
 */
export function proposalsRefusal(ps: readonly ProposalInput[]): '' | '118248' {
    if (ps.length < 1 || ps.length > PROPOSALS_MAX) return '118248';
    for (const p of ps) {
        const title = (p.Title ?? '').trim();
        const n = p.Options.length;
        if ([...title].length < PROPOSAL_TITLE_MIN || [...title].length > PROPOSAL_TITLE_MAX) return '118248';
        if ([...(p.Text ?? '')].length > PROPOSAL_TEXT_MAX) return '118248';
        if (!(PROPOSAL_KINDS as readonly string[]).includes(p.Kind)) return '118248';
        if (p.Kind === 'yes_no' && n !== 0) return '118248';
        if (p.Kind === 'choice' && (n < 2 || n > OPTIONS_MAX)) return '118248';
        if (p.Kind === 'election' && (n < 1 || n > OPTIONS_MAX || p.Seats < 1 || p.Seats > n)) return '118248';
        if (p.Options.some((o) => { const l = [...(o ?? '').trim()].length; return l < 1 || l > OPTION_LABEL_MAX; })) return '118248';
    }
    return '';
}

/**
 * ClubVoteCreate's order for the start and the end (after the 42257 of a missing instant): the start after now and at most 180 days
 * ahead (118230), at least the notice period after now (118246), the end more than an hour after the start and at most 30 days after
 * it (118247).
 */
export function callTimesRefusal(startsAt: Date, endsAt: Date, noticeDays: number, now: Date = new Date()): '' | '118230' | '118246' | '118247' {
    const day = 86_400_000;
    if (startsAt.getTime() <= now.getTime() || startsAt.getTime() > now.getTime() + START_MAX_DAYS * day) return '118230';
    if (startsAt.getTime() < now.getTime() + noticeDays * day) return '118246';
    if (endsAt.getTime() < startsAt.getTime() + END_MIN_HOURS * 3_600_000 || endsAt.getTime() > startsAt.getTime() + END_MAX_DAYS * day) return '118247';
    return '';
}
/** What an article may hold: "12", "12. st. 2.", "čl. 20 (1)". */
export const ARTICLE_RE = /^[0-9A-Za-zČĆĐŠŽčćđšž .,()/-]*$/;

/** The source a default names (shown beside it in the console). */
export interface Source { hr: string; en: string }
export const SOURCE_LAW: Source = {
    hr: 'Zakon o udrugama, čl. 16-18: skupština je najviše tijelo; donosi statut, plan i financijsko izvješće i odlučuje o svemu što statut ne povjeri drugom tijelu.',
    en: 'Associations Act, Art. 16-18: the assembly is the highest body; it adopts the statute, the plan and the financial report and decides whatever the statute does not give to another body.',
};
export const SOURCE_MAJORITY: Source = {
    hr: 'Zakon ne propisuje kvorum ni većinu: prijedlog prema statutu HAVK Mladost (28. 3. 2024.) -- kvorum više od polovice članova, odluke većinom glasova prisutnih, promjena statuta dvotrećinskom većinom svih članova.',
    en: 'The law sets no quorum or majority: a proposal after HAVK Mladost\'s statute (28 March 2024) -- a quorum of more than half the members, decisions by a majority of those present, a change of the statute by two thirds of all members.',
};
export const SOURCE_SECRET: Source = {
    hr: 'Prijedlog: osobe se biraju tajnim glasanjem, ako ga statut dopušta.',
    en: 'A proposal: people are elected by secret ballot, where the statute allows one.',
};

export interface BodyRules {
    Body: Body; Article: string; Quorum: Quorum; QuorumArticle: string; EVote: 0 | 1; EVoteArticle: string;
    /** task 81: the statute's notice period (days between the call and the start, 0..90) and its article (needed above 0) */
    NoticeDays?: number; NoticeArticle?: string;
    /** task 82: a session with members online (its article needed when allowed), a tie's rule, the wait for a quorum (0..240 minutes)
     *  and the lower quorum after it -- each that says something names its article */
    Remote?: 0 | 1; RemoteArticle?: string; TieRule?: TieRule; TieArticle?: string; WaitMinutes?: number; WaitQuorum?: WaitQuorum; WaitArticle?: string;
}
export interface TypeRules { TypeCode: DecisionType; Body: Body; Majority: Majority; Secret: 0 | 1; Article: string }

/** A new draft's bodies: the assembly only (a club adds its board and supervisory board as its statute has them). */
export const DEFAULT_BODIES: readonly BodyRules[] = [
    { Body: 'assembly', Article: '', Quorum: 'half', QuorumArticle: '', EVote: 0, EVoteArticle: '', NoticeDays: 0, NoticeArticle: '',
        Remote: 0, RemoteArticle: '', TieRule: 'not_adopted', TieArticle: '', WaitMinutes: 0, WaitQuorum: 'none', WaitArticle: '' },
];

/** A new draft's kinds of decision: PROPOSALS, each with its source. The assembly decides them all unless the statute says otherwise. */
export const DEFAULT_DECISION_TYPES: readonly (TypeRules & { source: Source })[] = [
    { TypeCode: 'annual_report', Body: 'assembly', Majority: 'present_half', Secret: 0, Article: '', source: SOURCE_LAW },
    { TypeCode: 'financial_report', Body: 'assembly', Majority: 'present_half', Secret: 0, Article: '', source: SOURCE_LAW },
    { TypeCode: 'election', Body: 'assembly', Majority: 'present_half', Secret: 1, Article: '', source: SOURCE_SECRET },
    { TypeCode: 'statute_change', Body: 'assembly', Majority: 'all_two_thirds', Secret: 0, Article: '', source: SOURCE_MAJORITY },
    { TypeCode: 'fee', Body: 'assembly', Majority: 'present_half', Secret: 0, Article: '', source: SOURCE_MAJORITY },
    { TypeCode: 'other', Body: 'assembly', Majority: 'present_half', Secret: 0, Article: '', source: SOURCE_MAJORITY },
];

export interface StatuteInput {
    AdoptedOn: string | null;
    Reference: string;
    VoterCategories: readonly string[];
    VotersArticle: string;
    FeeRule: FeeRule;
    FeeArticle: string;
    MinorsVote: 0 | 1;
    MinorsArticle: string;
    ParentVotes: 0 | 1;
    ParentVotesArticle: string;
    ProxiesAllowed: 0 | 1;
    ProxyLimit: number;
    ProxiesArticle: string;
    SecretAllowed: 0 | 1;
    SecretArticle: string;
    Bodies: readonly BodyRules[];
    Types: readonly TypeRules[];
}

const blank = (s: string | null | undefined): boolean => (s ?? '').trim() === '';

/**
 * What the API refuses before ClubStatuteDraftSave (the proc checks the structure again: 118228 / 118243):
 *   42255  the rules do not fit together -- no assembly, a body twice, not all six kinds once each, a kind of a body the statute
 *          does not have, a secret kind while the statute allows no secret ballot, no voter category, a proxy limit of 0 with
 *          proxies allowed, an adoption day in the future;
 *   42256  A RULE THAT SAYS SOMETHING NAMES ITS ARTICLE: who votes, each body (and its quorum unless none, its electronic voting if
 *          allowed, its notice period above 0 days: task 81), the fee condition unless none, minors, a parent's vote, proxies, secret
 *          ballots. A kind's article may be empty: then it is the app's proposal and says so.
 * A body's notice period outside 0..90 days is 42255 too.
 */
export function statuteRefusal(s: StatuteInput, today: string): '' | '42255' | '42256' {
    const bodies = s.Bodies.map((b) => b.Body);
    if (!bodies.includes('assembly') || new Set(bodies).size !== bodies.length) return '42255';
    const types = s.Types.map((t) => t.TypeCode);
    if (types.length !== DECISION_TYPES.length || new Set(types).size !== types.length || !DECISION_TYPES.every((t) => types.includes(t))) return '42255';
    if (s.Types.some((t) => !bodies.includes(t.Body))) return '42255';
    if (s.Types.some((t) => t.Secret === 1) && s.SecretAllowed !== 1) return '42255';
    if (s.VoterCategories.length === 0) return '42255';
    if (s.ProxiesAllowed === 1 && (s.ProxyLimit < 1 || s.ProxyLimit > PROXY_LIMIT_MAX)) return '42255';
    if (s.AdoptedOn && s.AdoptedOn > today) return '42255';
    if (s.Bodies.some((b) => { const n = b.NoticeDays ?? 0; return !Number.isInteger(n) || n < 0 || n > NOTICE_DAYS_MAX; })) return '42255';
    if (s.Bodies.some((b) => { const n = b.WaitMinutes ?? 0; return !Number.isInteger(n) || n < 0 || n > WAIT_MINUTES_MAX; })) return '42255';
    if (s.Bodies.some((b) => !(TIE_RULES as readonly string[]).includes(b.TieRule ?? 'not_adopted')
        || !(WAIT_QUORUMS as readonly string[]).includes(b.WaitQuorum ?? 'none'))) return '42255';
    if (blank(s.VotersArticle)) return '42256';
    if (s.FeeRule !== 'none' && blank(s.FeeArticle)) return '42256';
    if (s.MinorsVote === 1 && blank(s.MinorsArticle)) return '42256';
    if (s.ParentVotes === 1 && blank(s.ParentVotesArticle)) return '42256';
    if (s.ProxiesAllowed === 1 && blank(s.ProxiesArticle)) return '42256';
    if (s.SecretAllowed === 1 && blank(s.SecretArticle)) return '42256';
    for (const b of s.Bodies) {
        if (blank(b.Article)) return '42256';
        if (b.Quorum !== 'none' && blank(b.QuorumArticle)) return '42256';
        if (b.EVote === 1 && blank(b.EVoteArticle)) return '42256';
        if ((b.NoticeDays ?? 0) > 0 && blank(b.NoticeArticle)) return '42256';
        if (b.Remote === 1 && blank(b.RemoteArticle)) return '42256';
        if ((b.TieRule ?? 'not_adopted') !== 'not_adopted' && blank(b.TieArticle)) return '42256';
        if ((b.WaitMinutes ?? 0) > 0 && blank(b.WaitArticle)) return '42256';
    }
    return '';
}

/** Whole years on a day, as MySQL's TIMESTAMPDIFF(YEAR, birth, day), held to 0..120; null without a date of birth. */
export function ageOn(birth: string | null | undefined, day: string): number | null {
    if (!birth || !/^\d{4}-\d{2}-\d{2}/.test(birth)) return null;
    const b = birth.slice(0, 10);
    let years = Number(day.slice(0, 4)) - Number(b.slice(0, 4));
    if (day.slice(5, 10) < b.slice(5, 10)) years -= 1;
    return Math.max(0, Math.min(120, years));
}

export interface RollMember {
    Category: string;
    /** whole years on the day of the call; null = no date of birth */
    Age: number | null;
    /** the record's person has an own account (no date + an own account = an adult: the claim's rule) */
    OwnAccount: boolean;
    /** MemberConsentCheck(member, 'minor_vote') at the call */
    Consent: boolean;
    /** the statute's fee condition is NOT met on the day (membership: a membership fee due before the day still open; any: MemberFeeState not ok) */
    FeeOwed: boolean;
}
export interface RollRules { Body: Body; VoterCategories: readonly string[]; FeeRule: FeeRule; MinorsVote: boolean; ParentVotes: boolean }
export interface RollEntry { Eligible: 0 | 1; Reason: RollReason; Casts: 'self' | 'guardian' }

/**
 * VoteRollFill's twin: WHO HAS THE RIGHT TO VOTE ON THE DAY OF THE CALL, AND WHY NOT -- in the proc's order (the first that holds is
 * the reason). A body's own members always vote (the statute put them there); the assembly's rules:
 *   category -> no_birth_date (and no own account) -> minor_under14 (unless a parent votes for a child under 14: Casts 'guardian') ->
 *   minor_not_allowed (14-17, the statute lets no minor vote) -> minor_no_consent (14-17, no parent's written consent) -> fee_unpaid.
 */
export function rollEntry(m: RollMember, r: RollRules): RollEntry {
    if (r.Body !== 'assembly') return { Eligible: 1, Reason: '', Casts: 'self' };
    const casts: 'self' | 'guardian' = m.Age !== null && m.Age < 14 && r.ParentVotes ? 'guardian' : 'self';
    const no = (Reason: RollReason): RollEntry => ({ Eligible: 0, Reason, Casts: casts });
    if (!r.VoterCategories.includes(m.Category)) return no('category');
    if (m.Age === null && !m.OwnAccount) return no('no_birth_date');
    if (m.Age !== null && m.Age < 14 && !r.ParentVotes) return no('minor_under14');
    if (m.Age !== null && m.Age >= 14 && m.Age <= 17 && !r.MinorsVote) return no('minor_not_allowed');
    if (m.Age !== null && m.Age >= 14 && m.Age <= 17 && !m.Consent) return no('minor_no_consent');
    if (r.FeeRule !== 'none' && m.FeeOwed) return no('fee_unpaid');
    return { Eligible: 1, Reason: '', Casts: casts };
}

/** "1/2027" */
export const voteLabel = (no: unknown, year: unknown): string => `${Number(no ?? 0)}/${Number(year ?? 0)}`;

/** The roll still changes (corrections, objections) while the vote is called and has not opened. */
export const rollOpen = (status: string, startsAtIso: string, now: Date = new Date()): boolean =>
    status === 'called' && new Date(startsAtIso).getTime() > now.getTime();

export const BODY_TEXT: Record<Lang, Record<Body, string>> = {
    hr: { assembly: 'Skupština', board: 'Upravni odbor', supervisory: 'Nadzorni odbor' },
    en: { assembly: 'Assembly', board: 'Board', supervisory: 'Supervisory board' },
};
/** The genitive, for "elektroničko glasanje <tijela>". */
const BODY_OF: Record<Lang, Record<Body, string>> = {
    hr: { assembly: 'skupštine', board: 'upravnog odbora', supervisory: 'nadzornog odbora' },
    en: { assembly: 'the assembly', board: 'the board', supervisory: 'the supervisory board' },
};
export const TYPE_TEXT: Record<Lang, Record<DecisionType, string>> = {
    hr: {
        annual_report: 'Godišnje izvješće', financial_report: 'Financijsko izvješće', election: 'Izbor osoba',
        statute_change: 'Promjena statuta', fee: 'Članarina', other: 'Ostalo',
    },
    en: {
        annual_report: 'Annual report', financial_report: 'Financial report', election: 'Election',
        statute_change: 'Change of the statute', fee: 'Membership fee', other: 'Other',
    },
};
export const MAJORITY_TEXT: Record<Lang, Record<Majority, string>> = {
    hr: {
        votes_cast: 'više glasova »za« nego »protiv«', present_half: 'više od polovice onih koji su glasovali',
        all_half: 'više od polovice svih članova s pravom glasa', present_two_thirds: 'dvije trećine onih koji su glasovali',
        all_two_thirds: 'dvije trećine svih članova s pravom glasa',
    },
    en: {
        votes_cast: 'more votes for than against', present_half: 'more than half of those who voted',
        all_half: 'more than half of all members with the right to vote', present_two_thirds: 'two thirds of those who voted',
        all_two_thirds: 'two thirds of all members with the right to vote',
    },
};
export const QUORUM_TEXT: Record<Lang, Record<Quorum, string>> = {
    hr: { none: 'bez kvoruma', third: 'barem trećina članova s pravom glasa', half: 'više od polovice članova s pravom glasa', two_thirds: 'barem dvije trećine članova s pravom glasa' },
    en: { none: 'no quorum', third: 'at least a third of the members with the right to vote', half: 'more than half of the members with the right to vote', two_thirds: 'at least two thirds of the members with the right to vote' },
};
export const CATEGORY_TEXT: Record<Lang, Record<Category, string>> = {
    hr: { active: 'aktivni', supporting: 'podupirući', honorary: 'počasni', executive: 'izvršni' },
    en: { active: 'active', supporting: 'supporting', honorary: 'honorary', executive: 'executive' },
};
export const REASON_TEXT: Record<Lang, Record<RollReason, string>> = {
    hr: {
        '': 'Ima pravo glasa',
        category: 'Kategorija članstva nema pravo glasa po statutu',
        no_birth_date: 'Nema datuma rođenja: dob se ne može provjeriti',
        minor_under14: 'Mlađi od 14 godina',
        minor_not_allowed: 'Maloljetan: statut ne dopušta glasanje maloljetnika',
        minor_no_consent: 'Maloljetan: nema pisane privole roditelja',
        fee_unpaid: 'Uvjet članarine iz statuta nije ispunjen na dan raspisivanja',
        corrected: 'Uprava je ispravila popis',
    },
    en: {
        '': 'Has the right to vote',
        category: 'The membership category has no vote under the statute',
        no_birth_date: 'No date of birth: the age cannot be checked',
        minor_under14: 'Under 14',
        minor_not_allowed: 'A minor: the statute does not let minors vote',
        minor_no_consent: 'A minor: no written consent of a parent',
        fee_unpaid: 'The statute\'s fee condition was not met on the day of the call',
        corrected: 'The board corrected the roll',
    },
};

/** The article as shown: "čl. 12" / "Art. 12"; '' stays ''. */
export const articleText = (a: string, lang: Lang): string => (blank(a) ? '' : `${lang === 'en' ? 'Art.' : 'čl.'} ${a.trim()}`);

/**
 * THE NOTICE EVERY SCREEN, ALERT AND PAPER OF A VOTE STARTS WITH. Binding = the statute lets this body vote electronically (its
 * article named); otherwise A CONSULTATION ONLY: never a decision, the body decides at its session.
 */
export function voteNotice(v: { Binding: unknown; Body: string; EVoteArticle?: unknown; Mode?: unknown }, lang: Lang): string {
    const body = (BODIES as readonly string[]).includes(v.Body) ? (v.Body as Body) : 'assembly';
    const art = articleText(typeof v.EVoteArticle === 'string' ? v.EVoteArticle : '', lang);
    // task 82: a session and its rounds are the body's own meeting (PLAN §4.27): the phones and the paper only count it there
    if (v.Mode === 'session' || v.Mode === 'round') {
        return lang === 'en'
            ? `A vote at the session: ${BODY_TEXT.en[body].toLowerCase()} decides at its session; those present vote on their phones or on paper.`
            : `Glasanje na sjednici: odluku donosi ${BODY_TEXT.hr[body].toLowerCase()} na sjednici; prisutni glasaju na mobitelu ili na papiru.`;
    }
    if (Number(v.Binding) === 1) {
        return lang === 'en'
            ? `A binding vote: the club's statute${art ? ` (${art})` : ''} provides for electronic voting of ${BODY_OF.en[body]}.`
            : `Obvezujuće glasanje: statut kluba${art ? ` (${art})` : ''} predviđa elektroničko glasanje ${BODY_OF.hr[body]}.`;
    }
    return lang === 'en'
        ? `A consultation, not a decision of the club: the club's statute does not provide for electronic voting of ${BODY_OF.en[body]}. ${BODY_TEXT.en[body]} decides at its session.`
        : `Savjetovanje, nije odluka kluba: statut kluba ne predviđa elektroničko glasanje ${BODY_OF.hr[body]}. Odluku donosi ${BODY_TEXT.hr[body].toLowerCase()} na sjednici.`;
}

/** The board's standing from a VoteBoardAccess-like answer (the console's buttons; the procs decide again). */
export function boardOf(roles: readonly string[]): { board: boolean; types: boolean; enters: boolean } {
    const has = (r: string): boolean => roles.includes(r);
    return { board: has('president') || has('treasurer') || has('secretary'), types: has('president'), enters: has('president') || has('secretary') };
}

/** May this board member confirm the draft? Any board member who did not type it (ClubStatuteConfirm: 118223). */
export const mayConfirm = (callerID: number, typedByID: number | null, board: boolean): boolean => board && !!typedByID && callerID !== typedByID;

/** "Popis-biraca-1-2027-NK-Primjer" (pdfFileName adds .pdf and folds the letters) */
export const rollFileBase = (no: unknown, year: unknown, club: string, lang: Lang): string =>
    `${lang === 'en' ? 'Voter roll' : 'Popis biraca'} ${Number(no ?? 0)}-${Number(year ?? 0)} ${club}`;
