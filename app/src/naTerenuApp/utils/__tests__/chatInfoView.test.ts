import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ChatConversationView, ChatHeader, ChatMember, ChatMy, ChatPerson } from '@library/services/chatService';
import {
    INFO_ROWS, ROSTER_HINT_KEYS, addCandidates, addPersonLine, infoBack, infoLevels, infoRows, isAutoGuardian, mayManage, mayRemove,
    memberRow, renameState, rowStep, togglePick, type InfoStep,
} from '../chatInfoView';

/**
 * Task 55 (docs/LAYOUT-ONE-HAND.md §2 "O razgovoru", §7.1 found 2, Appendix A.17 items 159–163): O razgovoru's rows and pages,
 * from utils/chatInfoView.ts. WHO SEES EACH ROW IS THE OLD PANEL'S RULE, held here against its code case by case: Dodajte osobe
 * and Naziv razgovora `my.CanManage`; Ukloni never on myself nor on a guardian rule 2 added; Izađi `my.CanLeave`; Obriši kod mene
 * a direct, custom or player conversation where I am not an auto guardian. A member is a name and why, never a contact (rule 5).
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const tr = (loc: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(loc, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};

const header = (p: Partial<ChatHeader> = {}): ChatHeader => ({
    ConversationID: 3, ClubID: 1, ClubName: 'NK Primjer', Kind: 'custom', Title: 'Turnir Poreč', DisplayName: 'Turnir Poreč', GroupID: null,
    ForMemberID: null, HasMinors: 1, Closed: 0, ClosedReason: '', CreatedByUserID: 9, ...p,
});
const my = (p: Partial<ChatMy> = {}): ChatMy => ({
    Standing: 'staff', Source: 'picked', IsMuted: 0, Code: 0, WriteCode: 0, CanLeave: 1, CanManage: 1, PhotosAllowed: 1, ClubAllowsPhotos: 1, ...p,
});
const member = (p: Partial<ChatMember> = {}): ChatMember => ({
    UserID: 20, Name: 'Ana Horvat', Standing: 'guardian', Source: 'picked', Roles: null, Relation: 'mother', Children: 'Luka', IsMe: 0, JoinedAt: '', ...p,
});
const view = (h: Partial<ChatHeader> = {}, m: Partial<ChatMy> = {}, members: ChatMember[] = []): ChatConversationView =>
    ({ conversation: header(h), my: my(m), members });

/** The old panel's code, rule by rule (ChatInfoPanel.tsx before task 55). */
const oldShows = (v: ChatConversationView) => {
    const c = v.conversation!;
    const manage = Number(v.my.CanManage) === 1;
    return {
        members: true, mute: true, add: manage, rename: manage,
        leave: Number(v.my.CanLeave) === 1,
        hide: ['direct', 'custom', 'player'].includes(c.Kind) && v.my.Source !== 'auto',
    };
};

describe('O razgovoru: the rows and who sees each', () => {
    it('every kind × standing × source × CanManage × CanLeave shows exactly the old panel\'s rows, in §2\'s order', () => {
        let n = 0;
        for (const Kind of ['group', 'parents', 'staff', 'board', 'custom', 'direct', 'player'] as const) {
            for (const Source of ['system', 'picked', 'auto'] as const) {
                for (const CanManage of [0, 1]) {
                    for (const CanLeave of [0, 1]) {
                        const v = view({ Kind }, { Source, CanManage, CanLeave });
                        const old = oldShows(v);
                        const rows = infoRows(v);
                        assert.deepEqual(rows, INFO_ROWS.filter((r) => old[r]), `${Kind} ${Source} manage ${CanManage} leave ${CanLeave}`);
                        n++;
                    }
                }
            }
        }
        assert.equal(n, 84);
    });

    it('the order: U razgovoru, Dodajte osobe, Utišaj, Naziv, Izađi, Obriši (§2)', () => {
        assert.deepEqual([...INFO_ROWS], ['members', 'add', 'mute', 'rename', 'leave', 'hide']);
        assert.deepEqual(infoRows(view()), ['members', 'add', 'mute', 'rename', 'leave', 'hide']);
        assert.deepEqual(infoRows(view({ Kind: 'group' }, { CanManage: 0, CanLeave: 0, Source: 'system' })), ['members', 'mute']);
    });

    it('a guardian rule 2 added: mute only (no leave from the API, no hide)', () => {
        assert.deepEqual(infoRows(view({ Kind: 'player' }, { Standing: 'guardian', Source: 'auto', CanManage: 0, CanLeave: 0 })), ['members', 'mute']);
    });

    it('the roster\'s four kinds carry their rule as text, the rest none; every key in HR and EN', () => {
        assert.deepEqual(Object.keys(ROSTER_HINT_KEYS).sort(), ['board', 'group', 'parents', 'staff']);
        for (const k of Object.values(ROSTER_HINT_KEYS)) {
            assert.equal(typeof lookup(HR, k), 'string', k);
            assert.equal(typeof lookup(EN, k), 'string', k);
        }
    });

    it('mayManage reads my.CanManage only', () => {
        assert.equal(mayManage(view({}, { CanManage: 1 })), true);
        assert.equal(mayManage(view({}, { CanManage: 0 })), false);
    });
});

