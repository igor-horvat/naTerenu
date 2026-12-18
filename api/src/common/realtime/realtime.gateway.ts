/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import { Logger, OnModuleInit } from '@nestjs/common';
import {
    ConnectedSocket,
    MessageBody,
    SubscribeMessage,
    WebSocketGateway,
    WebSocketServer,
    OnGatewayConnection,
    OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';

import { CustomJwtService } from '../auth/customJWT.service';
import { ErasedAccountsRegistry } from '../auth/erasedAccounts.registry';
import { SessionDenylistService } from '../auth/sessionDenylist.service';
import { DatabaseService } from '../database/mysql2.db.service';
import { pickSet } from '../database/resultSets';

/** The room of a club's people with a club role (PLAN §5.1: rooms per user and per club). */
export const roomForClub = (clubID: number): string => `club:${String(clubID)}`;

/**
 * The room of ONE CONVERSATION (PLAN §5.1 "rooms per user, per club and per conversation"; task 18): the sockets of an OPEN
 * thread. A socket joins it with 'conversation:join' only when ConversationRoomCheck (= ConversationAccessCheck's read
 * rule) says yes, and every emit to it first drops the sockets of people no longer in the conversation (the roster moved).
 */
export const roomForConversation = (conversationID: number): string => `conv:${String(conversationID)}`;

export interface NotificationPayload {
    NotificationID: number;
    Type: string;
    Message: string;
    RefID: number | null;
    DateLC?: string;
}

/**
 * Realtime push for in-app updates (the alerts inbox) and a club's live state. Ported from weAndMe;
 * the club rooms are iZgrada's rooms per building.
 *
 * Auth model (task 32, weAndMe's handshake from tempoLab): clients connect with
 * `auth.token = <JWT>` (Socket.IO auth handshake), or an `Authorization: Bearer` header.
 * The handshake refuses what AuthGuard refuses on HTTP: a token that does not verify, an
 * erased account (ErasedAccountsRegistry) and a signed-out session (SessionDenylistService).
 * NEVER a `?token=` query: a URL lands in Apache's access log (the app, its web build, the
 * console and the site all send `auth: { token }` through the library's RealtimeProvider).
 * On success the socket joins the per-user room `user:<userID>`, so broadcasts need no
 * userID in their payload.
 *
 * A socket stays connected after its session is revoked later (the denylist is read at
 * the handshake only); the next reconnect is refused.
 *
 * CLUB ROOMS (PLAN §5.1): the socket also joins `club:<ClubID>` for every club where the person
 * has an active CLUB ROLE (president, treasurer, secretary, coach, team manager; ClubRoomsGet), so
 * a change in a club reaches its staff at once. Getting or losing a role mid-session moves every
 * socket of that person in or out (joinClub / leaveClub, through their user room). Parents are not
 * in a club's room: what a parent hears goes to their own room (`user:<id>`).
 * CONVERSATION ROOMS (task 18): `conv:<ConversationID>` for an open thread (typing, a reaction, a deletion, a read mark, a
 * vote); a new message goes to each member's own room (the list and the counts move everywhere).
 * An event is only a hint: the screen then reads the state from the API, which checks the role.
 */
@WebSocketGateway({
    namespace: '/realtime',
    cors: {
        origin: '*',
        methods: ['GET', 'POST'],
        credentials: false,
    },
})
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
    @WebSocketServer() server!: Server;

    private readonly logger = new Logger(RealtimeGateway.name);

    constructor(
        private readonly jwtService: CustomJwtService,
        private readonly erasedAccounts: ErasedAccountsRegistry,
        private readonly sessionDenylist: SessionDenylistService,
        private readonly db: DatabaseService,
    ) { }

    onModuleInit(): void {
        this.logger.log({ requestID: 0, message: 'RealtimeGateway initialised on /realtime' });
    }

    async handleConnection(client: Socket): Promise<void> {
        try {
            const token = this.extractToken(client);
            if (!token) {
                client.disconnect(true);
                return;
            }

            this.jwtService.setType('token');
            const decoded: any = await this.jwtService.verifyAsync(token);
            const userID = Number(decoded?.userID);
            if (!userID || this.erasedAccounts.isErased(userID)) {
                client.disconnect(true);
                return;
            }
            if (await this.sessionDenylist.isRevoked('realtime', decoded?.jti)) {
                this.logger.log({ requestID: 0, message: `realtime: handshake refused, session revoked userID=${userID}` });
                client.disconnect(true);
                return;
            }

            client.data.userID = userID;
            await client.join(this.roomForUser(userID));
            const clubs = await this.clubsOf(userID);
            if (clubs.length > 0) { await client.join(clubs.map((id) => roomForClub(id))); }
            this.logger.log({ requestID: 0, message: `realtime: connect userID=${userID} sid=${client.id} clubs=${clubs.length}` });
        } catch (e) {
            this.logger.warn({ requestID: 0, message: 'realtime: handshake rejected: ' + String(e) });
            client.disconnect(true);
        }
    }

    handleDisconnect(client: Socket): void {
        const userID = client.data?.userID;
        if (userID) {
            this.logger.log({ requestID: 0, message: `realtime: disconnect userID=${String(userID)} sid=${client.id}` });
        }
    }

    /** Server-side broadcast helpers — call these from any service. */
    public emitNotificationToUser(userID: number, payload: NotificationPayload): void {
        this.server?.to(this.roomForUser(userID)).emit('notification:new', payload);
    }

    public emitNotificationReadToUser(userID: number, notificationID: number | 'all'): void {
        this.server?.to(this.roomForUser(userID)).emit('notification:read', { NotificationID: notificationID });
    }

    /** Something for one person only, to every socket of theirs. */
    public emitToUser(userID: number, event: string, payload: unknown): void {
        this.server?.to(this.roomForUser(userID)).emit(event, payload);
    }

    /** A change in a club, to the sockets of everybody with a club role there. */
    public emitToClub(clubID: number, event: string, payload: unknown): void {
        this.server?.to(roomForClub(clubID)).emit(event, payload);
    }

    /** Somebody got a club role: their open sockets join the club's room now. */
    public joinClub(userID: number, clubID: number): void {
        this.server?.in(this.roomForUser(userID)).socketsJoin(roomForClub(clubID));
    }

    /** Somebody lost their last role in a club: their sockets stop hearing it at once. */
    public leaveClub(userID: number, clubID: number): void {
        this.server?.in(this.roomForUser(userID)).socketsLeave(roomForClub(clubID));
    }

    // ---- the chat's rooms (task 18) ------------------------------------------------------------------------------------

    /** An open thread asks to hear its conversation: only a member (ConversationRoomCheck). Answers { ok }. */
    @SubscribeMessage('conversation:join')
    async onConversationJoin(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<{ ok: boolean }> {
        const userID = Number(client.data?.userID ?? 0);
        const conversationID = Number((body as { ConversationID?: unknown } | null)?.ConversationID ?? 0);
        if (!userID || !Number.isInteger(conversationID) || conversationID < 1) return { ok: false };
        try {
            const ret = await this.db.procedureExecute(`room-${userID}`, 'CALL ConversationRoomCheck(?, ?)', [userID, conversationID]);
            const allowed = Number(pickSet(ret.data, 'room')[0]?.['Allowed'] ?? 0) === 1;
            if (allowed) await client.join(roomForConversation(conversationID));
            return { ok: allowed };
        } catch {
            return { ok: false };
        }
    }

    @SubscribeMessage('conversation:leave')
    async onConversationLeave(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): Promise<{ ok: boolean }> {
        const conversationID = Number((body as { ConversationID?: unknown } | null)?.ConversationID ?? 0);
        if (Number.isInteger(conversationID) && conversationID > 0) await client.leave(roomForConversation(conversationID));
        return { ok: true };
    }

    /** "… piše": relayed to the others in the room, only from a socket that is in it (it was let in). Nothing is stored. */
    @SubscribeMessage('conversation:typing')
    onConversationTyping(@ConnectedSocket() client: Socket, @MessageBody() body: unknown): void {
        const userID = Number(client.data?.userID ?? 0);
        const conversationID = Number((body as { ConversationID?: unknown } | null)?.ConversationID ?? 0);
        const room = roomForConversation(conversationID);
        if (!userID || !client.rooms.has(room)) return;
        client.to(room).emit('conversation:typing', { ConversationID: conversationID, UserID: userID });
    }

    /**
     * Something in one conversation, to its open threads. `memberIDs` = the conversation's members NOW (the proc's
     * MemberIDs): a socket in the room whose person is no longer one of them is dropped from it first.
     */
    public async emitToConversation(conversationID: number, memberIDs: number[], event: string, payload: unknown): Promise<void> {
        if (!this.server) return;
        const room = roomForConversation(conversationID);
        const members = new Set(memberIDs);
        try {
            const sockets = await this.server.in(room).fetchSockets();
            for (const s of sockets) {
                if (!members.has(Number(s.data?.userID ?? 0))) s.leave(room);
            }
        } catch { /* best effort: the emit below still goes to the room */ }
        this.server.to(room).emit(event, payload);
    }

    /** A person's conversations changed (added, removed, renamed, muted): their lists re-read; a removed person leaves the room. */
    public conversationsChanged(userID: number, payload: { ConversationID: number; Change?: string }): void {
        if (!this.server) return;
        if (payload.Change === 'removed') this.server.in(this.roomForUser(userID)).socketsLeave(roomForConversation(payload.ConversationID));
        this.server.to(this.roomForUser(userID)).emit('conversations:changed', payload);
    }

    private async clubsOf(userID: number): Promise<number[]> {
        try {
            const ret = await this.db.procedureExecute(`rooms-${userID}`, 'CALL ClubRoomsGet(?)', [userID]);
            return pickSet(ret.data, 'rooms').map((r) => Number(r['ClubID'])).filter((id) => id > 0);
        } catch (e) {
            // The alerts still arrive in the user room; the club screens re-read on focus.
            this.logger.warn({ requestID: 0, message: `realtime: club rooms of userID=${userID} not read: ${String(e)}` });
            return [];
        }
    }

    private roomForUser(userID: number): string {
        return `user:${userID}`;
    }

    private extractToken(client: Socket): string | null {
        const auth = client.handshake?.auth as Record<string, unknown> | undefined;
        if (auth && typeof auth.token === 'string' && auth.token.length > 0) return auth.token;

        const headerAuth = client.handshake?.headers?.authorization;
        if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
            return headerAuth.slice(7);
        }

        // No `?token=`: a URL lands in Apache's access log.
        return null;
    }
}
