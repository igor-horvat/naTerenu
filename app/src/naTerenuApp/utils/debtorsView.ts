/**
 * Dužnici for one hand (task 62; docs/LAYOUT-ONE-HAND.md §2 "The board's money", §6 9, Appendix A.29 items 271–273), worked out here
 * so screens/KlubDebtorsScreen only draws it:
 *   * THE ANSWER "Dužnika: 5" with "dospjelo i neplaćeno 230,00 €" as its line (the API's totals: the treasurer's and the
 *     president's `full` view only; the secretary's names and a coach's icons are counted from the rows they already get);
 *   * THE STOP (the `full` view only, as before) a tile in the problem tone ("Podsjetnici ne idu" · "Stari izvadak") → its page
 *     with the old sentence word for word;
 *   * **Grupa: Sve grupe** a row → Koja grupa? (it was a line of 32 pt chips), shown where the chips showed (more than one group)
 *     or while a group is picked;
 *   * EACH DEBTOR A ROW → the member: "Horvat Luka", "U11 · istupio/la"; `full`: the overdue amount in its tone with "duguje" /
 *     "duguje dugo" in words, then "dospjelo 15. 10. 2026. (prije 45 dana)", "zadnji podsjetnik … – opomena" / "još bez
 *     podsjetnika", "podsjetnici pauzirani do …"; `icon` (a coach): "duguje" / "duguje dugo" in its tone; `owes` (the secretary):
 *     the names only, as before;
 *   * the footnote (the console's steps, pauses and Excel; `full` only) in Što je ovo?.
 * WHO GETS WHICH VIEW IS THE API'S (`View`: full = the president and the treasurer, owes = the secretary, icon = a coach's own
 * groups); nothing here widens what a view carries. Tested in utils/__tests__/debtorsView.test.ts.
 */
import type { DebtorRow, DebtorsAnswer, DebtorsView, DunningState, DunningStepKey, DunningStop } from '@library/services/dunningService';
import type { FeeState } from '@library/services/feesService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** The screen's formatting: money in the app's language, a calendar day. */
export interface DebtorsFmt {
    money: (cents: number | null | undefined) => string;
    day: (iso: string | null | undefined) => string;
}

/** A reminder step's word (spelled out so the code scan sees every key). */
export const DEBTOR_STEP_KEY: Record<DunningStepKey, string> = {
    before: 'app:debtors.step.before', after: 'app:debtors.step.after', warning: 'app:debtors.step.warning', monthly: 'app:debtors.step.monthly',
};
/** The fee state's word, as the roster's and Članarine's ("duguje", "duguje dugo"). */
const FEE_WORD: Record<FeeState, string> = { ok: 'app:fees.state.ok', warn: 'app:fees.state.warn', bad: 'app:fees.state.bad' };
const FEE_TONE: Record<FeeState, ToneKind | null> = { ok: null, warn: 'warn', bad: 'bad' };

// ── The answer ──────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Dužnika: 5" (the API's count in `full`, else the rows the view sent) and, in `full` only, "dospjelo i neplaćeno 230,00 €". */
export function debtorsAnswer(data: Pick<DebtorsAnswer, 'View' | 'debtors' | 'totals'>, t: Tr, f: DebtorsFmt): { value: string; line: string | null } {
    const full = data.View === 'full' && !!data.totals;
    const n = full ? Number(data.totals?.Debtors ?? 0) : data.debtors.length;
    return {
        value: t('app:debtors.count', { n }),
        line: full ? t('app:debtors.overdue', { amount: f.money(data.totals?.OverdueCents ?? 0) }) : null,
    };
}

// ── The stop ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The stop's word on its tile, in the problem tone (the full sentence is its page's). */
export const STOP_WORD: Record<Exclude<DunningStop, ''>, string> = {
    notActive: 'app:debtors.stopWord.notActive', noStatement: 'app:debtors.stopWord.noStatement', statementOld: 'app:debtors.stopWord.statementOld',
};

/** Whether there is a stop to show: only what the API said, and only to the `full` view (the stop is read only for it). */
export const stopShown = (view: DebtorsView | null | undefined, state: Pick<DunningState, 'Stop'> | null | undefined): boolean =>
    view === 'full' && !!state?.Stop;

