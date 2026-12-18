import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { fitUntilFor, type MedicalCheckRow, type MemberMedical } from '@library/services/medicalService';
import { parseBirthDate } from '../birthDate';
import { addDays } from '../dateStep';
import {
    EXAM_MAX_YEARS, emptyExam, examActions, examBounds, examInput, examRow, examSteps, fitBounds, fitShown, isMinor, mayWrite, medicalWhatIs, statusTone,
    typedExam, withExam,
} from '../medicalView';

/**
 * Task 59 (docs/LAYOUT-ONE-HAND.md §2 "Moja djeca, Članstvo, Popis članova", §6 24 and 25, Appendix A.26 items 246–248 and A.11
 * item 120): the medical certificate as utils/medicalView.ts works it out, held against THE OLD BLOCK (components/MedicalBlock
 * before task 59, its rules copied below): the exams' two actions for exactly whom they showed, the status's tone with its word,
 * the form's steps and **WHAT SPREMI SENDS = THE OLD BODY** (random exams and dates; the date bounds are the API's own range,
 * api/src/modules/core/medical/medicalRules.ts). And the sources: THE READS AS BEFORE -- the staff's page reads once on the row's
 * tap (one logged look) and keeps it, the parent's is read at once by Članstvo; never on a socket event, a timer or a focus refresh
 * -- the two asking pages, the testIDs e2eTask20ui drives.
 */
const root = join(__dirname, '..', '..');
const apiRoot = join(root, '..', '..', '..', 'api');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const HR = locale('HR');
const EN = locale('EN');
const tr = (key: string, vars?: Record<string, unknown>): string => {
    const v = key.replace(/^app:/, '').split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], HR);
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};

let seed = 59;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)];

// ── the old block's rules, copied (components/MedicalBlock before task 59) ──────────────────────────────────────────────
const oldConfirm = (c: Pick<MedicalCheckRow, 'EnteredBy' | 'ConfirmedAt'>, my: MemberMedical['my']) => Number(my.CanConfirm) === 1 && c.EnteredBy !== 'staff' && !c.ConfirmedAt;
const oldDelete = (c: Pick<MedicalCheckRow, 'Mine' | 'ConfirmedAt'>, my: MemberMedical['my']) =>
    (my.View === 'staff' && Number(my.CanWrite) === 1) || (my.View === 'parent' && Number(c.Mine) === 1 && !c.ConfirmedAt);
/** The old form: exam and "vrijedi do" typed as dd.mm.gggg (an empty one = worked out), the consent switch for a minor. */
const oldBody = (exam: string, fit: string, consent: boolean, minor: boolean) => {
    const examDay = parseBirthDate(exam);
    const fitDay = fit.trim() ? parseBirthDate(fit) : null;
    if (!examDay) return null;
    return { ExamDate: examDay, ...(fitDay ? { FitUntil: fitDay } : {}), ...(minor ? { GuardianConsent: consent ? 1 : 0 } : {}) };
};
const hr = (iso: string) => `${Number(iso.slice(8, 10))}.${Number(iso.slice(5, 7))}.${iso.slice(0, 4)}`;

describe('the exam\'s actions: for exactly whom they showed before', () => {
    it('every view, write and confirm right, entry kind, mine or not, confirmed or not', () => {
        for (const View of ['staff', 'parent'] as const) for (const CanWrite of [0, 1]) for (const CanConfirm of [0, 1])
            for (const EnteredBy of ['staff', 'guardian', 'self'] as const) for (const Mine of [0, 1]) for (const ConfirmedAt of [null, '2026-11-01']) {
                const my = { View, Role: 'x', CanWrite, WriteCode: 0, CanConfirm };
                const c = { EnteredBy, Mine, ConfirmedAt } as MedicalCheckRow;
                assert.deepEqual(examActions(c, my), { confirm: oldConfirm(c, my), delete: oldDelete(c, my) });
                assert.equal(mayWrite(my), CanWrite === 1);
            }
    });
    it('the status\'s tone comes with its word (R10): ok good, warn warn, bad bad', () => {
        assert.equal(statusTone({ Icon: 'ok' }), 'good');
        assert.equal(statusTone({ Icon: 'warn' }), 'warn');
        assert.equal(statusTone({ Icon: 'bad' }), 'bad');
        assert.equal(statusTone(null), null);
        assert.equal(HR.medical.status.valid, 'Vrijedi');
    });
});

