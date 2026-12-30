import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import type { NotificationItem } from '../../services/notificationsService';
import {
    ALERT_TYPE_KEY, afterDelete, alertAge, alertAnswer, alertLevelsBack, alertRow, alertsState, alertTypeKey, isUnread, readAllReason,
    swipeButtonWidth, swipeRevealWidth, unreadCountOf, withAllRead, without, withRead,
} from '../alertsView';

/**
 * Task 64 (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 1, 2, 4, 7, Appendix A.35 items 317–321): Obavijesti
 * as utils/alertsView.ts works it out, held against THE OLD SCREEN (screens/AlertsScreen before task 64): every kind's words and
 * the age as the old row said them; "Novo" in words where a blue dot stood; a failed read no longer "Još nema obavijesti." and no
 * longer zeroing the badge; the list after a read, a read-all and a delete as before; and the sources: a row → the alert's page
 * with Otvori, Označi kao pročitano and Više › Obriši asking on the page, Označi sve pročitanim at the bottom, the swipe a
 * shortcut, the blocks only, the testIDs.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
const locale = (lang: 'HR' | 'EN') => JSON.parse(readFileSync(join(root, '..', 'assets', 'i18n', 'app', `${lang}.json`), 'utf8'));
const lookup = (o: Record<string, unknown>, key: string): unknown => key.split('.').reduce<unknown>((x, k) => (x as Record<string, unknown> | undefined)?.[k], o);
const HR = locale('HR');
const EN = locale('EN');
const trOf = (set: Record<string, unknown>) => (key: string, vars?: Record<string, unknown>): string => {
    const v = lookup(set, key.replace(/^app:/, ''));
    return typeof v === 'string' ? v.replace(/\{\{(\w+)\}\}/g, (_, n: string) => String(vars?.[n] ?? `{{${n}}}`)) : key;
};
const tr = trOf(HR);
const en = trOf(EN);
const NOW = Date.parse('2026-12-09T12:00:00Z');
const item = (id: number, Type: NotificationItem['Type'], IsRead = 0, minutesAgo = 5): NotificationItem => ({
    NotificationID: id, FromUserID: null, FromName: null, FromSurname: null, Type, RefID: 7, Message: `Poruka ${String(id)}`, IsRead,
    DateLC: new Date(NOW - minutesAgo * 60000).toISOString(),
});

/** The old row's `formatDate`, word for word. */
const oldAge = (iso: string, now: number, t: (k: string) => string): string => {
    const d = new Date(iso);
    const diffMin = Math.floor((now - d.getTime()) / 60000);
    if (diffMin < 1) return t('alerts.justNow');
    if (diffMin < 60) return `${diffMin}${t('alerts.mAgo')}`;
    const diffH = Math.floor(diffMin / 60);
    if (diffH < 24) return `${diffH}${t('alerts.hAgo')}`;
    return `${Math.floor(diffH / 24)}${t('alerts.dAgo')}`;
};

