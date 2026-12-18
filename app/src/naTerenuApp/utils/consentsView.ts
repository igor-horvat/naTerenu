/**
 * Privole for one hand (task 58; docs/LAYOUT-ONE-HAND.md §2 "Članarine, Uplatnica, Privole", §4 "the consents' texts and versions
 * (the API's)", §6 22, Appendix A.21 items 208–213), worked out here so screens/ConsentsScreen only draws it:
 *   * THE LIST (A 208): me and each child I am a guardian of (a helper has none: the API sends none), a row each with
 *     "Nedostaje odgovora: 2" (its tone) or "Uključeno 4 od 6 neobaveznih privola";
 *   * A MEMBER (A 209–213): the read-only note when the API's `CanSign` is 0 ("Do 18. godine …"); **Čeka vaš odgovor** with
 *     `CanSign` and something missing: ONE PURPOSE PER SCREEN, its text to read and **Pristajem · Ne pristajem** (the notice and
 *     the rules: **Potvrđujem**), the first on the page, the next on its own level, then **Spremite odgovore** -- which sends
 *     EXACTLY TODAY'S CALL (`missingItems`: one item per missing purpose), only now an optional purpose's "ne" is chosen, not
 *     assumed (§6 22); **Sve privole**: the optional purposes a switch row each with `CanSign` (sent at once, a new row each time,
 *     as today), every other one a row to its text; Više: Tekstovi privola, Povijest (n), Pravila kluba ↗.
 * Who may sign is the API's (`CanSign`: a minor's guardian, an adult member); nothing here widens or narrows it. Tested in
 * utils/__tests__/consentsView.test.ts.
 */
import type { ConsentHistoryRow, ConsentMember, ConsentState, MemberConsents, MyConsents } from '@library/services/consentsService';
import type { AnyPurpose } from '@library/legal/consentPurposes';
import type { ToneKind } from './tone';
import { PURPOSE_KEY } from './consents';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** A day in the app's language (the screen's). */
type When = (iso: string | null | undefined) => string;

/** The notice and the rules: confirmed, never refused (as today's " *"). */
export const isRequired = (p: AnyPurpose): boolean => p === 'notice' || p === 'rules';

/** A purpose's name: the API's text's title, else the app's short name. */
export const purposeTitle = (p: AnyPurpose, one: Pick<MemberConsents, 'texts'> | null, t: Tr): string =>
    one?.texts.find((x) => x.Purpose === p)?.Title ?? t(PURPOSE_KEY[p]);

// ── the list ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** A member's row (A 208): the name, "NK Primjer · ja", "Nedostaje odgovora: 2" (bad) or "Uključeno 4 od 6 neobaveznih privola". */
export function consentMemberRow(m: MyConsents['members'][number], t: Tr): { title: string; line: string; value: string; valueTone: ToneKind | null } {
    const optional = m.States.filter((s) => s.Required === 0);
    return {
        title: `${m.Name} ${m.Surname ?? ''}`.trim(),
        line: `${m.ClubName}${m.Level === 'own' ? ` · ${t('app:consents.me')}` : ''}`,
        value: m.Missing.length > 0 ? t('app:consents.missingCount', { n: m.Missing.length }) : t('app:consents.summary', { yes: optional.filter((s) => s.State === 'given').length, all: optional.length }),
        valueTone: m.Missing.length > 0 ? 'bad' : null,
    };
}

/** The list's Što je ovo?: its lead and, while the texts are drafts, the drafts' note. */
export const listWhatIs = (draft: boolean): string[] => ['app:consents.lead', draft ? 'app:consents.draftNote' : null].filter((x): x is string => !!x);

// ── a member ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** Why I only read (A 209): the API's `CanSign` 0 -- an own account under 18, the guardian of an adult, anything else. */
export function readOnlyNote(m: Pick<ConsentMember, 'CanSign' | 'WhyNot'>, t: Tr): string | null {
    if (Number(m.CanSign) === 1) return null;
    return m.WhyNot === 'minor' ? t('app:consents.whyMinor') : m.WhyNot === 'adult' ? t('app:consents.whyAdult') : t('app:consents.whyNot');
}