describe('Upiši pregled: one question per screen, the API\'s range, THE OLD BODY', () => {
    it('the steps: the exam, "vrijedi do", a minor\'s consent (no member row = a minor, as before)', () => {
        assert.deepEqual(examSteps(true), ['exam', 'fit', 'consent']);
        assert.deepEqual(examSteps(false), ['exam', 'fit']);
        assert.equal(isMinor({ member: null }), true);
        assert.equal(isMinor({ member: { IsMinor: 0 } as MemberMedical['member'] }), false);
        assert.deepEqual(emptyExam('2026-12-09'), { exam: '2026-12-09', fit: null, consent: true });
    });
    it('the exam\'s range is the API\'s (examDateAllowed: not after today, at most 5 years back); "vrijedi do" shorter only', () => {
        const rules = readFileSync(join(apiRoot, 'src', 'modules', 'core', 'medical', 'medicalRules.ts'), 'utf8');
        assert.match(rules, new RegExp(`MEDICAL_EXAM_MAX_YEARS = ${EXAM_MAX_YEARS};`));
        assert.match(rules, /examDate <= today && examDate >= addMonths\(today, -12 \* MEDICAL_EXAM_MAX_YEARS\)/);
        assert.deepEqual(examBounds('2026-12-09'), { min: '2021-12-09', max: '2026-12-09' });
        assert.deepEqual(examBounds('2028-02-29'), { min: '2023-02-28', max: '2028-02-29' });
        assert.deepEqual(fitBounds('2026-12-08', 12), { min: '2026-12-08', max: fitUntilFor('2026-12-08', 12) });
        assert.match(rules, /fitUntil >= examDate && fitUntil <= fitUntilFor\(examDate, months\)/);
    });
    it('the typed fallback: a real day inside the range, else today\'s words', () => {
        assert.deepEqual(typedExam('8.12.2026', '2026-12-09', parseBirthDate), { day: '2026-12-08' });
        assert.deepEqual(typedExam('08.12.2026.', '2026-12-09', parseBirthDate), { day: '2026-12-08' });
        assert.deepEqual(typedExam('x', '2026-12-09', parseBirthDate), { error: 'app:medical.examInvalid' });
        assert.deepEqual(typedExam('10.12.2026', '2026-12-09', parseBirthDate), { error: 'app:medical.examRange' });
        assert.deepEqual(typedExam('1.1.2020', '2026-12-09', parseBirthDate), { error: 'app:medical.examRange' });
    });
    it('3 000 random forms: Spremi sends what the old form sent for the same answers', () => {
        const today = '2026-12-09';
        for (let i = 0; i < 3000; i++) {
            const months = pick([6, 12, 24]);
            const exam = addDays(today, -Math.floor(rnd() * 1800));
            const worked = fitUntilFor(exam, months);
            const minor = rnd() < 0.6;
            const consent = rnd() < 0.7;
            // "vrijedi do": left as worked out, or a shorter day inside the range (what the DateStep allows).
            const shorter = rnd() < 0.4 ? addDays(exam, Math.floor(rnd() * 300)) : null;
            const fit = shorter && shorter < worked ? shorter : null;
            let d = withExam(emptyExam(today), exam);
            d = { ...d, fit, consent };
            assert.equal(fitShown(d, months), fit ?? worked);
            assert.deepEqual(examInput(d, months, minor), oldBody(hr(exam), fit ? hr(fit) : '', consent, minor));
            // The worked-out day chosen on the stepper sends no FitUntil: the old empty field.
            assert.deepEqual(examInput({ ...d, fit: worked }, months, minor), oldBody(hr(exam), '', consent, minor));
        }
    });
    it('a new exam day drops a shorter "vrijedi do" chosen for the old one', () => {
        assert.equal(withExam({ exam: '2026-12-01', fit: '2027-01-01', consent: false }, '2026-12-05').fit, null);
        assert.equal(withExam({ exam: '2026-12-01', fit: '2027-01-01', consent: false }, '2026-12-05').consent, false);
    });
});

