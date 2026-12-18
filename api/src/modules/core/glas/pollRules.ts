import {
    type Audience, type AudienceWorld, type ViaEntry, type WriterFacts, mayWrite, resolveAudience,
} from '../clubAnnouncements/announcementRules';

/**
 * POLLS -- GLAS KLUBA, FIRST STEP (PLAN §4.15 "Polls", §9 question 27; task 24): THE PURE TWINS of mysql/proc/Glas/Poll*.sql. The
 * procs decide; these say the same so the specs can hold the two together (glas.spec.ts reads the SQL, glas.db.spec.ts runs both)
 * and the controller checks a body before it reaches a proc.
 *
 *   * EVERY POLL IS ADVISORY: "Anketa: savjetodavno, nije odluka kluba" on the poll, in its alert and in its results (and the
 *     Excel). Without a clause in the statute an app vote is a consultation (Zakon o udrugama čl. 13(3); RESEARCH §5.2). The
 *     first version has no binding vote: that is Phase 3 (decision types, the voter roll, ballots apart from identity).
 *   * WHO ASKS WHOM = the announcements' rule (pollMayAsk over mayWrite), with the polls' codes.
 *   * WHO IT REACHES = the announcements' audience WITHOUT helpers and typed contacts, ONE ROW PER ACCOUNT (pollAudience).
 *   * ONE ANSWER PER ACCOUNT, final; a guardian of two children answers once, as themself.
 *   * ANONYMOUS = no link from an account to its choice is stored (only the tally and "has answered").
 */

export const POLL_NOTICE = {
    hr: 'Anketa: savjetodavno, nije odluka kluba',
    en: 'Poll: advisory, not a decision of the club',
} as const;

export const QUESTION_MIN = 3;
export const QUESTION_MAX = 300;
export const OPTIONS_MIN = 2;
export const OPTIONS_MAX = 10;
export const OPTION_MAX = 120;
/** The asker picks the closing time: at least this many minutes ahead, at most CLOSES_MAX_DAYS days (the proc allows 91). */
export const CLOSES_MIN_MINUTES = 5;
export const CLOSES_MAX_DAYS = 90;

export type ResultsWhen = 'answered' | 'closed';
export const RESULTS_WHEN: readonly ResultsWhen[] = ['answered', 'closed'];
export type PollKind = 'parent' | 'player' | 'coach' | 'board';
export const POLL_KINDS: readonly PollKind[] = ['parent', 'player', 'coach', 'board'];

const ANNOUNCEMENT_TO_POLL: Record<number, number> = { 117851: 117961, 117852: 117962, 117853: 117963 };

/** PollWriteCheck: the announcements' rule, the codes mapped (117961 nobody to ask, 117962 a coach's own groups, 117963 the targets). */
export const pollMayAsk = (f: WriterFacts, a: Audience, send: boolean): { code: number; role: string } => {
    const r = mayWrite(f, a, send);
    return { code: ANNOUNCEMENT_TO_POLL[r.code] ?? r.code, role: r.role };
};

export interface PollAudienceRow { UserID: number; Kinds: PollKind[]; Via: ViaEntry[]; Push: boolean }

/**
 * PollAudienceFill's twin: resolveAudience (the announcements' ONE audience rule) without the club's typed contacts, without
 * helpers (a helper-only account goes; an account that is also a full guardian or a player keeps only those children), one row
 * per account. Rows sorted by UserID.
 */
export const pollAudience = (w: AudienceWorld, authorUserID: number, a: Audience): PollAudienceRow[] => {
    const full = new Set(w.guardians.filter((g) => g.Level === 'full').map((g) => `${String(g.ChildPersonID)}:${String(g.AdultUserID)}`));
    const own = new Set(w.personAccounts.map((p) => `${String(p.PersonID)}:${String(p.UserID)}`));
    const out: PollAudienceRow[] = [];
    for (const r of resolveAudience(w, authorUserID, a, false)) {
        if (r.UserID === 0) continue;
        const kinds = r.Kinds.filter((k): k is PollKind => (POLL_KINDS as readonly string[]).includes(k));
        if (kinds.length === 0) continue;
        const via = r.Via.filter((v) => (v.Relation === 'self' && own.has(`${String(v.PersonID)}:${String(r.UserID)}`))
            || (kinds.includes('parent') && full.has(`${String(v.PersonID)}:${String(r.UserID)}`)));
        out.push({ UserID: r.UserID, Kinds: kinds, Via: via, Push: r.Push });
    }
    return out.sort((x, y) => x.UserID - y.UserID);
};

// ---------------------------------------------------------------------------------------------------------------------
// THE BODY OF A NEW POLL (the controller, before the proc)
// ---------------------------------------------------------------------------------------------------------------------