/** A purpose's state in words (A 211): "još bez odgovora" / "da, od 12. 11. 2026. · Ana Horvat · tekst je u međuvremenu promijenjen". */
export function stateLine(s: ConsentState, t: Tr, when: When): string {
    if (s.State === 'none') return t('app:consents.stateNone');
    const base = s.State === 'given' ? t('app:consents.stateGiven', { date: when(s.SignedAt) }) : t('app:consents.stateRefused', { date: when(s.SignedAt) });
    return `${base}${s.SignedByName ? ` · ${s.SignedByName}` : ''}${s.Outdated === 1 ? ` · ${t('app:consents.outdated')}` : ''}`;
}
/** Its colour, with the words above ("da" green, "ne" red, none plain). */
export const stateTone = (s: Pick<ConsentState, 'State'>): ToneKind | null => (s.State === 'given' ? 'good' : s.State === 'refused' ? 'bad' : null);

/**
 * A purpose's row in Sve privole (A 211): a SWITCH ROW for an optional purpose when I may sign (`CanSign`; the whole row flips it,
 * sent at once: a new row each time), else a row to its text (the notice and the rules always; every purpose for a reader).
 */
export const purposeRowKind = (s: Pick<ConsentState, 'Purpose' | 'Required'>, canSign: boolean): 'switch' | 'open' =>
    (canSign && s.Required !== 1 && !isRequired(s.Purpose) ? 'switch' : 'open');

/** Čeka vaš odgovor (A 210): only for who may sign, with something missing. */
export const asksShown = (m: Pick<ConsentMember, 'CanSign'> | null, missing: readonly AnyPurpose[]): boolean => !!m && Number(m.CanSign) === 1 && missing.length > 0;

/** A purpose's answers (§6 22): the notice and the rules **Potvrđujem**; an optional one **Pristajem · Ne pristajem**. */
export interface AnswerChoice { id: 'yes' | 'no'; given: boolean; label: string }
export const answerChoices = (p: AnyPurpose, t: Tr): AnswerChoice[] => (isRequired(p)
    ? [{ id: 'yes', given: true, label: t('app:consents.answerConfirm') }]
    : [{ id: 'yes', given: true, label: t('app:consents.answerYes') }, { id: 'no', given: false, label: t('app:consents.answerNo') }]);

/** "Pitanje 1 od 2". */
export const askStepLine = (index: number, n: number, t: Tr): string => t('app:consents.askStep', { i: index + 1, n });

/** After an answer: the next purpose's question, or the last step, Spremite odgovore. */
export const afterAnswer = (missing: readonly AnyPurpose[], index: number): number | 'save' => (index + 1 < missing.length ? index + 1 : 'save');

/** The answer chosen for a purpose, in the question's words (the last step lists them); null while unanswered. */
export function answerWord(p: AnyPurpose, pending: Readonly<Record<string, boolean>>, t: Tr): string | null {
    if (pending[p] === undefined) return null;
    if (isRequired(p)) return pending[p] ? t('app:consents.answerConfirm') : null;
    return pending[p] ? t('app:consents.answerYes') : t('app:consents.answerNo');
}

/** Why Spremite odgovore waits: the notice and the rules confirmed, every other purpose answered (it is chosen, never assumed). */
export function saveReason(missing: readonly AnyPurpose[], pending: Readonly<Record<string, boolean>>): string | null {
    if (missing.some((p) => isRequired(p) && pending[p] !== true)) return 'app:consents.errRequired';
    if (missing.some((p) => !isRequired(p) && pending[p] === undefined)) return 'app:consents.answerAll';
    return null;
}

/**
 * WHAT SPREMITE ODGOVORE SENDS -- today's call, item for item: every missing purpose once, the notice and the rules as given,
 * an optional one as answered (svc.set(memberID, missingItems(…), lang, 'naterenu'): each a new row on the server).
 */
