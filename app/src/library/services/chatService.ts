import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * THE CHAT (Svlačionica; api/src/modules/core/chat/; PLAN §4.9; task 18) -- weAndMe's messages on the club:
 *   * `conversations(clubID?)` -- the ones I AM IN (rule 9: nothing else exists for me), with the unread count and the last
 *     message (decrypted by the API), one club's or every club's ("Poruke" with its filter per club);
 *   * `conversation(id)` -- the header, `my` (what I may: WriteCode, CanLeave, CanManage, PhotosAllowed) and the members as
 *     NAMES AND WHY (roles, "mother" of which child) -- never a contact (rule 5);
 *   * `messages(id, beforeID)` -- a page, newest first, with photos, polls (options with who voted), reactions, reads (✓✓);
 *     reading the newest page moves my read mark;
 *   * send, the photo check (rule 6: allowed? which children have no "internal photos" consent), a poll, a vote, close, a
 *     reaction, delete for me / for everyone (rule 8: kept 90 days for the safeguarding contact where minors are), report
 *     (rule 7), read, mute, hide ("delete chat" for me), leave, members, rename;
 *   * making: `direct(clubID, userID)` (rule 4; a minor is refused 117806 -> offer `forMember`), `custom(...)` (staff),
 *     `forMember(memberID)` ("Poruka igraču i roditeljima": the coach, the player, the guardians -- rule 2), `people(clubID)`;
 *   * safeguarding (the contact and the president): `safeguarding(clubID)`, `report(id)`, `reportHandle`, `keptOpen(id,
 *     reason)` (THE LOGGED REQUEST: rule 8), concerns (`concernClubs`, `concern`, `concernGet`, `concernHandle`: rule 10);
 *   * `adminCounts(clubID)` -- our admin's console: counts only (rule 9).
 * The photo upload is each front end's own (a phone URI vs a browser File): `chatPhotosPath`. Pictures are streamed with the
 * session's headers: `chatPhotoPath`, `chatReportPhotoPath`, `chatKeptPhotoPath`.
 * THE API DECIDES EVERYTHING (ConversationAccessCheck and the create procs); a screen shows what arrived and the API's
 * sentence on a refusal.
 */
