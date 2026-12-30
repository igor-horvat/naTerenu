/**
 * VOTES 3: A SESSION IN THE ROOM AND ONLINE (task 82; PLAN §4.27) -- pure, no database.
 *
 * A session (Votes.Mode 'session': skupština, upravni odbor) is the agenda, its call with the notice period, who is present (in
 * the room by the card or by hand, online, represented by a proxy) and its ROUNDS: each item that decides is put to a vote of a
 * few minutes (Votes.Mode 'round', a vote of its own with task 81's chain); those without a phone vote on paper at the desk, typed
 * by two people (a secret round: only the totals). The procs decide everything; this file is what the API, the console and the
 * app work out around them, each the twin of a proc where one exists:
 *   - sessionQuorumMet    = AssemblyRoundOpen's / AssemblyGet's quorum of those present and represented (voteCount.quorumMet)
 *   - tieOutcome          the statute's rule for a tie (TieRule: not adopted | a repeated round, at most MAX_ROUNDS | the chair)
 *   - paperTotalsToCounts the desk's typed totals as VoteCountFill's counts; paperTotalsProblem = AssemblyPaperTotals' 118281
 *   - itemResults         every item's rounds counted (voteCount.voteResult) and the item's outcome (its last round)
 *   - filingsFor          WHAT MUST GO TO THE COUNTY OFFICE (Zakon o udrugama čl. 19, 27): the list AssemblyMinutesLock keeps
 *   - minutesDraft        the minutes' text the app drafts for the recorder (Croatian, as the register)
 * The chain's check of a session and of a round is voteChain.ts (verifySession, the round's part of verifyChain).
 */
import { type Quorum, TIE_RULES, type TieRule, voteLabel } from './voteRules';
import { type ProposalResult, type VoteResult, proposalLines, quorumMet, resultHead, voteResult } from './voteCount';

export { auditSetsOf } from './voteChain';

type Row = Record<string, unknown>;
const num = (v: unknown): number => Number(v ?? 0);
const str = (v: unknown): string => (v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v as number));

export { TIE_RULES, type TieRule, WAIT_QUORUMS } from './voteRules';
/** At most three rounds of one item (the first and two repeats; AssemblyRoundOpen's 118276). */
export const MAX_ROUNDS = 3;
export const ROUND_MINUTES = { min: 1, max: 30, default: 3 } as const;
export const ROUND_REASONS = ['first', 'tie', 'again'] as const;
export const VIAS = ['room', 'online', 'proxy'] as const;
export const ATTEND_METHODS = ['card', 'hand', 'self'] as const;
export const FILING_KINDS = ['minutes', 'statute', 'representatives'] as const;
export type FilingKind = (typeof FILING_KINDS)[number];
/** Zakon o udrugama (NN 74/14, 70/17, 98/19, 151/22): a change of the statute and of those who represent within 60 days. */
export const FILING_DAYS = 60;
export const FILING_ARTICLE: Record<FilingKind, string> = {
    minutes: 'Zakon o udrugama, čl. 19. st. 1. podst. 4.',
    statute: 'Zakon o udrugama, čl. 27. st. 1., 3. i 4.',
    representatives: 'Zakon o udrugama, čl. 27. st. 1., 3. i 4.',
};
export const FILING_TEXT: Record<FilingKind, { hr: string; en: string }> = {
    minutes: {
        hr: 'Zapisnik s redovne sjednice skupštine dostaviti nadležnom upravnom tijelu županije (Grada Zagreba) koje vodi registar udruga (rok nije propisan).',
        en: 'Send the regular assembly\'s minutes to the county\'s (Zagreb\'s) office that keeps the register of associations (no deadline set by the law).',
    },
    statute: {
        hr: 'Zahtjev za upis promjene statuta s odlukom, zapisnikom i novim tekstom statuta, u roku od 60 dana.',
        en: 'The request to register the change of the statute, with the decision, the minutes and the new text, within 60 days.',
    },
    representatives: {
        hr: 'Zahtjev za upis promjene osoba ovlaštenih za zastupanje, sa zapisnikom i njihovim izjavama, u roku od 60 dana.',
        en: 'The request to register the persons authorised to represent, with the minutes and their statements, within 60 days.',
    },
};

/** The quorum of a session counted of those present and represented now (AssemblyGet's `live`, AssemblyRoundOpen's 118274). */
export const sessionQuorumMet = (q: Quorum, present: number, eligible: number): boolean => present > 0 && quorumMet(q, present, eligible);

