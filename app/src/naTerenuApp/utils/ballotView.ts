/**
 * GLASANJE'S BALLOT (task 81; PLAN §4.26), pure so it can be tested (utils/__tests__/ballotView.test.ts), drawn by screens/VoteScreen:
 *   - **Glasaj** while the vote is open, for each of my rows on the roll that may still vote AS THE ROLL SAYS (my own record: me; a
 *     child's whose vote a parent casts: a full guardian) -- Za koga glasate? when there are several, then ONE PROPOSAL PER SCREEN
 *     (Za · Protiv · Suzdržan; one of several or Suzdržan; an election of N: up to N candidates, then Dalje), then "Poslati glas?" with
 *     every answer in words and Pošalji glas. ONE CALL (`svc.cast`) with every proposal answered once, the body `ballotBody` builds;
 *     the receipt comes back: it proves the vote was counted, never what was chosen;
 *   - the vote's line in its phase (opens / open until / ended / cancelled), the files with their fingerprints, the small-group warning
 *     of a secret vote with fewer than five with the right to vote;
 *   - ONLY ONCE COUNTED (the API sends nothing before, to anybody): the result in the API's own words (turnout, quorum, the statute's
 *     majority, both ways of counting), my receipts found on the list of counted receipts, a public vote's own answers.
 * WHO MAY VOTE IS THE API'S (VoteCast): a screen offers what arrived and shows the API's code.
 */
import type {
    MyVoteRollRow, VoteAnswer, VoteBallotRow, VoteBallotState, VoteCastRow, VoteChoiceInput, VoteFileRow, VoteProposalRow, VoteResultView,
} from '@library/services/votesService';
import type { ToneKind } from './tone';
import { type Lang, voteWhen } from './voteView';

type Tr = (key: string, options?: Record<string, unknown>) => string;

/** The API's MIN_SECRET (voteRules.ts): a secret vote of fewer people with the right to vote cannot keep the secret. */
export const MIN_SECRET = 5;

// ── who may vote now ────────────────────────────────────────────────────────────────────────────────────────────────────

/** Does this vote take ballots, and is it open now? */
export const ballotOpen = (b: VoteBallotState | null | undefined): boolean => Number(b?.Ballots ?? 0) === 1 && b?.Phase === 'open';

/**
 * My rows that may still vote: the vote open, the right to vote, no cast yet, and the caller is who the roll says casts it (Casts
 * self = the member's own account, Level own; Casts guardian = a full guardian, Level full; task 82: in a session's round, Level
 * proxy = the member whose proxy I hold, represented at the round's opening). VoteCast decides again (AssemblyCastCheck: present at
 * the opening, not on paper).
 */
export function castable(b: VoteBallotState | null | undefined, mine: readonly MyVoteRollRow[], casts: readonly VoteCastRow[]): MyVoteRollRow[] {
    if (!ballotOpen(b)) return [];
    const done = new Set(casts.map((c) => c.MemberID));
    return mine.filter((r) => Number(r.Eligible) === 1 && !done.has(r.MemberID)
        && ((r.Casts === 'self' && r.Level === 'own') || (r.Casts === 'guardian' && r.Level === 'full') || r.Level === 'proxy'));
}

// ── one proposal per screen ─────────────────────────────────────────────────────────────────────────────────────────────

export interface DraftChoice { Answer: VoteAnswer | null; Picks: number[] }
/** The answers so far, by ProposalID. */
export type BallotDraft = Readonly<Record<number, DraftChoice>>;
export const EMPTY_CHOICE: DraftChoice = { Answer: null, Picks: [] };
export const choiceOf = (d: BallotDraft, p: VoteProposalRow): DraftChoice => d[p.ProposalID] ?? EMPTY_CHOICE;

/** An election with more than one seat: the candidates are toggled, then Dalje (every other proposal: one tap answers it). */
export const multiPick = (p: VoteProposalRow): boolean => p.Kind === 'election' && Number(p.Seats) > 1;

/** A choice offered on a proposal's page: an answer (for / against / abstain) or an option. */
export interface AnswerChoice { key: string; label: string; answer: VoteAnswer; optionID: number | null }
export function answerChoices(p: VoteProposalRow, t: Tr): AnswerChoice[] {
    const abstain: AnswerChoice = { key: 'abstain', label: t('votes.answer.abstain'), answer: 'abstain', optionID: null };
    if (p.Kind === 'yes_no') {
        return [
            { key: 'for', label: t('votes.answer.for'), answer: 'for', optionID: null },
            { key: 'against', label: t('votes.answer.against'), answer: 'against', optionID: null },
            abstain,
        ];
    }
    const options = [...p.Options].sort((a, b) => a.Seq - b.Seq)
        .map((o): AnswerChoice => ({ key: `o${o.OptionID}`, label: o.Label, answer: 'option', optionID: o.OptionID }));
    return [...options, abstain];
}

