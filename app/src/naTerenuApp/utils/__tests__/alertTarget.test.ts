import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';

import { alertTarget, type AlertTarget } from '../alertTarget';

/**
 * Task 64 (docs/LAYOUT-ONE-HAND.md §2 "Profil, Obavijesti, Pomoć", §7.1 found 9, Appendix A.35 item 319): WHERE AN ALERT OPENS is
 * one table, utils/alertTarget.ts, read by a tapped push (App.tsx `onPushOpened`) and by Obavijesti' Otvori. Held against THE OLD
 * PUSH HANDLER (App.tsx before task 64, copied below) for every kind with and without an id: the same screen with the same params;
 * and against THE OLD LIST'S TABLE (screens/AlertsScreen before task 64, copied below): wherever the list opened something it
 * opens the same, and the three kinds it could not open (club_request_refused, medical_digest, coach_proposal_decided) open as
 * the push does.
 */
const root = join(__dirname, '..', '..');
const code = (rel: string) => readFileSync(join(root, rel), 'utf8').replace(/\/\*[^]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');

// The API's Notifications.Type (services/notificationsService.ts), and the push's chat message.
const KINDS = [
    'club_role_added', 'guardian_added', 'guardian_invite', 'guardian_removed', 'guardian_changed', 'reminder', 'club_request_approved',
    'club_request_refused', 'member_invite', 'member_request', 'member_request_decided', 'guardian_age18', 'signup_request', 'signup_decided',
    'signup_question', 'slip_new', 'fee_reminder', 'event_cancelled', 'event_changed', 'rsvp_reminder', 'chat_report', 'chat_concern',
    'announcement', 'announcement_corrected', 'medical_reminder', 'medical_digest', 'background_reminder', 'coach_warnings', 'coach_proposal',
    'coach_proposal_decided', 'poll', 'club_export_ready', 'club_export_failed', 'club_close_asked', 'club_closed',
] as const;
const IDS: unknown[] = [undefined, null, 0, -3, 'x', 7, '12', 3.0];

type Opened = Record<string, unknown> | { conversation: number } | 'alerts' | null;

/** App.tsx's push handler before task 64, word for word but `pushScreen(x)` → x and `openConversation(id)` → { conversation }. */
function oldPush(data: { type?: string; refID?: unknown; conversationID?: unknown }): Opened {
    const type = data.type ?? '';
    if (type === 'club_role_added' || type === 'club_request_approved') return { screen: 'clubs' };
    else if (type === 'club_request_refused') return { screen: 'clubRequest' };
    else if (type.startsWith('guardian_') || type === 'member_invite') return { screen: 'children' };
    else if (type === 'member_request_decided' && Number(data.refID) > 0) return { screen: 'membership', memberID: Number(data.refID) };
    else if (type === 'signup_decided' || type === 'signup_question') return { screen: 'clubs' };
    else if (type === 'signup_request') return { screen: 'klubSignups' };
    else if (type === 'slip_new' && Number(data.refID) > 0) return { screen: 'fees', memberID: Number(data.refID) };
    else if (type === 'fee_reminder' && Number(data.refID) > 0) return { screen: 'fees', memberID: Number(data.refID) };
    else if ((type === 'event_cancelled' || type === 'event_changed' || type === 'rsvp_reminder') && Number(data.refID) > 0) return { screen: 'event', eventID: Number(data.refID) };
    else if (type === 'chat_message' && Number(data.conversationID) > 0) return { conversation: Number(data.conversationID) };
    else if ((type === 'announcement' || type === 'announcement_corrected') && Number(data.refID) > 0) return { screen: 'announcement', announcementID: Number(data.refID) };
    else if (type === 'poll' && Number(data.refID) > 0) return { screen: 'poll', pollID: Number(data.refID) };
    else if (type === 'medical_reminder' && Number(data.refID) > 0) return { screen: 'membership', memberID: Number(data.refID) };
    else if (type === 'medical_digest') return { screen: 'klubMedical' };
    else if (type === 'coach_proposal_decided') return { screen: 'klubCoachProfile' };
    else if (type === 'chat_report' && Number(data.refID) > 0) return { screen: 'klubSafeguarding', reportID: Number(data.refID) };
    else if (type === 'chat_concern' && Number(data.refID) > 0) return { screen: 'klubSafeguarding', concernID: Number(data.refID) };
    else if (type) return 'alerts';
    return null;
}

/** The list's tap before task 64 (screens/AlertsScreen's onTap), the callbacks written as what App.tsx pushed for them. */
function oldList(item: { Type: string; RefID: unknown }): Opened {
    const memberID = item.Type === 'member_request_decided' || item.Type === 'medical_reminder' ? Number(item.RefID) : 0;
    const slipMember = item.Type === 'slip_new' || item.Type === 'fee_reminder' ? Number(item.RefID) : 0;
    const eventID = item.Type === 'event_cancelled' || item.Type === 'event_changed' || item.Type === 'rsvp_reminder' ? Number(item.RefID) : 0;
    const safeguard = (item.Type === 'chat_report' || item.Type === 'chat_concern') && Number(item.RefID) > 0
        ? (item.Type === 'chat_report' ? { screen: 'klubSafeguarding', reportID: Number(item.RefID) } : { screen: 'klubSafeguarding', concernID: Number(item.RefID) }) : null;
    const announcementID = item.Type === 'announcement' || item.Type === 'announcement_corrected' ? Number(item.RefID) : 0;
    const pollID = item.Type === 'poll' ? Number(item.RefID) : 0;
    return safeguard ? safeguard
        : announcementID > 0 ? { screen: 'announcement', announcementID }
        : pollID > 0 ? { screen: 'poll', pollID }
        : slipMember > 0 ? { screen: 'fees', memberID: slipMember }
        : eventID > 0 ? { screen: 'event', eventID }
        : item.Type === 'signup_request' ? { screen: 'klubSignups' }
        : item.Type === 'club_role_added' || item.Type === 'club_request_approved' || item.Type === 'signup_decided' || item.Type === 'signup_question' ? { screen: 'clubs' }
        : item.Type.startsWith('guardian_') || item.Type === 'member_invite' ? { screen: 'children' }
        : memberID > 0 ? { screen: 'membership', memberID } : null;
}

const asOpened = (t: AlertTarget | null): Opened => (t === null ? null : 'push' in t ? (t.push as unknown as Record<string, unknown>) : { conversation: t.conversationID });

describe('where an alert opens: one table for the push and the list (A 319)', () => {
    it('A PUSH OPENS EXACTLY WHAT IT OPENED (every kind, with and without an id; a kind that opens nothing still opens Obavijesti)', () => {
        for (const type of [...KINDS, 'chat_message', 'something_new', '']) {
            for (const refID of IDS) {
                for (const conversationID of [undefined, null, 0, 9, '4']) {
                    const t = alertTarget(type, refID, conversationID);
                    const now: Opened = t ? asOpened(t) : type ? 'alerts' : null;
                    assert.deepEqual(now, oldPush({ type, refID, conversationID }), `${type} ${String(refID)} ${String(conversationID)}`);
                }
            }
        }
        assert.equal(alertTarget(undefined), null);
        assert.equal(alertTarget(null, 5), null);
    });

    it('THE LIST OPENS WHAT IT OPENED, and now also the three kinds only the push could (§7.1 found 9)', () => {
        const newOnes = new Set<string>();
        for (const Type of KINDS) {
            for (const RefID of IDS) {
                const before = oldList({ Type, RefID });
                const now = asOpened(alertTarget(Type, RefID));
                if (before !== null) assert.deepEqual(now, before, `${Type} ${String(RefID)}`);
                else if (now !== null) newOnes.add(Type);
            }
        }
        assert.deepEqual([...newOnes].sort(), ['club_request_refused', 'coach_proposal_decided', 'medical_digest']);
        assert.deepEqual(alertTarget('club_request_refused', null), { push: { screen: 'clubRequest' } });
        assert.deepEqual(alertTarget('medical_digest', 4), { push: { screen: 'klubMedical' } });
        assert.deepEqual(alertTarget('coach_proposal_decided', 4), { push: { screen: 'klubCoachProfile' } });
    });

    it('the kinds answered elsewhere open nothing (the board\'s console, the exports, a plain reminder)', () => {
        for (const type of ['reminder', 'member_request', 'background_reminder', 'coach_warnings', 'coach_proposal', 'club_export_ready',
            'club_export_failed', 'club_close_asked', 'club_closed']) {
            for (const refID of IDS) assert.equal(alertTarget(type, refID), null, type);
        }
    });

    it('task 77: the club\'s answer to an instalments request opens that member\'s Članarine; the request itself is the board\'s (the console)', () => {
        assert.deepEqual(alertTarget('instalment_decided', 7), { push: { screen: 'fees', memberID: 7 } });
        assert.deepEqual(alertTarget('instalment_decided', '12'), { push: { screen: 'fees', memberID: 12 } });
        assert.equal(alertTarget('instalment_decided', 0), null);
        for (const refID of IDS) assert.equal(alertTarget('instalment_asked', refID), null);
    });

    it('an id is a whole positive number, as Number(x) > 0 took it ("12" is 12)', () => {
        assert.deepEqual(alertTarget('poll', '12'), { push: { screen: 'poll', pollID: 12 } });
        assert.equal(alertTarget('poll', 'x'), null);
        assert.equal(alertTarget('poll', -1), null);
        assert.deepEqual(alertTarget('chat_message', null, '4'), { conversationID: 4 });
    });
});

describe('where an alert opens: the callers', () => {
    const app = code('App.tsx');
    const alerts = code('screens/AlertsScreen/index.tsx');

    it('App.tsx: the push goes through alertTarget and openAlertTarget, with no table of its own', () => {
        const handler = app.slice(app.indexOf('return onPushOpened('), app.indexOf('}, [isAuthenticated]);', app.indexOf('return onPushOpened(')));
        assert.match(handler, /const target = alertTarget\(data\.type, data\.refID, data\.conversationID\);/);
        assert.match(handler, /if \(target\) openAlertTarget\(target\);/);
        assert.match(handler, /else if \(data\.type\) pushScreen\(\{ screen: 'alerts' \}\);/);
        assert.doesNotMatch(handler, /type === '/);
        assert.match(app, /const openAlertTarget = useCallback\(\(target: AlertTarget\) => \{\s*if \('push' in target\) pushScreen\(target\.push\); else openConversation\(target\.conversationID\);/);
        assert.match(app, /<AlertsScreen onClose=\{popScreen\} onOpenAlertTarget=\{openAlertTarget\} \/>/);
    });

    it('Obavijesti: Otvori reads the same table, and the screen has none of its own', () => {
        assert.match(alerts, /const target = item \? alertTarget\(item\.Type, item\.RefID\) : null;/);
        assert.match(alerts, /onOpenAlertTarget\(target\);/);
        assert.doesNotMatch(alerts, /item\.Type === '|Type\.startsWith\(/);
        assert.doesNotMatch(alerts, /onOpenClubs|onOpenChildren|onOpenMembership|onOpenFees|onOpenEvent|onOpenSafeguarding|onOpenAnnouncement|onOpenPoll|onOpenSignups/);
    });
});
