/**
 * Moja djeca for one hand (task 59; docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", §6 24 and 25, Appendix A.23
 * items 224–233), worked out here so screens/ChildrenScreen and components/ChildOverview only draw it:
 *   * THE LIST (A 224–226): each received invitation a tile → its page (Prihvati; **Odbij asks on the page**: it did not ask),
 *     each child a row ("vi ste mama · pratnja · 9 g. · 4. 3. 2015."), **Dodaj dijete** the bottom button (the header's "+" went);
 *   * THE CHILD (A 227–231): the answer, the helper's note for a helper; per club a tile → the club's page (the next occurrences
 *     with Dolazim · Ne dolazim in the child's own colour, then Dolasci, and for a guardian Članarina, Liječnička svjedodžba with
 *     its word and Privole as rows); **Odrasle osobe uz dijete** → its page (each adult a row → the adult's page with today's
 *     actions, each asking with today's words; Pozivi koji čekaju rows → Povuci asking; Dodaj odraslu osobu its bottom button
 *     below six adults); **Vlastiti račun djeteta** a row → its page (from 16 the invitation, under 16 the reason);
 *   * THE TWO FORMS one question per screen (A 232, 233): Dodaj dijete (Ime i prezime → Datum rođenja → Ja sam, NONE PRESELECTED:
 *     "mama" was) and Dodaj odraslu osobu (E-pošta → Ime → Tko je djetetu?, NONE PRESELECTED: "tata" was → Razina, preselected by
 *     the relation as before → Za koju djecu, this child preselected as before). **They send exactly today's bodies**
 *     (`addChildBody`, `inviteBody`).
 * WHO SEES WHAT IS THE API'S, AS BEFORE: a guardian (`Level` full) gets the adults' actions, the pending invitations, the child's own
 * account and Dodaj odraslu osobu; a helper (pratnja) the note, the adults by name and relation and "Ukloni mene" only; the
 * overview's fees, medical dates and consents arrive for a guardian only (a helper's are null). Nothing here widens or narrows it.
 * Tested in utils/__tests__/childrenView.test.ts.
 */
import {
    defaultLevel, GUARDIAN_RELATIONS, MAX_ADULTS_PER_CHILD, OWN_ACCOUNT_MIN_AGE,
    type AddChildInput, type ChildAdult, type ChildInvite, type GuardianInviteInput, type GuardianLevel, type MyChild, type ReceivedInvite, type Relation,
} from '@library/services/personsService';
import type { ChildClub } from '@library/services/homeService';
import type { ToneKind } from './tone';