/** Is this choice the one chosen (an option among the picks)? */
export const isChosen = (c: DraftChoice, a: AnswerChoice): boolean =>
    (a.optionID === null ? c.Answer === a.answer : c.Answer === 'option' && c.Picks.includes(a.optionID));

/**
 * A tap on a choice: an answer or one option replaces what was there; on an election of N seats an option is toggled (never more
 * than N: a tap beyond them changes nothing), and Suzdržan clears the picks.
 */
export function tapChoice(d: BallotDraft, p: VoteProposalRow, a: AnswerChoice): BallotDraft {
    const now = choiceOf(d, p);
    if (a.optionID === null) return { ...d, [p.ProposalID]: { Answer: a.answer, Picks: [] } };
    if (!multiPick(p)) return { ...d, [p.ProposalID]: { Answer: 'option', Picks: [a.optionID] } };
    const picks = now.Answer === 'option' ? now.Picks : [];
    const next = picks.includes(a.optionID) ? picks.filter((x) => x !== a.optionID)
        : picks.length >= Number(p.Seats) ? picks : [...picks, a.optionID];
    return { ...d, [p.ProposalID]: { Answer: next.length ? 'option' : null, Picks: next } };
}

/** Is the proposal answered as VoteCast takes it (118254 otherwise)? */
export function choiceDone(p: VoteProposalRow, c: DraftChoice): boolean {
    if (c.Answer === 'abstain') return c.Picks.length === 0;
    if (p.Kind === 'yes_no') return (c.Answer === 'for' || c.Answer === 'against') && c.Picks.length === 0;
    if (c.Answer !== 'option') return false;
    const ids = new Set(p.Options.map((o) => o.OptionID));
    const unique = new Set(c.Picks);
    if (unique.size !== c.Picks.length || !c.Picks.every((x) => ids.has(x))) return false;
    return p.Kind === 'choice' ? c.Picks.length === 1 : c.Picks.length >= 1 && c.Picks.length <= Number(p.Seats);
}

/** Dalje's reason on an election of N (null when it may go on). */
export const stepReason = (p: VoteProposalRow, c: DraftChoice, t: Tr): string | null =>
    (choiceDone(p, c) ? null : t('votes.pickSome', { n: Number(p.Seats) }));

/** "Odaberite do 3 kandidata." / "Odaberite jedno." -- the line under a proposal's question. */
export const pickLine = (p: VoteProposalRow, t: Tr): string =>
    (p.Kind === 'yes_no' ? t('votes.pickYesNo') : p.Kind === 'choice' ? t('votes.pickOne') : t('votes.pickUpTo', { n: Number(p.Seats) }));

/** The proposals in their order. */
export const inOrder = (ps: readonly VoteProposalRow[]): VoteProposalRow[] => [...ps].sort((a, b) => a.Seq - b.Seq);

/** WHAT POŠALJI GLAS SENDS: every proposal once, in its order -- or null while one is not answered. */
export function ballotBody(ps: readonly VoteProposalRow[], d: BallotDraft): VoteChoiceInput[] | null {
    const out: VoteChoiceInput[] = [];
    for (const p of inOrder(ps)) {
        const c = choiceOf(d, p);
        if (!choiceDone(p, c)) return null;
        out.push(c.Answer === 'option' ? { ProposalID: p.ProposalID, Answer: 'option', Picks: [...c.Picks] } : { ProposalID: p.ProposalID, Answer: c.Answer as VoteAnswer });
    }
    return out.length ? out : null;
}

/** An answer in words: "Za", "Suzdržan", "Ana Glas, Ivo Glas". */
export function chosenWord(p: VoteProposalRow, c: DraftChoice | VoteBallotRow, t: Tr): string {
    if (c.Answer === 'for' || c.Answer === 'against' || c.Answer === 'abstain') return t(`votes.answer.${c.Answer}`);
    const labels = new Map(p.Options.map((o) => [o.OptionID, o.Label]));
    return (c.Picks ?? []).map((x) => labels.get(x) ?? `#${x}`).join(', ');
}

/** "Poslati glas?"'s lines: "1. Godišnje izvješće: Za" per proposal. */
export const summaryLines = (ps: readonly VoteProposalRow[], d: BallotDraft, t: Tr): string[] =>
    inOrder(ps).map((p) => `${p.Seq}. ${p.Title}: ${choiceOf(d, p).Answer ? chosenWord(p, choiceOf(d, p), t) : t('votes.notAnswered')}`);

/** "Poslati glas?"'s body: the answers, for whom, that it cannot be changed, and what secret or public means here. */
export function castAskBody(ps: readonly VoteProposalRow[], d: BallotDraft, name: string, secret: boolean, t: Tr): string {
    return [
        t('votes.castFor', { name }),
        ...summaryLines(ps, d, t),
        '',
        t('votes.castFinal'),
        secret ? t('votes.castSecret') : t('votes.castPublic'),
    ].join('\n');
}

// ── the vote's line, the receipt, the files ─────────────────────────────────────────────────────────────────────────────

