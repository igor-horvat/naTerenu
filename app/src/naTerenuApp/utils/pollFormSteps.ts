/**
 * Nova anketa for one hand (task 57; docs/LAYOUT-ONE-HAND.md §2 "Glas kluba", R9 one question per screen, §7.1 found 2 and 3,
 * Appendix A.19 items 191–193), pure so it can be tested: the steps in order (Pitanje → Odgovori → Kome? → Kako? → the summary,
 * whose bottom button is Postavite anketu), a summary row opening its step again (its button then Gotovo, back to the summary),
 * why a step cannot go on (the old `blocked`, in its order, said above the step's button), the way back (a step at a time;
 * leaving with something typed asks: it was lost unasked), the audience prefilled AS BEFORE (the whole club where the API offers
 * it, else a coach's only group; Roditelji i skrbnici and Igrači on), the summary's lines and the preview's, and WHAT IS SENT,
 * exactly the old form's `glasService.create(club, { Question, Options, Multiple, Anonymous, ResultsWhen, ClosesAt }, audience)`.
 *
 * Fixed here (§7.1 found 3): "Odaberite sekcije." for Sekcije (the old form said "Odaberite grupe." for both); the parents'
 * audience is called "Roditelji i skrbnici", as its hint says pratnja gets no polls (the key `ToParents` stays).
 *
 * WHO MAY ASK AND WHOM is the API's (`options`: `access.Scopes`, `MayBoard`, a coach's own groups; the preview's `SendCode`);
 * nothing here decides anew.
 */
import { POLL_LIMITS, type PollCreateInput, type PollOptionsAccess, type PollPreview, type ResultsWhen } from '@library/services/glasService';
import type { AnnouncementAudience, AnnouncementScope } from '@library/services/clubAnnouncementsService';
import { ANN_SCOPE_KEY } from './announcements';
import { ANN_AUDIENCE_SHORT_KEY } from './announcementView';

type Tr = (key: string, options?: Record<string, unknown>) => string;

export type AudienceKey = 'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard';
/** The four audiences, in the old form's order. */
export const AUDIENCES: readonly AudienceKey[] = ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'];
/** Each audience's words on the poll form (the parents' are the poll's own: pratnja gets no polls). Spelled out for the code scan. */
export const POLL_AUDIENCE_KEY: Record<AudienceKey, string> = {
    ToParents: 'app:polls.form.parents', ToPlayers: 'app:ann.audience.players', ToCoaches: 'app:ann.audience.coaches', ToBoard: 'app:ann.audience.board',
};
/** Each audience's hint, as the old form's. */
export const POLL_AUDIENCE_HINT: Record<AudienceKey, string> = {
    ToParents: 'app:polls.form.parentsHint', ToPlayers: 'app:polls.form.playersHint', ToCoaches: 'app:polls.form.coachesHint', ToBoard: 'app:polls.form.boardHint',
};
/** How long it stays open (days), as the old chips; 7 the default. The console takes any time up to 90 days. */
export const DURATIONS: readonly number[] = [1, 3, 7, 14, 30];
/** When the results show, in the old chips' order. */
export const RESULTS_WHEN: readonly ResultsWhen[] = ['answered', 'closed'];

export const FORM_STEPS = ['question', 'options', 'audience', 'how', 'summary'] as const;
export type FormStep = (typeof FORM_STEPS)[number];

/** Everything the form holds, as the old form's states did. */
export interface PollDraft {
    question: string;
    options: string[];
    multiple: boolean;
    anonymous: boolean;
    resultsWhen: ResultsWhen;
    days: number;
    scope: AnnouncementScope;
    sectionIDs: number[];
    groupIDs: number[];
    to: Record<AudienceKey, boolean>;
}

/** The old form's first state: no question, two empty answers, one answer, named, results after answering, 7 days, groups. */
export const emptyDraft = (): PollDraft => ({
    question: '', options: ['', ''], multiple: false, anonymous: false, resultsWhen: 'answered', days: 7, scope: 'groups', sectionIDs: [], groupIDs: [],
    to: { ToParents: true, ToPlayers: true, ToCoaches: false, ToBoard: false },
});

/** When the options come (A 192), as before: the whole club where the API offers it, else a coach's only group preselected. */
export const prefillDraft = (d: PollDraft, opts: PollOptionsAccess): PollDraft => {
    if (opts.access.Scopes.includes('club')) return { ...d, scope: 'club' };
    if (opts.groups.length === 1) return { ...d, groupIDs: [opts.groups[0].GroupID] };
    return d;
};