describe('the pages under O razgovoru and the way back', () => {
    it('each row leads to its page; Utišaj is a switch and leads nowhere', () => {
        assert.equal(rowStep('members'), 'members');
        assert.equal(rowStep('add'), 'add');
        assert.equal(rowStep('rename'), 'rename');
        assert.equal(rowStep('leave'), 'leaveAsk');
        assert.equal(rowStep('hide'), 'hideAsk');
        assert.equal(rowStep('mute'), null);
    });

    it('Back goes one level: a question to its page, a member to the list, the rest to O razgovoru, O razgovoru to the thread', () => {
        const want: Record<InfoStep, InfoStep | null> = {
            info: null, members: 'info', member: 'members', removeAsk: 'member', add: 'info', addAsk: 'add', rename: 'info', leaveAsk: 'info', hideAsk: 'info',
        };
        for (const [s, to] of Object.entries(want)) assert.equal(infoBack(s as InfoStep), to, s);
    });

    it('the levels drawn, bottom first', () => {
        assert.deepEqual(infoLevels('info'), ['info']);
        assert.deepEqual(infoLevels('removeAsk'), ['info', 'members', 'member', 'removeAsk']);
        assert.deepEqual(infoLevels('addAsk'), ['info', 'add', 'addAsk']);
        assert.deepEqual(infoLevels('hideAsk'), ['info', 'hideAsk']);
    });
});

describe('the members: a name and why, 🔒 in words, Ukloni as the old ✕', () => {
    it('"Ana Horvat (Vi)", "mama · Luka · 🔒 dodan sam" (rule 5: no contact in any of it)', () => {
        const t = tr(HR);
        assert.deepEqual(memberRow(member({ IsMe: 1 }), t), { title: 'Ana Horvat (Vi)', line: 'mama · Luka' });
        assert.deepEqual(memberRow(member({ Source: 'auto' }), t), { title: 'Ana Horvat', line: 'mama · Luka · 🔒 dodan sam' });
        assert.deepEqual(memberRow(member({ Standing: 'staff', Relation: null, Children: null, Roles: 'coach' }), t), { title: 'Ana Horvat', line: 'trener' });
        assert.deepEqual(memberRow(member({ Source: 'auto' }), tr(EN)).line, 'mom · Luka · 🔒 added automatically'.replace('mom', tr(EN)('chat.relation.mother')));
    });

    it('Ukloni: I manage it, not me, not rule 2\'s guardian (the old ✕)', () => {
        const v = view({}, { CanManage: 1 });
        for (const IsMe of [0, 1]) for (const Source of ['system', 'picked', 'auto'] as const) for (const CanManage of [0, 1]) {
            const vv = view({}, { CanManage });
            const m = member({ IsMe, Source });
            const old = Number(vv.my.CanManage) === 1 && Number(m.IsMe) !== 1 && m.Source !== 'auto';
            assert.equal(mayRemove(vv, m), old, `me ${IsMe} ${Source} manage ${CanManage}`);
        }
        assert.equal(mayRemove(v, member()), true);
        assert.equal(isAutoGuardian(member({ Source: 'auto' })), true);
    });
});

