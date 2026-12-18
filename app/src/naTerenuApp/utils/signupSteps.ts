/**
 * Upis u klub for one hand (task 61; docs/LAYOUT-ONE-HAND.md §2 "Upis u klub", Appendix A.22 items 214–223), worked out here so
 * screens/SignupScreen only draws it. ONE QUESTION PER SCREEN (it was about fifteen fields, the contacts, the questions, two
 * ticks, up to six switches and a note on one scroll), in §2's order:
 *   who        Tko se upisuje? Moje dijete · Ja (nothing preselected: "Moje dijete" was)
 *   child      Koje dijete? my FULL-LEVEL children (signed in) + Drugo dijete (as before: Drugo dijete until one is picked)
 *   name       Ime i prezime (a typed child or myself)
 *   birth      Datum rođenja, typed dd.mm.gggg. (the groups follow it, as before)
 *   sex        Spol: muški · ženski · bez odgovora (optional)
 *   oib        OIB (optional; checked when typed)
 *   address    Adresa, Poštanski broj, Mjesto (one question)
 *   relation   a typed child: Djetetu sam mama · tata · skrbnik
 *   group      Željena grupa: the groups for the birth year + Ne znam, neka odluči klub (as before)
 *   phone      Moj telefon
 *   contacts   a child: the other parents or guardians as rows (each its page `contact:<i>`, at most three), Dodajte … a row
 *   q:<id>     each of the club's questions on its own screen
 *   notice · rules        Potvrđujem, with their texts (the API's, with their versions) and the rules' file
 *   purpose:<p>           each optional purpose: Pristajem · Ne pristajem (chosen, not assumed: as Privole, §6 22)
 *   note       Poruka klubu (optional)
 *   summary    every answer a row that opens its step, "Slanjem potvrđujete …", Pošaljite zahtjev za upis / Prijavite se i pošaljite
 * Each of the old screen's checks is said ON ITS STEP (`stepProblem`; the old screen said only the first, by the button) and the
 * body sent is EXACTLY what the old `send()` sent for the same answers (`signupBody`). The step path lives in the draft
 * (`stack`, stores/useSignupDraftStore, version 3), so the sign-in that sending opens comes back to the summary with everything
 * kept. Who sees what is unchanged: the child choices are my full-level children only (the screen hands them in), "Ja" for
 * everybody with the old hint (the API refuses a minor), a helper refused by the API. Tested in utils/__tests__/signupSteps.test.ts.
 */
import type { ConsentPurpose } from '@library/legal/consentPurposes';
import { isValidOib } from '@library/services/clubRequestsService';
import { bornLabel } from '@library/services/membersService';
import {
    MAX_SIGNUP_CONTACTS, groupsForBirth, type ConsentText, type SignupContactRelation, type SignupFormPublic, type SignupGroup, type SignupRelation,
    type SignupRequestInput, type SignupWho,
} from '@library/services/signupService';
import { formatBirthDate, parseBirthDate } from './birthDate';
import { RELATION_KEY } from './labels';
import { fullName } from './members';

type Tr = (key: string, options?: Record<string, unknown>) => string;

// ── the draft (stores/useSignupDraftStore persists it, per club) ─────────────────────────────────────────────────────────

export interface SignupDraftContact { name: string; relation: SignupContactRelation | ''; email: string; phone: string }

export interface SignupDraft {
    /** '' until answered (task 61: "Moje dijete" was preselected). */
    who: SignupWho | '';
    /** A child I am already a guardian of (picked, not typed again); 0 = typed (Drugo dijete). */
    personID: number;
    /** A typed child: I am mama, tata or skrbnik. */
    relation: SignupRelation | '';
    name: string;
    surname: string;
    /** As typed ("4.3.2015."); parsed when the form is sent. */
    birthDate: string;
    sex: '' | 'm' | 'f';
    oib: string;
    address: string;
    postalCode: string;
    city: string;
    /** The group wanted; 0 = the club decides. */
    groupID: number;
    /** My own phone. */
    phone: string;
    /** The child's other guardians ('' relation until chosen: task 61, it was "tata"). */
    contacts: SignupDraftContact[];
    /** The club's questions: QuestionID -> the answer ('yes' | 'no' for a yes / no question). */
    answers: Record<string, string>;
    /** The legal-basis notice was read; the club's rules are accepted (both required). */
    notice: boolean;
    rules: boolean;
    /** Each optional purpose: true Pristajem, false Ne pristajem (sent as a "no", as a switch left off was), absent not answered yet. */
    purposes: Record<string, boolean>;
    note: string;
    /** Task 61: the steps walked over the first one (`who`), in order: the page's levels. The sign-in comes back to the top one. */
    stack: string[];
}