/** The quorum that holds now: the body's, or the statute's lower one once its wait is over (AssemblyGet, AssemblyRoundOpen). */
export function quorumNow(a: { Quorum: string; WaitQuorum: string; WaitMinutes: number; WaitStartedAt: string | null }, now: Date): { quorum: Quorum; reduced: boolean } {
    const started = a.WaitStartedAt ? Date.parse(a.WaitStartedAt) : NaN;
    const over = !Number.isNaN(started) && a.WaitMinutes > 0 && started + a.WaitMinutes * 60_000 <= now.getTime();
    return over ? { quorum: (a.WaitQuorum || 'none') as Quorum, reduced: true } : { quorum: (a.Quorum || 'none') as Quorum, reduced: false };
}

export interface TieInput { tieRule: string; secret: number | boolean; kind: string; seats: number; roundNo: number }
export interface TieOutcome {
    /** none = no tie; not_adopted = the statute's rule (or the rounds are used up); repeat = a new round of the tied; chair = the chair decides */
    outcome: 'none' | 'not_adopted' | 'repeat' | 'chair';
    /** a repeated round's options (the tied at the top of a choice, the tied at the border of an election); [] for yes / no */
    options: string[];
    /** the seats still to fill (an election); 1 otherwise */
    seats: number;
}

/** Is this result a tie (yes / no: as many for as against; a choice: two at the top; an election: at the last seat)? */
export function isTie(r: ProposalResult | null | undefined): boolean {
    if (!r) return false;
    if (r.Kind === 'yes_no') return r.For > 0 && r.For === r.Against && !r.Adopted;
    return r.Tie;
}

/**
 * THE STATUTE'S RULE FOR A TIE (Assemblies.TieRule, copied from the statute at the call): `not_adopted` -- nothing is adopted;
 * `repeat` -- a new round of the tied only (MAX_ROUNDS in all: the last one tied is not adopted); `chair` -- the chair's vote decides,
 * which only a PUBLIC round can show (a secret one is repeated instead, as AssemblyRoundOpen allows a 'tie' round for it).
 */
export function tieOutcome(i: TieInput, r: ProposalResult | null | undefined): TieOutcome {
    const seats = Math.max(1, num(i.seats));
    if (!r || !isTie(r)) return { outcome: 'none', options: [], seats };
    const secret = i.secret === true || num(i.secret) === 1;
    const rule = (TIE_RULES as readonly string[]).includes(i.tieRule) ? (i.tieRule as TieRule) : 'not_adopted';
    if (rule === 'not_adopted') return { outcome: 'not_adopted', options: [], seats };
    if (rule === 'chair' && !secret) return { outcome: 'chair', options: [], seats };
    if (num(i.roundNo) >= MAX_ROUNDS) return { outcome: 'not_adopted', options: [], seats };
    if (r.Kind === 'yes_no') return { outcome: 'repeat', options: [], seats: 1 };
    if (r.Kind === 'choice') {
        const top = Math.max(...r.Options.map((o) => o.Votes));
        return { outcome: 'repeat', options: r.Options.filter((o) => o.Votes === top).map((o) => o.Label), seats: 1 };
    }
    // an election: the elected stay elected; the tied at the border compete for the seats left
    const sorted = [...r.Options].sort((a, b) => b.Votes - a.Votes || a.Seq - b.Seq);
    const border = sorted[Math.min(seats, sorted.length) - 1]?.Votes ?? 0;
    return {
        outcome: 'repeat',
        options: r.Options.filter((o) => o.Votes === border && !r.Elected.includes(o.OptionID)).map((o) => o.Label),
        seats: Math.max(1, seats - r.Elected.length),
    };
}

/** A round that did not decide and may be put again (a choice or an election with nobody over the rule; not yes / no). */
export function againAllowed(kind: string, roundNo: number, adopted: boolean): boolean {
    return kind !== 'yes_no' && !adopted && roundNo < MAX_ROUNDS;
}

export interface PaperTotals {
    /** valid ballots (the box's count less the invalid) */
    valid: number;
    abstain: number;
    /** yes / no */
    for?: number;
    against?: number;
    /** a choice or an election: votes per OptionID */
    picks?: Record<number, number>;
}
export type CountRow = [number, string, number, number];