describe('Dodajte osobe and Naziv razgovora', () => {
    const person = (p: Partial<ChatPerson> = {}): ChatPerson => ({
        UserID: 31, Name: 'Ivo Ivić', Standing: 'parent', Roles: null, Minor: 0, MemberID: null, Children: 'Ema', Groups: 'U11', ...p,
    });

    it('the people not in it yet, in the API\'s order; why as the old panel said it', () => {
        const v = view({}, {}, [member({ UserID: 31 }), member({ UserID: 32 })]);
        const people = [person({ UserID: 30 }), person({ UserID: 31 }), person({ UserID: 33 })];
        assert.deepEqual(addCandidates(v, people).map((p) => p.UserID), [30, 33]);
        const t = tr(HR);
        assert.equal(addPersonLine(person(), t), 'roditelj · Ema · U11');
        assert.equal(addPersonLine(person({ Children: null, Minor: 1, Groups: 'U17', Standing: 'player' }), t), 'U17 · maloljetan');
        assert.equal(addPersonLine(person({ Children: null, Groups: null }), t), null);
    });

    it('a tap picks or unpicks, the order kept', () => {
        assert.deepEqual(togglePick([], 3), [3]);
        assert.deepEqual(togglePick([3, 4], 3), [4]);
        assert.deepEqual(togglePick([4], 3), [4, 3]);
    });

    it('Spremi only for a new name of 2+ characters (the old top bar\'s rule), its reason otherwise', () => {
        assert.deepEqual(renameState('Turnir Poreč', 'Turnir Poreč'), { canSave: false, reasonKey: 'chat.titleSame' });
        assert.deepEqual(renameState('  Turnir Poreč ', 'Turnir Poreč'), { canSave: false, reasonKey: 'chat.titleSame' });
        assert.deepEqual(renameState('T', 'Turnir'), { canSave: false, reasonKey: 'errorcode.117824' });
        assert.deepEqual(renameState('Turnir Umag', 'Turnir Poreč'), { canSave: true, reasonKey: null });
    });

    it('the new texts are in HR and EN, "vi" and {{n}} (no plural suffixes)', () => {
        for (const k of ['chat.member', 'chat.autoAddedWord', 'chat.addNobody', 'chat.addAsk', 'chat.pickPeople', 'chat.titleSame']) {
            assert.equal(typeof lookup(HR, k), 'string', k);
            assert.equal(typeof lookup(EN, k), 'string', k);
        }
        assert.match(String(lookup(HR, 'chat.addAsk')), /\{\{n\}\}/);
        assert.match(String(lookup(EN, 'chat.addAsk')), /\{\{n\}\}/);
    });
});

describe('the panel draws what the module says, and asks on the page', () => {
    const panel = code('screens/MessagesScreen/ChatInfoPanel.tsx');

    it('no alert any more: Ukloni, Dodaj odabrane, Izađi and Obriši ask on the page (Ask)', () => {
        assert.doesNotMatch(panel, /appAlert/);
        for (const id of ['chat-member-remove-ask', 'chat-add-ask', 'chat-leave-ask', 'chat-hide-ask']) assert.ok(panel.includes(`testID="${id}"`), id);
        assert.doesNotMatch(code('screens/MessagesScreen/index.tsx'), /appAlert/);
    });

    it('the testIDs e2eTask18ui drives are kept: chat-info-minors, chat-member-<user>, chat-mute, chat-leave', () => {
        for (const id of ['testID="chat-info-minors"', 'testID={`chat-member-${m.UserID}`}', 'testID="chat-mute"', 'testID="chat-leave"', 'testID="chat-members"']) {
            assert.ok(panel.includes(id), id);
        }
    });

    it('the pages are levels nested in the panel: Back, the swipe, Android back, Esc and VoiceOver\'s Z go one level up', () => {
        assert.match(panel, /<SwipeBackWrapper parent=\{level\(levels\[i\]\)\} onBack=\{\(\) => go\(levels\[i\]\)\}>/);
        assert.match(panel, /const levels = infoLevels\(step\);/);
    });

    it('the rows come from infoRows, Ukloni from mayRemove; the system Switch and Spremi in the top bar went', () => {
        assert.match(panel, /const rows = infoRows\(view\);/);
        assert.match(panel, /const removable = mayRemove\(view, member\);/);
        assert.doesNotMatch(panel, /<Switch\b/);
        assert.doesNotMatch(panel, /kind: 'save'/);
    });
});