export const EMPTY_SIGNUP_DRAFT: SignupDraft = {
    who: '', personID: 0, relation: '', name: '', surname: '', birthDate: '', sex: '', oib: '', address: '', postalCode: '', city: '',
    groupID: 0, phone: '', contacts: [], answers: {}, notice: false, rules: false, purposes: {}, note: '', stack: [],
};

/** The persisted store's version: 3 since task 61 (the step path). */
export const SIGNUP_DRAFT_VERSION = 3;

/**
 * The persisted drafts of an older version: version 2 (task 11's form) KEEPS EVERY ANSWER and starts at the first step; anything
 * older (task 06's test form) is dropped, as before.
 */
export function migrateSignupDrafts(persisted: unknown, version: number): { drafts: Record<string, SignupDraft> } {
    if (version !== 2 || !persisted || typeof persisted !== 'object') return { drafts: {} };
    const old = (persisted as { drafts?: unknown }).drafts;
    if (!old || typeof old !== 'object') return { drafts: {} };
    const drafts: Record<string, SignupDraft> = {};
    for (const [slug, d] of Object.entries(old as Record<string, Partial<SignupDraft> | null>)) {
        if (!d || typeof d !== 'object') continue;
        drafts[slug] = { ...EMPTY_SIGNUP_DRAFT, ...d, stack: [] };
    }
    return { drafts };
}

// ── what the screen hands in ────────────────────────────────────────────────────────────────────────────────────────────

/** A child I may sign up: ONE OF MY FULL-LEVEL CHILDREN (a helper cannot; the screen filters, the API refuses it too). */
export interface MineChild { PersonID: number; Name: string; Surname: string | null; BirthDate: string | null }
export type SignupFormLike = Pick<SignupFormPublic, 'questions' | 'groups' | 'consents'>;
export interface SignupContext { form: SignupFormLike; mine: readonly MineChild[] }

/** The children I may pick: signed in, Level full only (the old `mine`, word for word). */
export const childrenToPick = <T extends MineChild & { Level: string }>(signedIn: boolean, children: readonly T[]): T[] =>
    (signedIn ? children.filter((c) => c.Level === 'full') : []);

/** The child picked, if it is still mine (the old `picked`). */
export const pickedChild = (d: Pick<SignupDraft, 'who' | 'personID'>, mine: readonly MineChild[]): MineChild | null =>
    (d.who === 'child' && d.personID > 0 ? mine.find((c) => c.PersonID === d.personID) ?? null : null);

/** The date of birth the groups follow and the form sends: a picked child's, or the typed one parsed (the old `birth`). */
export const birthOf = (d: SignupDraft, mine: readonly MineChild[]): string | null => {
    const picked = pickedChild(d, mine);
    return picked ? (picked.BirthDate ?? '').slice(0, 10) : parseBirthDate(d.birthDate);
};

/** The optional purposes the club asks (the API's texts, in its order). */
export const optionalConsents = (form: SignupFormLike): ConsentText[] => form.consents.filter((c) => c.Required === 0);
export const consentOf = (form: SignupFormLike, p: string): ConsentText | null => form.consents.find((c) => c.Purpose === p) ?? null;

/** The groups offered: those for the birth year (the API's own filter), as before. */
export const groupChoices = (d: SignupDraft, ctx: SignupContext): SignupGroup[] => groupsForBirth(ctx.form.groups, birthOf(d, ctx.mine));
/** "U11 (2015.)": a group's choice, as the old chip. */
export const groupLabel = (g: Pick<SignupGroup, 'Name' | 'BornFrom' | 'BornTo'>): string => {
    const years = bornLabel(g.BornFrom, g.BornTo);
    return `${g.Name}${years ? ` (${years})` : ''}`;
};
/** The hint under the groups, by the date (as before). */
export const groupsHintKey = (d: SignupDraft, ctx: SignupContext): string => {
    if (!birthOf(d, ctx.mine)) return 'app:signup.groupsNoBirth';
    return groupChoices(d, ctx).length < ctx.form.groups.length ? 'app:signup.groupsFiltered' : 'app:signup.groupsAll';
};

