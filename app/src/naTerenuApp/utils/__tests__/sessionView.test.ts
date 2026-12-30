import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { MyVoteRow, SessionMine, SessionMineRound, VoteRules } from '@library/services/votesService';
import {
    SESSION_WHAT_IS, agendaLines, givenRow, heldLine, isRound, isSession, joinActions, presenceFacts, presenceWord, roundRows, roundWaiting,
    sessionAnswer, sessionFacts, sessionLive, sessionNames, sessionPhase, sessionState,
} from '../sessionView';
import { voteRow } from '../voteView';

/**
 * Task 82 (PLAN §4.27): a session's page as a member or a parent sees it, as utils/sessionView.ts works it out -- the state in words
 * (called, under way, ended, postponed, cancelled), the facts, the agenda, MY MEMBERS' PRESENCE, Pridruži se na daljinu only where
 * the statute let the session take part online and only while it is open, THE ROUNDS with the open ones first and what is mine in
 * each, the proxies given (Povuci punomoć while it can still count) and held -- and the screen's source: the session's own read,
 * each write once, the round's page through AppContent, the question on the page (no Alert.alert / appAlert), the testIDs.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : `!${key}`;
};
const tr = trOf(HR);
const en = trOf(EN);

type Sess = NonNullable<SessionMine['session']>;
type MineRow = SessionMine['mine'][number];
type Given = SessionMine['proxiesGiven'][number];

const session = (over: Partial<Sess> = {}): Sess => ({
    VoteID: 50, ClubID: 1, ClubName: 'NK Primjer', Year: 2027, No: 3, Title: 'Redovna sjednica skupštine', Body: 'assembly', Status: 'called',
    StartsAt: '2027-03-20T17:00:00Z', OpenedAt: null, FinishedAt: null, Place: 'Klupske prostorije, Ulica 1', Remote: 0, ProxiesAllowed: 0,
    ...over,
} as Sess);
const member = (over: Partial<MineRow> = {}): MineRow => ({
    MemberID: 10, Name: 'Ivana', Surname: 'Horvat', Level: 'own', Eligible: 1, Reason: null, Casts: 'self', Via: null, Paper: null, InAt: null, OutAt: null, ...over,
});
const round = (over: Partial<SessionMineRound> = {}): SessionMineRound => ({
    VoteID: 61, ItemSeq: 2, RoundNo: 1, Title: 'Izbor predsjednika', Secret: 1, StartsAt: '2027-03-20T17:40:00Z', EndsAt: '2027-03-20T17:43:00Z',
    FinishedAt: null, Open: 1, Mine: 1, Done: 0, ...over,
});
const given = (over: Partial<Given> = {}): Given => ({
    ProxyID: 7, PrincipalMemberID: 10, HolderMemberID: 11, HolderName: 'Marko Primjer', Status: 'active', AddedAt: '2027-03-15T10:00:00Z',
    WithdrawnAt: null, WithdrawnHow: null, ...over,
});
const vote = (over: Partial<VoteRules> = {}): VoteRules => ({
    VoteID: 50, ClubID: 1, ClubName: 'NK Primjer', Year: 2027, No: 3, Title: 'Redovna sjednica skupštine', Body: 'assembly', TypeCode: 'other',
    Binding: 1, Status: 'called', StartsAt: '2027-03-20T17:00:00Z', RollDate: '2027-03-01', Mode: 'session', ...over,
} as VoteRules);

describe('sessionView: a session and a round, its state in words', () => {
    it('isSession / isRound read the vote\'s Mode, and nothing else', () => {
        assert.equal(isSession({ Mode: 'session' }), true);
        assert.equal(isSession({ Mode: 'round' }), false);
        assert.equal(isSession({ Mode: 'vote' }), false);
        assert.equal(isSession(null), false);
        assert.equal(isRound({ Mode: 'round' }), true);
        assert.equal(isRound({}), false);
    });

    it('the phase: called, opened, ended; postponed and cancelled as their status says', () => {
        assert.equal(sessionPhase({ Status: 'called' }), 'called');
        assert.equal(sessionPhase({ Status: 'called', OpenedAt: '2027-03-20T17:05:00Z' }), 'opened');
        assert.equal(sessionPhase({ Status: 'called', OpenedAt: '2027-03-20T17:05:00Z', FinishedAt: '2027-03-20T19:00:00Z' }), 'ended');
        assert.equal(sessionPhase({ Status: 'postponed', OpenedAt: '2027-03-20T17:05:00Z' }), 'postponed');
        assert.equal(sessionPhase({ Status: 'cancelled' }), 'cancelled');
        assert.equal(sessionLive({ Status: 'called', OpenedAt: '2027-03-20T17:05:00Z' }), true);
        assert.equal(sessionLive({ Status: 'called' }), false);
        assert.equal(sessionLive({ Status: 'called', OpenedAt: 'x', FinishedAt: 'y' }), false);
        assert.equal(sessionLive(null), false);
    });

    it('the state\'s word and its tone in HR and EN (R10: the word says it)', () => {
        const s = { StartsAt: '2027-03-20T17:00:00Z' };
        assert.deepEqual(sessionState({ ...s, Status: 'cancelled' }, tr, 'hr'), { word: 'otkazano', kind: 'bad' });
        assert.deepEqual(sessionState({ ...s, Status: 'postponed' }, tr, 'hr'), { word: 'odgođeno', kind: 'warn' });
        assert.deepEqual(sessionState({ ...s, Status: 'called', OpenedAt: 'x' }, tr, 'hr'), { word: 'sjednica je u tijeku', kind: 'good' });
        const called = sessionState({ ...s, Status: 'called' }, tr, 'hr');
        assert.match(called.word, /^sazvano za .*20\./);
        assert.equal(called.kind, null);
        assert.match(sessionState({ ...s, Status: 'called', OpenedAt: 'x', FinishedAt: '2027-03-20T19:00:00Z' }, tr, 'hr').word, /^završeno /);
        assert.match(sessionState({ ...s, Status: 'called' }, en, 'en').word, /^called for /);
        assert.equal(sessionState({ ...s, Status: 'postponed' }, en, 'en').word, 'postponed');
    });

    it('the page\'s answer: the title, the club and the state, with a postponement\'s or a cancel\'s reason', () => {
        const a = sessionAnswer(vote(), session(), tr, 'hr');
        assert.equal(a.value, '3/2027 · Redovna sjednica skupštine');
        assert.match(a.line, /^NK Primjer · sazvano za /);
        const p = sessionAnswer(vote({ Status: 'postponed' as VoteRules['Status'] }), session({ Status: 'postponed', PostponeReason: 'Nema kvoruma' }), tr, 'hr');
        assert.equal(p.line, 'NK Primjer · odgođeno: Nema kvoruma');
        assert.equal(p.tone, 'warn');
        const c = sessionAnswer(vote({ Status: 'cancelled' as VoteRules['Status'], CancelReason: 'Greška u pozivu' }), session({ Status: 'cancelled' }), tr, 'hr');
        assert.equal(c.line, 'NK Primjer · otkazano: Greška u pozivu');
    });

    it('Glasanja\'s row for a session says "sjednica", never binding or a consultation', () => {
        const v = { ...vote({ OpenedAt: '2027-03-20T17:05:00Z' } as Partial<VoteRules>), MemberID: 10, Name: 'Ivana', Surname: 'Horvat', Level: 'own', Eligible: 1, Reason: '', Casts: 'self' } as unknown as MyVoteRow;
        const row = voteRow({ vote: v, members: [v] }, tr, 'hr');
        assert.ok(row.line.includes('sjednica'), row.line);
        assert.ok(!row.line.includes(tr('votes.binding')), row.line);
        assert.ok(row.line.includes('sjednica je u tijeku'), row.line);
    });
});

describe('sessionView: the facts and the agenda', () => {
    it('the facts: body, when, where; online and the proxies only as the statute says; the chair and the recorder once named', () => {
        const plain = sessionFacts(session(), tr, 'hr').map(([k]) => k);
        assert.deepEqual(plain, ['Tijelo', 'Početak', 'Mjesto', 'Punomoći']);
        const full = sessionFacts(session({ Remote: 1, ProxiesAllowed: 1, ProxyLimit: 2, RollDate: '2027-03-01', ChairName: 'Ana Glas', RecorderName: 'Ivo Glas' }), tr, 'hr');
        assert.deepEqual(full.map(([k]) => k), ['Tijelo', 'Početak', 'Mjesto', 'Na daljinu', 'Punomoći', 'Popis zaključan', 'Predsjedava', 'Zapisničar']);
        assert.equal(full.find(([k]) => k === 'Punomoći')?.[1], 'dopuštene, najviše 2 po osobi');
        assert.equal(sessionFacts(session(), tr, 'hr').find(([k]) => k === 'Punomoći')?.[1], 'statut ih ne predviđa');
        assert.equal(full.find(([k]) => k === 'Tijelo')?.[1], tr('votes.body.assembly'));
        assert.equal(sessionFacts(session({ Place: '' }), tr, 'hr').some(([k]) => k === 'Mjesto'), false, 'an empty fact is dropped');
    });

    it('the agenda in its order: a report says it is not voted on, a secret item says so', () => {
        const lines = agendaLines([
            { ItemID: 3, Seq: 3, Title: 'Izbor predsjednika', Text: '', Decides: 1, Kind: 'election', Secret: 1 },
            { ItemID: 1, Seq: 1, Title: 'Izvješće o radu', Text: 'Za 2026.', Decides: 0, Kind: 'yes_no', Secret: 0 },
            { ItemID: 2, Seq: 2, Title: 'Financijsko izvješće', Text: '', Decides: 1, Kind: 'yes_no', Secret: 0 },
        ], tr);
        assert.deepEqual(lines.map((l) => l.title), ['1. Izvješće o radu', '2. Financijsko izvješće', '3. Izbor predsjednika']);
        assert.deepEqual(lines.map((l) => l.line), ['izvješće, bez glasanja', 'glasa se', 'glasa se · tajno']);
        assert.equal(lines[0].text, 'Za 2026.');
    });
});

describe('sessionView: my members\' presence and Pridruži se na daljinu', () => {
    it('presence in words: not there, in the room (on paper), online, left; "Ja" for my own, the right to vote said', () => {
        assert.deepEqual(presenceWord(member(), tr, 'hr'), { word: 'nije na sjednici', kind: null });
        assert.match(presenceWord(member({ InAt: '2027-03-20T17:02:00Z', Via: 'room', Paper: 0 }), tr, 'hr').word, /^u dvorani od /);
        assert.match(presenceWord(member({ InAt: '2027-03-20T17:02:00Z', Via: 'room', Paper: 1 }), tr, 'hr').word, /glasa na papiru$/);
        assert.match(presenceWord(member({ InAt: '2027-03-20T17:02:00Z', Via: 'online' }), tr, 'hr').word, /^na daljinu od /);
        assert.match(presenceWord(member({ InAt: '2027-03-20T17:02:00Z', OutAt: '2027-03-20T18:00:00Z', Via: 'online' }), tr, 'hr').word, /^odlazak u /);
        const facts = presenceFacts([member(), member({ MemberID: 12, Name: 'Luka', Level: 'full', Eligible: 0, Reason: 'age' })], tr, 'hr');
        assert.equal(facts[0][0], 'Ja');
        assert.equal(facts[1][0], 'Luka Horvat');
        assert.equal(facts[1][1], 'nije na sjednici. Bez prava glasa');
        assert.deepEqual(facts.map((f) => f[3]), ['vote-session-presence-10', 'vote-session-presence-12']);
    });

    it('join / leave only where the statute let it go online, only while it is open, only for a member with the right to vote', () => {
        const open = { Status: 'called', OpenedAt: '2027-03-20T17:05:00Z', Remote: 1 };
        const out = member();
        const online = member({ MemberID: 11, InAt: 'x', Via: 'online' });
        const room = member({ MemberID: 12, InAt: 'x', Via: 'room' });
        const left = member({ MemberID: 13, InAt: 'x', OutAt: 'y', Via: 'online' });
        const noRight = member({ MemberID: 14, Eligible: 0 });
        assert.deepEqual(joinActions(open, [out, online, room, left, noRight]), [
            { memberID: 10, join: true }, { memberID: 11, join: false }, { memberID: 13, join: true },
        ], 'one in the room is the desk\'s to let go');
        assert.deepEqual(joinActions({ ...open, Remote: 0 }, [out]), [], 'no online part in the statute');
        assert.deepEqual(joinActions({ Status: 'called', Remote: 1 }, [out]), [], 'not opened yet');
        assert.deepEqual(joinActions({ ...open, FinishedAt: 'z' }, [out]), [], 'ended');
        assert.deepEqual(joinActions({ ...open, Status: 'postponed' }, [out]), [], 'postponed');
        assert.deepEqual(joinActions(null, [out]), []);
    });

    it('the names: "Ja" for my own, the child\'s full name', () => {
        const n = sessionNames([member(), member({ MemberID: 12, Name: 'Luka', Level: 'full' })], tr);
        assert.equal(n.get(10), 'Ja');
        assert.equal(n.get(12), 'Luka Horvat');
    });
});

describe('sessionView: the rounds', () => {
    it('the open rounds first, then by item and round; what is mine in each in words and its tone', () => {
        const rows = roundRows([
            round({ VoteID: 60, ItemSeq: 1, Open: 0, FinishedAt: '2027-03-20T17:30:00Z', Mine: 1, Done: 1 }),
            round({ VoteID: 63, ItemSeq: 3, Open: 1, Mine: 0, Done: 0 }),
            round({ VoteID: 61, ItemSeq: 2, Open: 1, Mine: 2, Done: 1 }),
            round({ VoteID: 62, ItemSeq: 2, RoundNo: 2, Open: 0, Mine: 1, Done: 1 }),
        ], tr, 'hr');
        assert.deepEqual(rows.map((r) => r.roundID), [61, 63, 60, 62]);
        assert.deepEqual(rows.map((r) => r.value), ['Glasajte: 1', 'Niste na glasanju', 'Završeno', 'Završeno']);
        assert.deepEqual(rows.map((r) => r.tone), ['warn', null, null, null]);
        assert.equal(rows[0].title, 'Glasanje o točki 2');
        assert.equal(rows[3].title, 'Glasanje o točki 2, krug 2');
        assert.match(rows[0].line, /^Izbor predsjednika · do /);
        assert.deepEqual(rows.map((r) => r.open), [true, true, false, false]);
        const done = roundRows([round({ Mine: 1, Done: 1 })], tr, 'hr')[0];
        assert.deepEqual([done.value, done.tone], ['Glasano', 'good']);
        assert.equal(roundRows([round()], en, 'en')[0].title, 'Vote on item 2');
    });

    it('a round waits for me only while it is open and a ballot of mine is not given', () => {
        assert.equal(roundWaiting([round()]), true);
        assert.equal(roundWaiting([round({ Done: 1 })]), false);
        assert.equal(roundWaiting([round({ Open: 0 })]), false);
        assert.equal(roundWaiting([round({ Mine: 0 })]), false);
        assert.equal(roundWaiting([]), false);
    });
});

describe('sessionView: proxies', () => {
    const names = new Map([[10, 'Ja'], [12, 'Luka Horvat']]);
    it('a proxy given: who to whom, since when; Povuci punomoć while it is active and the session not ended', () => {
        const g = givenRow(given(), names, { Status: 'called' }, tr, 'hr');
        assert.equal(g.title, 'Ja → Marko Primjer');
        assert.match(g.line, /^dana /);
        assert.deepEqual([g.value, g.tone, g.canWithdraw], ['Vrijedi', 'good', true]);
        assert.equal(givenRow(given(), names, { Status: 'called', OpenedAt: 'x' }, tr, 'hr').canWithdraw, true, 'under way: the API refuses once the item opened with it counted');
        assert.equal(givenRow(given(), names, { Status: 'called', OpenedAt: 'x', FinishedAt: 'y' }, tr, 'hr').canWithdraw, false);
        assert.equal(givenRow(given(), names, { Status: 'postponed' }, tr, 'hr').canWithdraw, false);
        const w = givenRow(given({ Status: 'withdrawn', WithdrawnAt: '2027-03-18T10:00:00Z' }), names, { Status: 'called' }, tr, 'hr');
        assert.deepEqual([w.value, w.tone, w.canWithdraw], ['Povučena', null, false]);
        assert.match(w.line, /^povučena /);
    });

    it('a proxy held: whom I represent and its state, a testID per proxy', () => {
        const h = heldLine({ ProxyID: 8, PrincipalMemberID: 20, HolderMemberID: 10, PrincipalName: 'Eva Primjer', Status: 'active' }, tr);
        assert.deepEqual([...h], ['Zastupate: Eva Primjer', 'vrijedi dok se ne povuče', 'good', 'vote-session-held-8']);
        assert.equal(heldLine({ ProxyID: 9, PrincipalMemberID: 20, HolderMemberID: 10, PrincipalName: 'Eva', Status: 'withdrawn' }, tr)[1], 'Povučena');
    });
});

describe('sessionView: the texts', () => {
    it('every votes.session.* key in HR is in EN with the same variables; Što je ovo?\'s texts exist; no key left raw', () => {
        const flat = (o: Record<string, unknown>, p = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) =>
            typeof v === 'string' ? [[`${p}${k}`, v] as [string, string]] : flat(v as Record<string, unknown>, `${p}${k}.`));
        const vars = (s: string) => [...s.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort().join(',');
        const hr = new Map(flat(HR.votes.session as Record<string, unknown>));
        const enMap = new Map(flat(EN.votes.session as Record<string, unknown>));
        assert.deepEqual([...hr.keys()].sort(), [...enMap.keys()].sort());
        for (const [k, v] of hr) assert.equal(vars(v), vars(enMap.get(k) ?? ''), k);
        for (const k of SESSION_WHAT_IS) assert.equal(typeof lookup(HR, k.replace('app:', '')), 'string', k);
        const used = new Set<string>();
        for (const f of ['utils/sessionView.ts', 'utils/voteView.ts', 'screens/VoteScreen/index.tsx']) {
            for (const m of code(f).matchAll(/votes\.session\.([A-Za-z0-9]+)/g)) used.add(m[1]);
        }
        for (const k of used) assert.equal(typeof HR.votes.session[k], 'string', `votes.session.${k}`);
    });
});

describe('VoteScreen: a session\'s page (the source)', () => {
    const src = code('screens/VoteScreen/index.tsx');
    it('the session\'s own read beside the vote\'s, only for a session', () => {
        assert.match(src, /isSession\(/);
        assert.equal((src.match(/svc\.sessionMine\(/g) ?? []).length, 1);
    });
    it('Pridruži se na daljinu / Napusti sjednicu through joinActions, one write; Povuci punomoć ONLY from its asking page', () => {
        assert.match(src, /joinActions\(/);
        assert.equal((src.match(/svc\.sessionJoin\(/g) ?? []).length, 1);
        assert.equal((src.match(/svc\.proxyWithdraw\(/g) ?? []).length, 1);
        assert.match(src, /proxyAsk/);
        assert.match(src, /testID: 'vote-proxy-ok'/);
        assert.match(src, /testID: 'vote-proxy-no'/);
        assert.doesNotMatch(src, /Alert\.alert|appAlert/);
    });
    it('a round opens the round\'s own page through AppContent (onOpenVote), the bottom button while one waits', () => {
        assert.match(src, /onOpenVote: \(voteID: number\) => void/);
        assert.match(src, /onOpenVote\(r\.roundID\)/);
        assert.match(src, /onOpenVote\(waitingRound\.roundID\)/);
        assert.match(src, /testID="vote-session-cast"/);
        const app = code('App.tsx');
        assert.match(app, /onOpenVote=\{\(voteID\) => pushScreen\(\{ screen: 'vote', voteID \}\)\}/);
    });
    it('the meeting link only https and only where the session goes online; the testIDs', () => {
        assert.match(src, /\/\^https:\\\/\\\/\/\.test\(sess\.session\.OnlineUrl\)/);
        for (const id of ['vote-session-round-', 'vote-session-presence', "vote-session-${j.join ? 'join' : 'leave'}-", 'vote-session-link', 'vote-session-item-', 'vote-session-given-', 'vote-session-held', 'vote-session-facts', 'vote-session-what-is']) {
            assert.ok(src.includes(id), id);
        }
    });
});
