/**
 * Posebno uvjerenje for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.28 items 263–265), worked
 * out here so screens/BackgroundMineScreen only draws it:
 *   * THE ANSWER: what the clubs ask ("Klub traži uvjerenje" · "NK Primjer: kao volonter"), or "Nijedan klub nema zapis o vašem
 *     posebnom uvjerenju." when there is nothing at all;
 *   * **Što je klub upisao**, **Zabrana rada s djecom** (only when there is one) and **Tko je gledao** as rows (their count and the
 *     newest one's words) → their pages, each with today's lines;
 *   * the footnote in Što je ovo?.
 * READ ONLY, as before; my own look is not logged (the API). **Fixed**: a look's time took the day from UTC and the hour from the
 * phone ("12. 11. 2026. 00:30" for a look at 00:30 on the 13th in Zagreb): both are the phone's now (`bgAt`).
 * Tested in utils/__tests__/backgroundMineView.test.ts.
 */
import type { BackgroundMine } from '@library/services/backgroundService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

/** 'YYYY-MM-DD' -> "01.02.2026." (a calendar day, as the old screen wrote it); '—' for none. */
export const bgDay = (d: string | null | undefined): string => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}.` : '—');

/** An instant -> "12.11.2026. 14:05", the day AND the hour on the phone's clock (the old one took the day from UTC). */
export const bgAt = (d: string | null | undefined): string => {
    if (!d) return '';
    const x = new Date(d);
    if (Number.isNaN(x.getTime())) return d;
    const p = (n: number) => String(n).padStart(2, '0');
    return `${p(x.getDate())}.${p(x.getMonth() + 1)}.${String(x.getFullYear())}. ${p(x.getHours())}:${p(x.getMinutes())}`;
};

/** Each word spelled out so the code scan sees every key. */
export const BG_ROLE_KEY: Record<string, string> = { president: 'app:background.role.president', secretary: 'app:background.role.secretary' };
export const BG_ACTION_KEY: Record<string, string> = {
    list: 'app:background.action.list', view: 'app:background.action.view', create: 'app:background.action.create', change: 'app:background.action.change',
    delete: 'app:background.action.delete', export: 'app:background.action.export',
};
export const BG_CONTEXT_KEY: Record<string, string> = {
    list: 'app:background.context.list', person: 'app:background.context.person', check: 'app:background.context.check', ban: 'app:background.context.ban',
    obligations: 'app:background.context.obligations',
};
export const BG_KIND_KEY: Record<string, string> = {
    volunteer: 'app:background.kind.volunteer', driver: 'app:background.kind.driver', board: 'app:background.kind.board', other: 'app:background.kind.other',
};
export const BG_STEP_KEY: Record<string, string> = { open: 'app:background.step.open', done: 'app:background.step.done', na: 'app:background.step.na' };

/** Nothing at all on record (the old "Nema zapisa"). */
export const bgNothing = (d: BackgroundMine): boolean => d.checks.length === 0 && d.bans.length === 0 && d.lists.length === 0 && d.looks.length === 0;

/** The answer: the clubs' lists I am on, or the nothing sentence; none when there is data but no list. */
export function bgAnswer(d: BackgroundMine, t: Tr): { value: string | null; line: string } | null {
    if (d.lists.length > 0) {
        return { value: t('app:background.listsTitle'), line: d.lists.map((l) => t('app:background.onList', { club: l.ClubName, kind: t(BG_KIND_KEY[l.Kind] ?? 'app:background.kind.other') })).join('\n') };
    }
    return bgNothing(d) ? { value: null, line: t('app:background.nothing') } : null;
}

// ── The pages' lines, as the old cards ────────────────────────────────────────────────────────────────────────────────────

type Check = BackgroundMine['checks'][number];
type Ban = BackgroundMine['bans'][number];
type Look = BackgroundMine['looks'][number];

/** A check: "izdano 01.02.2026. · uredno", "novo do …", or "zatraženo …" / "privola …"; "upisao: …". */
export function bgCheckLines(c: Check, t: Tr): string[] {
    const out: string[] = [];
    if (c.IssuedOn) out.push(`${t('app:background.issued', { date: bgDay(c.IssuedOn) })} · ${t('app:background.clear')}`);
    if (c.IssuedOn && c.NextCheckOn) out.push(t('app:background.next', { date: bgDay(c.NextCheckOn) }));
    if (!c.IssuedOn) out.push(c.RequestedOn ? t('app:background.requested', { date: bgDay(c.RequestedOn) }) : t('app:background.consented', { date: bgDay(c.ConsentOn) }));
    out.push(t('app:background.enteredBy', { name: c.EnteredByName }));
    return out;
}

/** A ban: "ne smije raditi s djecom od … · osuda" / "postupak u tijeku", its two dated steps, "ukinuta …". */
export function bgBanLines(b: Ban, t: Tr): string[] {
    const out = [`${t('app:background.ban', { date: bgDay(b.FromDate) })} · ${b.Kind === 'conviction' ? t('app:background.conviction') : t('app:background.pending')}`];
    if (b.Kind === 'conviction' && b.ContractStep) out.push(t('app:background.contractStep', { date: bgDay(b.ContractBy), state: t(BG_STEP_KEY[b.ContractStep] ?? 'app:background.step.open') }));
    if (b.Kind === 'conviction' && b.OfficeStep) out.push(t('app:background.officeStep', { date: bgDay(b.OfficeBy), state: t(BG_STEP_KEY[b.OfficeStep] ?? 'app:background.step.open') }));
    if (b.LiftedAt) out.push(t('app:background.lifted', { date: bgAt(b.LiftedAt) }));
    return out;
}

/** A look: "Ana Horvat · predsjednik" and "12.11.2026. 14:05 · NK Primjer · uvid · vaše uvjerenje · aplikacija". */
export const bgLook = (l: Look, t: Tr): { title: string; line: string } => ({
    title: `${l.ByName || t('app:background.erased')} · ${t(BG_ROLE_KEY[l.ByRole] ?? 'app:background.role.secretary')}`,
    line: [bgAt(l.At), l.ClubName, t(BG_ACTION_KEY[l.Action] ?? 'app:background.action.view'), t(BG_CONTEXT_KEY[l.Context] ?? 'app:background.context.person'),
        l.App === 'srv' ? t('app:background.app.srv') : l.App ? t('app:background.app.app') : ''].filter(Boolean).join(' · '),
});

/**
 * The page's rows, each only when it has something (as the old sections): Što je klub upisao, Zabrana rada s djecom (in the
 * problem tone while one is not lifted), Tko je gledao -- with the count and the newest one's words as the second line.
 */
export function bgRows(d: BackgroundMine, t: Tr): Array<{ key: 'checks' | 'bans' | 'looks'; title: string; value: string; line: string; tone: ToneKind | null }> {
    const out: Array<{ key: 'checks' | 'bans' | 'looks'; title: string; value: string; line: string; tone: ToneKind | null }> = [];
    if (d.checks.length > 0) out.push({ key: 'checks', title: t('app:background.checksTitle'), value: String(d.checks.length), line: `${d.checks[0].ClubName} · ${bgCheckLines(d.checks[0], t)[0]}`, tone: null });
    if (d.bans.length > 0) {
        const live = d.bans.some((b) => !b.LiftedAt);
        out.push({ key: 'bans', title: t('app:background.bansTitle'), value: String(d.bans.length), line: `${d.bans[0].ClubName} · ${bgBanLines(d.bans[0], t)[0]}`, tone: live ? 'bad' : null });
    }
    if (d.looks.length > 0) {
        const l = bgLook(d.looks[0], t);
        out.push({ key: 'looks', title: t('app:background.looksTitle'), value: String(d.looks.length), line: `${l.title} · ${bgAt(d.looks[0].At)}`, tone: null });
    }
    return out;
}

/** Što je ovo?: the old footnote (the club keeps only dates and "uredno"; who sees them; every look is logged and shown here). */
export const BACKGROUND_MINE_WHAT_IS: readonly string[] = ['app:background.footnote'];
