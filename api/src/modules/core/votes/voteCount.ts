/**
 * VOTES 2: THE RESULT OF A VOTE (task 81; PLAN §4.26 step 5) -- pure, no database.
 *
 * The numbers come from the chain's `closed` event (VoteFinishApply: the casts T, the roll's members with the right to vote E, the
 * counts per proposal); THE RULES ARE THE VOTE'S OWN, frozen at the call (Votes.Majority, Votes.Quorum from the confirmed statute).
 * Nothing here runs before the end: the procs give no count before Votes.FinishedAt, to anybody.
 *   QUORUM   none | third T*3 >= E | half T*2 > E | two_thirds T*3 >= 2E. Not met = nothing adopted, nobody elected.
 *   MAJORITY of a yes / no proposal, "for" = F:
 *            votes_cast F > against | present_half F*2 > T | all_half F*2 > E | present_two_thirds F*3 >= 2T | all_two_thirds F*3 >= 2E
 *   BOTH WAYS OF COUNTING are always worked out and shown beside the statute's: OF THOSE WHO VOTED (base T) and OF ALL WITH THE RIGHT
 *   TO VOTE (base E), with the statute's fraction (a half, or two thirds) -- so where a statute is read one way or the other, both
 *   numbers are on the page and in the register.
 *   A CHOICE: the option with the most votes, alone at the top (a tie adopts nothing), with its votes as "for" and the other options'
 *   as "against" against the same rule.
 *   AN ELECTION of N seats: the candidates by votes; the first N that are strictly above the (N+1)th (a tie at the border elects
 *   neither) and meet the rule with their votes as "for" -- for votes_cast against the ballots that picked anybody (cand*2 > B).
 *   A consultation (no statute clause for electronic voting) is counted the same and SAYS IT IS NOT A DECISION (voteNotice first).
 * decisionText is the register's entry (Croatian, as the register), naming the close's hash: an anchor outside the chain.
 * TASK 82, A ROUND OF A SESSION (its close carries `Present`): the quorum and a "present" majority are counted of THOSE PRESENT AND
 * REPRESENTED at the round's opening (P, not those who voted: a member in the room who does not vote counts as present), the casts
 * are the phones' and proxies' plus a secret round's paper ballots, and a secret round's paper totals (PaperCounts) are added to the
 * box's counts. A public round's paper ballots are casts of their own (typed twice at the desk).
 */
import { type Lang, type Majority, type Quorum, MAJORITY_TEXT, MIN_SECRET, QUORUM_TEXT, voteLabel, voteNotice } from './voteRules';

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v ?? 0);
const str = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v as number));

export function quorumMet(q: Quorum, casts: number, eligible: number): boolean {
    if (q === 'third') return casts * 3 >= eligible;
    if (q === 'half') return casts * 2 > eligible;
    if (q === 'two_thirds') return casts * 3 >= 2 * eligible;
    return true;
}

/** The fewest "for" votes that meet the rule (Infinity: none can). */
export function neededFor(m: Majority, against: number, casts: number, eligible: number): number {
    if (m === 'votes_cast') return against + 1;
    if (m === 'present_half') return Math.floor(casts / 2) + 1;
    if (m === 'all_half') return Math.floor(eligible / 2) + 1;
    if (m === 'present_two_thirds') return Math.ceil((2 * casts) / 3);
    return Math.ceil((2 * eligible) / 3);
}
export const majorityMet = (m: Majority, f: number, against: number, casts: number, eligible: number): boolean => {
    if (m === 'votes_cast') return f > against;
    if (m === 'present_half') return f * 2 > casts;
    if (m === 'all_half') return f * 2 > eligible;
    if (m === 'present_two_thirds') return f * 3 >= 2 * casts;
    return f * 3 >= 2 * eligible;
};
const twoThirds = (m: Majority): boolean => m === 'present_two_thirds' || m === 'all_two_thirds';
/** The same fraction counted of those who voted (T) and of all with the right to vote (E). */
function bothWays(m: Majority, f: number, casts: number, eligible: number): { Present: Base; All: Base } {
    const present: Majority = twoThirds(m) ? 'present_two_thirds' : 'present_half';
    const all: Majority = twoThirds(m) ? 'all_two_thirds' : 'all_half';
    return {
        Present: { Base: casts, Needed: neededFor(present, 0, casts, eligible), Met: casts > 0 && majorityMet(present, f, 0, casts, eligible) },
        All: { Base: eligible, Needed: neededFor(all, 0, casts, eligible), Met: eligible > 0 && majorityMet(all, f, 0, casts, eligible) },
    };
}

