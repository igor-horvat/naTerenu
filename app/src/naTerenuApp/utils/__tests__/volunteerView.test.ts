import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { VolunteerActionFacts, VolunteerActionPerson, VolunteerMyConfirmation, VolunteerMySignup, VolunteerPerson } from '@library/services/volunteersService';
import * as api from '../../../../../api/src/modules/core/volunteers/volunteerRules';
import { MOJE_MENU } from '../../navigation/appTabs';
import { pathFor, screenForPath } from '../../navigation/webRoutes';
import { alertTarget } from '../alertTarget';
import { MOJE_MORE } from '../menuView';
import {
    ACTION_WHAT_IS, AGE_CODES, CONTRACT_REASONS, DISPUTE_MAX, DISPUTE_MIN, EMPTY_DRAFT, HOURS_CODES, HOURS_MAX_MINUTES, HOURS_MIN_MINUTES, VOLUNTEERING_WHAT_IS,
    actionFacts, actionRow, actionWhen, ageRule, confirmationAskable, confirmationRow, consentMissing, consentsWaiting, contractLine, contractReasons, dayText,
    disputeReason, hoursProblem, hoursText, lastHoursDay, minutesOfDay, personView, signAskBody, signSteps, signUpBody, spanMinutes, spotsWords,
} from '../volunteerView';

/**
 * Task 83 (PLAN §4.28): Moje › Volontiranje and one action as utils/volunteerView.ts works them out, HELD TO THE API'S OWN
 * volunteerRules.ts (imported: the age rule on random people and actions, the hours' check on random entries, the contract's reasons,
 * the codes and the limits -- one truth), the words in HR and EN, and the screens' sources: the blocks only, no Alert.alert, each write
 * once from its own button, App.tsx's cases, the ☰ row, the web address, where the alerts open.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const missing: string[] = [];
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    if (typeof v !== 'string') { missing.push(key); return key; }
    return v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`));
};
const tr = trOf(HR);
const en = trOf(EN);

/** A small seeded generator, so a failure repeats (VOLUNTEER_VIEW_SEED=n). */
const SEED = Number(process.env.VOLUNTEER_VIEW_SEED ?? 83);
const rng = (() => { let s = SEED >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; })();
const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(rng() * xs.length)];
const two = (n: number) => String(n).padStart(2, '0');

const action = (over: Partial<VolunteerActionFacts> = {}): VolunteerActionFacts => ({
    ActionID: 1, ClubID: 1, ClubName: 'NK Primjer', Title: 'Uređenje igrališta', What: 'Bojanje klupa', Expected: 'Radna odjeća', Place: 'Pomoćno igralište',
    StartsOn: '2027-01-10', StartTime: '09:00', EndsOn: '2027-01-24', EndTime: '13:00', Needed: 8, Accepted: 2, LeaderName: 'Marko Trener', LongTerm: 0,
    WithChildren: 0, Abroad: 0, AbroadRegion: '', MinorsAccompanied: 0, HigherRisk: 0, Educational: 0, Service: 'physical', Status: 'open', Leader: 0, ...over,
});
const person = (over: Partial<VolunteerActionPerson> = {}): VolunteerActionPerson => ({
    MemberID: 4, Level: 'own', VolunteerID: 0, Name: 'Ana', Surname: 'Horvat', BirthKnown: 1, Age: 41, Consent: 0, ForeignCitizen: 0, SignupID: 0,
    Status: '', DecideNote: '', ContractSigned: null, WantsContract: 0, Minutes: 0, ...over,
});
const minePerson = (over: Partial<VolunteerPerson> = {}): VolunteerPerson => ({
    ClubID: 1, ClubName: 'NK Primjer', ClubStatus: 'active', MemberID: 9, Level: 'full', VolunteerID: 0, Name: 'Dino', Surname: 'Marić', BirthKnown: 1, Age: 16,
    Consent: 0, ForeignCitizen: 0, consent: { Purpose: 'volunteering', Version: '2026-12-27', Title: 'Privola', Body: '…' }, ...over,
});

