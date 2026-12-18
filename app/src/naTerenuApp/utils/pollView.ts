/**
 * Glas kluba's poll for one hand (task 57; docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §6 16, 17 and 24, §7.1 found 2 and 4,
 * Appendix A.19 items 183–190), pure so it can be tested:
 *   - **Anketa** (screens/PollScreen): the question as the page's answer and its lines (club · author · day; named or anonymous ·
 *     one or several answers · when the results show; open until / closed; "Pitani ste kao …"); which part of the answer shows
 *     (answered, the options to pick, the API's refusal); a pick (one replaces, several toggle: as before); the chosen answers in
 *     the options' order for the answer's own asking page; Rezultati (hidden, or the counts and shares); Tko je što odabrao (a
 *     NAMED poll's manager only: the API sends `people` to nobody else); the anonymous poll's sentence; Više (Zatvorite anketu for
 *     a manager of an open poll, the advised decision);
 *   - **Ankete** (screens/KlubPollsScreen): the answer and each row in words.
 *
 * WHO SEES WHAT IS UNCHANGED: every part is the API's (`my.IsRecipient`, `my.CanAnswer` and its `AnswerCode`, `my.IsManager`,
 * `my.ResultsVisible`, `people`, `Votes` null until the results show, `access.CanAsk`); nothing here decides anew. The answer is
 * sent ONCE with exactly today's `glasService.answer(id, optionIDs)`: what is picked, in the order it was picked.
 */
import { optionIDsOf, optionPercent, type ClubPollRow, type PollDetail } from '@library/services/glasService';
import { annWhen, authorLine, viaLine } from './announcements';

type Tr = (key: string, options?: Record<string, unknown>) => string;
type Poll = NonNullable<PollDetail['poll']>;

/** The poll's own pages (inner levels: they live on its data); Natrag goes back one. */
export type PollStep = 'send' | 'results' | 'people' | 'close';

// ── Anketa ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The question as the page's answer (A 184), and "NK Primjer · Ana Horvat, trener · 13.11. 18:05" as its line. */
export const pollHeadline = (p: Poll, t: Tr): { value: string; line: string } => ({
    value: p.Question,
    line: `${p.ClubName} · ${authorLine(p.AuthorName, p.AuthorRole, t)} · ${annWhen(p.CreatedAt)}`,
});

/** "anonimno · jedan odgovor · rezultati nakon odgovora" (A 184), in the old card's order. */
export const pollKinds = (p: Pick<Poll, 'Anonymous' | 'Multiple' | 'ResultsWhen'>, t: Tr): string => [
    p.Anonymous === 1 ? t('polls.anonymous') : t('polls.named'),
    p.Multiple === 1 ? t('polls.multiple') : t('polls.single'),
    p.ResultsWhen === 'closed' ? t('polls.resultsClosed') : t('polls.resultsAnswered'),
].join(' · ');

/** "Zatvorena 14.11. 09:00" / "otvorena do 20.11. 18:00" (A 184, `poll-state`). */
export const pollState = (p: Pick<Poll, 'IsClosed' | 'ClosedAt' | 'ClosesAt'>, t: Tr): string =>
    (p.IsClosed === 1 ? t('polls.closedAt', { when: annWhen(p.ClosedAt ?? p.ClosesAt) }) : t('polls.openUntil', { when: annWhen(p.ClosesAt) }));

/** "Pitani ste kao: mama · Luka Horvat, član" for a recipient the API names a way for (A 184), else null. */
export const youAsLine = (d: PollDetail, t: Tr): string | null =>
    (d.my.IsRecipient === 1 && d.my.Via.length > 0 ? t('polls.youAs', { via: viaLine(d.my.Via, t) }) : null);

/**
 * Which part of the answer the page shows (A 185, 186), as the old card: nothing for a manager who was not asked; "Odgovorili ste
 * …" once answered; the options while the API lets me answer (`CanAnswer`); else the API's refusal (`AnswerCode`).
 */
export type AnswerPart = 'none' | 'answered' | 'pick' | 'cannot';
export const answerPart = (d: PollDetail): AnswerPart => {
    if (d.my.IsRecipient !== 1) return 'none';
    if (d.my.AnsweredAt) return 'answered';
    if (d.my.CanAnswer === 1) return 'pick';
    return 'cannot';
};

/** The option's words by its id. */
const labelsOf = (d: PollDetail): Map<number, string> => new Map(d.options.map((o) => [o.OptionID, o.Label]));

/**
 * The answered state as the answer (A 185, `poll-answered`): "Odgovorili ste 13.11. 18:05: Subota"; an anonymous poll keeps no
 * link to what I chose, so it says so and names nothing.
 */
export const answeredText = (d: PollDetail, t: Tr): string => {
    const when = annWhen(d.my.AnsweredAt);
    if (d.poll?.Anonymous === 1) return t('polls.answeredAnon', { when });
    const labels = labelsOf(d);
    return t('polls.answeredNamed', { when, what: optionIDsOf(d.my.MyOptionIDs).map((x) => labels.get(x) ?? '').join(', ') });
};

/** The heading over the options: "Odaberite jedan odgovor" / "Odaberite jedan ili više odgovora". */
export const pickTitle = (p: Pick<Poll, 'Multiple'>, t: Tr): string => (p.Multiple === 1 ? t('polls.pickMany') : t('polls.pickOne'));

/** The options as `Choice` buttons (one answer) or chosen rows (several, R9: "a list of choices"). */
export const optionsKind = (p: Pick<Poll, 'Multiple'>): 'choice' | 'rows' => (p.Multiple === 1 ? 'rows' : 'choice');