/** The ballot's state in words: when it opens and ends, open until, ended, cancelled; '' for a vote of task 80 (no ballots). */
export function ballotLine(b: VoteBallotState | null | undefined, startsAt: string, t: Tr, lang: Lang): { line: string; tone: ToneKind | null } {
    if (!b || Number(b.Ballots) !== 1) return { line: '', tone: null };
    if (b.Phase === 'cancelled') return { line: t('votes.stateCancelled'), tone: 'bad' };
    if (b.Phase === 'called') return { line: t('votes.ballotOpens', { from: voteWhen(startsAt, lang), to: voteWhen(b.EndsAt, lang) }), tone: null };
    if (b.Phase === 'open') return { line: t('votes.ballotOpen', { to: voteWhen(b.EndsAt, lang) }), tone: 'good' };
    return { line: t('votes.ballotEnded', { when: voteWhen(b.FinishedAt ?? b.EndsAt, lang) }), tone: null };
}

/** The warning of a secret vote with fewer than five with the right to vote, or null. */
export const smallGroupLine = (b: VoteBallotState | null | undefined, t: Tr): string | null =>
    (Number(b?.SmallGroup ?? 0) === 1 ? t('votes.smallGroup', { n: MIN_SECRET }) : null);

/** "Glas za Luku predan 12. 1. 2027. u 18:03 · potvrda ABCD-EF01-2345" */
export const receiptLine = (c: Pick<VoteCastRow, 'Receipt' | 'CastAt'>, name: string, t: Tr, lang: Lang): string =>
    t('votes.receiptLine', { name, when: voteWhen(c.CastAt, lang), receipt: c.Receipt });

/** My casts as Facts: who, when, the receipt; once counted, whether the receipt is on the list of counted receipts. */
export function castFacts(casts: readonly VoteCastRow[], names: ReadonlyMap<number, string>, receipts: readonly string[] | null, t: Tr, lang: Lang):
    (readonly [string, string, ToneKind | null, string])[] {
    return casts.map((c) => {
        const counted = receipts ? receipts.includes(c.Receipt) : null;
        const words = [t('votes.castAt', { when: voteWhen(c.CastAt, lang) }), t('votes.receipt', { receipt: c.Receipt }),
            counted === null ? '' : counted ? t('votes.receiptCounted') : t('votes.receiptMissing')].filter(Boolean).join(' · ');
        return [names.get(c.MemberID) ?? '', words, counted === false ? 'bad' : 'good', `vote-cast-${c.MemberID}`] as const;
    });
}

/** A public vote's own answers once counted ("Luka: 1. Za, 2. Ana Glas"); a secret vote has none to show. */
export function myBallotLines(rows: readonly VoteBallotRow[], ps: readonly VoteProposalRow[], names: ReadonlyMap<number, string>, t: Tr): string[] {
    const byMember = new Map<number, VoteBallotRow[]>();
    for (const r of rows) byMember.set(r.MemberID, [...(byMember.get(r.MemberID) ?? []), r]);
    return [...byMember].map(([memberID, list]) => {
        const parts = inOrder(ps).map((p) => {
            const r = list.find((x) => x.ProposalID === p.ProposalID);
            return r ? `${p.Seq}. ${chosenWord(p, r, t)}` : '';
        }).filter(Boolean);
        return `${names.get(memberID) ?? ''}: ${parts.join(', ')}`;
    });
}

/** "1,2 kB" / "1.2 kB" */
export const sizeText = (bytes: number, lang: Lang): string => {
    const kb = bytes / 1024;
    const s = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${Math.max(0.1, kb).toFixed(1)} kB`;
    return lang === 'en' ? s : s.replace('.', ',');
};
/** A file's row: its name; its size and the start of the fingerprint locked at the opening. */
export const fileRow = (f: VoteFileRow, t: Tr, lang: Lang): { title: string; line: string } =>
    ({ title: f.FileName, line: `${sizeText(Number(f.SizeBytes), lang)} · ${t('votes.fingerprint', { hash: String(f.Sha256).slice(0, 12) })}` });

/** The result in the API's own words: the head lines (turnout, quorum, the rule), then each proposal's lines. */
export const resultLines = (r: VoteResultView | null | undefined): string[] => (r ? [...r.Head, ...r.Lines.flat()] : []);

/** The page's ballot block: what to show, from the phase (no turnout and no count before the end). */
export function ballotParts(b: VoteBallotState | null | undefined, result: VoteResultView | null | undefined): { proposals: boolean; result: boolean; waiting: boolean } {
    const has = Number(b?.Ballots ?? 0) === 1;
    return { proposals: has, result: has && b?.Phase === 'finished' && !!result, waiting: has && b?.Phase === 'finished' && !result };
}

/** Što je ovo? of a vote with ballots: the ballot, the secret, the receipt and the chain. */
export const BALLOT_WHAT_IS: readonly string[] = ['app:votes.whatIsBallot1', 'app:votes.whatIsBallot2', 'app:votes.whatIsBallot3'];
