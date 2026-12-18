/**
 * Zaštita djece for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", §4 "The chat's ten safeguarding rules",
 * Appendix A.31 items 287–291), worked out here so screens/KlubSafeguardingScreen only draws it:
 *   * THE ANSWER: what is still open ("Otvoreno: 2" / "Sve je riješeno") with the info as its line (the contact's "Vi ste osoba za
 *     zaštitu djece…", the president's "Kao predsjednik vidite…": the old card's words);
 *   * THE FOUR LISTS AS ROWS → their pages: Prijavljene poruke and Prijave zabrinutosti (always), Kopije obrisanih poruka (90 dana)
 *     (THE CONTACT ONLY, as before) and Zapis otvaranja kopija (when there is an opening, as before) — `safeguardingLists`;
 *   * each report / concern a row with its state IN WORDS in its tone ("Otvoreno" / "Riješeno": it was 🔴 / ✓ alone), each kept copy
 *     a row with no text (rule 8: the list carries none), each opening a row with its reason;
 *   * a report's or a concern's page: **Što je učinjeno** a row → typed, **Označi kao riješeno** at the bottom, off with its reason
 *     until the note has 3 characters (it was off and unexplained), and it ASKS ON THE PAGE ("Označiti kao riješeno? To se u
 *     aplikaciji ne može vratiti.": it was unasked);
 *   * a kept copy's page: the reason typed (10–500) and **Otvori kopiju (zabilježit će se)** at the bottom, off with its reason
 *     until 10 characters (the page is its question: no second ask), then the text.
 * WHO SEES WHAT IS THE API'S (the contact and the presidents; 117839 for anyone else; the copies the contact only, opened with a
 * typed reason that the API writes BEFORE the text: a logged, audited look). Tested in utils/__tests__/safeguardingView.test.ts.
 */