describe('the rules are the API\'s (volunteerRules.ts, imported)', () => {
    it('the codes, the limits, the contract\'s reasons and their order', () => {
        assert.deepEqual(AGE_CODES, api.AGE_CODES);
        assert.deepEqual(HOURS_CODES, api.HOURS_CODES);
        assert.equal(HOURS_MIN_MINUTES, api.HOURS_MIN_MINUTES);
        assert.equal(HOURS_MAX_MINUTES, api.HOURS_MAX_MINUTES);
        assert.deepEqual([...CONTRACT_REASONS], [...api.CONTRACT_REASONS]);
        // a dispute's reason: the DTO's 300, the proc's 3
        const dto = readFileSync(join(root, '..', '..', '..', 'api', 'src', 'modules', 'core', 'volunteers', 'dto', 'volunteers.dto.ts'), 'utf8');
        assert.match(dto, /class VolunteerHoursAnswerDto[^]*?MaxLength\(300[^]*?Reason/);
        assert.equal(DISPUTE_MAX, 300);
        const proc = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'proc', 'Volunteers', 'VolunteerHoursConfirm.sql'), 'utf8');
        assert.match(proc, new RegExp(`CHAR_LENGTH\\(TRIM\\(IFNULL\\(_Reason, ''\\)\\)\\) < ${String(DISPUTE_MIN)}`));
        for (const [a, f, c] of [['09:00', '09:00', 540], ['24:00', '', 1440], ['24:01', '', null], ['9:00', '', null], ['12:60', '', null], ['07:30:00', '', 450]] as const) {
            assert.equal(minutesOfDay(a), api.minutesOfDay(a), a);
            assert.equal(minutesOfDay(a), c, `${a} ${f}`);
        }
        for (const m of [0, 15, 45, 60, 150, 180, 961, -5]) assert.equal(hoursText(m), api.hoursText(m), String(m));
    });
    it(`THE AGE RULE on 400 random people and actions = the API's ageRule (seed ${String(SEED)})`, () => {
        const times = [null, '05:30', '06:00', '09:00', '17:00', '22:45', '23:00', '23:30'];
        for (let i = 0; i < 400; i++) {
            const inp = {
                age: pick([null, 9, 12, 14, 15, 16, 17, 18, 19, 40]), consent: rng() < 0.6, higherRisk: rng() < 0.2, educational: rng() < 0.5,
                abroad: rng() < 0.2, accompanied: rng() < 0.5, startTime: pick(times), endTime: pick(times),
            };
            assert.equal(ageRule(inp), api.ageRule(inp), JSON.stringify(inp));
        }
    });
    it(`THE HOURS' CHECK on 400 random entries = the API's hoursProblem (seed ${String(SEED)})`, () => {
        const day = () => `2027-01-${two(1 + Math.floor(rng() * 30))}`;
        const time = () => `${two(Math.floor(rng() * 25))}:${two(pick([0, 15, 30, 45, 59]))}`;
        for (let i = 0; i < 400; i++) {
            const inp = { day: rng() < 0.05 ? 'x' : day(), from: time(), to: time(), startsOn: '2027-01-05', endsOn: '2027-01-25', today: day(), under15: rng() < 0.3 };
            assert.equal(hoursProblem(inp), api.hoursProblem(inp), JSON.stringify(inp));
        }
    });
    it('the contract\'s reasons = the API\'s contractReasons, for every action and volunteer', () => {
        for (let mask = 0; mask < 64; mask++) {
            const b = (k: number) => (mask >> k) & 1;
            const a = action({ LongTerm: b(0), WithChildren: b(1), Abroad: b(2), HigherRisk: b(3) });
            const v = { foreign: b(4) === 1, asked: b(5) === 1 };
            assert.deepEqual(contractReasons(a, v), api.contractReasons({ longTerm: b(0) === 1, withChildren: b(1) === 1, abroad: b(2) === 1, higherRisk: b(3) === 1 }, v), String(mask));
        }
        assert.equal(contractLine([], tr), '');
        assert.equal(contractLine(['long', 'children'], tr), 'Klub za ovo piše ugovor o volontiranju (Zakon o volonterstvu čl. 26 st. 3): dugotrajno volontiranje, rad s djecom.');
    });
});

