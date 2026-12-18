import { useApiClient } from '../providers/ApiClientProvider';
import type { ApiResponse } from '../types';

/**
 * A CLUB'S ANNOUNCEMENTS (obavijesti; api/src/modules/core/clubAnnouncements/; PLAN §4.10; task 19) -- one-way news of the
 * board (to anyone) or a coach (to their own groups), sent at once: the in-app alert, the push (each person's switch per
 * club), the mail (important ones ALWAYS by mail). NOT the platform's announcements to all users (`announcementsService`).
 *   * `mine(clubID?)` -- what reached ME and what I wrote (Poruke › Obavijesti, Početna), with `unread`;
 *   * `get(id)` -- one: the text (none for a recipient of a withdrawn one: `Hidden`), its targets, files, the corrections'
 *     old texts (`edits`), `my` (CanManage, CanSeeSeen, SeenAt) and, for its author / the board, the counts;
 *   * `seen(id)` -- the app OPENED it ("seen by"); `seenBy(id)` -- the sender's list: names, kinds, the children's names,
 *     SeenAt, the mail's state -- never a contact;
 *   * `correct(id, title, body)` -- never silent (the old text is kept, "ispravljeno" with the time); `withdraw(id, reason)`;
 *   * the club's side: `clubList`, `options` (what I may pick), `preview` (who it would reach); the SEND is each front end's
 *     own multipart upload (`clubAnnouncementsSendPath`: files + the fields below);
 *   * `prefs()` / `prefsSave(clubID, { PushOn?, EmailOn? })` -- ☰ → Postavke → Obavijesti klubova.
 * Files are fetched with the session's headers: `clubAnnouncementFilePath`. THE API DECIDES EVERYTHING; a screen shows what
 * arrived and the API's sentence on a refusal.
 */
export const ANNOUNCEMENT_SCOPES = ['club', 'sections', 'groups'] as const;
export type AnnouncementScope = (typeof ANNOUNCEMENT_SCOPES)[number];
export const ANNOUNCEMENT_AUDIENCES = ['ToParents', 'ToPlayers', 'ToCoaches', 'ToBoard'] as const;
export type AnnouncementAudienceKey = (typeof ANNOUNCEMENT_AUDIENCES)[number];
export type AnnouncementRecipientKind = 'parent' | 'helper' | 'player' | 'coach' | 'board' | 'contact';
export type AnnouncementMailState = 'off' | 'noEmail' | 'queued' | 'sending' | 'sent' | 'failed' | 'dropped';
/** The limits the API checks again (announcementRules.ts). */
export const ANNOUNCEMENT_LIMITS = { titleMin: 3, titleMax: 120, bodyMax: 5000, reasonMax: 200, files: 5, fileMB: 10 } as const;