/** The old card's sentence, word for word: the club not active, no statement yet, the last one too old (its day, age, the most). */
export function stopSentence(state: Pick<DunningState, 'Stop' | 'LastImportAt' | 'ImportAgeDays' | 'MaxAgeDays'>, t: Tr, f: DebtorsFmt): string {
    if (state.Stop === 'notActive') return t('app:debtors.stopNotActive');
    if (state.Stop === 'noStatement') return t('app:debtors.stopNoStatement');
    return t('app:debtors.stopOld', { day: f.day(String(state.LastImportAt ?? '')), n: state.ImportAgeDays ?? 0, max: state.MaxAgeDays });
}

// ── Grupa: ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The Grupa: row shows where the chips showed (more than one group), and while a group is picked (so it can be put back). */
export const debtorsGroupRowShown = (groups: number, groupID: number): boolean => groups > 1 || groupID !== 0;

/** The picked group's name, "Sve grupe" for none (or one the answer no longer has). */
export const debtorsGroupName = (groups: ReadonlyArray<{ GroupID: number; Name: string }>, groupID: number, t: Tr): string =>
    (groupID ? groups.find((g) => g.GroupID === groupID)?.Name : null) ?? t('app:debtors.allGroups');

// ── A debtor's row ──────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface DebtorRowView {
    title: string;
    /** "U11 · istupio/la" (every view). */
    line: string;
    value: string | null;
    valueLine: string | null;
    valueTone: ToneKind | null;
    /** `full` only, each a line of the row's slot: since when, the last reminder (its testID), the pause. */
    since: string | null;
    last: string | null;
    paused: string | null;
    /** VoiceOver's: every word the row shows, in order. */
    said: string;
}

/**
 * A debtor as a row, by the view the API sent. `full`: the overdue amount in its tone ("duguje" amber, "duguje dugo" red) with
 * the word under it -- the old screen's red amount and its "dugo duguje" --, and the three lines; `icon`: the word in its tone;
 * `owes`: nothing but the name and the groups, as before.
 */
export function debtorRow(d: DebtorRow, view: DebtorsView, t: Tr, f: DebtorsFmt): DebtorRowView {
    const title = `${d.Surname} ${d.Name}`.trim();
    const line = `${d.Groups || t('app:debtors.noGroup')}${d.LeftDate ? ` · ${t('app:debtors.left')}` : ''}`;
    const state = d.FeeState ?? null;
    let value: string | null = null;
    let valueLine: string | null = null;
    let valueTone: ToneKind | null = null;
    let since: string | null = null;
    let last: string | null = null;
    let paused: string | null = null;
    if (view === 'full') {
        // On the list = owes (the API: FeeState <> 'ok'); the word is never missing beside the colour.
        const s: FeeState = state && state !== 'ok' ? state : 'warn';
        value = f.money(d.OverdueCents);
        valueLine = t(FEE_WORD[s]);
        valueTone = FEE_TONE[s];
        since = t('app:debtors.since', { day: f.day(d.OldestOverdue), n: d.DaysOverdue ?? 0 });
        last = d.LastReminderDay && d.LastReminderStep
            ? t('app:debtors.last', { day: f.day(d.LastReminderDay), step: t(DEBTOR_STEP_KEY[d.LastReminderStep]) })
            : t('app:debtors.noReminder');
        paused = d.PauseID ? t('app:debtors.pausedUntil', { day: f.day(d.PauseUntil) }) : null;
    } else if (view === 'icon' && state) {
        value = t(FEE_WORD[state]);
        valueTone = FEE_TONE[state];
    }
    const said = [title, line, value, valueLine, since, last, paused].filter(Boolean).join(', ');
    return { title, line, value, valueLine, valueTone, since, last, paused, said };
}

/** Što je ovo?: the old footnote (the console's steps, pauses with a reason and the Excel), shown to the `full` view only, as before. */
export const debtorsWhatIs = (view: DebtorsView | null | undefined): string[] => (view === 'full' ? ['app:debtors.hint'] : []);