// ── the steps ───────────────────────────────────────────────────────────────────────────────────────────────────────────

export type SignupStep = string;
export const GUARDIAN_RELATIONS: readonly SignupRelation[] = ['mother', 'father', 'legal_guardian'];

/** The walk for these answers, `who` first and `summary` last (only `who` until it is answered). */
export function signupSteps(d: SignupDraft, ctx: SignupContext): SignupStep[] {
    if (!d.who) return ['who'];
    const picked = pickedChild(d, ctx.mine);
    const steps: SignupStep[] = ['who'];
    if (d.who === 'child' && ctx.mine.length > 0) steps.push('child');
    if (!picked) steps.push('name', 'birth');
    steps.push('sex', 'oib', 'address');
    if (d.who === 'child' && !picked) steps.push('relation');
    steps.push('group', 'phone');
    if (d.who === 'child') steps.push('contacts');
    for (const q of ctx.form.questions) steps.push(`q:${String(q.QuestionID)}`);
    steps.push('notice', 'rules');
    for (const c of optionalConsents(ctx.form)) steps.push(`purpose:${c.Purpose}`);
    steps.push('note', 'summary');
    return steps;
}

/** A contact's page, over the contacts step. */
export const contactStep = (i: number): SignupStep => `contact:${String(i)}`;
export const contactIndex = (s: SignupStep): number | null => {
    const m = /^contact:(\d+)$/.exec(s);
    return m ? Number(m[1]) : null;
};
export const questionID = (s: SignupStep): number | null => {
    const m = /^q:(\d+)$/.exec(s);
    return m ? Number(m[1]) : null;
};
export const purposeOf = (s: SignupStep): string | null => (s.startsWith('purpose:') ? s.slice('purpose:'.length) : null);
/** The step in a testID: `q:12` -> `q-12`. */
export const stepTestKey = (s: SignupStep): string => s.replace(':', '-');

/**
 * The stored path as it can be shown now: a step these answers no longer have goes (another account signed in, the club
 * changed its form, a picked child), a contact's page only while that contact is there. [] = the first step.
 */
export function liveStack(stack: readonly string[] | undefined, d: SignupDraft, ctx: SignupContext): SignupStep[] {
    const steps = signupSteps(d, ctx);
    return (stack ?? []).filter((s) => {
        const i = contactIndex(s);
        if (i !== null) return steps.includes('contacts') && i < d.contacts.length;
        return steps.includes(s);
    });
}

/** A step opened from the summary: its button says Gotovo and goes back there. */
export const fromSummary = (stack: readonly SignupStep[]): boolean => stack.slice(0, -1).includes('summary');

/** The step after the one on top (a Choice that goes on, Dalje): the next of the walk, or back to the summary it came from. */
export function stackAfter(stack: readonly SignupStep[], steps: readonly SignupStep[]): SignupStep[] {
    if (fromSummary(stack)) return stack.slice(0, stack.lastIndexOf('summary') + 1);
    const top = stack.length ? stack[stack.length - 1] : 'who';
    const i = steps.indexOf(top);
    const next = i >= 0 && i + 1 < steps.length ? steps[i + 1] : null;
    return next ? [...stack, next] : [...stack];
}

/** ‹ Natrag (the swipe, Android back, Esc, VoiceOver's Z): one step back; from the first, the screen closes (the draft stays). */
export const stackBack = (stack: readonly SignupStep[]): SignupStep[] | 'close' => (stack.length ? stack.slice(0, -1) : 'close');

/** "Pitanje 3 od 15": where a step is in the walk (the summary is not counted). */
export const stepNumber = (s: SignupStep, steps: readonly SignupStep[]): { i: number; n: number } | null => {
    const walk = steps.filter((x) => x !== 'summary');
    const i = walk.indexOf(s);
    return i >= 0 ? { i: i + 1, n: walk.length } : null;
};

