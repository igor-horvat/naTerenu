import { describe, expect, it, jest } from '@jest/globals';

import { RealtimeGateway, roomForClub, roomForConversation } from './realtime.gateway';
import type { CustomJwtService } from '../auth/customJWT.service';
import type { ErasedAccountsRegistry } from '../auth/erasedAccounts.registry';
import { SessionDenylistService } from '../auth/sessionDenylist.service';
import type { DatabaseService } from '../database/mysql2.db.service';

// The handshake refuses what AuthGuard refuses on HTTP (task 32: weAndMe's, ported from tempoLab on 2026-11-19): a club's
// alerts, its live screens and the chat go over this socket, so a signed-out phone or an erased account must not be let
// into the user's room or a club's, and no token is taken from the URL (Apache logs every URL).

type Claims = { userID?: number; jti?: string } | Error;

/** A database that answers the two procs the gateway calls: the club rooms (ClubRoomsGet) and the denylist. */
function dbWith(opts: { clubs?: number[]; revoked?: string[]; roomAllowed?: boolean } = {}): DatabaseService {
    return {
        procedureExecute: jest.fn((_r: string, sql: string) => {
            if (sql.startsWith('CALL ClubRoomsGet')) return Promise.resolve({ data: [(opts.clubs ?? []).map((ClubID) => ({ ClubID, _set: 'rooms' }))] });
            if (sql.startsWith('CALL SessionDenylistGet')) return Promise.resolve({ data: [(opts.revoked ?? []).map((Jti) => ({ Jti }))] });
            if (sql.startsWith('CALL ConversationRoomCheck')) return Promise.resolve({ data: [[{ Allowed: opts.roomAllowed ? 1 : 0, _set: 'room' }]] });
            return Promise.reject(new Error(`unexpected ${sql}`));
        }),
    } as unknown as DatabaseService;
}

function gatewayWith(claims: Claims, opts: { erased?: number[]; revoked?: string[]; clubs?: number[]; roomAllowed?: boolean } = {}) {
    const jwt = {
        setType: jest.fn(),
        verifyAsync: jest.fn(() => (claims instanceof Error ? Promise.reject(claims) : Promise.resolve(claims))),
    } as unknown as CustomJwtService;
    const erased = { isErased: (id: unknown) => (opts.erased ?? []).includes(Number(id)) } as unknown as ErasedAccountsRegistry;
    const denylist = {
        isRevoked: (_r: string, jti: unknown) => Promise.resolve((opts.revoked ?? []).includes(String(jti))),
    } as unknown as SessionDenylistService;
    return new RealtimeGateway(jwt, erased, denylist, dbWith(opts));
}

function socket(handshake: { auth?: Record<string, unknown>; headers?: Record<string, string>; query?: Record<string, string> }) {
    return {
        id: 'sid1',
        data: {} as Record<string, unknown>,
        rooms: new Set<string>(),
        handshake: { auth: {}, headers: {}, query: {}, ...handshake },
        join: jest.fn<(room: string | string[]) => Promise<void>>(() => Promise.resolve()),
        leave: jest.fn<(room: string) => Promise<void>>(() => Promise.resolve()),
        disconnect: jest.fn(),
        to: jest.fn(),
    };
}

/** Every room the socket was put into. */
const joined = (s: ReturnType<typeof socket>): string[] => s.join.mock.calls.flatMap((c) => (Array.isArray(c[0]) ? c[0] : [c[0]]));

/** A server whose rooms record what was emitted to them, and which sockets were moved. */
function serverOn(gw: RealtimeGateway, inRoom: Array<{ userID: number; leave: (room: string) => void }> = []) {
    const sent: Array<{ room: string; event: string; payload: unknown }> = [];
    const moved: string[] = [];
    gw.server = {
        to: (room: string) => ({ emit: (event: string, payload: unknown) => { sent.push({ room, event, payload }); return true; } }),
        in: (room: string) => ({
            socketsJoin: (to: string) => { moved.push(`${room} joins ${to}`); },
            socketsLeave: (from: string) => { moved.push(`${room} leaves ${from}`); },
            fetchSockets: () => Promise.resolve(inRoom.map((s) => ({ data: { userID: s.userID }, leave: s.leave }))),
        }),
    } as never;
    return { sent, moved };
}

