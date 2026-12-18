/**
 * Upisi for one hand (task 63; docs/LAYOUT-ONE-HAND.md §2 "The board's records", Appendix A.31 items 292–295), worked out here so
 * screens/KlubSignupsScreen only draws it:
 *   * THE LIST: **Čekaju odluku (3) · Svi** a Segment (they were 32 pt chips); each request a row → its page: the name, "12. 3. 2017.
 *     · U11" (or "grupu odlučuje klub"), "Poslao/la …", its status IN WORDS in its tone with "stigao odgovor" / "pitanje poslano";
 *     the footnote in Što je ovo?;
 *   * A REQUEST'S PAGE: the name as the answer, its status in its tone; what the form carried as `Facts` (rođen, OIB, adresa, željena
 *     grupa, poruka; the parents and the contacts; the answers; what was signed; the club's question and the answer) as before;
 *     **Grupa** a row → U koju grupu? as Choice buttons, a group for another birth year with "⚠ drugo godište" in words; **Odobrite
 *     upis** at the bottom, off with its reason (no group, offline), ASKING ON THE PAGE with the old alert's words; **Više**:
 *     Postavite pitanje → typed with Pošaljite pitanje, **Odbijte zahtjev** → the reason typed with **Odustani · Odbijte** (it was a
 *     17 pt red text); an approved one's **Otvorite člana**.
 * What is sent is the old call's (`svc.decide`). The OIB is the API's to open (the president and the secretary); the decision is
 * audited by the API. Tested in utils/__tests__/signupsView.test.ts.
 */
import type { ClubSignupRequest, ClubSignupRequestRow, SignupGroup } from '@library/services/signupService';
import { groupFitsBirth } from '@library/services/signupService';
import { signupTone } from './clubsView';
import { PURPOSE_KEY, SIGNUP_STATUS_KEY } from './consents';
import { RELATION_KEY } from './labels';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;
/** The screen's formatting: a birth date ("12. 3. 2017."), a day, a group's years ("2015.–2016."). */
export interface SignupsFmt {
    birth: (iso: string | null) => string;
    day: (iso: string | null) => string;
    born: (from: string | null, to: string | null) => string;
}
export type SignupsScope = 'open' | 'all';
type Fact = readonly [label: string, value: string, tone?: ToneKind | null, testID?: string];

/** The Segment's two answers: "Čekaju odluku (3)" (with the API's count once it is in) and "Svi". */
export const signupsScopeOptions = (open: number | null, t: Tr): readonly [readonly ['open', string], readonly ['all', string]] => [
    ['open', `${t('app:klubSignups.scopeOpen')}${open !== null ? ` (${String(open)})` : ''}`],
    ['all', t('app:klubSignups.scopeAll')],
];

/** The status in words ("Čeka odgovor kluba", "Odobren" …) with the question's word while it waits, in its tone. */
export function signupStatusWords(r: Pick<ClubSignupRequestRow, 'Status' | 'HasQuestion' | 'HasAnswer'>, t: Tr): { value: string; valueLine: string | null; tone: ToneKind | null } {
    return {
        value: t(SIGNUP_STATUS_KEY[r.Status] ?? 'app:signup.status.open'),
        valueLine: r.Status === 'open' && r.HasQuestion === 1 ? (r.HasAnswer === 1 ? t('app:klubSignups.answered') : t('app:klubSignups.askedShort')) : null,
        tone: signupTone(r.Status),
    };
}

/** A request's row: the old card's four lines, the status on the right. */
export function signupListRow(r: ClubSignupRequestRow, t: Tr, f: SignupsFmt): { title: string; line: string; value: string; valueLine: string | null; tone: ToneKind | null } {
    const s = signupStatusWords(r, t);
    return {
        title: `${r.Name} ${r.Surname}`.trim(),
        line: [[f.birth(r.BirthDate), r.GroupName || t('app:klubSignups.noGroup')].filter(Boolean).join(' · '), t('app:klubSignups.sentBy', { by: r.ByName, date: f.day(r.CreatedAt) })].join('\n'),
        value: s.value, valueLine: s.valueLine, tone: s.tone,
    };
}

/** The empty list's sentence, by the scope. */
export const signupsEmpty = (scope: SignupsScope): string => (scope === 'open' ? 'app:klubSignups.noneOpen' : 'app:klubSignups.none');

// ── A request ───────────────────────────────────────────────────────────────────────────────────────────────────────────────

type Req = ClubSignupRequest['request'];

