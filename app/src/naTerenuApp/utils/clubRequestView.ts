/**
 * Prijava kluba for one hand (task 60; docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
 * invitations", Appendix A.27 items 257–262), worked out here so screens/ClubRequestScreen only draws it. ONE QUESTION PER SCREEN
 * (it was about fifteen on one), each step a level over the first screen:
 *   the first screen   OIB kluba (typed, Potraži) and MOJI ZAHTJEVI as rows (a failed read says so: it said "none")
 *   data               the register's data (or "not in the register"): the legal name as the answer, each field a row → typed
 *                      on its own page; **Točno** goes on (the name and the postal code checked here, as the old send did)
 *   legalForm · vat · profit · books   the tax profile, one question each, as before (the register's form or udruga, Ne, Ne,
 *                      Jednostavno preselected), the live note of what it switches under each (`taxSwitches`, as before)
 *   founded            Godina osnivanja, typed, SAID AS REQUIRED (it was required and unmarked)
 *   sports             KOJI SPORT? (task 69, PLAN §3.1 step 1): the sports list as chosen Rows, one or more; Ostalo opens a typed
 *                      name; under it the live line of what the choice switches on (`sportsLines`, the library's `offeredBy`)
 *   role               Vaša uloga: Predsjednik · Blagajnik · Tajnik, NONE PRESELECTED (Predsjednik was)
 *   president          not the president: the president's e-mail and name
 *   note               Napomena (nije obavezno) → **Pošalji zahtjev**
 * and it sends THE OLD `create` BODY (`createBody`) with the sports chosen (`Sports`, task 69). Anybody signed in, as before; the requests are only the sender's
 * (the API's GET /club-requests). Tested in utils/__tests__/clubRequestView.test.ts.
 */
import {
    offeredBy, sportName, taxSwitches, type Bookkeeping, type ClubFeatureKey, type ClubRole, type LegalForm, type Sport,
} from '@library/services/clubsService';
import type { ClubRequestInput, MyClubRequest, RnoLookup } from '@library/services/clubRequestsService';
import type { ToneKind } from './tone';

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The form, as the old screen's, but the role is not chosen until I choose it. */
export interface CrForm {
    legalName: string; shortName: string; address: string; postalCode: string; city: string; rnoNumber: string;
    legalForm: LegalForm; inVat: boolean; profitTax: boolean; bookkeeping: Bookkeeping; founded: string;
    role: ClubRole | null; presidentEmail: string; presidentName: string; note: string;
    /** Task 69, Koji sport?: the sports chosen (in the order tapped), and Ostalo's typed name. */
    sports: Pick<Sport, 'SportID' | 'Kind' | 'NameHr' | 'NameEn'>[]; otherName: string;
}

/** The fields of the data step, each a row → its own page (in the old form's order). */
export type CrField = 'legalName' | 'shortName' | 'address' | 'postalCode' | 'city' | 'rnoNumber';
export const CR_FIELDS: readonly CrField[] = ['legalName', 'shortName', 'address', 'postalCode', 'city', 'rnoNumber'];
/** Each field's input, as the old one's (its length, the number pad). */
export const CR_FIELD_INPUT: Record<CrField, { max: number; numeric?: boolean; placeholder?: string }> = {
    legalName: { max: 200 }, shortName: { max: 60, placeholder: 'app:clubRequest.shortNamePlaceholder' }, address: { max: 200 },
    postalCode: { max: 5, numeric: true }, city: { max: 80 }, rnoNumber: { max: 20 },
};
/** The labels, as the old form's (written out for bin/CheckI18nCodeKeys.sh). */
export const CR_FIELD_KEY: Record<CrField, string> = {
    legalName: 'app:clubRequest.legalName', shortName: 'app:clubRequest.shortName', address: 'app:clubRequest.address',
    postalCode: 'app:clubRequest.postalCode', city: 'app:clubRequest.city', rnoNumber: 'app:clubRequest.rnoNumber',
};

export type CrStep = 'data' | 'legalForm' | 'vat' | 'profit' | 'books' | 'founded' | 'sports' | 'role' | 'president' | 'note';