/** i18next's `t`, as far as this file uses it. */
type Tr = (key: string, vars?: Record<string, unknown>) => string;

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The relation's and the level's words (utils/labels.ts' keys; the screen passes them, so this file needs no i18n). */
export interface Words {
    relation: (r: string | null | undefined) => string;
    level: (l: string | null | undefined) => string;
    /** "4. 3. 2015." */
    day: (d: string | null | undefined) => string;
}

/** "9 g. · 4. 3. 2015." (A 226, 227). */
export const ageLine = (c: { Age: number | null; BirthDate: string | null }, t: Tr, w: Words): string =>
    [c.Age !== null && c.Age !== undefined ? t('app:children.age', { n: c.Age }) : '', w.day(c.BirthDate)].filter(Boolean).join(' · ');

/** A child's row on the list (A 226): the name, "vi ste mama · pratnja · 9 g. · 4. 3. 2015." -- as the old row's words. */
export const childRow = (c: MyChild, t: Tr, w: Words): { title: string; line: string } => ({
    title: `${c.Name} ${c.Surname ?? ''}`.trim(),
    line: [t('app:children.myLinkShort', { relation: w.relation(c.Relation) }), c.Level === 'helper' ? w.level('helper') : '', ageLine(c, t, w)].filter(Boolean).join(' · '),
});

// ── a received invitation (A 225) ─────────────────────────────────────────────────────────────────────────────────────────

/** Its tile on the list: "Poziv" · the inviter · "Ema, Luka · Kao: tata (roditelj / skrbnik)" (or the own account's words). */
export const receivedTile = (inv: ReceivedInvite, t: Tr, w: Words): { label: string; value: string; context: string } => ({
    label: t('app:children.inviteTileLabel'),
    value: inv.InviterName ?? '',
    context: inv.Kind === 'own_account'
        ? t('app:children.inviteTileOwn')
        : `${inv.Children ?? ''} · ${t('app:children.receivedAs', { relation: w.relation(inv.Relation), level: w.level(inv.Level) })}`,
});

/** Its page: the sentence of the old card, "Kao: …", and the level's hint (the old card's 12 pt line). */
export const receivedPage = (inv: ReceivedInvite, t: Tr, w: Words): { answer: string; as: string | null; hint: string | null } => ({
    answer: inv.Kind === 'own_account'
        ? t('app:children.receivedOwn', { name: inv.InviterName ?? '' })
        : t('app:children.received', { name: inv.InviterName ?? '', children: inv.Children ?? '' }),
    as: inv.Kind === 'guardian' ? t('app:children.receivedAs', { relation: w.relation(inv.Relation), level: w.level(inv.Level) }) : null,
    hint: inv.Level === 'helper' ? t('app:children.levelHelperHint') : inv.Kind === 'guardian' ? t('app:children.levelFullHint') : null,
});

// ── the child (A 227–231) ────────────────────────────────────────────────────────────────────────────────────────────────

/** What the child's page offers, by MY link's level only (`Level` full = guardian, helper = pratnja), as before. */
export interface ChildParts {
    /** The helper's "what I can see" note (A 227). */
    helperNote: boolean;
    /** Pozivi koji čekaju, the adults' actions on a helper, Vlastiti račun djeteta (A 229–231): a guardian's. */
    guardian: boolean;
    /** Dodaj odraslu osobu: a guardian, below six adults (A 229). */
    invite: boolean;
    /** "Dijete već ima 6 odraslih osoba, što je najviše.": a guardian at six. */
    full: boolean;
}
export const childParts = (myLevel: GuardianLevel, adults: number): ChildParts => {
    const guardian = myLevel === 'full';
    const atMost = adults >= MAX_ADULTS_PER_CHILD;
    return { helperNote: !guardian, guardian, invite: guardian && !atMost, full: guardian && atMost };
};

/** The child's answer (A 227): the full name, "9 g. · 4. 3. 2015.". */
export const childAnswer = (c: MyChild, t: Tr, w: Words): { value: string; line: string } => ({
    value: `${c.Name} ${c.Surname ?? ''}`.trim(),
    line: ageLine(c, t, w),
});

/** "Vi ste: mama (roditelj / skrbnik)" (A 227). */
export const myLinkLine = (c: Pick<MyChild, 'Relation' | 'Level'>, t: Tr, w: Words): string =>
    t('app:children.myLink', { relation: w.relation(c.Relation), level: w.level(c.Level) });

/** An adult's name as the list says it: "Ana Horvat (vi)". */
export const adultName = (a: Pick<ChildAdult, 'Name' | 'Surname' | 'IsMe'>, t: Tr): string =>
    `${`${a.Name} ${a.Surname ?? ''}`.trim()}${Number(a.IsMe) === 1 ? ` (${t('app:children.you')})` : ''}`;

/** "tata · pratnja" (A 229). */
export const adultLine = (a: Pick<ChildAdult, 'Relation' | 'Level'>, w: Words): string => `${w.relation(a.Relation)} · ${w.level(a.Level)}`;

/** The row Odrasle osobe uz dijete: its value (how many) and its line (the names), or nothing while they load. */
export const adultsRow = (adults: readonly ChildAdult[] | null, t: Tr): { value: string | null; line: string | null } => (adults
    ? { value: String(adults.length), line: adults.map((a) => adultName(a, t)).join(', ') || null }
    : { value: null, line: null });

/** An adult's actions on their page (A 229), exactly the old links: on a helper, a guardian's two; on myself, Ukloni mene. */
export type AdultAction = 'makeGuardian' | 'remove' | 'removeMe';
export const adultActions = (a: Pick<ChildAdult, 'IsMe' | 'Level'>, myLevel: GuardianLevel): AdultAction[] => {
    if (Number(a.IsMe) === 1) return ['removeMe'];
    return myLevel === 'full' && a.Level === 'helper' ? ['makeGuardian', 'remove'] : [];
};

/** The question each action asks on the page: today's alert's title, message and button (A 229). */
export interface AskWords { title: string; body: string; action: string; danger: boolean }
export const adultAsk = (action: AdultAction, a: Pick<ChildAdult, 'Name' | 'Surname' | 'Level'>, guardians: number, t: Tr): AskWords => {
    const name = `${a.Name} ${a.Surname ?? ''}`.trim();
    switch (action) {
        case 'makeGuardian':
            return { title: t('app:children.makeGuardianTitle'), body: t('app:children.makeGuardianBody', { name }), action: t('app:children.makeGuardian'), danger: false };
        case 'remove':
            return { title: t('app:children.removeTitle'), body: t('app:children.removeBody', { name }), action: t('app:children.remove'), danger: true };
        case 'removeMe':
            return {
                title: t('app:children.removeMeTitle'),
                body: a.Level === 'full' && guardians <= 1 ? t('app:children.removeMeLastBody') : t('app:children.removeMeBody'),
                action: t('app:children.remove'),
                danger: true,
            };
    }
};

/** A pending invitation's row (A 230): the e-mail (or the name), "tata · pratnja · vrijedi do …" / "vlastiti račun djeteta · …". */
export const pendingRow = (inv: ChildInvite, t: Tr, w: Words): { title: string; line: string } => ({
    title: inv.Email ?? inv.Name ?? t('app:children.pendingOther'),
    line: `${inv.Kind === 'own_account' ? t('app:children.pendingOwn') : adultLine({ Relation: inv.Relation as Relation, Level: inv.Level as GuardianLevel }, w)} · ${t('app:children.pendingUntil', { date: w.day(inv.ExpiresAt) })}`,
});

/** The child's own account (A 231): has one, the invitation waits, may have one (from 16), or not yet (under 16). */
export type OwnState = 'has' | 'pending' | 'may' | 'under16';
export const ownState = (hasAccount: boolean, age: number | null | undefined, invites: readonly Pick<ChildInvite, 'Kind'>[]): OwnState => {
    if (hasAccount) return 'has';
    if (age === null || age === undefined || age < OWN_ACCOUNT_MIN_AGE) return 'under16';
    return invites.some((i) => i.Kind === 'own_account') ? 'pending' : 'may';
};
/** Its words, today's sentences. */
export const ownLine = (s: OwnState, name: string, t: Tr): string => (s === 'has' ? t('app:children.ownHas', { name })
    : s === 'pending' ? t('app:children.ownPending')
        : s === 'may' ? t('app:children.ownMay', { name })
            : t('app:children.ownUnder16', { n: OWN_ACCOUNT_MIN_AGE }));

// ── the overview per club (task 25's ChildOverview; A 228) ───────────────────────────────────────────────────────────────

/** "7 od 8 · 88 %" from a totals row (the API's numbers), or null when there is none. */
export const cameOf = (r: Record<string, unknown> | null | undefined, t: Tr, percent: (p: number | null) => string): string | null => (r
    ? `${t('app:attendance.cameOf', {
        came: Number(r['Present'] ?? 0) + Number(r['Late'] ?? 0), of: Number(r['Present'] ?? 0) + Number(r['Late'] ?? 0) + Number(r['Absent'] ?? 0),
    })} · ${percent(r['Percent'] as number | null)}`
    : null);

/** A club's totals: this month and the season (A 228's "Ovaj mjesec: 7 od 8 · 88 %", "Sezona …"). */
export const clubTotals = (c: Pick<ChildClub, 'attendance'>): { month: Record<string, unknown> | null; season: Record<string, unknown> | null } => ({
    month: c.attendance?.totals.find((x) => x['Scope'] === 'month') ?? null,
    season: c.attendance?.totals.find((x) => x['Scope'] === 'season') ?? null,
});

/** The club's rows a guardian gets (A 228): the API sends them for a guardian; a helper's are null, and so they are not drawn. */
export const guardianRowsShown = (level: GuardianLevel | string): boolean => level !== 'helper';

/** The fee row's value (A 228): "Otvoreno: 45,00 €" (warn), "Sve je podmireno.", "Nema zaduženja.". */
export const feesValue = (fees: ChildClub['fees'], t: Tr, money: (c: number) => string): { value: string; tone: ToneKind | null } => {
    if (!fees) return { value: t('app:childOverview.noFees'), tone: null };
    if (Number(fees.OpenCount) === 0) return { value: t('app:fees.settled'), tone: 'good' };
    return { value: t('app:fees.openLine', { amount: money(fees.OpenCents) }), tone: 'warn' };
};

/** The consents row's value (A 228): "Bez odgovora: 1" (bad), "Sve je odgovoreno.", "Privole se ovdje ne potpisuju.". */
export const consentsValue = (consents: ChildClub['consents'], t: Tr): { value: string; tone: ToneKind | null } => {
    if (!consents) return { value: t('app:childOverview.noConsents'), tone: null };
    if (consents.Missing.length > 0) return { value: t('app:childOverview.consentsMissing', { n: consents.Missing.length }), tone: 'bad' };
    return { value: t('app:childOverview.consentsDone'), tone: null };
};

/** A club's tile on the child's page: the club, its groups, the next occurrence (or "Nema termina …"). */
export const clubTile = (c: Pick<ChildClub, 'ClubName' | 'Groups' | 'events'>, t: Tr, next: (e: ChildClub['events'][number]) => string): { label: string; value: string; context: string } => ({
    label: c.ClubName,
    value: c.Groups || t('app:memberships.noGroup'),
    context: c.events.length > 0 ? t('app:childOverview.nextLine', { what: next(c.events[0]) }) : t('app:childOverview.noEvents'),
});

/** The person order Početna and Raspored colour by ([me, ...my children]): the child's own colour on its page too. */
export const personOrderOf = (me: { PersonID: number } | null, children: readonly { PersonID: number }[]): number[] =>
    [...(me ? [me.PersonID] : []), ...children.map((c) => c.PersonID)];

// ── Dodaj dijete, one question per screen (A 233) ──────────────────────────────────────────────────────────────────────────

export type AddChildStep = 'name' | 'birth' | 'iAm';
export const ADD_CHILD_STEPS: readonly AddChildStep[] = ['name', 'birth', 'iAm'];
export interface AddChildDraft { name: string; surname: string; birth: string; iAm: Relation | null }
/** None preselected (it was "mama"). */
export const emptyChild = (): AddChildDraft => ({ name: '', surname: '', birth: '', iAm: null });
/** Why a step cannot go on, today's words: the name, the date as dd.mm.gggg, and (new) the relation chosen. */
export const addChildReason = (step: AddChildStep, d: AddChildDraft, parse: (s: string) => string | null): string | null => {
    if (step === 'name') return d.name.trim() ? null : 'app:children.errName';
    if (step === 'birth') return parse(d.birth) ? null : 'app:children.errBirth';
    return d.iAm && GUARDIAN_RELATIONS.includes(d.iAm) ? null : 'app:children.errIAm';
};
/** EXACTLY TODAY'S BODY (POST /persons/children). */
export const addChildBody = (d: AddChildDraft, parse: (s: string) => string | null): AddChildInput | null => {
    const day = parse(d.birth);
    if (!d.name.trim() || !day || !d.iAm) return null;
    return { Name: d.name.trim(), Surname: d.surname.trim() || undefined, BirthDate: day, Relation: d.iAm as AddChildInput['Relation'] };
};

// ── Dodaj odraslu osobu, one question per screen (A 232) ───────────────────────────────────────────────────────────────────

export type InviteStep = 'email' | 'name' | 'relation' | 'level' | 'children';
export const INVITE_STEPS: readonly InviteStep[] = ['email', 'name', 'relation', 'level', 'children'];
export interface InviteDraft { email: string; name: string; relation: Relation | null; level: GuardianLevel; forChildren: number[] }
/** No relation preselected (it was "tata"); the level follows the relation as before; this child preselected as before. */
export const emptyInvite = (childID: number | null): InviteDraft => ({ email: '', name: '', relation: null, level: 'full', forChildren: childID ? [childID] : [] });
/** A relation picked: the level it brings (defaultLevel, as before). */
export const pickRelation = (d: InviteDraft, r: Relation): InviteDraft => ({ ...d, relation: r, level: defaultLevel(r) });
/** A child's row on Za koju djecu: chosen or not. */
export const toggleChild = (d: InviteDraft, id: number): InviteDraft =>
    ({ ...d, forChildren: d.forChildren.includes(id) ? d.forChildren.filter((x) => x !== id) : [...d.forChildren, id] });
/** The children a guardian may invite for: only those I am a guardian of, as before. */
export const inviteChildren = <C extends Pick<MyChild, 'Level'>>(children: readonly C[]): C[] => children.filter((c) => c.Level === 'full');
/** Why a step cannot go on: today's two sentences, and (new) the relation chosen. */
export const inviteReason = (step: InviteStep, d: InviteDraft): string | null => {
    if (step === 'email') return EMAIL.test(d.email.trim().toLowerCase()) ? null : 'app:children.errEmail';
    if (step === 'relation') return d.relation ? null : 'app:children.errRelation';
    if (step === 'children') return d.forChildren.length > 0 ? null : 'app:children.errNoChild';
    return null;
};
/** EXACTLY TODAY'S BODY (POST /persons/invites, Kind guardian). */
export const inviteBody = (d: InviteDraft): GuardianInviteInput | null => {
    const mail = d.email.trim().toLowerCase();
    if (!EMAIL.test(mail) || !d.relation || d.forChildren.length === 0) return null;
    return { Kind: 'guardian', Email: mail, Name: d.name.trim() || undefined, Relation: d.relation, Level: d.level, ChildIDs: d.forChildren };
};

/** The next step of a form, or null at its last. */
export const nextStep = <S>(steps: readonly S[], s: S): S | null => {
    const i = steps.indexOf(s);
    return i >= 0 && i + 1 < steps.length ? steps[i + 1] : null;
};
/** "Korak 2 od 3". */
export const stepLine = <S>(steps: readonly S[], s: S, t: Tr): string => t('app:children.stepOf', { n: steps.indexOf(s) + 1, of: steps.length });

// ── Što je ovo? ──────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The list's: the "no family account" footnote (A 226), then Kako: Dodajte dijete i pozovite drugu odraslu osobu. */
export const LIST_WHAT_IS = ['app:children.privacyNote'] as const;
/** The child's and its adults' page: the adults' hint by my level (A 229), the add form's hint. */
export const adultsWhatIs = (guardian: boolean): string[] => [guardian ? 'app:children.adultsNoteGuardian' : 'app:children.adultsNote', 'app:children.privacyNote'];