/** The scopes the API offers ("club,sections,groups", a coach's "groups"); the Segment shows only with more than one. */
export const scopesOf = (opts: PollOptionsAccess | null): AnnouncementScope[] => (opts?.access.Scopes ?? 'groups').split(',') as AnnouncementScope[];

/** The audiences offered: Uprava only with `MayBoard` (A 192). */
export const shownAudiences = (opts: PollOptionsAccess): AudienceKey[] => AUDIENCES.filter((k) => k !== 'ToBoard' || opts.access.MayBoard === 1);

/** A section or a group chosen, or not (the old chips' toggle). */
export const toggleID = (list: readonly number[], id: number): number[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** No section or group chosen for that scope. */
export const scopeEmpty = (d: Pick<PollDraft, 'scope' | 'sectionIDs' | 'groupIDs'>): boolean =>
    (d.scope === 'sections' && d.sectionIDs.length === 0) || (d.scope === 'groups' && d.groupIDs.length === 0);

/** No audience switched on. */
export const nobody = (d: Pick<PollDraft, 'to'>): boolean => !AUDIENCES.some((k) => d.to[k]);

/** The preview and the send get the old form's audience, field for field. */
export const audienceOf = (d: PollDraft): AnnouncementAudience => ({
    Scope: d.scope, SectionIDs: d.sectionIDs, GroupIDs: d.groupIDs,
    ToParents: d.to.ToParents ? 1 : 0, ToPlayers: d.to.ToPlayers ? 1 : 0, ToCoaches: d.to.ToCoaches ? 1 : 0, ToBoard: d.to.ToBoard ? 1 : 0,
});

/** The live preview is asked for (300 ms after the last change, as before) only with the options and an audience. */
export const previewWanted = (opts: PollOptionsAccess | null, d: PollDraft): boolean => !!opts && !scopeEmpty(d) && !nobody(d);

/** The answers as typed, trimmed; the filled ones are sent. */
const cleaned = (options: readonly string[]): string[] => options.map((o) => o.trim());
export const filledOptions = (options: readonly string[]): string[] => cleaned(options).filter(Boolean);

/** As before: at least two, none empty, none twice (letters' case aside, in Croatian). */
export const optionsValid = (options: readonly string[]): boolean => {
    const all = cleaned(options);
    const filled = all.filter(Boolean);
    const dup = new Set(filled.map((o) => o.toLocaleLowerCase('hr'))).size !== filled.length;
    return filled.length >= POLL_LIMITS.optionsMin && filled.length === all.length && !dup;
};

/** ＋ Dodajte odgovor: one more empty answer, up to ten. */
export const addOption = (options: readonly string[]): string[] => (options.length < POLL_LIMITS.optionsMax ? [...options, ''] : [...options]);

/** ✕ on an answer (a draft line: it does not ask, as before), never under two. */
export const removeOption = (options: readonly string[], i: number): string[] =>
    (options.length > POLL_LIMITS.optionsMin ? options.filter((_, j) => j !== i) : [...options]);

/** A typed line keeps no line break (as before). */
export const oneLine = (v: string): string => v.replace(/[\r\n]+/g, ' ');

/**
 * Why a step cannot go on (A 193), its words; null = it may. Each step asks what it holds, the summary everything, in the old
 * order: the question (3 characters), the answers, the sections or groups ("Odaberite sekcije." / "Odaberite grupe."), an
 * audience, the API's SendCode (the club in setup, paused, closed), nobody in the audience.
 */
export const stepReason = (step: FormStep, d: PollDraft, preview: PollPreview | null, t: Tr): string | null => {
    const all = step === 'summary';
    if ((all || step === 'question') && d.question.trim().length < POLL_LIMITS.questionMin) return t('polls.form.needQuestion');
    if ((all || step === 'options') && !optionsValid(d.options)) return t('polls.form.needOptions');
    if (all || step === 'audience') {
        if (scopeEmpty(d)) return d.scope === 'sections' ? t('polls.form.needSections') : t('polls.form.needScope');
        if (nobody(d)) return t('polls.form.needAudience');
    }
    if (all && preview && preview.SendCode !== 0) return t(`translation:errorcode.${String(preview.SendCode)}`);
    if (all && preview && preview.People === 0) return t('polls.form.nobody');
    return null;
};

/** The step after `step` in the walk; null after the summary (its button asks the poll). */
export const nextStep = (step: FormStep): FormStep | null => {
    const i = FORM_STEPS.indexOf(step);
    return i >= 0 && i + 1 < FORM_STEPS.length ? FORM_STEPS[i + 1] : null;
};

/**
 * The pages open, bottom first. Dalje on a step: the next one over it; a step opened from the summary goes back to the summary
 * (its button is Gotovo). From the summary a row opens its step over it.
 */
export const stackAfter = (stack: readonly FormStep[]): FormStep[] => {
    const top = stack[stack.length - 1];
    if (stack.slice(0, -1).includes('summary')) return stack.slice(0, -1);
    const next = nextStep(top);
    return next ? [...stack, next] : [...stack];
};

/** A step opened from the summary: its button says Gotovo and goes back there. */
export const fromSummary = (stack: readonly FormStep[]): boolean => stack.slice(0, -1).includes('summary');

/** A summary row: its step over the summary. */
export const openFromSummary = (stack: readonly FormStep[], step: FormStep): FormStep[] => [...stack, step];

/** Something typed would be lost: the question or any answer (a changed choice alone is not worth a question). */
export const draftDirty = (d: PollDraft): boolean => d.question.trim() !== '' || d.options.some((o) => o.trim() !== '');

/** ‹ Natrag (the swipe, Android back, Esc, VoiceOver's Z): a step back; from the first, ask with a draft, else close. */
export const stackBack = (stack: readonly FormStep[], d: PollDraft): FormStep[] | 'leave' | 'close' => {
    if (stack.length > 1) return stack.slice(0, -1);
    return draftDirty(d) ? 'leave' : 'close';
};

/**
 * What "Postavite anketu" sends (A 193), exactly as the old form: the trimmed question, the filled answers, one or several, named
 * or anonymous, when the results show, and the closing time `days` from now at the full hour (local), as an ISO instant.
 */
export const pollCreateInput = (d: PollDraft, now: number = Date.now()): PollCreateInput => {
    const closes = new Date(now + d.days * 86_400_000);
    closes.setMinutes(0, 0, 0);
    return {
        Question: d.question.trim(), Options: filledOptions(d.options), Multiple: d.multiple ? 1 : 0, Anonymous: d.anonymous ? 1 : 0,
        ResultsWhen: d.resultsWhen, ClosesAt: closes.toISOString(),
    };
};

// ── the summary ───────────────────────────────────────────────────────────────────────────────────────────────────────────

/** "Plava · Zelena · Crna" (the filled answers). */
export const optionsLine = (d: PollDraft, t: Tr): string => filledOptions(d.options).join(' · ') || t('ann.form.noneChosen');

/**
 * Kome's line: where ("Cijeli klub", the chosen sections or groups by name, in the API's order) and who ("roditelji, igrači"):
 * "U11 · roditelji, igrači". Nothing chosen says so.
 */
export const audienceLine = (opts: PollOptionsAccess, d: PollDraft, t: Tr): string => {
    const where = d.scope === 'club' ? t(ANN_SCOPE_KEY.club)
        : d.scope === 'sections' ? opts.sections.filter((x) => d.sectionIDs.includes(x.SectionID)).map((x) => x.Sport).join(', ')
            : opts.groups.filter((g) => d.groupIDs.includes(g.GroupID)).map((g) => g.Name).join(', ');
    const who = AUDIENCES.filter((k) => d.to[k]).map((k) => t(ANN_AUDIENCE_SHORT_KEY[k])).join(', ');
    return [where || t('ann.form.noneChosen'), who || t('ann.form.noneChosen')].join(' · ');
};

/** Kako's line: "s imenom · jedan odgovor · rezultati nakon odgovora · otvorena 7 d.". */
export const howLine = (d: PollDraft, t: Tr): string => [
    d.anonymous ? t('polls.anonymous') : t('polls.named'),
    d.multiple ? t('polls.multiple') : t('polls.single'),
    d.resultsWhen === 'closed' ? t('polls.resultsClosed') : t('polls.resultsAnswered'),
    t('polls.form.openForValue', { n: d.days }),
].join(' · ');

/** The preview (A 193): "Anketu će dobiti 23 osobe (svatko jednom)" and "Pratnja ne dobiva ankete: izostavljeno 2." when any. */
export const previewLines = (p: PollPreview, t: Tr): [string, string | null] => [
    t('polls.form.reach', { n: p.People }),
    p.HelpersLeftOut > 0 ? t('polls.form.helpersLeftOut', { n: p.HelpersLeftOut }) : null,
];