describe('Volontiranje and one action', () => {
    it('days, times and the places left', () => {
        assert.equal(dayText('2027-01-05', 'hr'), '5. 1. 2027.');
        assert.equal(dayText('2027-01-05', 'en'), '05/01/2027');
        assert.equal(actionWhen(action(), 'hr'), '10. 1. 2027. – 24. 1. 2027., 09:00–13:00');
        assert.equal(actionWhen(action({ EndsOn: '2027-01-10', StartTime: null }), 'hr'), '10. 1. 2027.');
        assert.deepEqual(spotsWords(action(), tr), { kind: 'notice', word: 'Slobodnih mjesta: 6' });
        assert.deepEqual(spotsWords(action({ Accepted: 8 }), tr), { kind: 'good', word: 'Popunjeno' });
        assert.deepEqual(spotsWords(action({ Status: 'cancelled' }), tr), { kind: 'bad', word: 'Otkazano' });
        assert.equal(actionRow(action(), tr, 'hr').line, 'NK Primjer · 10. 1. 2027. – 24. 1. 2027., 09:00–13:00 · Pomoćno igralište');
        const facts = actionFacts(action({ WithChildren: 1, LongTerm: 1 }), tr, 'hr');
        assert.deepEqual(facts.find(([l]) => l === 'Napomene'), ['Napomene', 'dugotrajno, rad s djecom']);
        assert.deepEqual(facts.find(([l]) => l === 'Prihvaćeno volontera'), ['Prihvaćeno volontera', '2 od 8']);
        assert.equal(lastHoursDay('2027-01-24', '2027-01-12'), '2027-01-12');
        assert.equal(lastHoursDay('2027-01-24', '2027-02-01'), '2027-01-24');
        assert.equal(spanMinutes('09:00', '12:15'), 195);
        assert.equal(spanMinutes('12:00', '09:00'), 0);
    });
    it('each person\'s row: sign up, the consent first, why not by the age rule, withdraw, the contract', () => {
        assert.equal(personView(person(), action(), tr).action, 'signUp');
        // a child of 16 of mine without the consent: I give it here; the child's own account cannot
        const kid = person({ MemberID: 9, Level: 'full', Name: 'Dino', Surname: 'Marić', Age: 16 });
        assert.equal(personView(kid, action(), tr).action, 'consent');
        const own16 = personView({ ...kid, Level: 'own' }, action(), tr);
        assert.equal(own16.action, null);
        assert.equal(own16.line, 'Privolu daje roditelj ili skrbnik u svojoj aplikaciji');
        // with the consent: a higher-risk action is refused in the API's words
        const risk = personView({ ...kid, Consent: 1 }, action({ HigherRisk: 1 }), tr);
        assert.equal(risk.action, null);
        assert.equal(risk.ageCode, api.AGE_CODES.risk);
        assert.equal(risk.line, 'Maloljetnik ne može na akciju s povećanim rizikom (čl. 12).');
        // under 15: only an educational action inside 06-23
        const small = { ...kid, Age: 12, Consent: 1 };
        assert.equal(personView(small, action(), tr).ageCode, api.AGE_CODES.notEducational);
        assert.equal(personView(small, action({ Educational: 1, EndTime: '23:30' }), tr).ageCode, api.AGE_CODES.hours);
        assert.equal(personView(small, action({ Educational: 1 }), tr).action, 'signUp');
        // an account the club knows without a record and no birth date: asked on the sign-up
        assert.equal(personView(person({ MemberID: 0, Age: null, BirthKnown: 0 }), action(), tr).action, 'signUp');
        // signed up: withdraw; the contract's PDF once a reason holds
        const signed = person({ SignupID: 5, Status: 'signed', WantsContract: 1 });
        assert.equal(personView(signed, action(), tr).action, 'withdraw');
        assert.equal(personView(signed, action(), tr).contract, true);
        assert.equal(personView({ ...signed, WantsContract: 0 }, action(), tr).contract, false);
        assert.equal(personView({ ...signed, WantsContract: 0 }, action({ LongTerm: 1 }), tr).contract, true);
        assert.equal(personView(person({ SignupID: 5, Status: 'declined' }), action(), tr).action, null);
        assert.equal(personView(person(), action({ Status: 'closed' }), tr).action, null);
    });
    it('the sign-up asks only what the club does not know, one question per page, and sends only what was asked', () => {
        assert.deepEqual(signSteps(person({ VolunteerID: 3 }), action()), ['contract', 'ask']);
        assert.deepEqual(signSteps(person(), action()), ['foreign', 'contract', 'ask']);
        assert.deepEqual(signSteps(person({ MemberID: 0, BirthKnown: 0 }), action({ LongTerm: 1 })), ['birth', 'sex', 'foreign', 'ask']);
        assert.deepEqual(signUpBody(person(), EMPTY_DRAFT), { MemberID: 4, WantsContract: 0 });
        assert.deepEqual(signUpBody(person({ MemberID: 0 }), { birth: '1990-02-03', sex: '', foreign: 1, wants: 1 }),
            { MemberID: 0, BirthDate: '1990-02-03', Sex: '', ForeignCitizen: 1, WantsContract: 1 });
        const body = signAskBody('Ja', action(), { ...EMPTY_DRAFT, foreign: 1 }, tr, 'hr');
        assert.match(body, /Uređenje igrališta, 10\. 1\. 2027\./);
        assert.match(body, /strani državljanin/);
    });
    it('the consents, the confirmations, the dispute\'s reason', () => {
        assert.equal(consentMissing(minePerson()), true);
        assert.equal(consentMissing(minePerson({ Consent: 1 })), false);
        assert.equal(consentMissing(minePerson({ Age: 30 })), false);
        assert.deepEqual(consentsWaiting([minePerson(), minePerson({ Level: 'own', MemberID: 4, Age: 41, consent: null })]).map((p) => p.MemberID), [9]);
        const s = (over: Partial<VolunteerMySignup>): VolunteerMySignup => ({
            SignupID: 1, ActionID: 1, VolunteerID: 7, Status: 'accepted', DecideNote: '', ClubID: 1, Title: 'X', StartsOn: '2027-01-01', EndsOn: '2027-01-02',
            ActionStatus: 'open', Reasons: [], ContractSigned: null, Minutes: 120, ...over,
        });
        const c = (over: Partial<VolunteerMyConfirmation>): VolunteerMyConfirmation => ({
            ConfirmationID: 1, VolunteerID: 7, Status: 'asked', FromDay: null, ToDay: null, Minutes: 0, AskedOn: '2027-01-03', IssuedOn: null, ...over,
        });
        const p = [minePerson({ VolunteerID: 7, Consent: 1 })];
        assert.equal(confirmationAskable(p, [s({})], []).length, 1);
        assert.equal(confirmationAskable(p, [s({ Minutes: 0 })], []).length, 0);
        assert.equal(confirmationAskable(p, [s({})], [c({})]).length, 0);
        assert.equal(confirmationAskable(p, [s({})], [c({ Status: 'issued' })]).length, 1);
        assert.equal(confirmationRow(c({ Status: 'issued', Minutes: 180, IssuedOn: '2027-01-05' }), 'Dino Marić', tr, 'hr').line, 'sve do sada · 3 h · 5. 1. 2027.');
        assert.equal(disputeReason('ab', tr), 'Napišite barem 3 znaka.');
        assert.equal(disputeReason('bio sam od 10', tr), null);
        assert.equal(disputeReason('x'.repeat(301), tr), 'Najviše 300 znakova.');
    });
});

