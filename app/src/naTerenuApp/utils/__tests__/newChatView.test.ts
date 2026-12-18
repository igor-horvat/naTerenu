import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { ChatPeople, ChatPerson } from '@library/services/chatService';
import {
    MINOR_REFUSED, customNameReason, customPeopleReason, directHintKey, directRefusal, fold, mayStartCustom, peopleShown, peopleState,
    personWhy, playerConversations,
} from '../newChatView';

/**
 * Task 55 (docs/LAYOUT-ONE-HAND.md §2 "Nova poruka", §7.1 found 2 and 4, Appendix A.17 items 164–166): Nova poruka, from
 * utils/newChatView.ts. The people are the API's (`chat.people`: names and why, rule 5); staff alone get Novi razgovor; with no
 * club the spinner never stopped (now a sentence), a failed read is a retry row; 117806 on a minor player is the three-way offer
 * as before, and a minor who taps staff gets a page (it was a dead end); any other refusal stays a line.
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
const person = (p: Partial<ChatPerson> = {}): ChatPerson => ({
    UserID: 5, Name: 'Saša Šimić', Standing: 'parent', Roles: null, Minor: 0, MemberID: null, Children: 'Luka', Groups: 'U11', ...p,
});
const people = (me: Partial<ChatPeople['me']> = {}, list: ChatPerson[] = [person()]): ChatPeople => ({
    me: { Staff: 0, Board: 0, Player: 0, Parent: 1, Minor: 0, ParentChats: 0, ...me }, people: list,
});

describe('what stands under the search', () => {
    it('no club: its sentence, never a spinner (§7.1 found 4)', () => {
        assert.equal(peopleState(0, null, false, 0), 'noClub');
        assert.equal(peopleState(0, null, true, 0), 'noClub');
    });
    it('the read running, failed, none, some', () => {
        assert.equal(peopleState(1, null, false, 0), 'loading');
        assert.equal(peopleState(1, null, true, 0), 'failed');
        assert.equal(peopleState(1, people(), true, 1), 'failed');
        assert.equal(peopleState(1, people(), false, 0), 'empty');
        assert.equal(peopleState(1, people(), false, 2), 'list');
    });
});

describe('the search and why each person is offered (rule 5: names and why)', () => {
    it('finds by name, child and group, without accents and case (as before)', () => {
        const list = [person({ UserID: 1 }), person({ UserID: 2, Name: 'Iva Trenerica', Children: null, Groups: 'U13' })];
        assert.deepEqual(peopleShown(list, 'sasa').map((p) => p.UserID), [1]);
        assert.deepEqual(peopleShown(list, 'LUKA').map((p) => p.UserID), [1]);
        assert.deepEqual(peopleShown(list, 'u13').map((p) => p.UserID), [2]);
        assert.deepEqual(peopleShown(list, '  ').map((p) => p.UserID), [1, 2]);
        assert.equal(fold('Šimić Đurđa'), 'simic đurđa');
    });
    it('"predsjednik", "trener · U11", "igrač · U17 · maloljetan", "roditelj · Luka · U11"', () => {
        const t = tr(HR);
        assert.equal(personWhy(person({ Standing: 'staff', Roles: 'president', Children: null, Groups: null }), t), 'predsjednik');
        assert.equal(personWhy(person({ Standing: 'staff', Roles: 'coach', Children: null }), t), 'trener · U11');
        assert.equal(personWhy(person({ Standing: 'player', Minor: 1, MemberID: 8, Children: null, Groups: 'U17' }), t), 'igrač · U17 · maloljetan');
        assert.equal(personWhy(person(), t), 'roditelj · Luka · U11');
    });
});

describe('who gets what', () => {
    it('Novi razgovor and the staff hint for staff only (me.Staff, as the old chips)', () => {
        assert.equal(mayStartCustom(people({ Staff: 1 })), true);
        assert.equal(mayStartCustom(people({ Staff: 0 })), false);
        assert.equal(mayStartCustom(null), false);
        assert.equal(directHintKey(people({ Staff: 1 })), 'chat.directHintStaff');
        assert.equal(directHintKey(people({ Staff: 0 })), 'chat.directHint');
    });

    it('117806 on a minor player (a MemberID) is the three-way offer, as before; for a minor who tapped staff, their page', () => {
        assert.equal(MINOR_REFUSED, '117806');
        assert.equal(directRefusal('117806', { MemberID: 8 }, false), 'threeWay');
        assert.equal(directRefusal('117806', { MemberID: 8 }, true), 'threeWay');
        assert.equal(directRefusal('117806', { MemberID: null }, true), 'minorToStaff');
        assert.equal(directRefusal('117806', { MemberID: null }, false), 'line');
        for (const code of ['117805', '117807', '117808', '117809', '117009', null, undefined]) assert.equal(directRefusal(code, { MemberID: 8 }, true), 'line', String(code));
    });

    it('the minor is offered only player conversations of that club on their own list (rule 9)', () => {
        const list = [
            { ConversationID: 1, Kind: 'player', ClubID: 1 }, { ConversationID: 2, Kind: 'group', ClubID: 1 },
            { ConversationID: 3, Kind: 'player', ClubID: 2 }, { ConversationID: 4, Kind: 'player', ClubID: 1 },
        ];
        assert.deepEqual(playerConversations(list, 1).map((c) => c.ConversationID), [1, 4]);
    });
});

describe('Novi razgovor: Naziv → the people → Otvori', () => {
    it('Dalje needs a name of 2 characters (the API\'s 117824 sentence); Otvori somebody picked', () => {
        assert.equal(customNameReason(''), 'errorcode.117824');
        assert.equal(customNameReason(' T '), 'errorcode.117824');
        assert.equal(customNameReason('Tu'), null);
        assert.equal(customPeopleReason([]), 'chat.pickPeople');
        assert.equal(customPeopleReason([4]), null);
    });
});

describe('the panel', () => {
    const panel = code('screens/MessagesScreen/NewChatPanel.tsx');
    const screen = code('screens/MessagesScreen/index.tsx');

    it('the offer asks on the page (chat-minor-ask, Odustani · Poruka igraču i roditeljima): the alert went', () => {
        assert.ok(panel.includes('testID="chat-minor-ask"'));
        assert.ok(panel.includes("testID: 'chat-minor-yes'"));
        assert.match(panel, /t\('chat\.playerAndParentsAction'\)/);
        assert.doesNotMatch(screen, /appAlert|minorRefusedTitle/);
    });

    it('the testIDs kept: chat-new-direct / -custom (the Segment\'s parts), chat-new-title, chat-person-<user>', () => {
        assert.match(panel, /testID="chat-new"\s*\/>/);
        assert.match(panel, /options=\{\[\['direct', t\('chat\.newMessage'\)\], \['custom', t\('chat\.newConversation'\)\]\]\}/);
        assert.ok(panel.includes('testID="chat-new-title"'));
        assert.ok(panel.includes('testID={`chat-person-${p.UserID}`}'));
    });

    it('Koji klub?, Novi razgovor\'s people and the offer are a level over the first page (Back goes to it)', () => {
        assert.match(panel, /<SwipeBackWrapper parent=\{stepLevel\('start'\)\} onBack=\{back\('start'\)\}>\s*\{step !== 'start' \? stepLevel\(step\) : null\}/);
    });

    it('no spinner without a club; a failed read is a retry row', () => {
        assert.ok(panel.includes("if (state === 'noClub')"));
        assert.ok(panel.includes('testID="chat-new-failed"'));
    });

    it('the new texts are in HR and EN', () => {
        for (const k of ['chat.noClub', 'chat.whoInConversation', 'chat.minorOwnBody', 'chat.openWithParents', 'chat.pickPeople']) {
            assert.equal(typeof lookup(HR, k), 'string', k);
            assert.equal(typeof lookup(EN, k), 'string', k);
        }
        assert.match(String(lookup(HR, 'chat.minorOwnBody')), /\{\{name\}\}/);
        assert.match(String(lookup(EN, 'chat.minorOwnBody')), /\{\{name\}\}/);
    });
});