/** The desk's typed totals as VoteCountFill's counts ([ProposalID, Answer, OptionID, Votes]): what AssemblyPaperTotals takes. */
export function paperTotalsToCounts(p: { kind: string; proposalID: number; options: readonly number[] }, t: PaperTotals): CountRow[] {
    const pid = num(p.proposalID);
    if (p.kind === 'yes_no') {
        return [[pid, 'abstain', 0, num(t.abstain)], [pid, 'against', 0, num(t.against)], [pid, 'for', 0, num(t.for)]];
    }
    const out: CountRow[] = [[pid, 'abstain', 0, num(t.abstain)], [pid, 'option', 0, Math.max(0, num(t.valid) - num(t.abstain))]];
    for (const o of p.options) out.push([pid, 'pick', num(o), num(t.picks?.[o])]);
    return out;
}

/**
 * AssemblyPaperTotals' 118281, the same rules: the ballots at most the paper voters, the invalid at most the ballots; yes / no:
 * for + against + abstain = valid; a choice: one pick per ballot that picked; an election: each candidate at most once per
 * ballot, at most `seats` picks per ballot, at least one. null = it adds up.
 */
export function paperTotalsProblem(kind: string, seats: number, ballots: number, invalid: number, paperVoters: number, counts: readonly CountRow[]): '118281' | null {
    if (ballots < invalid || ballots > paperVoters || ballots < 0 || invalid < 0) return '118281';
    if (counts.some((c) => c[3] < 0)) return '118281';
    const keys = counts.map((c) => `${c[1]}:${c[2]}`);
    if (new Set(keys).size !== keys.length) return '118281';
    const sum = (a: string): number => counts.filter((c) => c[1] === a).reduce((s, c) => s + c[3], 0);
    const valid = ballots - invalid;
    if (kind === 'yes_no') return sum('for') + sum('against') + sum('abstain') === valid ? null : '118281';
    const opt = sum('option');
    const picks = sum('pick');
    const maxPick = Math.max(0, ...counts.filter((c) => c[1] === 'pick').map((c) => c[3]));
    if (opt + sum('abstain') !== valid) return '118281';
    if (kind === 'choice') return picks === opt ? null : '118281';
    return maxPick > opt || picks > opt * Math.max(1, seats) || picks < opt ? '118281' : null;
}

export interface RoundResult {
    VoteID: number; ItemID: number; ItemSeq: number; RoundNo: number; Reason: string; Secret: boolean; Finished: boolean;
    ClosedHash: string; Result: VoteResult | null; Proposal: ProposalResult | null; ChairAnswer: string;
}
export interface ItemResult {
    ItemID: number; Seq: number; Title: string; Text: string; Decides: boolean; TypeCode: string; Kind: string; Represents: boolean;
    Rounds: RoundResult[];
    /** the last counted round decides the item */
    Last: RoundResult | null;
    Adopted: boolean;
    /** the chair's public vote broke a tie (TieRule chair): the item is adopted when the chair voted for */
    ByChair: boolean;
}

/** Every item with its rounds counted, from AssemblyGet's sets (items, rounds, roundProposals, roundOptions). */
export function itemResults(sets: { items: readonly Row[]; rounds: readonly Row[]; roundProposals: readonly Row[]; roundOptions: readonly Row[] }, tieRule = 'not_adopted'): ItemResult[] {
    return [...sets.items].sort((a, b) => num(a['Seq']) - num(b['Seq'])).map((i): ItemResult => {
        const itemID = num(i['ItemID']);
        const rounds = sets.rounds.filter((r) => num(r['ItemID']) === itemID).sort((a, b) => num(a['RoundNo']) - num(b['RoundNo'])).map((r): RoundResult => {
            const vid = num(r['VoteID']);
            const proposals = sets.roundProposals.filter((p) => num(p['VoteID']) === vid);
            const options = sets.roundOptions.filter((o) => num(o['VoteID']) === vid);
            const payload = str(r['ClosedPayload']);
            const res = payload ? voteResult({ vote: { Majority: str(r['Majority']), Quorum: str(r['Quorum']), Binding: r['Binding'] ?? 1, Secret: r['Secret'] }, payload, proposals, options }) : null;
            return {
                VoteID: vid, ItemID: itemID, ItemSeq: num(r['ItemSeq']), RoundNo: num(r['RoundNo']), Reason: str(r['Reason']), Secret: num(r['Secret']) === 1,
                Finished: !!str(r['FinishedAt']), ClosedHash: str(r['ClosedHash']), Result: res, Proposal: res?.Proposals[0] ?? null, ChairAnswer: str(r['ChairAnswer']),
            };
        });
        const counted = rounds.filter((r) => r.Finished && r.Proposal);
        const last = counted[counted.length - 1] ?? null;
        const p = last?.Proposal ?? null;
        const byChair = !!p && tieRule === 'chair' && !last?.Secret && p.Kind === 'yes_no' && isTie(p) && !!last?.Result?.QuorumMet;
        const adopted = !!p && (p.Adopted || (byChair && last?.ChairAnswer === 'for'));
        return {
            ItemID: itemID, Seq: num(i['Seq']), Title: str(i['Title']), Text: str(i['Text']), Decides: num(i['Decides']) === 1, TypeCode: str(i['TypeCode']),
            Kind: str(i['Kind']), Represents: num(i['Represents']) === 1, Rounds: rounds, Last: last, Adopted: adopted, ByChair: byChair,
        };
    });
}