export interface Base { Base: number; Needed: number; Met: boolean }
export interface OptionResult { OptionID: number; Seq: number; Label: string; Votes: number; Present: Base; All: Base; Won: boolean }
export interface ProposalResult {
    ProposalID: number; Seq: number; Kind: string; Title: string; Seats: number;
    For: number; Against: number; Abstain: number; Picked: number;
    /** a yes / no proposal or a choice: adopted by the statute's rule (and the quorum) */
    Adopted: boolean;
    /** the statute's rule: how many "for" were needed (a choice's winner, a yes / no's for) */
    Needed: number;
    Present: Base; All: Base;
    Options: OptionResult[];
    /** an election: the candidates elected, in order; a tie at the border */
    Elected: number[]; Tie: boolean;
}
export interface VoteResult {
    Casts: number; Eligible: number; TurnoutPermille: number; Quorum: Quorum; QuorumMet: boolean; Majority: Majority;
    Binding: boolean; SmallGroup: boolean; Proposals: ProposalResult[];
    /** task 82: a round of a session -- those present and represented at its opening (the base); null for an electronic vote */
    Round: boolean; Present: number | null; PaperBallots: number;
}

export interface CountInput {
    vote: { Majority: string; Quorum: string; Binding: unknown; Secret: unknown };
    /** the `closed` event's payload (the 'result' set's Payload) */
    payload: string;
    proposals: readonly Row[];
    options: readonly Row[];
}

/** THE RESULT, from the close's numbers and the vote's frozen rules. null = no close yet (or a payload that is not JSON). */
export function voteResult(i: CountInput): VoteResult | null {
    interface Closed { Casts?: unknown; Eligible?: unknown; Counts?: unknown; Present?: unknown; PaperBallots?: unknown; PaperCounts?: unknown }
    let parsed: unknown = null;
    try { parsed = JSON.parse(i.payload); } catch { return null; }
    if (!parsed || typeof parsed !== 'object') return null;
    const p = parsed as Closed;
    const round = p.Present !== undefined && p.Present !== null;
    const paperBallots = round ? num(p.PaperBallots) : 0;
    const casts = num(p.Casts) + paperBallots;
    const present = round ? num(p.Present) : null;
    const T = present ?? casts;
    const E = num(p.Eligible);
    const m = (i.vote.Majority || 'present_half') as Majority;
    const q = (i.vote.Quorum || 'none') as Quorum;
    const counts = new Map<string, number>();
    const add = (rows: unknown): void => {
        for (const r of Array.isArray(rows) ? (rows as unknown[][]) : []) {
            const k = `${num(r[0])}:${str(r[1])}:${num(r[2])}`;
            counts.set(k, (counts.get(k) ?? 0) + num(r[3]));
        }
    };
    add(p.Counts);
    if (round) add(p.PaperCounts);
    const c = (pid: number, a: string, o = 0): number => counts.get(`${pid}:${a}:${o}`) ?? 0;
    const qMet = quorumMet(q, T, E);
    const proposals = [...i.proposals].sort((a, b) => num(a['Seq']) - num(b['Seq'])).map((pr): ProposalResult => {
        const pid = num(pr['ProposalID']);
        const kind = str(pr['Kind']);
        const seats = Math.max(1, num(pr['Seats']));
        const abstain = c(pid, 'abstain');
        const picked = c(pid, 'option');
        const opts = i.options.filter((o) => num(o['ProposalID']) === pid).sort((a, b) => num(a['Seq']) - num(b['Seq']))
            .map((o) => ({ OptionID: num(o['OptionID']), Seq: num(o['Seq']), Label: str(o['Label']), Votes: c(pid, 'pick', num(o['OptionID'])) }));
        const totalPicks = opts.reduce((s, o) => s + o.Votes, 0);
        const base: Omit<ProposalResult, 'Adopted' | 'Needed' | 'Present' | 'All' | 'Options' | 'Elected' | 'Tie' | 'For' | 'Against'> = {
            ProposalID: pid, Seq: num(pr['Seq']), Kind: kind, Title: str(pr['Title']), Seats: seats, Abstain: abstain, Picked: picked,
        };
        if (kind === 'yes_no') {
            const f = c(pid, 'for');
            const a = c(pid, 'against');
            return {
                ...base, For: f, Against: a, Adopted: qMet && majorityMet(m, f, a, T, E), Needed: neededFor(m, a, T, E), ...bothWays(m, f, T, E),
                Options: [], Elected: [], Tie: false,
            };
        }
        if (kind === 'choice') {
            const sorted = [...opts].sort((x, y) => y.Votes - x.Votes);
            const top = sorted[0];
            const alone = !!top && top.Votes > 0 && (sorted[1]?.Votes ?? -1) < top.Votes;
            const against = top ? totalPicks - top.Votes : 0;
            const won = alone && qMet && majorityMet(m, top.Votes, against, T, E);
            const options = opts.map((o) => ({ ...o, ...bothWays(m, o.Votes, T, E), Won: won && o.OptionID === top.OptionID }));
            const topWays = bothWays(m, top?.Votes ?? 0, T, E);
            return {
                ...base, For: top?.Votes ?? 0, Against: against, Adopted: won, Needed: neededFor(m, against, T, E), ...topWays,
                Options: options, Elected: [], Tie: !!top && !alone && top.Votes > 0,
            };
        }
        // an election
        const sorted = [...opts].sort((x, y) => y.Votes - x.Votes || x.Seq - y.Seq);
        const border = sorted[seats]?.Votes ?? -1;
        const meets = (v: number): boolean => (m === 'votes_cast' ? v * 2 > picked : majorityMet(m, v, 0, T, E));
        const elected = qMet ? sorted.slice(0, seats).filter((o) => o.Votes > border && o.Votes > 0 && meets(o.Votes)).map((o) => o.OptionID) : [];
        const tie = sorted.length > seats && (sorted[seats - 1]?.Votes ?? -1) === border && border > 0;
        const options = opts.map((o) => ({ ...o, ...bothWays(m, o.Votes, T, E), Won: elected.includes(o.OptionID) }));
        return {
            ...base, For: 0, Against: 0, Adopted: elected.length > 0, Needed: m === 'votes_cast' ? Math.floor(picked / 2) + 1 : neededFor(m, 0, T, E),
            Present: { Base: T, Needed: 0, Met: false }, All: { Base: E, Needed: 0, Met: false },
            Options: options, Elected: elected, Tie: tie,
        };
    });
    return {
        Casts: casts, Eligible: E, TurnoutPermille: E > 0 ? Math.round((casts * 1000) / E) : 0, Quorum: q, QuorumMet: qMet, Majority: m,
        Binding: num(i.vote.Binding) === 1, SmallGroup: num(i.vote.Secret) === 1 && E < MIN_SECRET, Proposals: proposals,
        Round: round, Present: present, PaperBallots: paperBallots,
    };
}