export const CHAT_KINDS = ['group', 'parents', 'staff', 'board', 'custom', 'direct', 'player'] as const;
export type ChatKind = (typeof CHAT_KINDS)[number];
export type ChatStanding = 'staff' | 'player' | 'guardian' | 'parent';
export type ChatSource = 'system' | 'picked' | 'auto';
export const CHAT_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '👏', '⚽'] as const;
export const REPORT_REASONS = ['bullying', 'inappropriate', 'contact', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
/** The limits the API checks again (chatRules.ts). */
export const CHAT_LIMITS = {
    body: 4000, photos: 10, pollMin: 2, pollMax: 10, pollOption: 100, deleteHours: 24, keptDays: 90,
    keptReasonMin: 10, keptReasonMax: 500, concernMin: 10, concernMax: 4000, titleMin: 2, titleMax: 80, handleMin: 3,
} as const;

export interface ChatConversation {
    ConversationID: number; ClubID: number; ClubName: string; Kind: ChatKind; Title: string; DisplayName: string;
    GroupID: number | null; ForMemberID: number | null; HasMinors: number; Closed: number; LastMessageAt: string | null;
    IsMuted: number; MyStanding: ChatStanding; OtherUserID: number | null; MemberCount: number; UnreadCount: number;
    LastMessageID: number | null; LastKind: string | null; LastBody: string | null; LastFromUserID: number | null;
    LastFromName: string | null; LastIsDeleted: number;
}
export interface ChatHeader {
    ConversationID: number; ClubID: number; ClubName: string; Kind: ChatKind; Title: string; DisplayName: string;
    GroupID: number | null; ForMemberID: number | null; HasMinors: number; Closed: number; ClosedReason: string; CreatedByUserID: number | null;
}
export interface ChatMy {
    Standing: ChatStanding; Source: ChatSource; IsMuted: number; Code: number;
    /** 0 = I may write; else the API's code (117802 closed, 117009 setup, 117004 paused, 117003 closed club, 117806-117809 a direct chat). */
    WriteCode: number; CanLeave: number; CanManage: number; PhotosAllowed: number; ClubAllowsPhotos: number;
}
export interface ChatMember {
    UserID: number; Name: string; Standing: ChatStanding; Source: ChatSource;
    /** 'coach,president' -- the club roles. */
    Roles: string | null;
    /** A guardian's relation to the child that brought them (mother, father, legal_guardian, …). */
    Relation: string | null;
    /** The children's first names ("Luka, Ema") -- the label "Ana, mama · Luka". */
    Children: string | null;
    IsMe: number; JoinedAt: string;
}
export interface ChatConversationView { conversation: ChatHeader | null; my: ChatMy; members: ChatMember[] }
export interface ChatPollOption { OptionID: number; Text: string | null; VoterIDs: number[] }
export interface ChatPoll { PollID: number; IsMultiple: number; CloseAt: string | null; ClosedAt: string | null; IsOpen: number; Options: ChatPollOption[] }
export interface ChatMessage {
    MessageID: number; ConversationID: number; FromUserID: number | null; FromName: string; Kind: 'text' | 'photos' | 'poll' | 'system';
    /** The text, decrypted by the API; null = it could not be read; '' for a deleted one. */
    Body: string | null;
    SentAt: string; IsDeleted?: number; DeletedAt?: string | null;
    ReplyToMessageID?: number | null; ReplyFromUserID?: number | null; ReplyFromName?: string | null; ReplyKind?: string | null;
    ReplyBody?: string | null; ReplyIsDeleted?: number; ReplyGone?: number;
    Photos?: Array<{ PhotoID: number; SortOrder: number }>;
    Poll?: ChatPoll | null;
    Reactions?: Array<{ UserID: number; Emoji: string }>;
}
export interface ChatReadMark { UserID: number; LastReadMessageID: number }
export interface ChatPage { messages: ChatMessage[]; reads: ChatReadMark[] }
export interface ChatPerson {
    UserID: number; Name: string; Standing: 'staff' | 'player' | 'parent'; Roles: string | null;
    /** 1 = a 16-17-year-old: a private chat is refused -- "Poruka igraču i roditeljima" with MemberID. */
    Minor: number; MemberID: number | null; Children: string | null; Groups: string | null;
}
export interface ChatPeople { me: { Staff: number; Board: number; Player: number; Parent: number; Minor: number; ParentChats: number }; people: ChatPerson[] }
export interface ChatPhotoCheck { photos: { Allowed: number; HasMinors: number; ClubAllows: number; Code: number }; missing: Array<{ MemberID: number; Name: string; Surname: string }> }

export interface SafeguardingReportRow {
    ReportID: number; CreatedAt: string; Reason: ReportReason; Status: 'open' | 'handled'; ByName: string; MsgFromName: string; MsgKind: string;
    MsgSentAt: string; MessageDeleted: number; ConversationKind: ChatKind; ConversationTitle: string; HandledByName: string; HandledAt: string | null;
}
export interface SafeguardingConcernRow { ConcernID: number; CreatedAt: string; ByName: string; Status: 'open' | 'handled'; HandledByName: string; HandledAt: string | null }
export interface SafeguardingKeptRow {
    KeptID: number; MessageID: number; ConversationKind: ChatKind; ConversationTitle: string; FromName: string; Kind: string; SentAt: string;
    DeletedAt: string; KeptUntil: string; Opens: number;
}
export interface SafeguardingOpenRow { OpenID: number; KeptID: number; UserName: string; Reason: string; OpenedAt: string }
export interface Safeguarding {
    me: { IsContact: number; IsPresident: number; ContactName: string; ContactSet: number };
    reports: SafeguardingReportRow[]; concerns: SafeguardingConcernRow[]; kept: SafeguardingKeptRow[]; opens: SafeguardingOpenRow[];
}
export interface ChatReport {
    report: SafeguardingReportRow & { ClubID: number; ConversationID: number; MessageID: number; Body: string | null; Note: string | null; HandledNote: string | null };
    photos: Array<{ PhotoID: number; SortOrder: number }>;
}
export interface ChatKeptCopy {
    kept: { KeptID: number; ClubID: number; ConversationID: number; ConversationKind: ChatKind; ConversationTitle: string; MessageID: number; Kind: string;
        FromName: string; SentAt: string; DeletedAt: string; KeptUntil: string; Body: string | null; OpenID: number };
    photos: Array<{ PhotoID: number; SortOrder: number }>;
}
export interface ConcernClub { ClubID: number; ClubName: string; ContactName: string; ContactSet: number }
export interface ChatConcern { concern: { ConcernID: number; ClubID: number; ByName: string; Text: string | null; Status: 'open' | 'handled'; HandledByName: string; HandledAt: string | null; HandledNote: string | null; CreatedAt: string } }
export interface ChatAdminCounts {
    chat: { Conversations: number; Groups: number; Parents: number; Custom: number; Player: number; Direct: number; Members: number; Messages: number;
        LastMessageAt: string | null; ReportsOpen: number; ReportsHandled: number; ConcernsOpen: number; ConcernsHandled: number; Kept: number };
}

/** The multipart upload of 1..10 pictures (field `files`, `Caption`, `ReplyToMessageID`): each front end sends its own files. */
export const chatPhotosPath = (conversationID: number): string => `/api/v1/chat/conversations/${conversationID}/photos`;
/** A picture, streamed with the session's headers. */
export const chatPhotoPath = (photoID: number): string => `/api/v1/chat/photos/${photoID}`;
export const chatReportPhotoPath = (reportID: number, photoID: number): string => `/api/v1/chat/reports/${reportID}/photos/${photoID}`;
export const chatKeptPhotoPath = (keptID: number, photoID: number): string => `/api/v1/chat/kept/${keptID}/photos/${photoID}`;

export const useChatService = () => {
    const api = useApiClient();
    const conversations = (clubID = 0): Promise<ApiResponse<{ conversations: ChatConversation[] }>> =>
        api.get(`/api/v1/chat/conversations${clubID ? `?ClubID=${clubID}` : ''}`);
    const conversation = (id: number): Promise<ApiResponse<ChatConversationView>> => api.get(`/api/v1/chat/conversations/${id}`);
    const messages = (id: number, beforeID = 0, limit = 50): Promise<ApiResponse<ChatPage>> =>
        api.get(`/api/v1/chat/conversations/${id}/messages?Limit=${limit}${beforeID ? `&BeforeID=${beforeID}` : ''}`);
    const send = (id: number, body: string, replyTo = 0): Promise<ApiResponse<ChatMessage>> =>
        api.post(`/api/v1/chat/conversations/${id}/messages`, replyTo > 0 ? { Body: body, ReplyToMessageID: replyTo } : { Body: body });
    const photoCheck = (id: number): Promise<ApiResponse<ChatPhotoCheck>> => api.get(`/api/v1/chat/conversations/${id}/photo-check`);
    const pollCreate = (id: number, poll: { Question: string; Options: string[]; IsMultiple: number; CloseAt?: string }): Promise<ApiResponse<ChatMessage>> =>
        api.post(`/api/v1/chat/conversations/${id}/polls`, poll);
    const vote = (pollID: number, optionIDs: number[]): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/polls/${pollID}/vote`, { OptionIDs: optionIDs });
    const pollClose = (pollID: number): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/polls/${pollID}/close`, {});
    const react = (messageID: number, emoji: string): Promise<ApiResponse<unknown>> => api.put(`/api/v1/chat/messages/${messageID}/reaction`, { Emoji: emoji });
    const remove = (messageID: number, forEveryone: boolean): Promise<ApiResponse<{ MessageID: number; ConversationID: number; ForEveryone: number; Kept: number }>> =>
        api.delete(`/api/v1/chat/messages/${messageID}${forEveryone ? '?ForEveryone=1' : ''}`);
    const reportMessage = (messageID: number, reason: ReportReason, note?: string): Promise<ApiResponse<{ ReportID: number; Already: number }>> =>
        api.post(`/api/v1/chat/messages/${messageID}/report`, note ? { Reason: reason, Note: note } : { Reason: reason });
    const read = (id: number, messageID: number): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/conversations/${id}/read`, { MessageID: messageID });
    const mute = (id: number, muted: boolean): Promise<ApiResponse<unknown>> => api.put(`/api/v1/chat/conversations/${id}/mute`, { Muted: muted ? 1 : 0 });
    const hide = (id: number): Promise<ApiResponse<unknown>> => api.delete(`/api/v1/chat/conversations/${id}`);
    const leave = (id: number): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/conversations/${id}/leave`, {});
    const members = (id: number, add: number[], remove: number[]): Promise<ApiResponse<unknown>> =>
        api.put(`/api/v1/chat/conversations/${id}/members`, { Add: add, Remove: remove });
    const rename = (id: number, title: string): Promise<ApiResponse<unknown>> => api.put(`/api/v1/chat/conversations/${id}/title`, { Title: title });
    const direct = (clubID: number, userID: number): Promise<ApiResponse<{ ConversationID: number; Created: number }>> =>
        api.post('/api/v1/chat/direct', { ClubID: clubID, UserID: userID });
    const custom = (clubID: number, title: string, memberIDs: number[]): Promise<ApiResponse<{ ConversationID: number; Created: number }>> =>
        api.post('/api/v1/chat/custom', { ClubID: clubID, Title: title, MemberIDs: memberIDs });
    const forMember = (memberID: number): Promise<ApiResponse<{ ConversationID: number; Created: number }>> => api.post('/api/v1/chat/for-member', { MemberID: memberID });
    const people = (clubID: number): Promise<ApiResponse<ChatPeople>> => api.get(`/api/v1/chat/people?ClubID=${clubID}`);
    const parentsChat = (groupID: number, on: boolean): Promise<ApiResponse<{ GroupID: number; ParentsChat: number }>> =>
        api.put(`/api/v1/chat/groups/${groupID}/parents-chat`, { On: on ? 1 : 0 });

    const safeguarding = (clubID: number): Promise<ApiResponse<Safeguarding>> => api.get(`/api/v1/chat/safeguarding?ClubID=${clubID}`);
    const report = (reportID: number): Promise<ApiResponse<ChatReport>> => api.get(`/api/v1/chat/reports/${reportID}`);
    const reportHandle = (reportID: number, note: string): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/reports/${reportID}/handle`, { Note: note });
    const keptOpen = (keptID: number, reason: string): Promise<ApiResponse<ChatKeptCopy>> => api.post(`/api/v1/chat/kept/${keptID}/open`, { Reason: reason });
    const concernClubs = (): Promise<ApiResponse<{ clubs: ConcernClub[] }>> => api.get('/api/v1/chat/concern-clubs');
    const concern = (clubID: number, text: string): Promise<ApiResponse<{ ConcernID: number; ToContact: number }>> =>
        api.post('/api/v1/chat/concerns', { ClubID: clubID, Text: text });
    const concernGet = (concernID: number): Promise<ApiResponse<ChatConcern>> => api.get(`/api/v1/chat/concerns/${concernID}`);
    const concernHandle = (concernID: number, note: string): Promise<ApiResponse<unknown>> => api.post(`/api/v1/chat/concerns/${concernID}/handle`, { Note: note });
    const adminCounts = (clubID: number): Promise<ApiResponse<ChatAdminCounts>> => api.get(`/api/v1/chat/admin/clubs/${clubID}`);

    return {
        conversations, conversation, messages, send, photoCheck, pollCreate, vote, pollClose, react, remove, reportMessage, read, mute, hide, leave,
        members, rename, direct, custom, forMember, people, parentsChat, safeguarding, report, reportHandle, keptOpen, concernClubs, concern,
        concernGet, concernHandle, adminCounts,
    };
};