describe('Obavijesti: the rows (A 318)', () => {
    it('every kind\'s words as the old typeLabel had them, in HR and EN; a kind the app does not know is "Obavijest"', () => {
        assert.equal(Object.keys(ALERT_TYPE_KEY).length, 68); // task 83: the six volunteer_*; task 82: session_round (and task 81's vote_reminder, vote_result); task 80: the four vote_*; task 70: booking_cancelled; task 72: lesson_booked, lesson_cancelled; task 73: the seven ladder_*; task 74: the six tournament_*; task 77: instalment_asked, instalment_decided; task 79: match_called, match_result
        for (const [type, key] of Object.entries(ALERT_TYPE_KEY)) {
            assert.equal(typeof lookup(HR, key.replace('app:', '')), 'string', `HR ${type}`);
            assert.equal(typeof lookup(EN, key.replace('app:', '')), 'string', `EN ${type}`);
        }
        assert.equal(tr(alertTypeKey('club_role_added')), 'Dobili ste ulogu u klubu');
        assert.equal(tr(alertTypeKey('club_closed')), 'Klub je zatvoren');
        assert.equal(tr(alertTypeKey('something_new')), 'Obavijest');
        // The old screen's own list of kinds, from its source before task 64: the same 35 (and task 70's booking_cancelled).
        const svc = code('services/notificationsService.ts');
        const union = svc.slice(svc.indexOf('Type:'), svc.indexOf('RefID:'));
        assert.deepEqual([...union.matchAll(/'(\w+)'/g)].map((m) => m[1]).sort(), Object.keys(ALERT_TYPE_KEY).sort());
    });

    it('the age as the old row said it, for every minute of two days and more', () => {
        for (let m = -5; m < 60 * 50; m += 7) {
            const iso = new Date(NOW - m * 60000).toISOString();
            assert.equal(alertAge(iso, NOW, tr), oldAge(iso, NOW, (k) => tr(`app:${k}`)), String(m));
            assert.equal(alertAge(iso, NOW, en), oldAge(iso, NOW, (k) => en(`app:${k}`)), String(m));
        }
        assert.equal(alertAge(new Date(NOW - 5 * 60000).toISOString(), NOW, tr), '5min');
        assert.equal(alertAge(new Date(NOW - 3 * 3600000).toISOString(), NOW, tr), '3h');
        assert.equal(alertAge(new Date(NOW).toISOString(), NOW, tr), 'Upravo sad');
        assert.equal(alertAge('not a date', NOW, tr), 'Upravo sad', 'an unreadable date is "just now", not "NaNd"');
    });

    it('FIXED: unread is "Novo" in words and bold (it was a blue dot, colour alone); read has no word', () => {
        const unread = alertRow(item(1, 'poll', 0), NOW, tr);
        assert.deepEqual(unread, { title: 'Anketa kluba', line: 'Poruka 1', value: '5min', valueLine: 'Novo', strong: true });
        const read = alertRow(item(2, 'poll', 1), NOW, tr);
        assert.equal(read.valueLine, null);
        assert.equal(read.strong, false);
        assert.equal(en('app:alerts.unread'), 'New');
        assert.equal(isUnread({ IsRead: 0 }), true);
        assert.equal(isUnread({ IsRead: 1 }), false);
    });

    it('the alert\'s page: the kind, its state in words and when it came', () => {
        assert.deepEqual(alertAnswer(item(1, 'slip_new', 0), '9. 12. 2026. 12:55', tr), { value: 'Nova uplatnica', line: 'Novo · 9. 12. 2026. 12:55' });
        assert.deepEqual(alertAnswer(item(1, 'slip_new', 1), '9. 12. 2026. 12:55', tr), { value: 'Nova uplatnica', line: 'Pročitano · 9. 12. 2026. 12:55' });
    });
});

describe('Obavijesti: the list\'s states and the badge (A 317, 321)', () => {
    it('FIXED: a failed read is a retry, never "Još nema obavijesti."; "none" only when the API sent none', () => {
        assert.equal(alertsState(null, false), 'loading');
        assert.equal(alertsState(null, true), 'failed');
        assert.equal(alertsState([], false), 'empty');
        assert.equal(alertsState([item(1, 'poll')], true), 'list', 'a failed pull keeps the list it had');
    });

    it('FIXED: the badge is set from a list that was read, never from a failure (it went to 0)', () => {
        assert.equal(unreadCountOf(null), null);
        assert.equal(unreadCountOf([]), 0);
        assert.equal(unreadCountOf([item(1, 'poll', 0), item(2, 'poll', 1), item(3, 'reminder', 0)]), 2);
    });

    it('Označi sve pročitanim is off with nothing unread, and says so', () => {
        assert.equal(readAllReason([item(1, 'poll', 1)]), 'app:alerts.allRead');
        assert.equal(readAllReason(null), 'app:alerts.allRead');
        assert.equal(readAllReason([item(1, 'poll', 0)]), null);
        assert.equal(tr('app:alerts.allRead'), 'Sve obavijesti su pročitane.');
    });

    it('the list after a read, a read-all and a delete, as the old screen updated it', () => {
        const list = [item(1, 'poll', 0), item(2, 'reminder', 0), item(3, 'poll', 1)];
        assert.deepEqual(withRead(list, 2).map((n) => n.IsRead), [0, 1, 1]);
        assert.deepEqual(withAllRead(list).map((n) => n.IsRead), [1, 1, 1]);
        assert.deepEqual(without(list, 1).map((n) => n.NotificationID), [2, 3]);
        assert.deepEqual(list.map((n) => n.IsRead), [0, 0, 1], 'nothing changed in place');
    });

    it('the levels: Back one at a time; a delete leaves nothing of that alert open', () => {
        assert.equal(alertLevelsBack([]), 'close');
        assert.deepEqual(alertLevelsBack([{ kind: 'alert', id: 4 }, { kind: 'delete', id: 4 }]), [{ kind: 'alert', id: 4 }]);
        assert.deepEqual(afterDelete([{ kind: 'alert', id: 4 }, { kind: 'delete', id: 4 }], 4), []);
        assert.deepEqual(afterDelete([{ kind: 'delete', id: 4 }], 4), []);
    });

    it('the swipe\'s buttons are targets of the row\'s height and wider than it (they were 72 × 44 with 11 pt words)', () => {
        for (const row of [49, 56, 66]) {
            assert.ok(swipeButtonWidth(row) >= 72 && swipeButtonWidth(row) >= row);
            assert.equal(swipeRevealWidth(row, true), 2 * swipeButtonWidth(row));
            assert.equal(swipeRevealWidth(row, false), swipeButtonWidth(row));
        }
    });

    it('the new words in HR and EN', () => {
        for (const k of ['title', 'alertTitle', 'unread', 'open', 'markRead', 'delete', 'deleteAsk', 'deleteAskBody', 'deleteFailed', 'allRead', 'loadFailed', 'actionRead', 'readAll', 'emptyList']) {
            assert.equal(typeof lookup(HR, `alerts.${k}`), 'string', `HR alerts.${k}`);
            assert.equal(typeof lookup(EN, `alerts.${k}`), 'string', `EN alerts.${k}`);
        }
        assert.equal(lookup(HR, 'alerts.actionDelete'), undefined, 'the swipe says Obriši, as the page');
        assert.equal(tr('app:alerts.title'), 'Obavijesti', 'the title as its Izbornik row');
    });
});