// ── the checks, each on its step ────────────────────────────────────────────────────────────────────────────────────────

export interface Problem { key: string; params?: Record<string, string> }
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const PHONE_RE = /^\+?[0-9 ()/-]{6,20}$/;

/** One contact's problem (the old order: the name, then the e-mail, then the phone; the relation is new: it was preselected). */
export function contactProblem(c: SignupDraftContact): Problem | null {
    if (!c.name.trim()) return { key: 'app:signup.errContactName' };
    if (!c.relation) return { key: 'app:signup.errContactRelation' };
    if (c.email.trim() && !EMAIL_RE.test(c.email.trim())) return { key: 'app:signup.errContactEmail' };
    if (c.phone.trim() && !PHONE_RE.test(c.phone.trim())) return { key: 'app:signup.errPhone' };
    return null;
}
/** Nothing typed on a contact's page: leaving it takes the contact away (it would only stop the form). */
export const contactBlank = (c: SignupDraftContact | undefined): boolean => !!c && !c.name.trim() && !c.relation && !c.email.trim() && !c.phone.trim();

/** Why a step may not go on (one of the old screen's checks, now on the step it belongs to), or null. */
export function stepProblem(s: SignupStep, d: SignupDraft, ctx: SignupContext): Problem | null {
    const picked = pickedChild(d, ctx.mine);
    const typed = d.who === 'self' || (d.who === 'child' && !picked);
    const ci = contactIndex(s);
    if (ci !== null) return d.contacts[ci] ? contactProblem(d.contacts[ci]) : null;
    const qid = questionID(s);
    if (qid !== null) {
        const q = ctx.form.questions.find((x) => x.QuestionID === qid);
        return q && Number(q.Required) === 1 && !(d.answers[String(q.QuestionID)] ?? '').trim() ? { key: 'app:signup.errRequired', params: { question: q.Label } } : null;
    }
    const p = purposeOf(s);
    if (p !== null) return typeof d.purposes[p] === 'boolean' ? null : { key: 'app:signup.errPurpose' };
    switch (s) {
        case 'who': return d.who ? null : { key: 'app:signup.errWho' };
        case 'name': return typed && !d.name.trim() ? { key: 'app:signup.errName' } : null;
        case 'birth': return typed && !birthOf(d, ctx.mine) ? { key: 'app:signup.errBirth' } : null;
        case 'relation': return d.who === 'child' && !picked && !d.relation ? { key: 'app:signup.errRelation' } : null;
        case 'oib': return d.oib.trim() && !isValidOib(d.oib.replace(/[\s.\-/]/g, '')) ? { key: 'app:signup.errOib' } : null;
        case 'phone': return d.phone.trim() && !PHONE_RE.test(d.phone.trim()) ? { key: 'app:signup.errPhone' } : null;
        case 'contacts': {
            if (d.who !== 'child') return null;
            for (const c of d.contacts) { const x = contactProblem(c); if (x) return x; }
            return null;
        }
        case 'notice': return d.notice ? null : { key: 'app:signup.errConsents' };
        case 'rules': return d.rules ? null : { key: 'app:signup.errConsents' };
        default: return null;
    }
}

/** The first step (in the walk's order) that is not ready, with its problem; null = the form can be sent. */
export function firstProblem(d: SignupDraft, ctx: SignupContext): { step: SignupStep; problem: Problem } | null {
    for (const s of signupSteps(d, ctx)) {
        if (s === 'summary') continue;
        const problem = stepProblem(s, d, ctx);
        if (problem) return { step: s, problem };
    }
    return null;
}

// ── what is sent ────────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * POST /signup/<slug>/requests: EXACTLY THE OLD `send()`'s body for the same answers (Ne pristajem is a "no", as a switch left off
 * was). null while a step is not ready (an optional purpose not answered included).
 */