describe('RealtimeGateway handshake', () => {
    it('lets a valid session into its own room and the rooms of its clubs', async () => {
        const s = socket({ auth: { token: 't' } });
        await gatewayWith({ userID: 7, jti: 'a' }, { clubs: [3, 5] }).handleConnection(s as never);
        expect(joined(s)).toEqual(['user:7', 'club:3', 'club:5']);
        expect(s.data.userID).toBe(7);
        expect(s.disconnect).not.toHaveBeenCalled();
    });

    it('takes the token from an Authorization header too', async () => {
        const s = socket({ headers: { authorization: 'Bearer t' } });
        await gatewayWith({ userID: 7, jti: 'a' }).handleConnection(s as never);
        expect(joined(s)).toEqual(['user:7']);
    });

    it('refuses a token in the query string (it would land in the access log)', async () => {
        const s = socket({ query: { token: 't' } });
        await gatewayWith({ userID: 7, jti: 'a' }).handleConnection(s as never);
        expect(s.join).not.toHaveBeenCalled();
        expect(s.disconnect).toHaveBeenCalledWith(true);
    });

    it('a query token next to a good auth.token changes nothing: the auth token is the one read', async () => {
        const s = socket({ auth: { token: 't' }, query: { token: 'other' } });
        const gw = gatewayWith({ userID: 7, jti: 'a' });
        await gw.handleConnection(s as never);
        expect(joined(s)).toEqual(['user:7']);
    });

    it('refuses a signed-out session', async () => {
        const s = socket({ auth: { token: 't' } });
        await gatewayWith({ userID: 7, jti: 'gone' }, { revoked: ['gone'], clubs: [3] }).handleConnection(s as never);
        expect(s.join).not.toHaveBeenCalled();
        expect(s.disconnect).toHaveBeenCalledWith(true);
    });

    it('refuses an erased account', async () => {
        const s = socket({ auth: { token: 't' } });
        await gatewayWith({ userID: 7, jti: 'a' }, { erased: [7], clubs: [3] }).handleConnection(s as never);
        expect(s.join).not.toHaveBeenCalled();
        expect(s.disconnect).toHaveBeenCalledWith(true);
    });

    it('with the real denylist: a jti SessionDenylistGet lists is refused, a token with no jti accepted (as AuthGuard)', async () => {
        const db = dbWith({ revoked: ['gone'], clubs: [3] });
        const jwtFor = (claims: Claims) => ({
            setType: jest.fn(),
            verifyAsync: jest.fn(() => Promise.resolve(claims)),
        }) as unknown as CustomJwtService;
        const denylist = new SessionDenylistService(db);
        const erased = { isErased: () => false } as unknown as ErasedAccountsRegistry;

        const revoked = socket({ auth: { token: 't' } });
        await new RealtimeGateway(jwtFor({ userID: 7, jti: 'gone' }), erased, denylist, db).handleConnection(revoked as never);
        expect(revoked.join).not.toHaveBeenCalled();
        expect(revoked.disconnect).toHaveBeenCalledWith(true);

        const live = socket({ auth: { token: 't' } });
        await new RealtimeGateway(jwtFor({ userID: 7, jti: 'a' }), erased, denylist, db).handleConnection(live as never);
        expect(joined(live)).toEqual(['user:7', 'club:3']);

        const old = socket({ auth: { token: 't' } });
        await new RealtimeGateway(jwtFor({ userID: 7 }), erased, denylist, db).handleConnection(old as never);
        expect(joined(old)).toEqual(['user:7', 'club:3']);
    });

    it('refuses a token that does not verify, one with no userID, and no token at all', async () => {
        const bad = socket({ auth: { token: 't' } });
        await gatewayWith(new Error('invalid signature')).handleConnection(bad as never);
        expect(bad.disconnect).toHaveBeenCalledWith(true);
        const nobody = socket({ auth: { token: 't' } });
        await gatewayWith({ jti: 'a' }).handleConnection(nobody as never);
        expect(nobody.join).not.toHaveBeenCalled();
        expect(nobody.disconnect).toHaveBeenCalledWith(true);
        const none = socket({});
        await gatewayWith({ userID: 7 }).handleConnection(none as never);
        expect(none.disconnect).toHaveBeenCalledWith(true);
        const notBearer = socket({ headers: { authorization: 'Basic dDp0' } });
        await gatewayWith({ userID: 7 }).handleConnection(notBearer as never);
        expect(notBearer.disconnect).toHaveBeenCalledWith(true);
    });
});