/** "62,5 %" / "62.5%" */
export const turnoutText = (permille: number, lang: Lang): string =>
    lang === 'en' ? `${(permille / 10).toFixed(1)}%` : `${(permille / 10).toFixed(1).replace('.', ',')} %`;

const optionLabel = (r: ProposalResult, id: number): string => r.Options.find((o) => o.OptionID === id)?.Label ?? `#${id}`;

/** A proposal's result in one or two lines (the register, the console, the app). */
export function proposalLines(r: ProposalResult, res: VoteResult, lang: Lang): string[] {
    const en = lang === 'en';
    const head = `${r.Seq}. ${r.Title}`;
    const of = res.Round ? (en ? 'Of those present and represented' : 'Od prisutnih i zastupanih') : (en ? 'Of those who voted' : 'Od onih koji su glasovali');
    const ways = (b: { Present: Base; All: Base }, f: number): string => (en
        ? `${of}: ${f} of ${b.Present.Base} (needed ${b.Present.Needed}). Of all with the right to vote: ${f} of ${b.All.Base} (needed ${b.All.Needed}).`
        : `${of}: ${f} od ${b.Present.Base} (potrebno ${b.Present.Needed}). Od svih s pravom glasa: ${f} od ${b.All.Base} (potrebno ${b.All.Needed}).`);
    const verdict = (yes: boolean): string => {
        if (!res.QuorumMet) return en ? 'No quorum: not adopted.' : 'Nema kvoruma: nije prihvaćeno.';
        if (!res.Binding) return yes ? (en ? 'Would be adopted (a consultation).' : 'Bilo bi prihvaćeno (savjetovanje).') : (en ? 'Would not be adopted (a consultation).' : 'Ne bi bilo prihvaćeno (savjetovanje).');
        return yes ? (en ? 'Adopted.' : 'Prihvaćeno.') : (en ? 'Not adopted.' : 'Nije prihvaćeno.');
    };
    if (r.Kind === 'yes_no') {
        return [
            `${head}: ${en ? 'for' : 'za'} ${r.For}, ${en ? 'against' : 'protiv'} ${r.Against}, ${en ? 'abstained' : 'suzdržano'} ${r.Abstain}. ${verdict(r.Adopted)}`,
            ways(r, r.For),
        ];
    }
    const list = r.Options.map((o) => `${o.Label} ${o.Votes}`).join(', ');
    if (r.Kind === 'choice') {
        const won = r.Options.find((o) => o.Won);
        const what = won ? `${en ? 'Chosen' : 'Odabrano'}: ${won.Label}. ` : r.Tie ? (en ? 'A tie at the top: nothing chosen. ' : 'Izjednačeno na vrhu: ništa nije odabrano. ') : '';
        return [`${head}: ${list}; ${en ? 'abstained' : 'suzdržano'} ${r.Abstain}. ${what}${verdict(!!won)}`, won ? ways(won, won.Votes) : ''].filter(Boolean);
    }
    const names = r.Elected.map((id) => optionLabel(r, id)).join(', ');
    const tie = r.Tie ? (en ? ' A tie at the last seat: that seat is not filled.' : ' Izjednačeno za posljednje mjesto: to mjesto nije popunjeno.') : '';
    const who = !res.QuorumMet ? (en ? 'No quorum: nobody elected.' : 'Nema kvoruma: nitko nije izabran.')
        : names ? `${en ? (res.Binding ? 'Elected' : 'Would be elected') : (res.Binding ? 'Izabrani' : 'Bili bi izabrani')}: ${names}.` : (en ? 'Nobody elected.' : 'Nitko nije izabran.');
    return [`${head} (${en ? 'seats' : 'mjesta'}: ${r.Seats}): ${list}; ${en ? 'abstained' : 'suzdržano'} ${r.Abstain}. ${who}${tie}`];
}