describe('the words, the wiring and the sources', () => {
    it('every key the view, the screens and the consent page use is in HR and EN, with the same variables', () => {
        const flat = (o: Record<string, unknown>, p = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
            (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : flat(v as Record<string, unknown>, `${p}${k}.`)));
        const hr = new Map(flat(HR.volunteer as Record<string, unknown>));
        const enMap = new Map(flat(EN.volunteer as Record<string, unknown>));
        assert.deepEqual([...hr.keys()].sort(), [...enMap.keys()].sort());
        const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        for (const [k, v] of hr) assert.deepEqual(vars(v), vars(enMap.get(k) ?? ''), k);
        const srcs = ['utils/volunteerView.ts', 'screens/VolunteeringScreen/index.tsx', 'screens/VolunteerActionScreen/index.tsx', 'components/VolunteerConsent/index.tsx'].map(code).join('\n');
        const used = new Set([...srcs.matchAll(/'(volunteer\.[A-Za-z0-9.]+)'/g)].map((m) => m[1]));
        for (const k of used) {
            assert.equal(typeof lookup(HR, k), 'string', `HR ${k}`);
            assert.equal(typeof lookup(EN, k), 'string', `EN ${k}`);
        }
        // the dynamic ones: every age code, the hours' codes, each status, service, reason
        for (const c of Object.values(api.AGE_CODES)) assert.equal(typeof lookup(HR, `volunteer.age.${String(c)}`), 'string', String(c));
        for (const c of Object.values(api.HOURS_CODES)) assert.equal(typeof lookup(EN, `volunteer.hoursWhy.${String(c)}`), 'string', String(c));
        for (const s of ['signed', 'accepted', 'declined', 'withdrawn', 'removed', 'cancelled']) assert.equal(typeof lookup(HR, `volunteer.signup.${s}`), 'string', s);
        for (const s of ['entered', 'confirmed', 'disputed']) assert.equal(typeof lookup(HR, `volunteer.hours.${s}`), 'string', s);
        for (const s of api.SERVICES) assert.equal(typeof lookup(EN, `volunteer.service.${s}`), 'string', s);
        for (const r of api.CONTRACT_REASONS) assert.equal(typeof lookup(EN, `volunteer.contractReason.${r}`), 'string', r);
        for (const k of [...VOLUNTEERING_WHAT_IS, ...ACTION_WHAT_IS]) assert.equal(typeof lookup(HR, k.replace('app:', '')), 'string', k);
        assert.equal(lookup(HR, 'menu.volunteering'), 'Volontiranje');
        assert.equal(typeof lookup(EN, 'menu.desc.volunteering'), 'string');
        for (const k of ['typeVolunteerSignup', 'typeVolunteerDecided', 'typeVolunteerHours', 'typeVolunteerConfirmation', 'typeVolunteerReport', 'typeVolunteerCancelled']) {
            assert.equal(typeof lookup(HR, `alerts.${k}`), 'string', k);
            assert.equal(typeof lookup(EN, `alerts.${k}`), 'string', k);
        }
        assert.equal(en('volunteer.title'), 'Volunteering');
        assert.deepEqual(missing, [], 'every key the tests asked for exists');
    });
    it('the ☰ row (under Više after Glasanja), the web address, App.tsx\'s cases, where the alerts open', () => {
        const item = MOJE_MENU.find((m) => m.key === 'volunteering');
        assert.deepEqual(item?.screen, { screen: 'volunteering' });
        assert.equal(item?.path, '/volontiranje');
        assert.ok(MOJE_MORE.indexOf('volunteering') === MOJE_MORE.indexOf('votes') + 1);
        assert.deepEqual(screenForPath('/volontiranje/7'), { screen: 'volunteerAction', actionID: 7 });
        assert.equal(screenForPath('/volontiranje/x'), null);
        assert.deepEqual(screenForPath('/volontiranje'), { screen: 'volunteering' });
        assert.equal(pathFor({ mode: 'moje', tab: 'you', stack: [{ screen: 'volunteerAction', actionID: 7 }] }), '/volontiranje/7');
        const app = code('App.tsx');
        assert.match(app, /case 'volunteering':[^]*?<VolunteeringScreen[^]*?onOpenAction=\{\(actionID\) => pushScreen\(\{ screen: 'volunteerAction', actionID \}\)\}/);
        assert.match(app, /case 'volunteerAction':[^]*?<VolunteerActionScreen[^]*?actionID=\{s\.actionID\}/);
        for (const k of ['volunteer_signup', 'volunteer_decided', 'volunteer_hours', 'volunteer_cancelled']) assert.deepEqual(alertTarget(k, 7), { push: { screen: 'volunteerAction', actionID: 7 } }, k);
        assert.deepEqual(alertTarget('volunteer_confirmation', 3), { push: { screen: 'volunteering' } });
        assert.equal(alertTarget('volunteer_report', 1), null, 'the secretary\'s: the console');
        assert.equal(alertTarget('volunteer_hours', 0), null);
        // the API's alert types are all known here (29_Notifications.sql's enum)
        const enumSql = readFileSync(join(root, '..', '..', '..', 'api', 'mysql', 'tables', '29_Notifications.sql'), 'utf8');
        for (const k of ['volunteer_signup', 'volunteer_decided', 'volunteer_hours', 'volunteer_confirmation', 'volunteer_report', 'volunteer_cancelled']) assert.ok(enumSql.includes(`'${k}'`), k);
    });
    it('THE SOURCES: the blocks only, each write once from its own button, the questions on the page', () => {
        const list = code('screens/VolunteeringScreen/index.tsx');
        const one = code('screens/VolunteerActionScreen/index.tsx');
        const consent = code('components/VolunteerConsent/index.tsx');
        for (const src of [list, one, consent]) assert.doesNotMatch(src, /Alert\.alert|appAlert|TouchableOpacity|<Switch/);
        assert.equal((one.match(/svc\.signUp\(/g) ?? []).length, 1);
        assert.equal((one.match(/svc\.withdraw\(/g) ?? []).length, 1);
        assert.equal((one.match(/svc\.decide\(/g) ?? []).length, 2, 'accept and decline');
        assert.equal((one.match(/svc\.hoursDelete\(/g) ?? []).length, 1);
        assert.equal((list.match(/svc\.hoursAnswer\(/g) ?? []).length, 2, 'Točno and the dispute');
        assert.equal((list.match(/svc\.confirmationAsk\(/g) ?? []).length, 1);
        assert.equal((consent.match(/svc\.consent\(/g) ?? []).length, 1);
        assert.match(one, /<Ask[^]*?question=\{t\('volunteer\.withdrawAsk'/);
        assert.match(one, /<Ask[^]*?question=\{t\('volunteer\.declineAsk'/);
        assert.match(one, /<Ask[^]*?question=\{t\('volunteer\.signAsk'/);
        assert.match(list, /<Ask[^]*?question=\{t\('volunteer\.askQuestion'/);
        assert.match(consent, /<Choice half label=\{t\('volunteer\.consentYes'\)\}/);
        assert.match(consent, /<Choice half label=\{t\('volunteer\.consentNo'\)\}/);
    });
    it('no member-facing type of volunteersService carries an e-mail, a phone, an OIB or an address', () => {
        const svc = readFileSync(join(root, '..', 'library', 'services', 'volunteersService.ts'), 'utf8');
        const member = svc.slice(0, svc.indexOf('the board\'s\n'));
        assert.ok(member.length > 1000);
        assert.doesNotMatch(member, /\b(Email|Phone|Oib|OibEnc|Address)\b/);
    });
});