export function signupBody(d: SignupDraft, ctx: SignupContext, lang: string): SignupRequestInput | null {
    if (firstProblem(d, ctx) || !d.who) return null;
    const picked = pickedChild(d, ctx.mine);
    const birth = birthOf(d, ctx.mine);
    const purposes: Partial<Record<ConsentPurpose, 0 | 1>> = {};
    for (const c of optionalConsents(ctx.form)) purposes[c.Purpose as ConsentPurpose] = d.purposes[c.Purpose] ? 1 : 0;
    return {
        Who: d.who,
        ...(picked ? { PersonID: picked.PersonID } : {
            Name: d.name.trim(), Surname: d.surname.trim(), BirthDate: birth ?? undefined,
            ...(d.who === 'child' && d.relation ? { Relation: d.relation } : {}),
        }),
        Sex: d.sex, Oib: d.oib.trim() || undefined, Address: d.address.trim(), PostalCode: d.postalCode.trim(), City: d.city.trim(),
        GroupID: d.groupID || undefined, Phone: d.phone.trim() || undefined,
        Contacts: d.who === 'child'
            ? d.contacts.map((c) => ({ Name: c.name.trim(), Relation: c.relation as SignupContactRelation, Email: c.email.trim() || undefined, Phone: c.phone.trim() || undefined }))
            : [],
        Answers: ctx.form.questions.map((q) => ({ QuestionID: q.QuestionID, Value: (d.answers[String(q.QuestionID)] ?? '').trim() })).filter((a) => a.Value !== ''),
        Consents: { Notice: d.notice ? 1 : 0, Rules: d.rules ? 1 : 0, Purposes: purposes },
        Note: d.note.trim() || undefined, AppName: 'naterenu', Locale: lang,
    };
}

// ── the answers' changes ────────────────────────────────────────────────────────────────────────────────────────────────

/** Moje dijete · Ja: "Ja" leaves no picked child (as before). */
export const whoPatch = (who: SignupWho): Partial<SignupDraft> => (who === 'self' ? { who, personID: 0 } : { who });
/** A choice of a question: the same choice again takes it back (the old chip did), else it is the answer. */
export const choiceAnswer = (current: string, option: string): string => (current === option ? '' : option);
/** A new contact: nothing chosen (task 61: "tata" was preselected). */
export const EMPTY_CONTACT: SignupDraftContact = { name: '', relation: '', email: '', phone: '' };
export const mayAddContact = (d: Pick<SignupDraft, 'contacts'>): boolean => d.contacts.length < MAX_SIGNUP_CONTACTS;
export const withContact = (d: Pick<SignupDraft, 'contacts'>): SignupDraftContact[] => (mayAddContact(d) ? [...d.contacts, { ...EMPTY_CONTACT }] : [...d.contacts]);
export const withoutContact = (d: Pick<SignupDraft, 'contacts'>, i: number): SignupDraftContact[] => d.contacts.filter((_, k) => k !== i);
export const contactPatched = (d: Pick<SignupDraft, 'contacts'>, i: number, patch: Partial<SignupDraftContact>): SignupDraftContact[] =>
    d.contacts.map((c, k) => (k === i ? { ...c, ...patch } : c));

// ── the summary ─────────────────────────────────────────────────────────────────────────────────────────────────────────

export interface SummaryRow { step: SignupStep; title: string; line: string; problem: string | null; section: 'who' | 'questions' | 'consents' | 'note' }

const RELATION_ANSWER = (r: string, t: Tr): string => t(RELATION_KEY[r] ?? 'app:relation.other');

