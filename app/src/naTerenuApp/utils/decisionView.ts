/**
 * The club's register of decisions for one hand (task 57; docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", §4 "a decision never edited",
 * §7.1 found 3 and 7, Appendix A.19 items 194–195), pure so it can be tested:
 *   - **Odluke kluba** (screens/DecisionsScreen): which club's decisions show (the one passed -- "Klub" ☰ › Odluke passes the
 *     ACTIVE club's, it passed none and listed every club's -- or the one picked on Koji klub?), the Klub row with several clubs,
 *     each row in words, what the page says when it is empty;
 *   - **Odluka** (screens/DecisionScreen), READ ONLY (no vote, no edit: a correction is a new decision, entered in the console):
 *     the answer, the links both ways as rows -- a link I may not read SAYS SO in words (it was a grey line: colour alone) --, who
 *     entered it, the advising poll, Što je ovo?'s footnote.
 *
 * WHO SEES WHICH DECISION IS UNCHANGED: the API's (`decisionsMine`: the board every decision, members, parents and staff the
 * "members" ones; a link's `Visible`, the poll's `CanOpen`); a club filter only narrows what arrived.
 */
import type { DecisionDetail, DecisionRow } from '@library/services/glasService';
import { annWhen } from './announcements';
import { BODY_KEY, VIS_KEY, decisionDay, decisionNote, replacedWords, replacesWords } from './decisions';

type Tr = (key: string, options?: Record<string, unknown>) => string;
type Decision = NonNullable<DecisionDetail['decision']>;
export interface DecisionClub { ClubID: number; ClubName: string }

// ── Odluke kluba ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The club shown: the one passed (the active club in "Klub"), else the one picked (0 = every club), as before. */
export const shownClub = (fixed: number | undefined, picked: number): number => (fixed && fixed > 0 ? fixed : picked);

/** The rows of that club (0: every one), in the API's order (newest first). */
export const decisionsShown = <D extends Pick<DecisionRow, 'ClubID'>>(rows: readonly D[], club: number): D[] => rows.filter((d) => club === 0 || d.ClubID === club);

/** The Klub row shows with several clubs and no club passed (A 194: the chips' place). */
export const clubRowShown = (fixed: number | undefined, clubs: readonly DecisionClub[]): boolean => !(fixed && fixed > 0) && clubs.length > 1;

/** "Klub: Svi klubovi" / "Klub: NK Primjer". */
export const clubRowTitle = (picked: number, clubs: readonly DecisionClub[], t: Tr): string =>
    t('chat.clubRow', { club: clubs.find((c) => c.ClubID === picked)?.ClubName ?? t('chat.allClubs') });

/** Koji klub?: Svi klubovi first (0), then each club, as the chips were. */
export const clubChoices = (clubs: readonly DecisionClub[], t: Tr): { ClubID: number; label: string }[] =>
    [{ ClubID: 0, label: t('chat.allClubs') }, ...clubs.map((c) => ({ ClubID: c.ClubID, label: c.ClubName }))];

/**
 * A row (A 194): "1/2026 · Članarina za sezonu"; its line "NK Primjer · Upravni odbor · 12. 11. 2026. · zamijenjena odlukom 2/2026
 * · 📎 1", the club's name only when every club shows. A replaced one is no longer dimmed: its words say it (and a dimmed Row takes
 * no tap, while it opened before).
 */
export const decisionRow = (d: DecisionRow, showClub: boolean, t: Tr): { title: string; line: string } => ({
    title: `${d.Label} · ${d.Title}`,
    line: [showClub ? d.ClubName ?? '' : '', t(BODY_KEY[d.Body]), decisionDay(d.SessionDate), decisionNote(d, t), d.Files > 0 ? `📎 ${String(d.Files)}` : '']
        .filter(Boolean).join(' · '),
});

/** What an empty page says (A 194): no club where I may read decisions, or none yet; nothing while it loads. */
export const decisionsEmpty = (loaded: boolean, clubs: readonly DecisionClub[], shown: number, t: Tr): { text: string; testID: string } | null => {
    if (!loaded) return null;
    if (clubs.length === 0) return { text: t('decisions.noClub'), testID: 'decisions-no-club' };
    if (shown === 0) return { text: t('decisions.none'), testID: 'decisions-none' };
    return null;
};

/** Što je ovo? of Odluke kluba: its lead (A 194). */
export const DECISIONS_WHAT_IS: readonly string[] = ['app:decisions.intro'];

// ── Odluka ────────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The answer (A 195): "1/2026 · Članarina za sezonu", and "NK Primjer · Upravni odbor · 12. 11. 2026. · 3. sjednica". */
export const decisionHeadline = (d: Decision, t: Tr): { value: string; line: string } => ({
    value: `${d.Label} · ${d.Title}`,
    line: [d.ClubName, t(BODY_KEY[d.Body]), decisionDay(d.SessionDate), d.Session].filter(Boolean).join(' · '),
});

/**
 * A link to the other decision (A 195): "zamijenjena odlukom 2/2026" over this one, "ispravlja odluku 1/2026" on the newer. A row
 * that opens it when I may read it (its title the line); else the same words and, in words, why it does not open (only the board
 * reads it: the API's `Visible`).
 */
export interface DecisionLink { title: string; line: string | null; open: boolean; DecisionID: number }
export const replacedByLink = (d: DecisionDetail, t: Tr): DecisionLink | null => {
    const r = d.replacedBy;
    if (!r) return null;
    const open = r.Visible === 1;
    return { title: replacedWords(t, r.ReplaceKind, r.Label), line: open ? r.Title : t('decisions.linkHidden'), open, DecisionID: r.DecisionID };
};
export const replacesLink = (d: DecisionDetail, t: Tr): DecisionLink | null => {
    const r = d.replaces;
    if (!r || !d.decision) return null;
    const open = r.Visible === 1;
    return { title: replacesWords(t, d.decision.ReplaceKind, r.Label), line: open ? r.Title : t('decisions.linkHidden'), open, DecisionID: r.DecisionID };
};

/** "Upisao/la Tanja Tajnica 9.11. 10:00 · svi članovi" (A 195). */
export const enteredLine = (d: Decision, t: Tr): string => `${t('decisions.entered', { who: d.EnteredByName, when: annWhen(d.EnteredAt) })} · ${t(VIS_KEY[d.Visibility])}`;

/**
 * Savjetodavna anketa (A 195): its question, "odgovorilo 9 od 14 · Anketa: savjetodavno, nije odluka kluba" (the notice where a
 * poll shows); a row to Anketa when I may open it (the API's `CanOpen`), else the words why not.
 */
export const pollLink = (d: DecisionDetail, t: Tr): { title: string; line: string; open: boolean; PollID: number } | null => {
    const p = d.poll;
    if (!p) return null;
    const open = p.CanOpen === 1;
    const counts = `${t('polls.answeredOf', { a: p.Answered, n: p.Recipients })} · ${t('polls.notice')}`;
    return { title: p.Question, line: open ? counts : `${counts}\n${t('decisions.pollHidden')}`, open, PollID: p.PollID };
};

/** Što je ovo? of Odluka: the footnote (A 195), "Odluka upisana u knjigu odluka ne mijenja se: …". */
export const DECISION_WHAT_IS: readonly string[] = ['app:decisions.neverEdited'];