/** What the form carried, as the old card's lines: born, OIB, the address, the group wanted, the message, the decision's reason. */
export function signupFacts(q: Req, t: Tr, f: SignupsFmt): Fact[] {
    const address = [q.Address, [q.PostalCode, q.City].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const out: Fact[] = [
        [t('app:klubSignups.fact.born'), f.birth(q.BirthDate) || '–'],
        [t('app:klubSignups.fact.oib'), q.Oib ?? '–', null, 'klub-signup-oib'],
    ];
    if (q.Address || q.City) out.push([t('app:klubSignups.fact.address'), address]);
    out.push([t('app:klubSignups.fact.wanted'), q.GroupName || t('app:klubSignups.noGroup')]);
    if (q.Note) out.push([t('app:klubSignups.fact.note'), q.Note]);
    if (q.DecideReason) out.push([t('app:klubSignups.fact.reason'), q.DecideReason, null, 'klub-signup-reason']);
    return out;
}

/** The sender (self / the relation, the e-mail, the phone) and each contact the form named. */
export function signupContacts(q: Req, t: Tr): Fact[] {
    return [
        [q.ByName, [q.Who === 'self' ? t('app:klubSignups.self') : t(RELATION_KEY[q.Relation] ?? 'app:relation.other'), q.ByEmail, q.Phone].filter(Boolean).join(' · ')],
        ...q.Contacts.map((c): Fact => [c.Name, [t(RELATION_KEY[c.Relation] ?? 'app:relation.other'), c.Email, c.Phone].filter(Boolean).join(' · ')]),
    ];
}

/** The answers to the club's questions ("da" / "ne" for a yes-no one). */
export const signupAnswers = (q: Req, t: Tr): Fact[] =>
    q.Answers.map((a): Fact => [a.Label, a.Kind === 'yesno' ? (a.Value === 'yes' ? t('app:signup.yes') : t('app:signup.no')) : a.Value]);

/** What was signed on the form: each purpose "da" / "ne". */
export const signupConsents = (q: Req, t: Tr): Fact[] =>
    q.Consents.map((c): Fact => [t(PURPOSE_KEY[c.Purpose]), Number(c.Given) === 1 ? t('app:consents.yes') : t('app:consents.no')]);

/** The club's question and the parent's answer (or "Roditelj još nije odgovorio."). */
export const signupQuestion = (q: Req, t: Tr): Fact[] => (q.Question
    ? [[t('app:klubSignups.fact.question'), q.Question], [t('app:klubSignups.fact.answer'), q.Answer || t('app:klubSignups.noAnswerYet'), null, 'klub-signup-answer']]
    : []);

/** A group as a choice: "U11 (2015.–2016.)", and "⚠ drugo godište" in words when the child's birth date is outside its years. */
export function signupGroupChoice(g: SignupGroup, birth: string | null, t: Tr, f: SignupsFmt): { label: string; line: string | null; fits: boolean } {
    const years = f.born(g.BornFrom, g.BornTo);
    const fits = groupFitsBirth(g, birth);
    return { label: `${g.Name}${years ? ` (${years})` : ''}`, line: fits ? null : t('app:klubSignups.otherYear'), fits };
}

/** The Grupa row's value: the picked group's name (its ⚠ in words), or "nije odabrana". */
export function signupGroupValue(groups: readonly SignupGroup[], groupID: number, birth: string | null, t: Tr): { value: string; valueLine: string | null; tone: ToneKind | null } {
    const g = groups.find((x) => x.GroupID === groupID);
    if (!g) return { value: t('app:klubSignups.groupNone'), valueLine: null, tone: null };
    return groupFitsBirth(g, birth) ? { value: g.Name, valueLine: null, tone: null } : { value: g.Name, valueLine: t('app:klubSignups.otherYear'), tone: 'warn' };
}

/** Odobrite upis is off, and says why: offline, or no group picked (the old error's words). Busy shows its own spinner. */
export const signupApproveReason = (groupID: number, offline: boolean): string | null =>
    (offline ? 'app:klubSignups.offline' : !groupID ? 'app:klubSignups.errGroup' : null);

/** The text a question or a refusal needs (the old check: 3 characters), and the old error's words. */
export const signupTextError = (mode: 'question' | 'refuse', text: string): string | null =>
    (text.trim().length < 3 ? (mode === 'refuse' ? 'app:klubSignups.errReason' : 'app:klubSignups.errQuestion') : null);

/** What the page offers, by the request's state: an open one is decided, an approved one opens its member. */
export const signupActions = (q: Pick<Req, 'Status' | 'MemberID'>): { decide: boolean; openMember: boolean } =>
    ({ decide: q.Status === 'open', openMember: !!q.MemberID });

/** Što je ovo?: the list's footnote (the form and the consents' overview are the console's). */
export const SIGNUPS_WHAT_IS: readonly string[] = ['app:klubSignups.footnote'];
