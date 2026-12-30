import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { MinorVoteConsentRow, MyVoteRollRow, MyVoteRow, VoteObjectionRow, VoteRules } from '@library/services/votesService';
import * as api from '../../../../../api/src/modules/core/votes/voteRules';
import { MOJE_MENU } from '../../navigation/appTabs';
import { pathFor, screenForPath } from '../../navigation/webRoutes';
import { alertTarget } from '../alertTarget';
import { MOJE_MORE } from '../menuView';
import {
    OBJECTION_MAX, OBJECTION_MIN, REASONS, VOTES_WHAT_IS, VOTE_WHAT_IS, articleText, changeLine, consentFacts, consentRow, myRollFacts, namesOf,
    objectionMembers, objectionReason, objectionRow, reasonKey, rightLine, rightWords, ruleFacts, voteAnswer, voteDay, voteGroups, voteLabel, voteRow,
    voteState, voteWhen, votesEmpty, withdrawShown,
} from '../voteView';

/**
 * Task 80 (PLAN §4.25): Moje › Glasanja and one vote as utils/voteView.ts works them out, HELD TO THE API'S OWN voteRules.ts
 * (imported: the reasons, the bodies, the kinds, the majorities, the quorums, the label, the article, the limits -- one truth), and the
 * screens' sources: the notice first, no Alert.alert / appAlert / TouchableOpacity / `<Switch`, each write once, App.tsx's cases, the
 * ☰ row, the web address, where the alerts open.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : String(vars?.defaultValue ?? key);
};
const tr = trOf(HR);
const en = trOf(EN);

const row = (over: Partial<MyVoteRow> = {}): MyVoteRow => ({
    VoteID: 1, ClubID: 1, ClubName: 'NK Primjer', Year: 2027, No: 1, Title: 'Godišnja skupština', TypeCode: 'annual_report', Body: 'assembly', Binding: 1,
    Notice: 'Obvezujuće glasanje', Secret: 0, Status: 'called', StartsAt: '2027-01-12T17:00:00Z', RollDate: '2026-12-29', Open: 1, MemberID: 10, Name: 'Ivana',
    Surname: 'Horvat', Level: 'own', Eligible: 1, Reason: '', Casts: 'self', OpenObjectionID: null, ...over,
});
const roll = (over: Partial<MyVoteRollRow> = {}): MyVoteRollRow => ({
    MemberID: 10, Name: 'Ivana', Surname: 'Horvat', Level: 'own', Category: 'active', Age: 38, Eligible: 1, Reason: '', Casts: 'self', AddedLater: 0, CorrectedAt: null, ...over,
});
const rules = (over: Partial<VoteRules> = {}): VoteRules => ({
    VoteID: 1, ClubID: 1, ClubName: 'NK Primjer', Year: 2027, No: 1, Title: 'Godišnja skupština', TypeCode: 'annual_report', Body: 'assembly', Binding: 1,
    Notice: api.voteNotice({ Binding: 1, Body: 'assembly', EVoteArticle: '20' }, 'hr'), EVoteArticle: '20', Majority: 'present_half', Quorum: 'half',
    QuorumArticle: '19', Secret: 0, TypeArticle: '18', StatuteReference: 'Statut NK Primjer, 2024.', VotersArticle: '12', FeeRule: 'none', FeeArticle: '',
    MinorsVote: 1, MinorsArticle: '14', ParentVotes: 0, ParentVotesArticle: '', StartsAt: '2027-01-12T17:00:00Z', RollDate: '2026-12-29', Status: 'called',
    CancelReason: null, Open: 1, ...over,
});

describe('the words are the API\'s (voteRules.ts, imported)', () => {
    it('every roll reason of the table\'s enum has its HR and EN words = REASON_TEXT', () => {
        assert.deepEqual([...REASONS], [...api.ROLL_REASONS]);
        for (const r of api.ROLL_REASONS) {
            assert.equal(tr(reasonKey(r)), api.REASON_TEXT.hr[r], `hr ${r || '(none)'}`);
            assert.equal(en(reasonKey(r)), api.REASON_TEXT.en[r], `en ${r || '(none)'}`);
        }
        assert.equal(reasonKey('something_else'), 'votes.reason.none');
    });
    it('the bodies, the kinds, the majorities and the quorums in both languages = the API\'s texts (the console and the PDF say the same)', () => {
        for (const lang of ['hr', 'en'] as const) {
            const t = lang === 'hr' ? tr : en;
            for (const b of api.BODIES) assert.equal(t(`votes.body.${b}`), api.BODY_TEXT[lang][b]);
            for (const k of api.DECISION_TYPES) assert.equal(t(`votes.type.${k}`), api.TYPE_TEXT[lang][k]);
            for (const m of api.MAJORITIES) assert.equal(t(`votes.majority.${m}`), api.MAJORITY_TEXT[lang][m]);
            for (const q of api.QUORUMS) assert.equal(t(`votes.quorum.${q}`), api.QUORUM_TEXT[lang][q]);
            for (const f of api.FEE_RULES.filter((x) => x !== 'none')) assert.ok(t(`votes.fee.${f}`) !== `votes.fee.${f}`, f);
        }
    });
    it('the label, the article and the objection\'s limits are the API\'s', () => {
        for (const [no, year] of [[1, 2027], [12, 2026], [0, 0]]) assert.equal(voteLabel(no, year), api.voteLabel(no, year));
        for (const a of ['12', ' 3a ', '', '18.2']) for (const l of ['hr', 'en'] as const) assert.equal(articleText(a, l), api.articleText(a, l));
        assert.equal(OBJECTION_MIN, api.OBJECTION_MIN);
        assert.equal(OBJECTION_MAX, api.OBJECTION_MAX);
    });
});

describe('Glasanja: the list', () => {
    it('one row per vote, mine first, in the API\'s order', () => {
        const rows = [
            row({ VoteID: 2, MemberID: 11, Level: 'full', Name: 'Luka' }), row({ VoteID: 2, MemberID: 10 }), row({ VoteID: 1, MemberID: 11, Level: 'full', Name: 'Luka' }),
        ];
        const g = voteGroups(rows);
        assert.deepEqual(g.map((x) => x.vote.VoteID), [2, 1]);
        assert.deepEqual(g[0].members.map((m) => m.MemberID), [10, 11]);
    });
    it('the right in words, for me and for a child, both ways; the reason on the line', () => {
        assert.deepEqual(rightWords(row(), tr), { kind: 'good', word: 'Imaš pravo glasa' });
        assert.deepEqual(rightWords(row({ Eligible: 0, Reason: 'fee_unpaid' }), tr), { kind: 'bad', word: 'Nemaš pravo glasa' });
        assert.deepEqual(rightWords(row({ Level: 'full', Name: 'Luka' }), tr), { kind: 'good', word: 'Luka ima pravo glasa' });
        assert.deepEqual(rightWords(row({ Level: 'full', Name: 'Luka', Eligible: 0 }), en), { kind: 'bad', word: 'Luka may not vote' });
        assert.equal(rightLine(row({ Eligible: 0, Reason: 'minor_under14' }), tr), 'Mlađi od 14 godina');
        assert.equal(rightLine(row({ Casts: 'guardian' }), tr), tr('votes.castsGuardian'));
        assert.equal(rightLine(row(), tr), '');
    });
    it('a vote\'s row: the number and title, the club, the body, binding or a consultation only, when it opens; one member\'s right as the value', () => {
        const v = voteRow({ vote: row(), members: [row()] }, tr, 'hr');
        assert.equal(v.title, '1/2027 · Godišnja skupština');
        assert.equal(v.value, 'Imaš pravo glasa');
        assert.equal(v.valueTone, 'good');
        assert.equal(v.line, 'NK Primjer · Skupština · obvezujuće · otvara se 12. 1. 2027. u 18:00');
        const c = voteRow({ vote: row({ Binding: 0, Body: 'board' }), members: [row({ Binding: 0, Body: 'board', OpenObjectionID: 4 })] }, tr, 'hr');
        assert.match(c.line, /Upravni odbor · samo savjetovanje · .* · prigovor poslan$/);
        const two = voteRow({ vote: row(), members: [row(), row({ MemberID: 11, Level: 'full', Eligible: 0, Reason: 'minor_under14' })] }, tr, 'hr');
        assert.equal(two.value, '1 od 2 s pravom glasa');
    });
    it('the state: cancelled, opens, started (the roll closed)', () => {
        assert.equal(voteState(row({ Status: 'cancelled' }), tr, 'hr').word, 'otkazano');
        assert.match(voteState(row({ Open: 0 }), tr, 'hr').word, /^počelo .*: popis je zaključan$/);
        assert.match(voteState(row(), en, 'en').word, /^opens 12\/01\/2027 at 18:00$/);
    });
    it('task 81: a vote with ballots says open until / ended, and the row says a vote was sent (an older API: task 80\'s words)', () => {
        const open = voteState(row({ Open: 0, Phase: 'open', EndsAt: '2027-01-19T17:00:00Z' }), tr, 'hr');
        assert.equal(open.word, 'otvoreno do 19. 1. 2027. u 18:00');
        assert.equal(open.tone, 'good');
        assert.match(voteState(row({ Open: 0, Phase: 'finished', EndsAt: '2027-01-19T17:00:00Z' }), en, 'en').word, /^ended 19\/01\/2027 at 18:00$/);
        assert.match(voteState(row({ Phase: 'called', EndsAt: '2027-01-19T17:00:00Z' }), tr, 'hr').word, /^otvara se /);
        assert.match(voteState(row({ Open: 0, Phase: 'open', EndsAt: null }), tr, 'hr').word, /^počelo /);
        assert.equal(voteState(row({ Status: 'cancelled', Phase: 'cancelled' }), tr, 'hr').word, 'otkazano');
        const voted = voteRow({ vote: row(), members: [row({ Voted: 1 }), row({ MemberID: 11, Voted: 0 })] }, tr, 'hr');
        assert.match(voted.line, / · glas predan: 1$/);
        assert.doesNotMatch(voteRow({ vote: row(), members: [row()] }, tr, 'hr').line, /glas predan/);
    });
    it('an empty page says so only once loaded and with nothing', () => {
        assert.equal(votesEmpty(false, 0, 0, tr), null);
        assert.equal(votesEmpty(true, 0, 0, tr), tr('votes.none'));
        assert.equal(votesEmpty(true, 0, 1, tr), null);
    });
    it('Zagreb\'s day and clock, whatever the phone\'s zone (the API sends UTC)', () => {
        assert.equal(voteDay('2026-12-31T23:30:00Z', 'hr'), '1. 1. 2027.');
        assert.equal(voteWhen('2027-06-30T22:15:00Z', 'en'), '01/07/2027 at 00:15');
        assert.equal(voteWhen('2027-03-28T01:30:00Z', 'hr'), '28. 3. 2027. u 03:30', 'summer time from 28 March 2027');
        assert.equal(voteDay('', 'hr'), '');
        assert.equal(voteDay('2026-12-29', 'hr'), '29. 12. 2026.');
    });
});

describe('a minor\'s written consent', () => {
    const c: MinorVoteConsentRow = {
        MemberID: 11, Name: 'Ana', Surname: 'Horvat', ClubID: 1, ClubName: 'NK Primjer', Age: 15, Has: 0, MinorsArticle: '14',
        text: { Purpose: 'minor_vote', Version: '2026-12-27', Title: 'Privola', Body: '…' },
    };
    it('its row and the page\'s facts: the club, the statute\'s article, the text\'s version', () => {
        assert.deepEqual(consentRow(c, tr), { title: 'Privola za glasanje: Ana Horvat', line: 'NK Primjer · 15 god.', value: 'Nije dana', valueTone: 'warn' });
        assert.equal(consentRow({ ...c, Has: 1 }, tr).value, 'Dana');
        assert.deepEqual(consentFacts(c, tr, 'hr'), [['Klub', 'NK Primjer'], ['Maloljetnici (14+)', 'čl. 14'], ['Verzija teksta', '2026-12-27']]);
    });
});

describe('Glasanje: one vote', () => {
    it('the answer: the number and title; cancelled with its reason', () => {
        assert.deepEqual(voteAnswer(rules({ Status: 'cancelled', CancelReason: 'Pogrešan datum', Open: 0 }), tr, 'hr'),
            { value: '1/2027 · Godišnja skupština', line: 'NK Primjer · otkazano: Pogrešan datum' });
    });
    it('my rows on the frozen roll as facts: the right in words and its tone, the reason after it', () => {
        const f = myRollFacts([roll(), roll({ MemberID: 11, Level: 'full', Name: 'Luka', Eligible: 0, Reason: 'minor_no_consent' })], tr);
        assert.deepEqual(f[0], ['Ja', 'Imaš pravo glasa', 'good', 'vote-mine-10']);
        assert.deepEqual(f[1], ['Luka Horvat', 'Luka nema pravo glasa. Maloljetan: nema pisane privole roditelja', 'bad', 'vote-mine-11']);
    });
    it('the rules with their articles; a kind with none is the app\'s proposal; a consultation says so', () => {
        const f = new Map(ruleFacts(rules(), tr, 'hr'));
        assert.equal(f.get('Tijelo'), 'Skupština');
        assert.equal(f.get('Vrsta odluke'), 'Godišnje izvješće (čl. 18)');
        assert.equal(f.get('Kvorum'), 'više od polovice članova s pravom glasa (čl. 19)');
        assert.equal(f.get('Tko glasa'), 'čl. 12');
        assert.equal(f.get('Elektroničko glasanje'), 'predviđeno statutom (čl. 20)');
        assert.equal(f.get('Maloljetnici (14+)'), 'glasaju uz pisanu privolu roditelja (čl. 14)');
        assert.equal(f.has('Uvjet članarine'), false, 'no fee rule, no line');
        const g = new Map(ruleFacts(rules({ TypeArticle: '', Binding: 0, FeeRule: 'membership', FeeArticle: '13', MinorsVote: 0 }), tr, 'hr'));
        assert.equal(g.get('Vrsta odluke'), 'Godišnje izvješće (prijedlog aplikacije)');
        assert.equal(g.get('Elektroničko glasanje'), 'statut ga ne predviđa: ovo je savjetovanje');
        assert.equal(g.get('Uvjet članarine'), 'plaćena članarina dospjela do dana raspisivanja (čl. 13)');
        assert.equal(g.get('Maloljetnici (14+)'), 'ne glasaju');
    });
    it('objections: offered for my members with none open, only while the vote has not opened; the text 5-500', () => {
        const mine = [roll(), roll({ MemberID: 11, Level: 'full', Name: 'Luka' })];
        const open: VoteObjectionRow = { ObjectionID: 3, MemberID: 10, Text: 'Platila sam', Status: 'open', CreatedAt: '2026-12-30T10:00:00Z', DecidedAt: null, Note: null, Mine: 1 };
        assert.deepEqual(objectionMembers(rules(), mine, [open]).map((m) => m.MemberID), [11]);
        assert.deepEqual(objectionMembers(rules({ Open: 0 }), mine, []), []);
        assert.deepEqual(objectionMembers(rules({ Status: 'cancelled' }), mine, []), []);
        assert.equal(withdrawShown(open, rules()), true);
        assert.equal(withdrawShown({ ...open, Status: 'refused' }, rules()), false);
        assert.equal(withdrawShown(open, rules({ Open: 0 })), false);
        assert.equal(objectionReason('kra', tr), 'Upišite barem 5 znakova.');
        assert.equal(objectionReason('   Platila sam   ', tr), null);
        assert.equal(objectionReason('x'.repeat(501), tr), 'Najviše 500 znakova.');
        const names = namesOf(mine, tr);
        assert.deepEqual(objectionRow({ ...open, Status: 'accepted', Note: 'Uplata nađena' }, names, tr, 'hr'),
            { title: 'Prigovor: Ja', line: `${voteDay(open.CreatedAt, 'hr')} · Platila sam · uprava: Uplata nađena`, value: 'Prihvaćen', valueTone: 'good' });
        assert.equal(changeLine({ ChangeID: 1, MemberID: 11, FromEligible: 0, ToEligible: 1, ToReason: 'corrected', Note: 'Uplata nađena', ByRole: 'secretary', At: '2027-01-02T09:00:00Z' }, names, tr, 'hr'),
            `${voteDay('2027-01-02T09:00:00Z', 'hr')} · Luka Horvat · ima pravo glasa · Uplata nađena · tajnik`);
    });
});

describe('texts and wiring', () => {
    it('every votes.* key in HR is in EN with the same variables, and Što je ovo?\'s texts exist', () => {
        const flat = (o: Record<string, unknown>, p = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
            (typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : flat(v as Record<string, unknown>, `${p}${k}.`)));
        const hr = new Map(flat(HR.votes as Record<string, unknown>));
        const enMap = new Map(flat(EN.votes as Record<string, unknown>));
        assert.deepEqual([...hr.keys()].sort(), [...enMap.keys()].sort());
        const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
        for (const [k, v] of hr) assert.deepEqual(vars(v), vars(enMap.get(k) ?? ''), k);
        for (const k of [...VOTES_WHAT_IS, ...VOTE_WHAT_IS]) assert.equal(typeof lookup(HR, k.replace('app:', '')), 'string', k);
        assert.equal(lookup(HR, 'menu.votes'), 'Glasanja');
        assert.equal(typeof lookup(EN, 'menu.desc.votes'), 'string');
    });
    it('the ☰ row (under Više beside Odluke), the web address, App.tsx\'s cases, where the alerts open', () => {
        const item = MOJE_MENU.find((m) => m.key === 'votes');
        assert.deepEqual(item?.screen, { screen: 'votes' });
        assert.equal(item?.path, '/glasanja');
        assert.ok(MOJE_MORE.includes('votes'));
        assert.deepEqual(screenForPath('/glasanje/7'), { screen: 'vote', voteID: 7 });
        assert.equal(screenForPath('/glasanje/x'), null);
        assert.deepEqual(screenForPath('/glasanja'), { screen: 'votes' });
        assert.equal(pathFor({ mode: 'moje', tab: 'you', stack: [{ screen: 'vote', voteID: 7 }] }), '/glasanje/7');
        const app = code('App.tsx');
        assert.match(app, /case 'votes':[^]*?<VotesScreen[^]*?onOpenVote=\{\(voteID\) => pushScreen\(\{ screen: 'vote', voteID \}\)\}/);
        assert.match(app, /case 'vote':[^]*?<VoteScreen[^]*?voteID=\{s\.voteID\}/);
        for (const k of ['vote_called', 'vote_cancelled', 'vote_objection_decided', 'vote_reminder', 'vote_result', 'session_round']) assert.deepEqual(alertTarget(k, 7), { push: { screen: 'vote', voteID: 7 } }, k);
        assert.equal(alertTarget('vote_objection', 7), null, 'the board\'s: answered in the console');
        assert.equal(alertTarget('vote_called', 0), null);
    });
    it('THE SOURCES: the notice first on the vote\'s page, the blocks only, each write once from its own button, the questions on the page', () => {
        const list = code('screens/VotesScreen/index.tsx');
        const one = code('screens/VoteScreen/index.tsx');
        for (const src of [list, one]) {
            assert.doesNotMatch(src, /Alert\.alert|appAlert|TouchableOpacity|<Switch/);
            assert.doesNotMatch(src, /chatService|useChatService/, 'a vote has no chat');
        }
        // The notice is the first thing drawn under the header (the API's words: a consultation is never called a decision).
        const page = one.slice(one.indexOf('const mainLevel'));
        assert.ok(page.indexOf('<PollNotice text={v.Notice}') > 0);
        assert.ok(page.indexOf('<PollNotice text={v.Notice}') < page.indexOf('<PageAnswer'));
        assert.equal((one.match(/svc\.objectionAdd\(/g) ?? []).length, 1);
        assert.equal((one.match(/svc\.objectionWithdraw\(/g) ?? []).length, 1);
        assert.match(one, /<Ask[^]*?question=\{t\('votes\.withdrawAsk'\)\}/);
        assert.equal((list.match(/svc\.consent\(/g) ?? []).length, 1);
        assert.match(list, /<Choice half label=\{t\('votes\.consentYes'\)\}/);
        assert.match(list, /<Choice half label=\{t\('votes\.consentNo'\)\}/);
    });
    it('no type of votesService carries an e-mail, a phone, an OIB, an address or a birth date', () => {
        const svc = readFileSync(join(root, '..', 'library', 'services', 'votesService.ts'), 'utf8');
        assert.doesNotMatch(svc, /\b(Email|Phone|Oib|OibEnc|Address|BirthDate)\b/);
    });
});