import type { ChatKind, Safeguarding, SafeguardingConcernRow, SafeguardingKeptRow, SafeguardingOpenRow, SafeguardingReportRow } from '@library/services/chatService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** A conversation kind's word (screens/MessagesScreen/messagesModel's KIND_KEY). */
type KindKey = Record<string, string>;

/** A report's or a concern's state, in words and in its tone: open amber, handled green. */
export const safeguardingState = (status: 'open' | 'handled', t: Tr): { word: string; tone: ToneKind } =>
    (status === 'open' ? { word: t('app:safeguarding.state.open'), tone: 'warn' } : { word: t('app:safeguarding.state.handled'), tone: 'good' });

// ── The page ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Otvoreno: 2" (open reports and concerns) or "Sve je riješeno", and the old info card's sentence as its line. */
export function safeguardingAnswer(d: Safeguarding, t: Tr): { value: string; line: string } {
    const open = d.reports.filter((r) => r.Status === 'open').length + d.concerns.filter((c) => c.Status === 'open').length;
    return {
        value: open > 0 ? t('app:safeguarding.openCount', { n: open }) : t('app:safeguarding.allHandled'),
        line: Number(d.me.IsContact) === 1 ? t('app:safeguarding.youAreContact') : t('app:safeguarding.youArePresident', { name: d.me.ContactName || t('app:safeguarding.nobody') }),
    };
}

export type SafeguardingList = 'reports' | 'concerns' | 'kept' | 'opens';

/**
 * The lists the page shows, as the old screen: the reports and the concerns always, the kept copies to THE CONTACT ONLY, the log of
 * openings when it has a row. Each with its count and how many are open.
 */
export function safeguardingLists(d: Safeguarding, t: Tr): Array<{ list: SafeguardingList; title: string; value: string; line: string | null; tone: ToneKind | null }> {
    const openOf = (xs: ReadonlyArray<{ Status: 'open' | 'handled' }>) => xs.filter((x) => x.Status === 'open').length;
    const out: Array<{ list: SafeguardingList; title: string; value: string; line: string | null; tone: ToneKind | null }> = [];
    const counted = (list: 'reports' | 'concerns', xs: ReadonlyArray<{ Status: 'open' | 'handled' }>) => {
        const open = openOf(xs);
        out.push({
            list, title: t(`app:safeguarding.${list}`), value: String(xs.length),
            line: xs.length === 0 ? t('app:safeguarding.none') : open > 0 ? t('app:safeguarding.openOf', { n: open }) : t('app:safeguarding.state.handled'),
            tone: open > 0 ? 'warn' : null,
        });
    };
    counted('reports', d.reports);
    counted('concerns', d.concerns);
    if (Number(d.me.IsContact) === 1) {
        out.push({ list: 'kept', title: t('app:safeguarding.kept'), value: String(d.kept.length), line: d.kept.length === 0 ? t('app:safeguarding.none') : null, tone: null });
    }
    if (d.opens.length > 0) out.push({ list: 'opens', title: t('app:safeguarding.opens'), value: String(d.opens.length), line: null, tone: null });
    return out;
}

// ── The rows ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

const kindWord = (kinds: KindKey, kind: ChatKind | string, t: Tr): string => t(kinds[kind] ?? 'app:chat.conversation');

/** A report: "Vrijeđanje ili zlostavljanje · Marko M.", "12. 11. 2026. 14:05 · U11 · obrisana nakon prijave", its state. */
export function safeguardingReportRow(r: SafeguardingReportRow, t: Tr, when: (v: string | null) => string, kinds: KindKey)
    : { title: string; line: string; value: string; tone: ToneKind } {
    const s = safeguardingState(r.Status, t);
    return {
        title: `${t(`app:chat.reportReason.${r.Reason}`)} · ${r.MsgFromName}`,
        line: `${when(r.CreatedAt)} · ${r.ConversationTitle || kindWord(kinds, r.ConversationKind, t)}${Number(r.MessageDeleted) === 1 ? ` · ${t('app:safeguarding.deletedSince')}` : ''}`,
        value: s.word, tone: s.tone,
    };
}

/** A concern: who sent it, when, its state. */
export function safeguardingConcernRow(k: SafeguardingConcernRow, t: Tr, when: (v: string | null) => string): { title: string; line: string; value: string; tone: ToneKind } {
    const s = safeguardingState(k.Status, t);
    return { title: k.ByName, line: when(k.CreatedAt), value: s.word, tone: s.tone };
}

/** A kept copy, with no text (rule 8): "🔐 Marko M. · U11", "Obrisana … · čuva se do … · otvarana: 0". */
export const safeguardingKeptRow = (k: SafeguardingKeptRow, t: Tr, when: (v: string | null) => string, kinds: KindKey): { title: string; line: string } => ({
    title: `🔐 ${k.FromName} · ${k.ConversationTitle || kindWord(kinds, k.ConversationKind, t)}`,
    line: t('app:safeguarding.keptRow', { deleted: when(k.DeletedAt), until: when(k.KeptUntil), n: k.Opens }),
});

/** An opening: who and when, and its reason in full (it was cut). */
export const safeguardingOpenRow = (o: SafeguardingOpenRow, when: (v: string | null) => string): { title: string; line: string } => ({
    title: `${o.UserName} · ${when(o.OpenedAt)}`, line: o.Reason,
});

// ── Its decisions ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Označi kao riješeno: off until the note has the API's minimum (`CHAT_LIMITS.handleMin`), and why, in words. */
export const safeguardingHandleReason = (note: string, min: number): { off: boolean; reasonKey: string | null } =>
    (note.trim().length < min ? { off: true, reasonKey: 'app:safeguarding.needNote' } : { off: false, reasonKey: null });

/** Otvori kopiju: off until the reason has the API's minimum (`CHAT_LIMITS.keptReasonMin`), and why, in words. */
export const safeguardingKeptReason = (reason: string, min: number): { off: boolean; reasonKey: string | null } =>
    (reason.trim().length < min ? { off: true, reasonKey: 'app:safeguarding.needReason' } : { off: false, reasonKey: null });

/** The page's first level when it opens from an alert (chat_report / chat_concern): that list, then the item, so Back walks up. */
export type SafeguardingLevel =
    | { kind: 'list'; list: SafeguardingList }
    | { kind: 'report'; id: number } | { kind: 'concern'; id: number } | { kind: 'kept'; id: number }
    | { kind: 'note' } | { kind: 'ask' };
export const safeguardingStartLevels = (reportID?: number, concernID?: number): SafeguardingLevel[] =>
    (reportID ? [{ kind: 'list', list: 'reports' }, { kind: 'report', id: reportID }]
        : concernID ? [{ kind: 'list', list: 'concerns' }, { kind: 'concern', id: concernID }] : []);