/** The head lines: turnout, quorum, the rule. */
export function resultHead(res: VoteResult, lang: Lang): string[] {
    const en = lang === 'en';
    const paper = res.PaperBallots > 0 ? (en ? `, of them ${res.PaperBallots} on paper` : `, od toga ${res.PaperBallots} na papiru`) : '';
    return [
        res.Round
            ? (en ? `With the right to vote: ${res.Eligible}; present and represented: ${res.Present ?? 0}; voted: ${res.Casts}${paper}.`
                : `S pravom glasa: ${res.Eligible}; prisutni i zastupani: ${res.Present ?? 0}; glasovalo: ${res.Casts}${paper}.`)
            : en ? `With the right to vote: ${res.Eligible}; voted: ${res.Casts} (${turnoutText(res.TurnoutPermille, lang)}).`
                : `S pravom glasa: ${res.Eligible}; glasovalo: ${res.Casts} (${turnoutText(res.TurnoutPermille, lang)}).`,
        en ? `Quorum (${QUORUM_TEXT.en[res.Quorum]}): ${res.QuorumMet ? 'met' : 'NOT met'}.`
            : `Kvorum (${QUORUM_TEXT.hr[res.Quorum]}): ${res.QuorumMet ? 'ispunjen' : 'NIJE ispunjen'}.`,
        en ? `The statute's majority: ${MAJORITY_TEXT.en[res.Majority]}.` : `Većina prema statutu: ${MAJORITY_TEXT.hr[res.Majority]}.`,
    ];
}

/**
 * THE REGISTER'S ENTRY (VoteDecisionEnter's _Text): the notice first for a consultation, the vote's number and end, the head lines,
 * each proposal, and THE CLOSE'S HASH -- the register is never edited, so the chain's close is kept outside the chain.
 */
export function decisionText(v: Row, res: VoteResult, closedHash: string, finishedLocal: string): string {
    const lines: string[] = [];
    if (!res.Binding) lines.push(voteNotice({ Binding: 0, Body: str(v['Body']), EVoteArticle: '' }, 'hr'));
    lines.push(str(v['Mode']) === 'round'
        ? `Glasanje na sjednici ${voteLabel(v['No'], v['Year'])}, točka ${num(v['ItemSeq'])}, krug ${num(v['RoundNo'])}, završeno ${finishedLocal}.`
        : `Elektroničko glasanje ${voteLabel(v['No'], v['Year'])}, završeno ${finishedLocal}.`);
    lines.push(...resultHead(res, 'hr'));
    if (res.SmallGroup) lines.push(`Tajno glasanje s manje od ${MIN_SECRET} osoba s pravom glasa: tajnost se ne može jamčiti.`);
    lines.push('');
    for (const r of res.Proposals) lines.push(...proposalLines(r, res, 'hr'));
    lines.push('');
    lines.push(`Otisak zatvaranja glasanja (SHA-256): ${closedHash}`);
    return lines.join('\n');
}
