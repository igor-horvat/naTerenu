/**
 * Obveze kluba for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.30 items 282–286), worked out
 * here so screens/KlubObligationsScreen only draws it:
 *   * **Otvorene · Zatvorene · Sve** a Segment (it was a chip row with "↻ Osvježite" among the filters); Osvježite under Više;
 *   * THE ANSWER "Otvoreno: 5" with "kasni 2 · rok unutar 30 dana 1" (the API's counts, the old line's three numbers);
 *   * each kind a heading "Liječnička svjedodžba je istekla (2)" with its source ("Iz kalendara zakona (podsjetnik) · datum je
 *     procjena") and its **Propis: … ↗** a row (a line when the law has no link);
 *   * EACH LINE A ROW → ITS PAGE (it was a 36 pt toggle opening a panel): the line, "Rok: … · Obavljeno (Ana Horvat) · Riješeno na
 *     papiru", the note; the state in its word and tone ("kasni" red, "Obavljeno" / "Riješeno u podacima" green, "Odbačeno");
 *   * the line's page: where it is put right (the member, Odluke, ↗ the console, or outside the app: `obligationFix`), Razlog as
 *     Choice buttons (a second tap takes it back, as the chip), Bilješka (a row → typed; not for a medical or criminal-record line,
 *     as before), **Odbacite · Obavljeno** at the bottom with THE OLD CONDITIONS (`obligationDecide`) and the reason in words while
 *     off (the old buttons looked enabled when off), **Vratite na otvorene** for a done or dismissed one; what is sent is the old
 *     call's (`obligationDecideBody`);
 *   * the intro and the footnote in Što je ovo?.
 * THE READS ARE AS BEFORE: on opening, on each filter, on "Osvježite" and on a pull, and after a decision; never on a socket event,
 * a timer, a focus refresh or the way back from a page (a medical or criminal-record line read is a logged look). Which kinds a
 * role gets is the API's. Tested in utils/__tests__/obligationsView.test.ts.
 */
import {
    OBLIGATION_FIX, obligationText, type ObligationKindRow, type ObligationReason, type ObligationRow, type ObligationsFilter, type ObligationsList,
} from '@library/services/obligationsService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

export const OBLIGATION_FILTERS: readonly ObligationsFilter[] = ['open', 'closed', 'all'];
/** Each word spelled out so the code scan sees every key. */
export const OBLIGATION_FILTER_KEY: Record<ObligationsFilter, string> = {
    open: 'app:obligations.filter.open', closed: 'app:obligations.filter.closed', all: 'app:obligations.filter.all',
};
export const OBLIGATION_REASON_KEY: Record<Exclude<ObligationReason, ''>, string> = {
    on_paper: 'app:obligations.reason.on_paper', left_club: 'app:obligations.reason.left_club', not_needed: 'app:obligations.reason.not_needed',
    other: 'app:obligations.reason.other',
};
export const OBLIGATION_STATUS_KEY: Record<ObligationRow['Status'], string> = {
    open: 'app:obligations.status.open', done: 'app:obligations.status.done', dismissed: 'app:obligations.status.dismissed',
    resolved: 'app:obligations.status.resolved',
};

// ── The answer ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Otvoreno: 5" and "kasni 2 · rok unutar 30 dana 1" (the old line's three numbers). */
export const obligationsAnswer = (c: ObligationsList['counts'], t: Tr): { value: string; line: string } => ({
    value: t('app:obligations.countOpen', { open: c.Open }),
    line: t('app:obligations.countsLine', { late: c.Overdue, soon: c.DueSoon }),
});

// ── The kinds ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The kinds the API sent, in its order, each with its lines of this view; a kind with none is left out (as before). */
export const obligationsByKind = (kinds: readonly ObligationKindRow[], rows: readonly ObligationRow[]): Array<{ kind: ObligationKindRow; rows: ObligationRow[] }> =>
    kinds.map((kind) => ({ kind, rows: rows.filter((o) => o.Kind === kind.Code) })).filter((k) => k.rows.length > 0);

/** A kind's heading and its source line ("Iz podataka kluba"; "Iz kalendara zakona (podsjetnik) · datum je procjena"). */
export const obligationKindHeading = (k: ObligationKindRow, n: number, t: Tr): { title: string; source: string } => ({
    title: `${t(`app:obligations.kind.${k.Code}`)} (${String(n)})`,
    source: `${t(k.Source === 'data' ? 'app:obligations.source.data' : 'app:obligations.source.calendar')}${k.Confirmed === 0 ? ` · ${t('app:obligations.estimate')}` : ''}`,
});

/** "Propis: …": a row out to the law's page when it has a link, a line when not, nothing when the kind names no law. */
export const obligationRegulation = (k: Pick<ObligationKindRow, 'Regulation' | 'RegulationUrl'>, t: Tr): { title: string; url: string | null } | null =>
    (k.RegulationUrl ? { title: `${t('app:obligations.regulation')}: ${k.Regulation}`, url: k.RegulationUrl }
        : k.Regulation ? { title: `${t('app:obligations.regulation')}: ${k.Regulation}`, url: null } : null);