describe('the words', () => {
    it('an exam\'s row: the dates, shortened, who entered and confirmed it, the consent -- as the old lines', () => {
        const w = { day: (d: string | null | undefined) => (d ? `d:${d.slice(0, 10)}` : ''), enteredBy: (k: string) => `by:${k}` };
        const c = { ExamDate: '2026-09-01', FitUntil: '2027-08-31', Shortened: 1, EnteredBy: 'guardian', EnteredByName: 'Marija', ConfirmedAt: null, ConfirmedByName: '', GuardianConsent: 1 } as unknown as MedicalCheckRow;
        assert.deepEqual(examRow(c, tr, w), { title: 'Pregled d:2026-09-01 → vrijedi do d:2027-08-31 · skraćeno', line: 'by:guardian (Marija) · nije potvrđeno · privola roditelja predana' });
        const s = { ...c, EnteredBy: 'staff', EnteredByName: 'Tanja', ConfirmedAt: '2026-09-02', Shortened: 0, GuardianConsent: null } as unknown as MedicalCheckRow;
        assert.deepEqual(examRow(s, tr, w), { title: 'Pregled d:2026-09-01 → vrijedi do d:2027-08-31', line: 'upisao/la Tanja' });
    });
    it('Što je ovo?: the interval, the closed note (staff) or the parent\'s note, dates only', () => {
        assert.deepEqual(medicalWhatIs('staff', 24), [{ key: 'app:medical.interval', vars: { n: 24 } }, 'app:medical.closedNote', 'app:medical.datesOnly']);
        assert.deepEqual(medicalWhatIs('parent', null)[1], 'app:medical.parentNote');
        for (const k of ['typeDate', 'examRange', 'fitStepLine', 'confirmTitle', 'confirmBody', 'examTitle', 'logFailed']) {
            assert.equal(typeof HR.medical[k], 'string', k);
            assert.equal(typeof EN.medical[k], 'string', k);
        }
    });
});

describe('the sources: THE READS AS BEFORE, the asking pages, the testIDs', () => {
    const block = code('components/MedicalBlock/index.tsx');
    const member = code('screens/MemberScreen/index.tsx');
    const membership = code('screens/MembershipScreen/index.tsx');
    it('ONE read of the certificate: once when the page opens (staff: one logged look on the row\'s tap), never again while kept', () => {
        assert.equal((block.match(/svc\.member\(/g) ?? []).length, 1);
        assert.match(block, /const hadKept = !!kept\?\.data;\s*useEffect\(\(\) => \{ if \(on && !hadKept\) void load\(\); \}, \[on, load, hadKept\]\);/);
        assert.doesNotMatch(block, /realtime|useOnTopAgain|setInterval|setTimeout|bumpCounter|useFocus/);
        assert.match(member, /onPress=\{\(\) => setPage\('medical'\)\} testID="member-medical-open"/);
        assert.match(member, /kept=\{\{ data: medicalKept, keep: setMedicalKept \}\}/);
        // The parent's: Članstvo reads at once (own / full only) and the page shows what it kept; its row opens only once read.
        assert.match(membership, /disabled=\{!medical\.data\}/);
        assert.match(membership, /testID=\{medical\.data \? 'membership-row-medical' : 'membership-row-medical-loading'\}/);
        // A failure's retry is a tap.
        assert.match(block, /onPress=\{med\.retry\} testID=\{`\$\{testID\}-refused`\}/);
    });
    it('the writes answer the member\'s sets (no second read); Spremi sends the module\'s body', () => {
        assert.match(block, /svc\.add\(memberID, examInput\(draft, months, minor\)\)/);
        assert.match(block, /if \(r\.success && r\.data\) \{ med\.set\(r\.data\); return true; \}/);
        assert.equal((block.match(/svc\.memberLog\(/g) ?? []).length, 2, 'Tko je gledao: on opening its page, and its retry');
    });
    it('Potvrdi s papira asks on the page (it did not); Obriši asks with today\'s words; no alert', () => {
        assert.match(block, /question=\{confirm \? t\('medical\.confirmTitle'\) : t\('medical\.deleteTitle'\)\}/);
        assert.match(block, /body=\{confirm \? t\('medical\.confirmBody', \{ date \}\) : t\('medical\.deleteBody', \{ date \}\)\}/);
        assert.doesNotMatch(block, /appAlert|<Switch|TouchableOpacity/);
    });
    it('the testIDs e2eTask20ui drives (membership-medical-*, member-medical-*)', () => {
        for (const id of ['${testID}-status-${s.Status}', '${testID}-line', '${testID}-unconfirmed', '${testID}-consent-missing', '${testID}-add', '${testID}-form',
            '${testID}-exam', '${testID}-save', '${testID}-log-open', '${testID}-log', '${testID}-log-empty', '${testID}-readonly', '${testID}-check-${c.MedicalCheckID}',
            '${testID}-confirm-${c.MedicalCheckID}', '${testID}-delete-${c.MedicalCheckID}', '${testID}-consent', '${testID}-fit']) {
            assert.ok(block.includes(id), id);
        }
    });
});
