import { describe, expect, it } from '@jest/globals';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { isValidHr01 } from '../fees/feeReference';
import { giveMeMailTemplatePlanNotice, giveMeMailTemplateSubscription } from './subscriptionMails';
import {
    DUE_COLUMNS, PLAN_FEATURES, PLAN_OPEN_REASONS, type PriceList, coverOf, dayWords, dueCsv, monthCents, periodCents, periodsFrom, priceListOn, stateOf,
} from './subscriptionRules';
import { subscriptionReference, subscriptionSlipRow, subscriptionSlipView } from './subscriptionSlip';

const API = join(__dirname, '../../../..');
const read = (p: string): string => readFileSync(join(API, p), 'utf8');
const strip = (s: string): string => s.replace(/--[^\n]*/g, '');
interface Proc { dir: string; name: string; sql: string }
const PROCS: readonly Proc[] = readdirSync(join(API, 'mysql/proc'), { withFileTypes: true }).filter((d) => d.isDirectory())
    .flatMap((d) => readdirSync(join(API, 'mysql/proc', d.name)).filter((f) => f.endsWith('.sql')).map((f) => ({ dir: d.name, name: f.slice(0, -4), sql: read(`mysql/proc/${d.name}/${f}`) })));
const LIST: PriceList = { ValidFrom: '2026-01-01', Tier1Max: 100, Tier1Cents: 1900, Tier2Max: 250, Tier2Cents: 2900, Tier3Cents: 4900, CourtCents: 1000, YearMonths: 10 };

describe('the periods (SubscriptionPeriodsFill\'s twin)', () => {
    it('a month ends the day before the next one begins; 31 January is followed by 28 February and then 31 March', () => {
        expect(periodsFrom('2027-01-31', 31, 'month', 4)).toEqual([
            { from: '2027-01-31', until: '2027-02-27' }, { from: '2027-02-28', until: '2027-03-30' }, { from: '2027-03-31', until: '2027-04-29' }, { from: '2027-04-30', until: '2027-05-30' }]);
        expect(periodsFrom('2028-01-30', 30, 'month', 2)[1].from).toBe('2028-02-29');
        expect(periodsFrom('2027-09-01', 1, 'month', 1)).toEqual([{ from: '2027-09-01', until: '2027-09-30' }]);
        expect(periodsFrom('2028-02-29', 29, 'year', 2)).toEqual([{ from: '2028-02-29', until: '2029-02-27' }, { from: '2029-02-28', until: '2030-02-27' }]);
    });
});

describe('the price', () => {
    it('the steps: 100 and 101 members, 250 and 251', () => {
        const m = (members: number): number => monthCents({ uprava: true, courts: false, members, courtCount: 4, agreedCents: null }, LIST);
        expect([m(0), m(100), m(101), m(250), m(251)]).toEqual([1900, 1900, 2900, 2900, 4900]);
    });
    it('Tereni per court, alone or with Uprava; an agreed amount replaces both; a year is ten months', () => {
        expect(monthCents({ uprava: false, courts: true, members: 300, courtCount: 3, agreedCents: null }, LIST)).toBe(3000);
        expect(monthCents({ uprava: true, courts: true, members: 80, courtCount: 3, agreedCents: null }, LIST)).toBe(4900);
        expect(monthCents({ uprava: true, courts: true, members: 80, courtCount: 3, agreedCents: 1500 }, LIST)).toBe(1500);
        expect(periodCents(1900, 'year', LIST)).toBe(19000);
        expect(periodCents(1900, 'month', LIST)).toBe(1900);
    });
    it('a changed price holds for periods that begin on its day or later', () => {
        const next = { ...LIST, ValidFrom: '2027-10-01', Tier1Cents: 2100 };
        expect(priceListOn([next, LIST], '2027-09-30').Tier1Cents).toBe(1900);
        expect(priceListOn([next, LIST], '2027-10-01').Tier1Cents).toBe(2100);
        expect(priceListOn([next], '2027-01-01').Tier1Cents).toBe(2100);
    });
});