// ── A line ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The line's sentence ("Ivo Istekao: svjedodžba je istekla 1. 11. 2026."), as the old screen's `lineOf`. */
export function obligationSentence(o: ObligationRow, t: Tr, day: (v: string | null) => string): string {
    const x = obligationText(o);
    const fields = x.fields.map((f) => t(`app:obligations.${f}`)).join(', ');
    return t(`app:obligations.${x.key}`, { ...x.vars, due: day(x.vars.due), day: day(x.vars.day), fields });
}

/** Its state in words and tone: "kasni" (open and late), "Obavljeno", "Odbačeno", "Riješeno u podacima"; nothing for open in time. */
export function obligationState(o: Pick<ObligationRow, 'Status' | 'Overdue'>, t: Tr): { word: string; tone: ToneKind | null } | null {
    if (o.Status === 'open') return o.Overdue === 1 ? { word: t('app:obligations.overdue'), tone: 'bad' } : null;
    return { word: t(OBLIGATION_STATUS_KEY[o.Status]), tone: o.Status === 'dismissed' ? null : 'good' };
}

/**
 * The old meta line's words, in its order: "Rok: 1. 12. 2026." / "Bez roka", "kasni", the decision with who made it ("Obavljeno
 * (Ana Horvat)"), the reason.
 */
export function obligationMeta(o: ObligationRow, t: Tr, day: (v: string | null) => string): string {
    return [
        o.DueDate ? t('app:obligations.due', { date: day(o.DueDate) }) : t('app:obligations.noDue'),
        o.Overdue === 1 ? t('app:obligations.overdue') : '',
        o.Status !== 'open' ? `${t(OBLIGATION_STATUS_KEY[o.Status])}${o.DecidedByName ? ` (${o.DecidedByName})` : ''}` : '',
        o.Reason ? t(OBLIGATION_REASON_KEY[o.Reason as Exclude<ObligationReason, ''>]) : '',
    ].filter(Boolean).join(' · ');
}

/** The row: the sentence, the meta line (and the note under it, as the old italic line), the state in its word. */
export function obligationRow(o: ObligationRow, t: Tr, day: (v: string | null) => string): { title: string; line: string; value: string | null; valueTone: ToneKind | null } {
    const s = obligationState(o, t);
    return { title: obligationSentence(o, t, day), line: [obligationMeta(o, t, day), o.Note].filter(Boolean).join('\n'), value: s?.word ?? null, valueTone: s?.tone ?? null };
}

/** A medical or criminal-record line: a reason only, never a note. */
export const obligationSensitive = (o: Pick<ObligationRow, 'Sensitive'>): boolean => o.Sensitive !== '';

/**
 * Where the line is put right, as the old panel decided: the member's page (a member's line with a member), Odluke (the
 * assembly's minutes), the console at its path, else outside the app (a register, the Ministry).
 */
export type ObligationFix = { kind: 'member'; memberID: number } | { kind: 'decisions' } | { kind: 'console'; path: string } | { kind: 'outside' };
export function obligationFix(o: ObligationRow): ObligationFix {
    const fix = OBLIGATION_FIX[o.Kind];
    if (fix.app === 'klubMember' && o.MemberID) return { kind: 'member', memberID: Number(o.MemberID) };
    if (fix.app === 'decisions') return { kind: 'decisions' };
    const path = fix.srv(o);
    return path ? { kind: 'console', path } : { kind: 'outside' };
}

// ── Its decision ────────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * THE OLD BUTTONS' CONDITIONS: Obavljeno is off while busy, or for a sensitive line until a reason is picked; Odbacite while busy,
 * or with no reason when the line is sensitive or no note is typed. Now they look off, and say why (`reasonKey`).
 */
export function obligationDecide(o: Pick<ObligationRow, 'Sensitive'>, reason: ObligationReason, note: string, busy: boolean)
    : { doneOff: boolean; dismissOff: boolean; reasonKey: string | null } {
    const sensitive = obligationSensitive(o);
    const doneOff = busy || (sensitive && !reason);
    const dismissOff = busy || (!reason && (sensitive || !note.trim()));
    let reasonKey: string | null = null;
    if (!busy && sensitive && !reason) reasonKey = 'app:obligations.needReason';
    else if (!busy && dismissOff) reasonKey = 'app:obligations.needReasonOrNote';
    return { doneOff, dismissOff, reasonKey };
}

/** What the decision sends, as the old call: no reason when reopened; no note when reopened or on a sensitive line. */
export const obligationDecideBody = (o: Pick<ObligationRow, 'Sensitive'>, status: 'done' | 'dismissed' | 'open', reason: ObligationReason, note: string)
    : [reason: ObligationReason, note: string] => [status === 'open' ? '' : reason, status === 'open' || obligationSensitive(o) ? '' : note];

/** "Vratite na otvorene" for a done or dismissed line; a line resolved in the data has no button (as before). */
export const obligationReopens = (o: Pick<ObligationRow, 'Status'>): boolean => o.Status === 'done' || o.Status === 'dismissed';

/** Što je ovo?: the old intro, then the old footnote (each read of a medical / criminal-record line is logged). */
export const OBLIGATIONS_WHAT_IS: readonly string[] = ['app:obligations.intro', 'app:obligations.logged'];