/** The form from the lookup, as the old `emptyForm`, but NO ROLE PRESELECTED (it was 'president'). */
export const emptyCrForm = (l: RnoLookup | null): CrForm => ({
    legalName: l?.Name ?? '', shortName: '', address: l?.Address ?? '', postalCode: l?.PostalCode ?? '', city: l?.City ?? '',
    rnoNumber: l?.RnoNumber ?? '', legalForm: l?.LegalFormKey ?? 'udruga', inVat: false, profitTax: false, bookkeeping: 'single',
    founded: '', role: null, presidentEmail: '', presidentName: '', note: '', sports: [], otherName: '',
});

/** The steps in order: the president's e-mail and name only when I am not the president (before the role is chosen: not yet). */
export const crSteps = (role: ClubRole | null): CrStep[] => [
    'data', 'legalForm', 'vat', 'profit', 'books', 'founded', 'sports', 'role', ...(role && role !== 'president' ? ['president' as const] : []), 'note',
];
export const nextCrStep = (role: ClubRole | null, s: CrStep): CrStep | null => {
    const steps = crSteps(role);
    const i = steps.indexOf(s);
    return i >= 0 && i + 1 < steps.length ? steps[i + 1] : null;
};

const yearOf = (f: Pick<CrForm, 'founded'>): number => Number(f.founded ?? 0);
const yearOk = (f: Pick<CrForm, 'founded'>): boolean => { const y = yearOf(f); return Number.isInteger(y) && y >= 1800 && y <= new Date().getFullYear(); };

/**
 * Why a step may not go on, its i18n key (the old send's checks, each on its own step, in the old order), or null. Only the
 * role is new: there is none until I choose one.
 */
export const crStepReason = (s: CrStep, f: CrForm): string | null => {
    switch (s) {
        case 'data':
            if (!f.legalName.trim()) return 'app:clubRequest.needName';
            if (!/^(\d{5})?$/.test(f.postalCode.trim())) return 'app:clubRequest.badPostal';
            return null;
        case 'founded': return yearOk(f) ? null : 'app:clubRequest.badYear';
        case 'sports':
            if (f.sports.length === 0) return 'app:clubRequest.needSport';
            if (f.sports.some((x) => x.Kind === 'other') && f.otherName.trim().length < 2) return 'app:clubRequest.needOtherName';
            return null;
        case 'role': return f.role ? null : 'app:clubRequest.needRole';
        case 'president': return f.role !== 'president' && !EMAIL_RE.test(f.presidentEmail.trim()) ? 'app:clubRequest.needPresident' : null;
        default: return null;
    }
};

/** The first step that is not ready, or null: the send goes only when every step is. */
export const crBlocked = (f: CrForm): string | null => {
    for (const s of crSteps(f.role)) { const r = crStepReason(s, f); if (r) return r; }
    return null;
};

/** THE OLD `create` BODY, field for field (null while a step is not ready). */
export const createBody = (oib: string, f: CrForm): ClubRequestInput | null => {
    if (crBlocked(f) || !f.role) return null;
    return {
        Oib: oib, LegalName: f.legalName.trim(), ShortName: f.shortName.trim() || undefined, Address: f.address.trim(),
        PostalCode: f.postalCode.trim(), City: f.city.trim(), RnoNumber: f.rnoNumber.trim(), LegalForm: f.legalForm,
        InVat: f.inVat ? 1 : 0, ProfitTaxPayer: f.profitTax ? 1 : 0, Bookkeeping: f.bookkeeping, FoundedYear: yearOf(f),
        RoleClaimed: f.role,
        PresidentEmail: f.role === 'president' ? undefined : f.presidentEmail.trim().toLowerCase(),
        PresidentName: f.role === 'president' ? undefined : f.presidentName.trim(),
        Note: f.note.trim() || undefined,
        Sports: f.sports.map((x) => (x.Kind === 'other' ? { SportID: x.SportID, Name: f.otherName.trim() } : { SportID: x.SportID })),
    };
};

// ── Koji sport? (task 69) ────────────────────────────────────────────────────────────────────────────────────────────────