export const missingItems = (missing: readonly AnyPurpose[], pending: Readonly<Record<string, boolean>>): Array<{ Purpose: AnyPurpose; Given: 0 | 1 }> =>
    missing.map((p) => ({ Purpose: p, Given: (p === 'notice' || p === 'rules' || pending[p]) ? 1 : 0 }));

/** A text to read: its paragraphs, its version, whether it is a draft. */
export interface ReadText { body: string[]; version: string; draft: boolean }

/** The text a question shows (as the missing card had it: the rules' own text with the text's version; none without a text). */
export function askText(p: AnyPurpose, one: Pick<MemberConsents, 'texts' | 'rules' | 'Draft'>): ReadText | null {
    const text = one.texts.find((x) => x.Purpose === p);
    if (!text) return null;
    const body = p === 'rules' ? one.rules.RulesText.split(/\n+/).filter(Boolean) : text.Body;
    return body.length ? { body, version: text.Version, draft: one.Draft === 1 && p !== 'rules' } : null;
}

/** The text a purpose's page shows (as Sve privole's "Pročitajte tekst": the rules' text with the rules' version, never a draft). */
export function readText(p: AnyPurpose, one: Pick<MemberConsents, 'texts' | 'rules' | 'Draft'>): ReadText | null {
    if (p === 'rules') {
        const body = one.rules.RulesText ? one.rules.RulesText.split(/\n+/).filter(Boolean) : [];
        return body.length ? { body, version: one.rules.RulesVersion, draft: false } : null;
    }
    const text = one.texts.find((x) => x.Purpose === p);
    return text && text.Body.length ? { body: text.Body, version: text.Version, draft: one.Draft === 1 } : null;
}

/** "verzija teksta 2026-11-12" / "nacrt, verzija teksta 2026-11-12". */
export const versionLine = (x: Pick<ReadText, 'version' | 'draft'>, t: Tr): string =>
    (x.draft ? t('app:consents.versionDraft', { version: x.version }) : t('app:consents.version', { version: x.version }));

/** Tekstovi privola (Više): every purpose with a text, in Sve privole's order, a row each to its page. */
export const textsList = (one: Pick<MemberConsents, 'states' | 'texts' | 'rules' | 'Draft'>, t: Tr): Array<{ purpose: AnyPurpose; title: string; line: string }> =>
    one.states
        .map((s) => ({ s, text: readText(s.Purpose, one) }))
        .filter((x): x is { s: ConsentState; text: ReadText } => !!x.text)
        .map(({ s, text }) => ({ purpose: s.Purpose, title: purposeTitle(s.Purpose, one, t), line: versionLine(text, t) }));

/** A history row (A 212): "Društvene mreže kluba: ne", "10. 11. 2026. · Ana Horvat · verzija teksta 2026-11-12". */
export const historyLine = (h: ConsentHistoryRow, t: Tr, when: When): { title: string; line: string } => ({
    title: `${t(PURPOSE_KEY[h.Purpose])}: ${Number(h.Given) === 1 ? t('app:consents.yes') : t('app:consents.no')}`,
    line: `${when(h.SignedAt)} · ${h.SignedByName} · ${t('app:consents.version', { version: h.TextVersion || '–' })}`,
});

/** The member's Što je ovo?: the lead, the first answers' lead, the switches' and the history's hints, why I only read, the drafts. */
export function memberWhatIs(x: { asks: boolean; whyKey: string | null; draft: boolean }): string[] {
    return [
        'app:consents.lead',
        x.asks ? 'app:consents.missingLead' : null,
        'app:consents.switchHint',
        'app:consents.historyHint',
        x.whyKey,
        x.draft ? 'app:consents.draftNote' : null,
    ].filter((k): k is string => !!k);
}
/** The key of the read-only note (for Što je ovo?). */
export const readOnlyKey = (m: Pick<ConsentMember, 'CanSign' | 'WhyNot'>): string | null =>
    (Number(m.CanSign) === 1 ? null : m.WhyNot === 'minor' ? 'app:consents.whyMinor' : m.WhyNot === 'adult' ? 'app:consents.whyAdult' : 'app:consents.whyNot');