export interface Filing { Kind: FilingKind; ItemID: number | null; Article: string; DueOn: string | null }

const plusDays = (day: string, n: number): string => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
};

/**
 * WHAT MUST GO TO THE COUNTY OFFICE after this session (Zakon o udrugama): the regular assembly's minutes (čl. 19. st. 1. podst. 4.,
 * no deadline); an ADOPTED change of the statute and an election of the persons authorised to represent (also a re-election:
 * čl. 27. st. 1.), each within 60 days of the decision (čl. 27. st. 4.) with the minutes and the attachments of st. 3. A list to do:
 * the app sends nothing anywhere.
 */
export function filingsFor(i: { regular: number | boolean; sessionDay: string; items: readonly Row[]; adopted: readonly { ItemID: number; Adopted: boolean }[] }): Filing[] {
    const out: Filing[] = [];
    if (i.regular === true || num(i.regular) === 1) out.push({ Kind: 'minutes', ItemID: null, Article: FILING_ARTICLE.minutes, DueOn: null });
    const adopted = new Set(i.adopted.filter((a) => a.Adopted).map((a) => num(a.ItemID)));
    const due = /^\d{4}-\d{2}-\d{2}$/.test(i.sessionDay) ? plusDays(i.sessionDay, FILING_DAYS) : null;
    for (const it of [...i.items].sort((a, b) => num(a['Seq']) - num(b['Seq']))) {
        const id = num(it['ItemID']);
        if (!adopted.has(id) || num(it['Decides']) !== 1) continue;
        if (str(it['TypeCode']) === 'statute_change') out.push({ Kind: 'statute', ItemID: id, Article: FILING_ARTICLE.statute, DueOn: due });
        if (num(it['Represents']) === 1) out.push({ Kind: 'representatives', ItemID: id, Article: FILING_ARTICLE.representatives, DueOn: due });
    }
    return out;
}

