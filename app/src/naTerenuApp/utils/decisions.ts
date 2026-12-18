import type { DecisionBody, DecisionRow, DecisionVisibility, ReplaceKind } from '@library/services/glasService';
import { dateLocale } from './dateLocale';

/** i18next's `t`, as far as this file uses it (task 57: utils/decisionView.ts hands its own). */
type TFunction = (key: string, options?: Record<string, unknown>) => string;

/**
 * The words of the register of decisions in the app (task 24): the keys spelled out (the code scan sees each), the day, and what a
 * row says about the decisions it is linked to -- "zamijenjena odlukom 9/2026" on the old one, "ispravlja odluku 3/2026" on the new.
 */
export const BODY_KEY: Record<DecisionBody, string> = { assembly: 'app:decisions.body.assembly', board: 'app:decisions.body.board', president: 'app:decisions.body.president' };
export const VIS_KEY: Record<DecisionVisibility, string> = { board: 'app:decisions.vis.board', members: 'app:decisions.vis.members' };
const REPLACED_KEY: Record<'correction' | 'repeal', string> = { correction: 'app:decisions.replacedBy', repeal: 'app:decisions.repealedBy' };
const REPLACES_KEY: Record<'correction' | 'repeal', string> = { correction: 'app:decisions.corrects', repeal: 'app:decisions.repeals' };

export const replacedWords = (t: TFunction, kind: ReplaceKind, label: string): string => (label && kind ? t(REPLACED_KEY[kind], { label }) : '');
export const replacesWords = (t: TFunction, kind: ReplaceKind, label: string): string => (label && kind ? t(REPLACES_KEY[kind], { label }) : '');

/** "zamijenjena odlukom 3/2026" or "ispravlja odluku 1/2026" (the newer link first). */
export const decisionNote = (d: Pick<DecisionRow, 'ReplacedByKind' | 'ReplacedByLabel' | 'ReplaceKind' | 'ReplacesLabel'>, t: TFunction): string =>
    replacedWords(t, d.ReplacedByKind, d.ReplacedByLabel) || replacesWords(t, d.ReplaceKind, d.ReplacesLabel);

/** 'YYYY-MM-DD' -> "12. 11. 2026." / "12/11/2026" (the day as it is: no time zone). */
export const decisionDay = (day: string | null | undefined): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(day ?? ''));
    if (!m) return '';
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).toLocaleDateString(dateLocale(), { timeZone: 'UTC', day: 'numeric', month: 'numeric', year: 'numeric' });
};