/** A tap on a sport's row: chosen, or not any more (the order tapped kept; at most 10, the API's). */
export const MAX_SPORTS = 10;
export const toggleSport = (f: CrForm, s: Pick<Sport, 'SportID' | 'Kind' | 'NameHr' | 'NameEn'>): CrForm => {
    const has = f.sports.some((x) => x.SportID === s.SportID);
    if (has) return { ...f, sports: f.sports.filter((x) => x.SportID !== s.SportID) };
    if (f.sports.length >= MAX_SPORTS) return f;
    return { ...f, sports: [...f.sports, { SportID: s.SportID, Kind: s.Kind, NameHr: s.NameHr, NameEn: s.NameEn }] };
};
export const sportChosen = (f: Pick<CrForm, 'sports'>, sportID: number): boolean => f.sports.some((x) => x.SportID === sportID);
/** Ostalo is chosen: its typed name opens under the list. */
export const otherChosen = (f: Pick<CrForm, 'sports'>): boolean => f.sports.some((x) => x.Kind === 'other');

/**
 * THE LIVE LINE under the list: what each chosen sport switches on, in the words of a feature group (the courts and the
 * booking "tereni i rezervacije", the lessons "privatni sati", the ladder and the tournaments "rang-lista i turniri", a team sport's
 * matches "utakmice, sastavi i rezultati": task 79). A sport
 * that switches nothing on has the basic line. The words are `app:clubRequest.featureGroup.<group>`.
 */
export type FeatureGroup = 'courts' | 'lessons' | 'competition' | 'matches';
export const FEATURE_GROUP: Record<ClubFeatureKey, FeatureGroup> = {
    courts: 'courts', booking: 'courts', courtPrices: 'courts', lessons: 'lessons', ladder: 'competition', tournaments: 'competition',
    matches: 'matches',
};
export const FEATURE_GROUP_KEY: Record<FeatureGroup, string> = {
    courts: 'app:clubRequest.featureGroup.courts', lessons: 'app:clubRequest.featureGroup.lessons', competition: 'app:clubRequest.featureGroup.competition',
    matches: 'app:clubRequest.featureGroup.matches',
};
export interface SportLine { name: string; groups: FeatureGroup[] }
export const sportsLines = (f: Pick<CrForm, 'sports' | 'otherName'>, lang: string): SportLine[] =>
    f.sports.map((x) => {
        const groups: FeatureGroup[] = [];
        for (const k of offeredBy([x.Kind])) if (!groups.includes(FEATURE_GROUP[k])) groups.push(FEATURE_GROUP[k]);
        return { name: sportName({ ...x, Name: x.Kind === 'other' ? f.otherName : '' }, lang), groups };
    });

/** The live note (as before): what the tax profile switches, two sentences' keys. */
export const switchNote = (f: Pick<CrForm, 'legalForm' | 'inVat' | 'profitTax' | 'bookkeeping'>): [string, string] => {
    const sw = taxSwitches({ LegalForm: f.legalForm, InVat: f.inVat ? 1 : 0, ProfitTaxPayer: f.profitTax ? 1 : 0, Bookkeeping: f.bookkeeping });
    return [sw.plainCase ? 'app:clubRequest.switch.plain' : 'app:clubRequest.switch.notPlain', sw.offersBooks ? 'app:clubRequest.switch.books' : 'app:clubRequest.switch.noBooks'];
};

// ── Moji zahtjevi (A 262) ────────────────────────────────────────────────────────────────────────────────────────────────

export const CR_STATUS_KEY: Record<string, string> = {
    open: 'app:clubRequest.status.open', approved: 'app:clubRequest.status.approved', refused: 'app:clubRequest.status.refused',
    withdrawn: 'app:clubRequest.status.withdrawn',
};
/** A status's colour beside its word: refused bad (it was red), approved good, the rest none. */
export const crTone = (status: string): ToneKind | null => (status === 'refused' ? 'bad' : status === 'approved' ? 'good' : null);
/** The hint under a status (as before): open "Javit ćemo vam se …", approved "Klub je u pripremi …". */
export const crStatusHint = (status: string): string | null =>
    (status === 'open' ? 'app:clubRequest.statusHint.open' : status === 'approved' ? 'app:clubRequest.statusHint.approved' : null);
/** "Dok zahtjev čeka, za isti klub nije moguće poslati novi.": while one waits, as before. */
export const crWaiting = (requests: readonly Pick<MyClubRequest, 'Status'>[] | null): boolean => (requests ?? []).some((q) => q.Status === 'open');

/** Što je ovo? of the first screen: the lead, and the waiting note while a request waits. */
export const crWhatIs = (requests: readonly Pick<MyClubRequest, 'Status'>[] | null): string[] => [
    'app:clubRequest.lead', ...(crWaiting(requests) ? ['app:clubRequest.waitingNote'] : []),
];