export interface AnnouncementVia { MemberID: number; PersonID: number; Name: string; Relation: string }
export interface AnnouncementRow {
    AnnouncementID: number; ClubID: number; ClubName: string; Title: string; Excerpt: string; IsImportant: number;
    AuthorName: string; AuthorRole: string; SentAt: string; CorrectedAt: string | null; WithdrawnAt: string | null; Files: number;
    IsMine: number; IsRecipient: number; SeenAt: string | null; Kinds: string; Via: AnnouncementVia[];
    Recipients: number | null; Seen: number | null;
}
export interface AnnouncementDetail {
    announcement: {
        AnnouncementID: number; ClubID: number; ClubName: string; Title: string; Body: string; Scope: AnnouncementScope;
        ToParents: number; ToPlayers: number; ToCoaches: number; ToBoard: number; IsImportant: number; AuthorName: string; AuthorRole: string;
        SentAt: string; CorrectedAt: string | null; WithdrawnAt: string | null; WithdrawnByName: string; WithdrawReason: string; Hidden: number;
        RecipientCount: number;
    } | null;
    targets: Array<{ Kind: 'section' | 'group'; RefID: number; Name: string | null }>;
    files: Array<{ FileID: number; FileName: string; MimeType: string; SizeBytes: number }>;
    edits: Array<{ EditID: number; OldTitle: string; OldBody: string; ByName: string; EditedAt: string }>;
    my: { IsRecipient: number; IsAuthor: number; IsBoard: number; CanManage: number; CanSeeSeen: number; SeenAt: string | null; Kinds: string; Via: AnnouncementVia[] };
    counts: { Recipients: number; Seen: number; Mailed: number } | null;
}
export interface AnnouncementSeenByRow {
    RecipientID: number; Kind: 'account' | 'contact'; Name: string; Kinds: string; Via: AnnouncementVia[]; SeenAt: string | null;
    MailState: AnnouncementMailState; MailedAt: string | null; Push: number;
}
export interface AnnouncementSeenBy {
    counts: { Recipients: number; Seen: number; Mailed: number; MailQueued: number; MailFailed: number; MailOff: number; NoEmail: number; Contacts: number; Push: number };
    people: AnnouncementSeenByRow[];
}
export interface ClubAnnouncementRow {
    AnnouncementID: number; Title: string; Scope: AnnouncementScope; Targets: string | null; ToParents: number; ToPlayers: number; ToCoaches: number;
    ToBoard: number; IsImportant: number; AuthorName: string; AuthorRole: string; IsMine: number; SentAt: string; CorrectedAt: string | null;
    WithdrawnAt: string | null; Files: number; Recipients: number; Seen: number; Mailed: number;
}
export interface ClubAnnouncementsList {
    access: { CanWrite: number; Role: string; ClubStatus: string };
    total: number;
    announcements: ClubAnnouncementRow[];
}
export interface AnnouncementOptions {
    access: { Role: string; Scopes: string; MayBoard: number; ClubStatus: string; CanSend: number };
    sections: Array<{ SectionID: number; Sport: string }>;
    groups: Array<{ GroupID: number; Name: string; SectionID: number; Members: number }>;
}
export interface AnnouncementAudience {
    Scope: AnnouncementScope; SectionIDs?: number[]; GroupIDs?: number[];
    ToParents?: number; ToPlayers?: number; ToCoaches?: number; ToBoard?: number; Important?: number;
}
export interface AnnouncementPreview {
    People: number; Parents: number; Helpers: number; Players: number; Coaches: number; Board: number; Contacts: number;
    Push: number; Mails: number; MailOff: number; NoEmail: number;
    /** 0 = it can go now; else the API's code (117009 the club is in setup, 117004 paused, 117003 closed). */
    SendCode: number;
}
export interface AnnouncementSent {
    announcement: { AnnouncementID: number; ClubID: number; Title: string; Scope: string; IsImportant: number; RecipientCount: number; AuthorRole: string; SentAt: string };
    counts: { People: number; Push: number; Mails: number; MailOff: number; NoEmail: number; Contacts: number };
}
export interface AnnouncementPref { ClubID: number; ClubName: string; PushOn: number; EmailOn: number; HasEmail: number }

/** POST, multipart: files (0..5) + Title, Body, Scope, SectionIDs "1,2", GroupIDs "3", ToParents / ToPlayers / ToCoaches / ToBoard / Important 0|1. */
export const clubAnnouncementsSendPath = (clubID: number): string => `/api/v1/clubs/${clubID}/announcements`;
export const clubAnnouncementFilePath = (announcementID: number, fileID: number): string => `/api/v1/club-announcements/${announcementID}/files/${fileID}`;
/** The multipart form's text fields for a send (each front end adds its files). */
export const announcementFormFields = (title: string, body: string, a: AnnouncementAudience): Record<string, string> => ({
    Title: title, Body: body, Scope: a.Scope,
    ...(a.Scope === 'sections' ? { SectionIDs: (a.SectionIDs ?? []).join(',') } : {}),
    ...(a.Scope === 'groups' ? { GroupIDs: (a.GroupIDs ?? []).join(',') } : {}),
    ToParents: String(a.ToParents ?? 0), ToPlayers: String(a.ToPlayers ?? 0), ToCoaches: String(a.ToCoaches ?? 0), ToBoard: String(a.ToBoard ?? 0),
    Important: String(a.Important ?? 0),
});
/** Kinds as the API sends them ('parent,coach'). */
export const recipientKinds = (kinds: string | null | undefined): AnnouncementRecipientKind[] =>
    String(kinds ?? '').split(',').filter(Boolean) as AnnouncementRecipientKind[];