describe('until when a club is covered, and what it may write (the twin of the view ClubCover)', () => {
    const base = { planID: 2, paidUntil: null, startsOn: '2027-09-01', graceDays: 14, beta: false, sub: { freeUntil: '2027-02-01', courts: false } };
    it('nobody is charged before the day charging starts', () => {
        expect(coverOf({ ...base, today: '2027-08-31' })).toMatchObject({ freeUntil: '2027-08-31', uprava: true, tereni: true });
        expect(coverOf({ ...base, today: '2027-09-01' })).toMatchObject({ uprava: true, tereni: false });           // the days of patience: its own plan only
        expect(coverOf({ ...base, today: '2027-09-14' })).toMatchObject({ openUntil: '2027-09-14', uprava: true });
        expect(coverOf({ ...base, today: '2027-09-15' })).toMatchObject({ uprava: false, tereni: false });
    });
    it('paid opens what it paid for; a free club has no days of patience; not begun = everything; the beta = everything', () => {
        expect(coverOf({ ...base, paidUntil: '2027-12-31', today: '2027-12-31' })).toMatchObject({ coveredUntil: '2027-12-31', uprava: true, tereni: false });
        expect(coverOf({ ...base, planID: 1, sub: { freeUntil: null, courts: true }, paidUntil: '2027-12-31', today: '2027-12-01' })).toMatchObject({ uprava: false, tereni: true });
        expect(coverOf({ ...base, planID: 1, today: '2027-09-01' })).toMatchObject({ due: false, openUntil: '2027-08-31', uprava: false, tereni: false });
        expect(coverOf({ ...base, sub: null, today: '2030-01-01' })).toMatchObject({ coveredUntil: null, uprava: true, tereni: true });
        expect(coverOf({ ...base, beta: true, today: '2030-01-01' })).toMatchObject({ uprava: true, tereni: true });
    });
    it('the states', () => {
        const s = (today: string, paid: string | null = null, planID = 2) => stateOf(coverOf({ ...base, planID, paidUntil: paid, today }), paid, today, 14);
        expect([s('2027-08-16'), s('2027-08-17'), s('2027-08-31'), s('2027-09-01'), s('2027-09-01', null, 1), s('2027-09-02', '2027-09-30'), s('2027-09-16', '2027-09-30')])
            .toEqual(['free', 'soon', 'soon', 'late', 'core', 'paid', 'soon']);
    });
});

describe('which feature belongs to which plan', () => {
    it('PLAN_FEATURES is the table\'s seed, in the table file and in the transform', () => {
        for (const f of ['mysql/tables/388_PlanFeatures.sql', 'mysql/transform/ver33_to_ver34.sql']) {
            const seed = /INSERT INTO `PlanFeatures`[\s\S]*?ON DUPLICATE/.exec(read(f))?.[0] ?? '';
            expect(Object.fromEntries([...seed.matchAll(/\('(\w+)', '(\w+)', \d+\)/g)].map((m) => [m[1], m[2]]))).toEqual({ ...PLAN_FEATURES });
        }
    });
    it('every feature a sport switches on that belongs to a plan is on the list', () => {
        const fill = read('mysql/proc/Clubs/ClubFeaturesFill.sql');
        for (const f of ['courts', 'booking', 'courtPrices', 'lessons', 'ladder', 'tournaments']) { expect(fill).toContain(`'${f}'`); expect(PLAN_FEATURES[f]).toBe('tereni'); }
    });
});