const zagreb = (iso: string, withTime = true): string => {
    const at = new Date(iso);
    if (!iso || Number.isNaN(at.getTime())) return '';
    const f = new Intl.DateTimeFormat('hr-HR', { timeZone: 'Europe/Zagreb', day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
        .formatToParts(at).reduce<Record<string, string>>((m, x) => ({ ...m, [x.type]: x.value }), {});
    return withTime ? `${f['day']}. ${f['month']}. ${f['year']}. u ${f['hour']}:${f['minute']}` : `${f['day']}. ${f['month']}. ${f['year']}.`;
};
export const zagrebDayOf = (iso: string): string => {
    const at = new Date(iso);
    if (!iso || Number.isNaN(at.getTime())) return '';
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zagreb', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
};

const BODY_GEN: Record<string, string> = { assembly: 'Skupštine', board: 'Upravnog odbora', supervisory: 'Nadzornog odbora' };

/** What a round's result says in the minutes, as the register says it (voteCount.proposalLines), with the round's numbers. */
function roundLines(r: RoundResult): string[] {
    if (!r.Result || !r.Proposal) return [`Krug ${r.RoundNo}: nije prebrojan.`];
    const head = resultHead(r.Result, 'hr').slice(0, 2).join(' ');
    const lines = proposalLines(r.Proposal, r.Result, 'hr').map((l) => l.replace(/^\d+\.\s/, ''));
    return [`Krug ${r.RoundNo}${r.Secret ? ' (tajno)' : ''}: ${head}`, ...lines, `Otisak zatvaranja kruga (SHA-256): ${r.ClosedHash}`];
}

/**
 * THE MINUTES' DRAFT (the recorder edits it, it is signed by hand and its scan kept; then locked): the time and place, the chair,
 * the recorder and the verifiers, who was present in numbers (the list is the PDF's attachment), each item with its text, every
 * round's result and the decision. From AssemblyGet's sets; Croatian, as the register.
 */
export function minutesDraft(sets: Record<string, readonly Row[]>): string {
    const s = sets['session']?.[0] ?? {};
    const items = itemResults({ items: sets['items'] ?? [], rounds: sets['rounds'] ?? [], roundProposals: sets['roundProposals'] ?? [], roundOptions: sets['roundOptions'] ?? [] },
        str(s['TieRule']));
    const att = sets['attendance'] ?? [];
    const proxies = (sets['proxies'] ?? []).filter((p) => str(p['Status']) === 'active');
    const inRoom = att.filter((a) => str(a['Via']) === 'room').length;
    const online = att.filter((a) => str(a['Via']) === 'online').length;
    const eligible = num(s['RollEligible']);
    const lines: string[] = [];
    lines.push(`ZAPISNIK`);
    lines.push(`sa ${num(s['Regular']) === 1 ? 'redovne' : 'izvanredne'} sjednice ${BODY_GEN[str(s['Body'])] ?? str(s['Body'])} ${str(s['ClubLegalName']) || str(s['ClubName'])}`);
    lines.push(`${str(s['Title'])} (${voteLabel(s['No'], s['Year'])})`);
    lines.push('');
    lines.push(`Vrijeme: ${zagreb(str(s['OpenedAt']) || str(s['StartsAt']))}${str(s['FinishedAt']) ? `, završeno ${zagreb(str(s['FinishedAt']))}` : ''}.`);
    lines.push(`Mjesto: ${str(s['Place'])}${num(s['Remote']) === 1 ? '; dio članova sudjeluje na daljinu' : ''}.`);
    lines.push(`Predsjedavajući: ${str(s['ChairName']) || '-'}. Zapisničar: ${str(s['RecorderName']) || '-'}. Ovjerovitelji: ${[str(s['Verifier1Name']), str(s['Verifier2Name'])].filter(Boolean).join(', ') || '-'}.`);
    lines.push(`Prisutni: ${inRoom + online + proxies.length} od ${eligible} članova s pravom glasa (u dvorani ${inRoom}, na daljinu ${online}, po punomoći ${proxies.length}). Popis prisutnih u prilogu.`);
    if (str(s['WaitStartedAt'])) lines.push(`Kvorum nije bio postignut na početku; prema statutu čekalo se ${num(s['WaitMinutes'])} minuta.`);
    lines.push('');
    lines.push('Dnevni red:');
    for (const it of items) lines.push(`${it.Seq}. ${it.Title}`);
    for (const it of items) {
        lines.push('');
        lines.push(`Točka ${it.Seq}. ${it.Title}`);
        if (it.Text) lines.push(it.Text);
        if (!it.Decides) { lines.push('Bez glasanja.'); continue; }
        if (!it.Rounds.length) { lines.push('O točki se nije glasovalo.'); continue; }
        for (const r of it.Rounds) lines.push(...roundLines(r));
        if (it.ByChair) lines.push(`Glasovi su bili podijeljeni; prema statutu odlučio je glas predsjedavajućeg (${it.Adopted ? 'za' : 'protiv'}).`);
        lines.push(`Odluka: ${it.Adopted ? 'prihvaćeno' : 'nije prihvaćeno'}.`);
    }
    if (str(s['PostponeReason'])) { lines.push(''); lines.push(`Sjednica je odgođena: ${str(s['PostponeReason'])}`); }
    lines.push('');
    lines.push(`Zapisničar: ____________________    Predsjedavajući: ____________________`);
    lines.push(`Ovjerovitelji: ____________________    ____________________`);
    return lines.join('\n');
}

/** The Zagreb day of the session (the filings' 60 days run from it). */
export const sessionDayOf = (s: Row): string => zagrebDayOf(str(s['OpenedAt']) || str(s['StartsAt']));
export const zagrebWhenOf = zagreb;