/** Not seen, not withdrawn, received. */
export const isUnreadAnnouncement = (a: Pick<AnnouncementRow, 'IsRecipient' | 'SeenAt' | 'WithdrawnAt'>): boolean =>
    a.IsRecipient === 1 && !a.SeenAt && !a.WithdrawnAt;

export const useClubAnnouncementsService = () => {
    const api = useApiClient();
    const mine = (clubID = 0): Promise<ApiResponse<{ announcements: AnnouncementRow[]; unread: { Unread: number; Important: number } }>> =>
        api.get(`/api/v1/club-announcements/mine${clubID ? `?ClubID=${clubID}` : ''}`);
    const get = (id: number): Promise<ApiResponse<AnnouncementDetail>> => api.get(`/api/v1/club-announcements/${id}`);
    const seen = (id: number): Promise<ApiResponse<{ AnnouncementID: number; Counted: number; SeenAt: string | null; First: number }>> =>
        api.post(`/api/v1/club-announcements/${id}/seen`, {});
    const seenBy = (id: number): Promise<ApiResponse<AnnouncementSeenBy>> => api.get(`/api/v1/club-announcements/${id}/seen-by`);
    const correct = (id: number, title: string, body: string): Promise<ApiResponse<{ announcement: { AnnouncementID: number; CorrectedAt: string | null; Changed: number }; Told: number }>> =>
        api.put(`/api/v1/club-announcements/${id}`, { Title: title, Body: body });
    const withdraw = (id: number, reason: string): Promise<ApiResponse<{ announcement: { AnnouncementID: number; WithdrawnAt: string | null; Already: number } }>> =>
        api.post(`/api/v1/club-announcements/${id}/withdraw`, reason.trim() ? { Reason: reason.trim() } : {});
    const clubList = (clubID: number, q = '', limit = 50, offset = 0): Promise<ApiResponse<ClubAnnouncementsList>> =>
        api.get(`/api/v1/clubs/${clubID}/announcements?Limit=${limit}&Offset=${offset}${q.trim() ? `&Q=${encodeURIComponent(q.trim())}` : ''}`);
    const options = (clubID: number): Promise<ApiResponse<AnnouncementOptions>> => api.get(`/api/v1/clubs/${clubID}/announcements/options`);
    const preview = (clubID: number, a: AnnouncementAudience): Promise<ApiResponse<{ preview: AnnouncementPreview }>> =>
        api.post(`/api/v1/clubs/${clubID}/announcements/preview`, {
            Scope: a.Scope, ...(a.Scope === 'sections' ? { SectionIDs: a.SectionIDs ?? [] } : {}), ...(a.Scope === 'groups' ? { GroupIDs: a.GroupIDs ?? [] } : {}),
            ToParents: a.ToParents ?? 0, ToPlayers: a.ToPlayers ?? 0, ToCoaches: a.ToCoaches ?? 0, ToBoard: a.ToBoard ?? 0, Important: a.Important ?? 0,
        });
    const prefs = (): Promise<ApiResponse<{ prefs: AnnouncementPref[] }>> => api.get('/api/v1/club-announcements/settings');
    const prefsSave = (clubID: number, sw: { PushOn?: number; EmailOn?: number }): Promise<ApiResponse<{ prefs: AnnouncementPref[] }>> =>
        api.put('/api/v1/club-announcements/settings', { ClubID: clubID, ...sw });
    return { mine, get, seen, seenBy, correct, withdraw, clubList, options, preview, prefs, prefsSave };
};