describe('THE TRANSFORM = THE TABLES', () => {
    it('the six tables and the view word for word, the AppConfig rows, version 34', () => {
        const tr = read('mysql/transform/ver33_to_ver34.sql');
        for (const f of readdirSync(join(API, 'mysql/tables')).filter((x) => /^(388|389|390|391|392|393|394)_/.test(x))) {
            const body = read(`mysql/tables/${f}`).replace('USE `naTerenu`;\n', '').trim();
            expect({ f, same: tr.includes(body) }).toEqual({ f, same: true });
        }
        const cfg = [...read('mysql/tables/35_AppConfig.sql').matchAll(/\('(subscription_\w+)',\s*'([^']*)'\)/g)].map((m) => `${m[1]}=${m[2]}`);
        expect(cfg.length).toBe(8);
        expect([...tr.matchAll(/\('(subscription_\w+)', '([^']*)'\)/g)].map((m) => `${m[1]}=${m[2]}`)).toEqual(cfg);
        expect(tr).not.toMatch(/'beta_all_free',/);                  // nothing changes for any club
        expect(tr).toMatch(/SELECT 34 FROM DUAL WHERE NOT EXISTS/);
        expect(read('mysql/currentDBversion.txt').trim()).toBe('34');
        expect(read('mysql/defaultData/exportDefaultData.sql')).toMatch(/\(33\),\s*\(34\)/);
    });
});

describe('THE GATE: every writer of a paid feature asks it, or says why not; no read asks it', () => {
    const DIRS = ['Courts', 'CourtPrices', 'Lessons', 'Ladder', 'Tournaments', 'Coaches', 'Medical', 'Background', 'Treasury', 'Votes', 'Assemblies', 'Volunteers'];
    const procs = PROCS.filter((p) => DIRS.includes(p.dir) || /Decision/.test(p.name));
    const helpers = ['TreasuryAccess', 'VolunteerBoardAccess', 'VolunteerActionAccess', 'MedicalMemberAccess', 'BackgroundAccess'];
    it('a plain ClubWriteCheck there carries `plan-open:` with one of the four reasons', () => {
        expect(procs.length).toBeGreaterThan(150);
        const bad: string[] = [];
        for (const p of procs) {
            if (/^Poll|^ClubPoll/.test(p.name)) continue;
            const open = /-- plan-open: (\w+): \S/.exec(p.sql)?.[1];
            if (open && !(PLAN_OPEN_REASONS as readonly string[]).includes(open)) bad.push(`${p.name}: ${open}`);
            if (/CALL `ClubWriteCheck`/.test(strip(p.sql)) && !open && !helpers.includes(p.name)) bad.push(p.name);
        }
        expect(bad).toEqual([]);
    });
    it('every gated writer names a feature of the list, and the gate is asked before anything is written', () => {
        for (const p of PROCS) {
            const s = strip(p.sql);
            for (const m of s.matchAll(/CALL `(?:ClubFeatureWriteCheck|ClubPlanCheck)`\(\w+, '(\w+)'/g)) expect({ p: p.name, need: PLAN_FEATURES[m[1]] ?? 'none' }).not.toMatchObject({ need: expect.stringMatching(/none|free/) });
            const gate = s.indexOf('CALL `ClubFeatureWriteCheck`'); const write = s.search(/START TRANSACTION|(INSERT INTO|UPDATE|DELETE FROM) `(?!tmp|Log4)/);
            if (gate >= 0 && write >= 0) expect({ p: p.name, before: gate < write }).toEqual({ p: p.name, before: true });
        }
    });
    it('ClubPlanCheck is asked only by ClubFeatureWriteCheck and the two jobs that would move things by themselves', () => {
        const callers = PROCS.filter((p) => /CALL `ClubPlanCheck`/.test(strip(p.sql))).map((p) => p.name).sort();
        expect(callers).toEqual(['ClubFeatureWriteCheck', 'LadderDeadlinesRun', 'TournamentResultsRun']);
    });
    it('a list, an export and a book never ask it: what they answer with is a flag at most', () => {
        for (const n of ['ClubMembersRegisterGet', 'ClubDecisionsList', 'ClubMedicalList', 'ClubTreasuryExportGet', 'ClubTreasuryBooksGet', 'ClubTreasuryEntriesList', 'ClubExportData', 'VolunteerMineFill']) {
            const p = PROCS.find((x) => x.name === n);
            expect({ n, asks: /CALL `Club(FeatureWriteCheck|PlanCheck|EffectivePlanGet)`/.test(strip(p?.sql ?? 'CALL `ClubPlanCheck`')) }).toEqual({ n, asks: false });
        }
    });
    it('no proc of ours touches health or criminal-record data', () => {
        for (const p of PROCS.filter((x) => x.dir === 'Subscriptions')) expect({ p: p.name, t: /`(MedicalChecks|BackgroundChecks|ChildWorkBans)`/.test(p.sql) }).toEqual({ p: p.name, t: false });
    });
});

describe('who may do what', () => {
    const src = readFileSync(join(__dirname, 'subscriptionsAdmin.controller.ts'), 'utf8');
    it('our admin: every route is admin only, every change behind the step-up and audited; every proc asks SubscriptionStaffCheck', () => {
        const changes = [...src.matchAll(/@(Post|Put)\('[^']*'\)\s+@Roles\('admin'\)\s+@RequireReauth\(\{ action: '([\w.-]+)'/g)].map((m) => m[2]);
        expect(changes.length).toBe([...src.matchAll(/@(Post|Put|Delete)\(/g)].length);
        for (const a of changes) expect(src).toContain(`audited(requestID, res, '${a}'`);
        for (const p of PROCS.filter((x) => /^Admin(Subscription|Plan)/.test(x.name) && x.name !== 'AdminSubscriptionOut')) expect({ p: p.name, ok: /CALL `SubscriptionStaffCheck`/.test(p.sql) }).toEqual({ p: p.name, ok: true });
    });
    it('beta_all_free cannot be turned off while a club was not told 30 days before', () => {
        const s = strip(read('mysql/proc/Admin/AdminFlagsSet.sql'));
        expect(s.indexOf('SELECT 117405 AS exit_code')).toBeLessThan(s.indexOf('INSERT INTO `AppConfig`'));
        expect(strip(read('mysql/proc/Subscriptions/PlanLossFill.sql'))).toContain('INTERVAL 30 DAY');
    });
});

describe('the slip to our account', () => {
    const s = { ClubID: 412, LegalName: 'NK Primjer', Address: 'Ulica 1', PostalCode: '10000', City: 'Zagreb', Periods: 1, AmountCents: 1900, PeriodFrom: '2027-09-01', PeriodUntil: '2027-09-30',
        Iban: 'HR1210010051863000160', Holder: 'Mi', HolderAddress: 'Naša 2, 10000 Zagreb' };
    it('the club and the month in the reference, with FINA\'s check digit', () => {
        const ref = subscriptionReference(412, '2027-09-01');
        expect(ref).toMatch(/^412-2709\d$/);
        expect(isValidHr01(ref)).toBe(true);
    });
    it('no account, nothing to pay = no slip', () => {
        expect(subscriptionSlipRow({ ...s, Iban: '' })).toBeNull();
        expect(subscriptionSlipRow({ ...s, AmountCents: 0 })).toBeNull();
        expect(subscriptionSlipRow(null)).toBeNull();
        expect(subscriptionSlipView(s)).toMatchObject({ AmountCents: 1900, copy: { Iban: s.Iban, Amount: '19,00', Description: 'Na Terenu 1.9.2027-30.9.2027' }, barcode: { Rows: expect.any(Number) } });
    });
});

describe('the words', () => {
    it('the CSV: BOM, semicolons, an amount with a comma, a formula escaped', () => {
        const csv = dueCsv([{ ClubID: 1, ShortName: '=HYPERLINK("x")', LegalName: 'NK "A"; B', PlanID: 2, Courts: 1, Period: 'year', PeriodFrom: '2027-09-01', PeriodUntil: '2028-08-31', Members: 101, CourtCount: 2, Estimate: 1, Agreed: 0, AmountCents: 149000, Late: 0 }]).toString('utf8');
        const [head, row] = csv.replace('\uFEFF', '').split('\r\n');
        expect(csv.startsWith('\uFEFF')).toBe(true);
        expect(head.split(';')).toEqual([...DUE_COLUMNS]);
        expect(row).toContain('Uprava + Tereni;godišnje;1. 9. 2027.;31. 8. 2028.;101;2;da;ne;1490,00;ne');
        expect(row).toContain('"NK ""A""; B"');
        expect(row).not.toMatch(/;=HYPERLINK/);
    });
    it('the mails say what goes on working and that nothing is deleted, in both languages, with the club\'s name escaped', () => {
        const base = { clubName: 'NK <b>', covered: 'free' as const, until: '2027-08-31', openUntil: '2027-09-14', period: 'month' as const, nextFrom: '2027-09-01', nextUntil: '2027-09-30', cents: 1900, link: 'https://x/club/plan' };
        for (const lang of ['hr', 'en'] as const) {
            for (const due of [true, false]) for (const kind of ['before', 'after'] as const) {
                const h = giveMeMailTemplateSubscription({ ...base, kind, due }, lang);
                expect(h).toContain('NK &lt;b&gt;');
                expect(h).toContain(lang === 'hr' ? 'Ništa se ne briše' : 'Nothing is deleted');
            }
            expect(giveMeMailTemplatePlanNotice({ clubName: 'TK', fromDay: '2027-09-01', losesUprava: true, losesCourts: false, link: 'https://x' }, lang)).not.toContain('Tereni (');
        }
        expect(dayWords('2027-09-01', 'hr')).toBe('1. 9. 2027.');
    });
    it('what the phone may read of this is neutral: no price, no plan, no "buy"', () => {
        for (const f of readdirSync(join(API, '../app/src/assets/i18n')).filter((x) => x.endsWith('.json'))) {
            const codes = (JSON.parse(read(`../app/src/assets/i18n/${f}`)) as { errorcode: Record<string, string> }).errorcode;
            for (const c of ['42037', '117401', '117402', '117403']) expect(codes[c]).not.toMatch(/paket|pretplat|cijen|plaća|kupi|€|plan|subscri|price|pay|buy/i);
        }
    });
});
