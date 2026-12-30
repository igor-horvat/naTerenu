/**
 * THE CALL OF A VOTE WITH BALLOTS, checked in the console before it is sent (task 81; PLAN §4.26 step 1). Pure, so it can be held to
 * the API's own twins (`api/src/modules/core/votes/voteRules.ts` `proposalsRefusal`, `callTimesRefusal`) by
 * `__tests__/voteCall.test.ts`: WHERE THE API WOULD REFUSE (118248, 118230, 118246, 118247), THESE NAME THE RULE, and nowhere else.
 * The proc decides again (ClubVoteCreate).
 */

export type VoteCallKind = 'yes_no' | 'choice' | 'election';

/** A proposal as the console's form holds it: the options one per line, the seats as typed. */
export interface VoteProposalDraft { Title: string; Text: string; Kind: VoteCallKind; Seats: number; Options: string }

export const CALL_LIMITS = {
    proposalsMax: 10, titleMin: 3, titleMax: 200, textMax: 5000, optionsMax: 30, optionMax: 120,
    startMaxDays: 180, endMinHours: 1, endMaxDays: 30,
} as const;

/** The options typed one per line, blank lines left out (what the call sends). */
export const optionLines = (s: string): string[] => s.split('\n').map((x) => x.trim()).filter((x) => x.length > 0);

const len = (s: string): number => [...s].length;

/** What the call sends for each proposal: yes / no with no options and no seats, a choice one seat, an election its seats. */
export function proposalsBody(ps: readonly VoteProposalDraft[]): Array<{ Title: string; Text: string; Kind: VoteCallKind; Seats: number; Options: string[] }> {
    return ps.map((p) => ({
        Title: p.Title.trim(),
        Text: p.Text.trim(),
        Kind: p.Kind,
        Seats: p.Kind === 'election' ? Math.trunc(Number(p.Seats) || 0) : p.Kind === 'choice' ? 1 : 0,
        Options: p.Kind === 'yes_no' ? [] : optionLines(p.Options),
    }));
}

/** Why the proposals cannot be sent (an i18n key and its variables, with the proposal's number), or null: proposalsRefusal's rule. */
export function proposalsProblem(ps: readonly VoteProposalDraft[]): { key: string; vars: Record<string, number> } | null {
    if (ps.length < 1) return { key: 'none', vars: {} };
    if (ps.length > CALL_LIMITS.proposalsMax) return { key: 'tooMany', vars: { n: CALL_LIMITS.proposalsMax } };
    const body = proposalsBody(ps);
    for (let i = 0; i < body.length; i++) {
        const p = body[i] as (typeof body)[number];
        const no = i + 1;
        const n = p.Options.length;
        if (len(p.Title) < CALL_LIMITS.titleMin || len(p.Title) > CALL_LIMITS.titleMax) return { key: 'title', vars: { no, min: CALL_LIMITS.titleMin, max: CALL_LIMITS.titleMax } };
        if (len(p.Text) > CALL_LIMITS.textMax) return { key: 'text', vars: { no, max: CALL_LIMITS.textMax } };
        if (p.Kind === 'choice' && (n < 2 || n > CALL_LIMITS.optionsMax)) return { key: 'choiceOptions', vars: { no, max: CALL_LIMITS.optionsMax } };
        if (p.Kind === 'election' && (n < 1 || n > CALL_LIMITS.optionsMax)) return { key: 'candidates', vars: { no, max: CALL_LIMITS.optionsMax } };
        if (p.Kind === 'election' && (p.Seats < 1 || p.Seats > n)) return { key: 'seats', vars: { no, n } };
        if (p.Options.some((o) => len(o) > CALL_LIMITS.optionMax)) return { key: 'option', vars: { no, max: CALL_LIMITS.optionMax } };
    }
    return null;
}

/** Why the times cannot be sent (an i18n key), or null: callTimesRefusal's rule in its order. */
export function callTimesProblem(startsAt: Date | null, endsAt: Date | null, noticeDays: number, now: Date = new Date()):
    'startMissing' | 'endMissing' | 'startRange' | 'notice' | 'endRange' | null {
    if (!startsAt || Number.isNaN(startsAt.getTime())) return 'startMissing';
    if (!endsAt || Number.isNaN(endsAt.getTime())) return 'endMissing';
    const day = 86_400_000;
    if (startsAt.getTime() <= now.getTime() || startsAt.getTime() > now.getTime() + CALL_LIMITS.startMaxDays * day) return 'startRange';
    if (startsAt.getTime() < now.getTime() + noticeDays * day) return 'notice';
    if (endsAt.getTime() < startsAt.getTime() + CALL_LIMITS.endMinHours * 3_600_000 || endsAt.getTime() > startsAt.getTime() + CALL_LIMITS.endMaxDays * day) return 'endRange';
    return null;
}

/** A blank proposal of the form. */
export const emptyProposal = (kind: VoteCallKind = 'yes_no'): VoteProposalDraft => ({ Title: '', Text: '', Kind: kind, Seats: 1, Options: '' });