/** One answer in words, as the summary's row says it ("nije upisano" for nothing). */
export function answerText(s: SignupStep, d: SignupDraft, ctx: SignupContext, t: Tr): string {
    const none = t('app:member.notSet');
    const picked = pickedChild(d, ctx.mine);
    const qid = questionID(s);
    if (qid !== null) {
        const q = ctx.form.questions.find((x) => x.QuestionID === qid);
        const v = (d.answers[String(qid)] ?? '').trim();
        if (!v) return none;
        return q?.Kind === 'yesno' ? t(v === 'yes' ? 'app:signup.yes' : 'app:signup.no') : v;
    }
    const p = purposeOf(s);
    if (p !== null) {
        const v = d.purposes[p];
        return v === true ? t('app:consents.answerYes') : v === false ? t('app:consents.answerNo') : t('app:consents.stateNone');
    }
    switch (s) {
        case 'who': return d.who === 'child' ? t('app:signup.whoChild') : d.who === 'self' ? t('app:signup.whoSelf') : none;
        case 'child': return picked ? t('app:signup.pickedLine', { name: fullName(picked), date: formatBirthDate(picked.BirthDate) }) : t('app:signup.otherChild');
        case 'name': return `${d.name.trim()} ${d.surname.trim()}`.trim() || none;
        case 'birth': {
            const b = parseBirthDate(d.birthDate);
            return b ? formatBirthDate(b) : d.birthDate.trim() || none;
        }
        case 'sex': return d.sex === 'm' ? t('app:signup.sexM') : d.sex === 'f' ? t('app:signup.sexF') : t('app:signup.sexNone');
        case 'oib': return d.oib.trim() || none;
        case 'address': return [d.address.trim(), [d.postalCode.trim(), d.city.trim()].filter(Boolean).join(' ')].filter(Boolean).join(', ') || none;
        case 'relation': return d.relation ? RELATION_ANSWER(d.relation, t) : none;
        case 'group': {
            const g = ctx.form.groups.find((x) => x.GroupID === d.groupID);
            return g ? groupLabel(g) : t('app:signup.groupAny');
        }
        case 'phone': return d.phone.trim() || none;
        case 'contacts': return d.contacts.length
            ? d.contacts.map((c) => [c.name.trim() || none, c.relation ? RELATION_ANSWER(c.relation, t) : null].filter(Boolean).join(' · ')).join('; ')
            : t('app:signup.contactsNone');
        case 'notice': case 'rules': return (s === 'notice' ? d.notice : d.rules) ? t('app:consents.answerConfirm') : t('app:signup.notConfirmed');
        case 'note': return d.note.trim() || none;
        default: return '';
    }
}

/** A step's title on the summary (the old labels). */
export function stepTitle(s: SignupStep, ctx: SignupContext, t: Tr): string {
    const qid = questionID(s);
    if (qid !== null) return ctx.form.questions.find((x) => x.QuestionID === qid)?.Label ?? '';
    const p = purposeOf(s);
    if (p !== null) return consentOf(ctx.form, p)?.Title ?? p;
    switch (s) {
        case 'who': return t('app:signup.whoTitle');
        case 'child': return t('app:signup.pickChild');
        case 'name': return t('app:signup.nameTitle');
        case 'birth': return t('app:signup.birthDate');
        case 'sex': return t('app:signup.sex');
        case 'oib': return t('app:signup.oib');
        case 'address': return t('app:signup.address');
        case 'relation': return t('app:signup.iAm');
        case 'group': return t('app:signup.groupTitle');
        case 'phone': return t('app:signup.myPhone');
        case 'contacts': return t('app:signup.contactsOther');
        case 'notice': return consentOf(ctx.form, 'notice')?.Title ?? t('app:consents.purpose.notice');
        case 'rules': return consentOf(ctx.form, 'rules')?.Title ?? t('app:consents.purpose.rules');
        case 'note': return t('app:signup.note');
        default: return '';
    }
}

/** The summary: a row per step walked, in its order, each opening its step; a row's problem in words. */
export function summaryRows(d: SignupDraft, ctx: SignupContext, t: Tr): SummaryRow[] {
    return signupSteps(d, ctx).filter((s) => s !== 'summary').map((s) => {
        const problem = stepProblem(s, d, ctx);
        const section: SummaryRow['section'] = questionID(s) !== null ? 'questions'
            : s === 'notice' || s === 'rules' || purposeOf(s) !== null ? 'consents' : s === 'note' ? 'note' : 'who';
        return { step: s, title: stepTitle(s, ctx, t), line: answerText(s, d, ctx, t), problem: problem ? t(problem.key, problem.params) : null, section };
    });
}

/** "Slanjem potvrđujete …": a child's or my own (as before). */
export const signNoteKey = (d: Pick<SignupDraft, 'who'>): string => (d.who === 'self' ? 'app:signup.signNoteSelf' : 'app:signup.signNote');
/** The optional purposes' hint: a child's or my own (as before). */
export const optionalHintKey = (d: Pick<SignupDraft, 'who'>): string => (d.who === 'self' ? 'app:signup.optionalHintSelf' : 'app:signup.optionalHint');

/** Što je ovo? of the first screen: the old lead. */
export const SIGNUP_WHAT_IS: readonly string[] = ['app:signup.lead'];