describe('Obavijesti: the screen\'s source', () => {
    const src = code('screens/AlertsScreen/index.tsx');
    const styles = code('screens/AlertsScreen/styles.ts');

    it('the blocks only: Page, Row, BottomButton, MoreGroup, PageAnswer, Ask; no ListRow, TouchableOpacity, FlatList, appAlert or size of its own', () => {
        for (const gone of ['ListRow', 'TouchableOpacity', 'FlatList', 'appAlert', 'unreadDot', 'BTN_READ', 'header-action', "kind: 'text'"]) assert.ok(!src.includes(gone), gone);
        assert.doesNotMatch(styles, /height: \d|minHeight: \d|width: \d/);
        for (const b of ['<Page', '<Row', '<BottomButton', '<MoreGroup', '<PageAnswer', '<Ask']) assert.ok(src.includes(b), b);
    });

    it('a row opens the alert\'s page; Otvori, Označi kao pročitano and Više › Obriši there; Obriši asks on the page', () => {
        assert.match(src, /onOpen=\{\(\) => push\(\{ kind: 'alert', id: n\.NotificationID \}\)\}/);
        assert.match(src, /testID="alert-open"/);
        assert.match(src, /testID="alert-mark-read"/);
        assert.match(src, /<MoreGroup>\s*<Row title=\{t\('alerts\.delete'\)\} danger onPress=\{\(\) => push\(\{ kind: 'delete', id \}\)\} testID="alert-delete" \/>/);
        assert.match(src, /testID="alert-delete-ask"/);
        // The one delete: from the question's Obriši only.
        assert.equal([...src.matchAll(/deleteNotification\(/g)].length, 1);
        assert.match(src, /testID: 'alert-delete-ok'/);
    });

    it('Označi sve pročitanim is the bottom button; the swipe stays a shortcut to Pročitano and to the same question', () => {
        assert.match(src, /<BottomButton label=\{t\('alerts\.readAll'\)\}[\s\S]{0,300}?testID="alerts-read-all"/);
        assert.match(src, /onDelete=\{\(\) => push\(\{ kind: 'delete', id: n\.NotificationID \}\)\}/);
        assert.match(src, /onMarkRead=\{\(\) => markRead\(n\.NotificationID\)\}/);
        assert.match(src, /testID=\{`alert-swipe-read-\$\{item\.NotificationID\}`\}/);
        assert.match(src, /testID=\{`alert-swipe-delete-\$\{item\.NotificationID\}`\}/);
        assert.match(src, /testID=\{`alert-row-\$\{item\.NotificationID\}`\}/);
        // A slide reads Reduce Motion.
        assert.match(src, /if \(reduceMotion\(\)\) \{ translateX\.setValue\(to\);/);
    });

    it('the badge only from a read list; the retry row on a failure; the quiet read on top again', () => {
        assert.match(src, /if \(unread !== null\) setUnreadNotificationsCount\(unread\);/);
        assert.match(src, /testID="alerts-error"/);
        assert.match(src, /testID="alerts-empty"/);
        assert.match(src, /useOnTopAgain\(\(\) => \{/);
    });
});