export const questionOk = (q: unknown): boolean =>
    typeof q === 'string' && q.trim().length >= QUESTION_MIN && q.trim().length <= QUESTION_MAX && !/[\r\n]/.test(q);

/** 2..10 options, each 1..120 characters once trimmed and on one line, no two alike (case folded). */
export const optionsOk = (opts: unknown): boolean => {
    if (!Array.isArray(opts) || opts.length < OPTIONS_MIN || opts.length > OPTIONS_MAX) return false;
    const seen = new Set<string>();
    for (const o of opts) {
        if (typeof o !== 'string') return false;
        const t = o.trim();
        if (t.length < 1 || t.length > OPTION_MAX || /[\r\n]/.test(t)) return false;
        const k = t.toLocaleLowerCase('hr');
        if (seen.has(k)) return false;
        seen.add(k);
    }
    return true;
};

/**
 * The closing time as the proc takes it ('YYYY-MM-DD HH:MM:SS', UTC), or null when it is not an instant between
 * now + CLOSES_MIN_MINUTES and now + CLOSES_MAX_DAYS days (117971).
 */
export const closesAtUtc = (iso: unknown, now: Date = new Date()): string | null => {
    if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/.test(iso.trim())) return null;
    const t = new Date(iso.trim());
    if (Number.isNaN(t.getTime())) return null;
    const ms = t.getTime() - now.getTime();
    if (ms < CLOSES_MIN_MINUTES * 60_000 || ms > CLOSES_MAX_DAYS * 86_400_000) return null;
    return t.toISOString().slice(0, 19).replace('T', ' ');
};

// ---------------------------------------------------------------------------------------------------------------------
// STATE, RESULTS, ANSWERS (PollAccess, PollGet, PollAnswerSet)
// ---------------------------------------------------------------------------------------------------------------------

/** Closed by hand, or its time has passed (PollAccess's _IsClosed). */
export const pollClosed = (p: { ClosedAt?: string | null; ClosesAt: string }, now: Date = new Date()): boolean =>
    Boolean(p.ClosedAt) || new Date(p.ClosesAt).getTime() <= now.getTime();

export interface PollAccessFacts {
    isRecipient: boolean;
    /** The author while still asking in the club (president / secretary / coach / team manager role), or the president / secretary. */
    isManager: boolean;
}
/** PollAccess: read = a recipient or a manager; manage (close, the names of a named poll, the Excel) = a manager. */
export const pollAccess = (f: PollAccessFacts): { read: boolean; manage: boolean } => ({ read: f.isRecipient || f.isManager, manage: f.isManager });

/** PollGet's ResultsVisible: a manager always; a recipient once closed, or -- "after answering" -- once they have answered. */
export const resultsVisible = (f: { isManager: boolean; isClosed: boolean; resultsWhen: ResultsWhen; answered: boolean }): boolean =>
    f.isManager || f.isClosed || (f.resultsWhen === 'answered' && f.answered);

/** May the caller see who chose what? A manager of a NAMED poll only -- never for an anonymous one. */
export const namesVisible = (f: { isManager: boolean; anonymous: boolean }): boolean => f.isManager && !f.anonymous;

/**
 * PollAnswerSet's checks in its order: not a recipient 117966, answered 117969, closed 117968, the club's status (ClubWriteCheck's
 * code), the options 117970 (at least one, every one of this poll, exactly one for a single-answer poll).
 */
export const answerCode = (f: {
    isRecipient: boolean; answered: boolean; closed: boolean; writeCode: number; multiple: boolean;
    pollOptionIDs: readonly number[]; chosen: readonly number[];
}): number => {
    if (!f.isRecipient) return 117966;
    if (f.answered) return 117969;
    if (f.closed) return 117968;
    if (f.writeCode !== 0) return f.writeCode;
    const chosen = [...new Set(f.chosen)];
    if (chosen.length === 0 || chosen.length !== f.chosen.length || chosen.some((id) => !f.pollOptionIDs.includes(id))) return 117970;
    if (!f.multiple && chosen.length !== 1) return 117970;
    return 0;
};

/** The alert's text, THE NOTICE FIRST (it is never cut), as ClubPollCreate writes it. */
export const pollAlertText = (langID: number, clubName: string, question: string): string =>
    `${langID === 1 ? POLL_NOTICE.en : POLL_NOTICE.hr} · ${clubName}: ${question.trim()}`.slice(0, 255);

/** Percent of the answers that chose an option (rounded half up; null when nobody answered): the results and the Excel. */
export const optionPercent = (votes: number, answered: number): number | null =>
    (answered > 0 ? Math.floor((200 * votes + answered) / (2 * answered)) : null);