/** A tap on an option, as before: one answer replaces the pick; several toggle it (the order of the taps is kept). */
export const togglePick = (picked: readonly number[], id: number, multiple: boolean): number[] =>
    (multiple ? (picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]) : [id]);

/** What "Pošaljite odgovor" sends, as before: the ids as picked (`glasService.answer(pollID, picked)`); nothing picked, nothing. */
export const answerBody = (picked: readonly number[]): number[] | null => (picked.length > 0 ? [...picked] : null);

/** The chosen answers' words in the options' order, for the answer's own asking page ("Poslati odgovor?"). */
export const pickedLabels = (d: PollDetail, picked: readonly number[]): string[] =>
    d.options.filter((o) => picked.includes(o.OptionID)).map((o) => o.Label);

/** One option of Rezultati (A 187). */
export interface ResultLine { OptionID: number; text: string; pct: number; mine: boolean }

/**
 * Rezultati (A 187): hidden until the API says so (`ResultsVisible`), with the old line "Rezultati se vide kad se anketa zatvori."
 * / "… nakon što odgovorite."; else "odgovorilo 9 od 14" and each option "✓ Subota · 9 (64 %)" (✓ on mine; no share when nobody
 * answered) with its bar's width.
 */
export type PollResults =
    | { visible: false; hidden: string }
    | { visible: true; answeredOf: string; options: ResultLine[] };
export const pollResults = (d: PollDetail, t: Tr): PollResults => {
    const p = d.poll;
    if (d.my.ResultsVisible !== 1 || !p) {
        return { visible: false, hidden: p?.ResultsWhen === 'closed' ? t('polls.resultsAfterClose') : t('polls.resultsAfterAnswer') };
    }
    const answered = d.counts.Answered;
    const mine = optionIDsOf(d.my.MyOptionIDs);
    return {
        visible: true,
        answeredOf: t('polls.answeredOf', { a: answered, n: d.counts.Recipients }),
        options: d.options.map((o) => {
            const pct = o.Votes === null ? null : optionPercent(o.Votes, answered);
            return {
                OptionID: o.OptionID,
                text: `${mine.includes(o.OptionID) ? '✓ ' : ''}${o.Label} · ${String(o.Votes ?? 0)}${pct === null ? '' : ` (${String(pct)} %)`}`,
                pct: pct ?? 0,
                mine: mine.includes(o.OptionID),
            };
        }),
    };
};

/**
 * Tko je što odabrao (A 188): a NAMED poll's manager only (the API sends `people` to nobody else, never for an anonymous poll):
 * "✓ Marta Horvatić: Srijeda" or "○ Ivo Babić" (not yet), and how they were asked (not "self").
 */
export const peopleRows = (d: PollDetail, t: Tr): { RecipientID: number; title: string; line: string | null }[] => {
    const labels = labelsOf(d);
    return (d.people ?? []).map((r) => {
        const via = r.Via.filter((v) => v.Relation !== 'self');
        return {
            RecipientID: r.RecipientID,
            title: `${r.AnsweredAt ? '✓ ' : '○ '}${r.Name}${r.AnsweredAt ? `: ${optionIDsOf(r.OptionIDs).map((x) => labels.get(x) ?? '').join(', ')}` : ''}`,
            line: via.length ? viaLine(via, t) : null,
        };
    });
};

/** The anonymous poll's sentence (A 188), where the old card had it: for its manager, with no list of names. */
export const anonSentenceShown = (d: PollDetail): boolean => !d.people && d.poll?.Anonymous === 1 && d.my.IsManager === 1;

/** Anketa's Više rows. */
export type PollMore = 'close' | 'decisions';

/**
 * Više (A 189), for exactly whom the old card showed them: Zatvorite anketu for a manager (the author, PR, SE: the API's
 * `IsManager`) while it is open, now asking on its page; Ova anketa je savjetovala odluku kluba when the poll advised one.
 */
export const pollMore = (d: PollDetail): PollMore[] => [
    ...(d.my.IsManager === 1 && d.poll?.IsClosed !== 1 ? ['close' as const] : []),
    ...((d.poll?.Decisions ?? 0) > 0 ? ['decisions' as const] : []),
];

// ── Ankete ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The answer (A 190): "Ankete: 3", the notice word for word as its line; ＋ Nova anketa the bottom button only with the API's
 * `CanAsk`, else "Ankete se postavljaju kad je klub aktivan." on the page, as before.
 */
export const clubPollsAnswer = (count: number, canAsk: boolean, t: Tr): { value: string; line: string; setup: string | null } => ({
    value: t('polls.clubCount', { n: count }),
    line: t('polls.notice'),
    setup: canAsk ? null : t('polls.setupNote'),
});

/**
 * A row (A 190): the question, then the state in words first so it is never cut ("zatvorena" / "otvorena do …", "odgovorilo 9 od
 * 14", "anonimno"), the targets and the author. A closed one is no longer dimmed (its word says it, and a dimmed Row takes no tap).
 */
export const clubPollRow = (p: ClubPollRow, t: Tr): { title: string; line: string } => ({
    title: p.Question,
    line: [p.IsClosed === 1 ? t('polls.closed') : t('polls.openUntil', { when: annWhen(p.ClosesAt) }), t('polls.answeredOf', { a: p.Answered, n: p.Recipients }),
        p.Anonymous === 1 ? t('polls.anonymous') : '', p.Targets, p.AuthorName].filter(Boolean).join(' · '),
});