describe('RealtimeGateway events', () => {
    it('notification:new and notification:read go to the user\'s room only', () => {
        const gw = gatewayWith({ userID: 7 });
        const { sent } = serverOn(gw);
        gw.emitNotificationToUser(7, { NotificationID: 1, Type: 'club_role_added', Message: 'NK Proba', RefID: 3 });
        gw.emitNotificationReadToUser(7, 'all');
        expect(sent).toEqual([
            { room: 'user:7', event: 'notification:new', payload: { NotificationID: 1, Type: 'club_role_added', Message: 'NK Proba', RefID: 3 } },
            { room: 'user:7', event: 'notification:read', payload: { NotificationID: 'all' } },
        ]);
    });

    it('one person, one club: emitToUser and emitToClub name their room', () => {
        const gw = gatewayWith({ userID: 7 });
        const { sent } = serverOn(gw);
        gw.emitToUser(8, 'events:changed', { ClubID: 3 });
        gw.emitToClub(3, 'club:changed', { What: 'roles' });
        expect(sent.map((x) => `${x.event}>${x.room}`)).toEqual(['events:changed>user:8', 'club:changed>club:3']);
        expect(roomForClub(3)).toBe('club:3');
        expect(roomForConversation(9)).toBe('conv:9');
    });

    it('a role given or taken moves every socket of that person in or out of the club\'s room', () => {
        const gw = gatewayWith({ userID: 7 });
        const { moved } = serverOn(gw);
        gw.joinClub(8, 3);
        gw.leaveClub(8, 3);
        expect(moved).toEqual(['user:8 joins club:3', 'user:8 leaves club:3']);
    });

    it('a conversation\'s room: only a member joins (ConversationRoomCheck), typing only from inside it', async () => {
        const member = socket({ auth: { token: 't' } });
        member.data.userID = 7;
        expect(await gatewayWith({ userID: 7 }, { roomAllowed: true }).onConversationJoin(member as never, { ConversationID: 9 })).toEqual({ ok: true });
        expect(joined(member)).toEqual(['conv:9']);

        const stranger = socket({ auth: { token: 't' } });
        stranger.data.userID = 8;
        expect(await gatewayWith({ userID: 8 }, { roomAllowed: false }).onConversationJoin(stranger as never, { ConversationID: 9 })).toEqual({ ok: false });
        expect(stranger.join).not.toHaveBeenCalled();
        // no handshake, no room
        expect(await gatewayWith({ userID: 8 }, { roomAllowed: true }).onConversationJoin(socket({}) as never, { ConversationID: 9 })).toEqual({ ok: false });

        const emit = jest.fn();
        const outside = socket({});
        outside.data.userID = 8;
        outside.to.mockReturnValue({ emit });
        gatewayWith({ userID: 8 }).onConversationTyping(outside as never, { ConversationID: 9 });
        expect(emit).not.toHaveBeenCalled();
        outside.rooms.add('conv:9');
        gatewayWith({ userID: 8 }).onConversationTyping(outside as never, { ConversationID: 9 });
        expect(emit).toHaveBeenCalledWith('conversation:typing', { ConversationID: 9, UserID: 8 });
    });

    it('an emit to a conversation first drops the sockets of people no longer in it', async () => {
        const gw = gatewayWith({ userID: 7 });
        const left: number[] = [];
        const { sent } = serverOn(gw, [
            { userID: 7, leave: () => { left.push(7); } },
            { userID: 8, leave: () => { left.push(8); } },
        ]);
        await gw.emitToConversation(9, [7], 'message:changed', { MessageID: 1 });
        expect(left).toEqual([8]);
        expect(sent).toEqual([{ room: 'conv:9', event: 'message:changed', payload: { MessageID: 1 } }]);
    });

    it('removed from a conversation: out of its room, and the list re-reads', () => {
        const gw = gatewayWith({ userID: 7 });
        const { sent, moved } = serverOn(gw);
        gw.conversationsChanged(8, { ConversationID: 9, Change: 'removed' });
        expect(moved).toEqual(['user:8 leaves conv:9']);
        expect(sent).toEqual([{ room: 'user:8', event: 'conversations:changed', payload: { ConversationID: 9, Change: 'removed' } }]);
    });
});
