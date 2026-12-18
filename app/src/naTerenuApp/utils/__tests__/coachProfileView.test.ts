import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { COACH_PROFILE_KEYS, type CoachPage, type CoachProfile } from '@library/services/backgroundService';

import { profileValuesCode } from '../../../../../api/src/modules/core/background/backgroundRules';
import { addDays } from '../dateStep';
import {
    FIELD_EDITOR, PROFILE_WHAT_IS, dateBounds, dateStart, fieldsOf, formOf, profileFacts, profileView, proposalChanged, proposalChanges, proposalLines,
    proposalRows, rowValue, stepperOf, stepperText, valueText, warningText,
} from '../coachProfileView';

/**
 * Task 53 (docs/LAYOUT-ONE-HAND.md §2 "The event form and Moj profil trenera", Appendix A.14): Moj profil trenera as
 * utils/coachProfileView.ts works it out -- the page (the Facts, Upozorenja and Moji prijedlozi as rows, Predložite izmjenu only
 * with the API's `my.CanPropose`), Što mijenjate? (each field's own question: Stepper, switch row, DateStep, typed) and WHAT IS
 * SENT: only the changed fields, as the old form sent them (`formOf` / `fieldsOf` moved unchanged). The steppers' and the
 * dates' ranges are the API's own (`profileValuesCode`, imported: one truth). And the screen's source: a send's failure in its
 * danger tone, a pull never resets an open proposal, leaving with changes asks, the testIDs `api/bin/e2eTask21ui.sh` drives.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const t = (k: string, vars?: Record<string, unknown>) => (vars ? `${k} ${JSON.stringify(vars)}` : k);

const profile: CoachProfile = {
    CoachProfileID: 3, Level: 1, InRegister: 1, RegisterNumber: 'RSK-77', Pedagogical: 0, MentorName: '', MentorLevel: null, LicenceNumber: '',
    LicenceValidUntil: '2027-05-31', TrainingHours: null, TrainingFrom: null, HasContract: 0, ContractFrom: null, BirthDate: '1990-04-02',
};
const pageOf = (over: Partial<CoachPage> = {}): CoachPage => ({
    coach: { UserID: 9, Name: 'Toni', Surname: 'Trener', Roles: 'coach', IsCoach: 1 },
    profile,
    groups: [{ GroupID: 7, Name: 'U11', Minors: 1, Under16: 1, Role: 'coach', Kind: 'main' }],
    warnings: [],
    proposals: [],
    my: { CanPropose: 1 },
    ...over,
} as CoachPage);

describe('the page: what the club entered, my warnings and proposals as rows (§2), Predložite izmjenu per the API', () => {
    it('the 13 fields in their order as Facts, \'—\' for none, a date "31.05.2027.", yes / no in words (as before)', () => {
        const facts = profileFacts(t, pageOf());
        assert.equal(facts.length, 13);
        assert.deepEqual(facts.map(([label]) => label), COACH_PROFILE_KEYS.map((k) => `app:coachProfile.field.${k}`));
        assert.deepEqual(facts[2], ['app:coachProfile.field.RegisterNumber', 'RSK-77']);
        assert.deepEqual(facts[1][1], 'app:coachProfile.yes');
        assert.deepEqual(facts[3][1], 'app:coachProfile.no');
        assert.deepEqual(facts[7][1], '31.05.2027.');
        assert.deepEqual(facts[8][1], '—');
        assert.ok(profileFacts(t, pageOf({ profile: null })).every(([, v]) => v === '—'));
    });
    it('the rows: Upozorenja (or "Nema upozorenja."), Moji prijedlozi when there are any, the button only with CanPropose', () => {
        assert.deepEqual(profileView(pageOf()), { warnings: 0, proposals: 0, canPropose: true, nothingYet: false });
        const v = profileView(pageOf({ warnings: [{ Kind: 'noCheck', GroupID: 7, DaysLeft: null, Unknown: 0 }], proposals: [{ ProposalID: 1, Changes: {}, CreatedAt: '' }], my: { CanPropose: 0 } } as Partial<CoachPage>));
        assert.deepEqual(v, { warnings: 1, proposals: 1, canPropose: false, nothingYet: false });
        assert.equal(profileView(pageOf({ profile: null })).nothingYet, true);
    });
    it('a warning and a proposal in words, as before (my own only: the API sends no other coach\'s; no withdraw)', () => {
        assert.equal(warningText(t, { Kind: 'licence', GroupID: 7, GroupName: 'U11', DaysLeft: 20, Unknown: 0 }), 'app:coachProfile.warning.licence {"n":20} · U11');
        assert.equal(warningText(t, { Kind: 'notInRegister', GroupID: null, DaysLeft: null, Unknown: 1 }), 'app:coachProfile.warning.notInRegisterUnknown');
        const l = proposalLines(t, { ProposalID: 1, Changes: { TrainingHours: 22, TrainingFrom: '2026-01-15' }, Status: 'refused', Reason: 'Nema potvrde', CreatedAt: '' });
        assert.equal(l.changes, 'app:coachProfile.field.TrainingHours: 22; app:coachProfile.field.TrainingFrom: 15.01.2026.');
        assert.equal(l.state, 'app:coachProfile.status.refused · Nema potvrde');
        assert.equal(proposalLines(t, { ProposalID: 2, Changes: {}, CreatedAt: '' }).state, 'app:coachProfile.status.open');
    });
    it('Što je ovo?: "Upozorenja ništa ne priječu; …" (§2) and what a proposal does', () => {
        assert.deepEqual([...PROFILE_WHAT_IS], ['app:coachProfile.warningsHint', 'app:coachProfile.formHint']);
    });
});

describe('Što mijenjate? (§2): each field its own question; only the changes are sent, as before', () => {
    it('Razina 1-5, Razina mentora 3-5 and the hours a Stepper; Registar, Pedagoške, Ugovor switch rows; the dates DateSteps; the rest typed', () => {
        const kinds = Object.fromEntries(COACH_PROFILE_KEYS.map((k) => [k, FIELD_EDITOR[k].kind]));
        assert.deepEqual(kinds, {
            Level: 'stepper', InRegister: 'switch', RegisterNumber: 'text', Pedagogical: 'switch', MentorName: 'text', MentorLevel: 'stepper', LicenceNumber: 'text',
            LicenceValidUntil: 'date', TrainingHours: 'stepper', TrainingFrom: 'date', HasContract: 'switch', ContractFrom: 'date', BirthDate: 'date',
        });
        assert.deepEqual(FIELD_EDITOR.Level, { kind: 'stepper', min: 1, max: 5 });
        assert.deepEqual(FIELD_EDITOR.MentorLevel, { kind: 'stepper', min: 3, max: 5 });
        assert.deepEqual(FIELD_EDITOR.TrainingHours, { kind: 'stepper', min: 0, max: 2000 });
        // The steppers' ends are the API's: inside passes, one past is refused (117905 / 117911).
        assert.equal(profileValuesCode({ level: 5, mentorLevel: 3, trainingHours: 2000 }, '2026-12-08'), 0);
        assert.notEqual(profileValuesCode({ level: 6 }, '2026-12-08'), 0);
        assert.notEqual(profileValuesCode({ mentorLevel: 2 }, '2026-12-08'), 0);
        assert.notEqual(profileValuesCode({ trainingHours: 2001 }, '2026-12-08'), 0);
    });
    it('the rows in the old form\'s order; Broj u Registru only "in the register", Ugovor od only with a contract (as before)', () => {
        const f = formOf(profile);
        assert.deepEqual(proposalRows(f), COACH_PROFILE_KEYS.filter((k) => k !== 'ContractFrom'));
        assert.deepEqual(proposalRows({ ...f, InRegister: false, HasContract: true }), COACH_PROFILE_KEYS.filter((k) => k !== 'RegisterNumber'));
        assert.equal(rowValue(t, f, 'Level'), '1');
        assert.equal(rowValue(t, f, 'TrainingHours'), '—');
    });
    it('only the changed fields go, with their new value (null empties), as the old form sent them', () => {
        const f = formOf(profile);
        assert.deepEqual(proposalChanges(profile, f), {});
        assert.equal(proposalChanged(proposalChanges(profile, f)), false);
        assert.deepEqual(proposalChanges(profile, { ...f, TrainingHours: stepperText(22) }), { TrainingHours: 22 });
        assert.deepEqual(proposalChanges(profile, { ...f, Level: stepperText(null) }), { Level: null });
        assert.deepEqual(proposalChanges(profile, { ...f, Pedagogical: true, LicenceValidUntil: '' }), { Pedagogical: 1, LicenceValidUntil: null });
        // A contract's day goes only with the contract (as before): switched off, it is sent empty.
        assert.deepEqual(proposalChanges({ ...profile, HasContract: 1, ContractFrom: '2025-09-01' }, { ...formOf({ ...profile, HasContract: 1, ContractFrom: '2025-09-01' }), HasContract: false }),
            { HasContract: 0, ContractFrom: null });
        assert.equal(fieldsOf(f).InRegister, 1);
        assert.equal(stepperOf(''), null);
        assert.equal(stepperOf('3'), 3);
    });
    it('the dates\' ranges are the API\'s (profileValuesCode): their ends pass, a day past them is refused; an empty one starts inside', () => {
        const today = '2026-12-08';
        const cases: [string, string][] = [['LicenceValidUntil', 'licenceValidUntil'], ['TrainingFrom', 'trainingFrom'], ['ContractFrom', 'contractFrom'], ['BirthDate', 'birthDate']];
        for (const [k, apiKey] of cases) {
            const b = dateBounds(k as never, today);
            assert.equal(profileValuesCode({ [apiKey]: b.min }, today), 0, `${k} min`);
            assert.equal(profileValuesCode({ [apiKey]: b.max }, today), 0, `${k} max`);
            assert.notEqual(profileValuesCode({ [apiKey]: addDays(b.min, -1) }, today), 0, `${k} below`);
            assert.notEqual(profileValuesCode({ [apiKey]: addDays(b.max, 1) }, today), 0, `${k} above`);
            const s = dateStart(k as never, today);
            assert.ok(s >= b.min && s <= b.max, `${k} start ${s}`);
        }
        assert.equal(dateStart('BirthDate', today), '1996-12-08');
        assert.equal(dateBounds('BirthDate', '2028-02-29').max, '2014-02-28', 'a leap day counts back as the API does');
        assert.equal(valueText(t, 'BirthDate', '1990-04-02'), '02.04.1990.');
    });
});

describe('the screen\'s source (task 53)', () => {
    const src = code('screens/KlubCoachProfileScreen/index.tsx');
    it('a Stepper with its "Nije upisano" end, DateSteps, switch rows; no typed date, no system Switch, no literal size', () => {
        assert.match(src, /<Stepper value=\{stepperOf\(String\(draft\[k\]\)\)\} min=\{ed\.min\} max=\{ed\.max\} off="below"/);
        assert.match(src, /<DateStep value=\{v\}/);
        assert.match(src, /toggle=\{\{ on: !!draft\[k\]/);
        assert.doesNotMatch(src, /GGGG-MM-DD|TouchableOpacity|\bSwitch\b|appAlert/);
        assert.doesNotMatch(code('screens/KlubCoachProfileScreen/styles.ts'), /fontSize: \d|height: \d|minHeight: \d/);
    });
    it('a send\'s failure in its danger tone (it was the success green), the sent note in the success tone', () => {
        assert.match(src, /toneColors\(colors, 'bad'\)\.text \}\]\}[^>]*testID="coach-profile-send-error"/);
        assert.match(src, /toneColors\(colors, 'good'\)\.text \}\]\}[^>]*testID="coach-profile-note"/);
    });
    it('a pull never resets an open proposal (the load sets the page only); leaving it with changes asks; Pošalji waits for a change', () => {
        const load = src.slice(src.indexOf('const load = useCallback'), src.indexOf('useEffect(() => { void load(); }, [load]);'));
        assert.doesNotMatch(load, /setDraft|formOf/);
        assert.match(src, /if \(top\?\.kind === 'propose' && changed\) \{ push\(\{ kind: 'leaveAsk' \}\); return; \}/);
        assert.match(src, /disabled=\{!changed\}/);
        assert.match(src, /svc\.propose\(clubID, changes as CoachProfileFields\)/);
    });
    it('keeps the testIDs api/bin/e2eTask21ui.sh drives, moved with their elements', () => {
        for (const id of ['"coach-profile-screen"', '"coach-profile-card"', '"coach-profile-propose"', '"coach-profile-form"', '`coach-profile-${k}`',
            '"coach-profile-send"', '"coach-profile-note"', '`coach-profile-warning-${w.Kind}`', '"coach-profile-nowarnings"', '`coach-profile-row-${k}`',
            '"coach-profile-field-done"']) assert.ok(src.includes(id), id);
        const e2e = readFileSync(join(root, '..', '..', '..', 'api', 'bin', 'e2eTask21ui.sh'), 'utf8');
        for (const step of ['coach-profile-propose', 'coach-profile-form', 'coach-profile-row-TrainingHours', 'coach-profile-TrainingHours-plus',
            'coach-profile-field-done', 'coach-profile-send', 'coach-profile-note']) assert.ok(e2e.includes(step), step);
    });
    it('App.tsx hands it Što je ovo?', () => {
        assert.match(code('App.tsx'), /<KlubCoachProfileScreen onClose=\{popScreen\} onOpenWhatIs=\{screenProps\.onOpenWhatIs\} onOpenHelp=\{onOpenHelp\} \/>/);
    });
});
