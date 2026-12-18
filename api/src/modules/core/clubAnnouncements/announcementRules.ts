/**
 * A CLUB'S ANNOUNCEMENTS (obavijesti; PLAN §4.10, §5.6; task 19) -- the rules as PURE FUNCTIONS, the twins of the procs in
 * mysql/proc/ClubAnnouncements/. announcements.spec.ts holds the two together by reading the SQL; announcements.db.spec.ts runs
 * resolveAudience() against ClubAnnouncementAudienceFill on the local database.
 *
 *   WHO WRITES TO WHOM   mayWrite()          <-> ClubAnnouncementWriteCheck
 *   WHO IT REACHES       resolveAudience()   <-> ClubAnnouncementAudienceFill  (THE ONE AUDIENCE RULE)
 *   THE MAIL             mailStateFor()      <-> the same proc: important ones ALWAYS go by mail
 *   WHO SEES IT          announcementAccess()<-> ClubAnnouncementAccess (read / manage / "seen by")
 *
 * Not to be confused with the platform's own announcements to all users (modules/core/announcements, ours).
 */

export const TITLE_MIN = 3;
export const TITLE_MAX = 120;
export const BODY_MIN = 1;
export const BODY_MAX = 5000;
export const WITHDRAW_REASON_MAX = 200;
export const MAX_FILES = 5;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;
/** What an attachment may BE (from its bytes: common/s3/fileType.ts). */
export const FILE_MIMES: ReadonlySet<string> = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'image/heic']);
/** How many queued mails the minute job takes at once. */
export const ANNOUNCEMENT_MAILS_PER_RUN = 50;

export type Scope = 'club' | 'sections' | 'groups';
export const SCOPES: readonly Scope[] = ['club', 'sections', 'groups'];
export type WriterRole = 'president' | 'secretary' | 'coach' | 'team_manager';
export type RecipientKind = 'parent' | 'helper' | 'player' | 'coach' | 'board' | 'contact';
export const RECIPIENT_KINDS: readonly RecipientKind[] = ['parent', 'helper', 'player', 'coach', 'board', 'contact'];
export type MailState = 'off' | 'noEmail' | 'queued' | 'sending' | 'sent' | 'failed' | 'dropped';

export interface Audience {
    scope: Scope;
    sectionIDs: number[];
    groupIDs: number[];
    toParents: boolean;
    toPlayers: boolean;
    toCoaches: boolean;
    toBoard: boolean;
}

// ---------------------------------------------------------------------------------------------------------------------
// WHO MAY WRITE TO WHOM (ClubAnnouncementWriteCheck)
// ---------------------------------------------------------------------------------------------------------------------

export interface WriterFacts {
    /** Active roles in the club. */
    roles: ReadonlySet<string>;
    /** The CURRENT, active groups the caller coaches (as a coach or a team manager). */
    coachGroupIDs: ReadonlySet<number>;
    /** The club's sections and its current, active groups. */
    clubSectionIDs: ReadonlySet<number>;
    clubGroupIDs: ReadonlySet<number>;
    status: string;
}

/**
 * The president and the secretary write to anyone; a coach / team manager only to THEIR groups (scope 'groups', never the
 * board); the treasurer alone may not (117851); no role 117001. Sending also needs an ACTIVE club (setup 117009; paused /
 * closed 117004 / 117003, ClubWriteCheck's codes).
 */
export const mayWrite = (f: WriterFacts, a: Audience, send: boolean): { code: number; role: WriterRole | '' } => {
    if (f.roles.size === 0) return { code: 117001, role: '' };
    const role: WriterRole | '' = f.roles.has('president') ? 'president' : f.roles.has('secretary') ? 'secretary'
        : f.roles.has('coach') ? 'coach' : f.roles.has('team_manager') ? 'team_manager' : '';
    if (!role) return { code: 117851, role: '' };
    if (!SCOPES.includes(a.scope)) return { code: 117853, role };
    const staffOnly = role === 'coach' || role === 'team_manager';
    if (staffOnly && (a.scope !== 'groups' || a.toBoard)) return { code: 117852, role };
    if (a.scope === 'sections') {
        const ids = [...new Set(a.sectionIDs)];
        if (ids.length === 0 || ids.some((id) => !f.clubSectionIDs.has(id))) return { code: 117853, role };
    }
    if (a.scope === 'groups') {
        const ids = [...new Set(a.groupIDs)];
        if (ids.length === 0 || ids.some((id) => !f.clubGroupIDs.has(id))) return { code: 117853, role };
        if (staffOnly && ids.some((id) => !f.coachGroupIDs.has(id))) return { code: 117852, role };
    }
    if (send) {
        if (f.status === 'closed') return { code: 117003, role };
        if (f.status === 'paused') return { code: 117004, role };
        if (f.status !== 'active') return { code: 117009, role };
    }
    return { code: 0, role };
};

// ---------------------------------------------------------------------------------------------------------------------
// WHO IT REACHES, AND HOW (ClubAnnouncementAudienceFill)
// ---------------------------------------------------------------------------------------------------------------------

/** "Important ones always go by mail"; otherwise the person's switch (no row = on); no address = noEmail. */
export const mailStateFor = (important: boolean, emailOn: boolean | null | undefined, hasEmail: boolean): 'queued' | 'off' | 'noEmail' => {
    if (!hasEmail) return 'noEmail';
    return important || emailOn !== false ? 'queued' : 'off';
};

export interface AudienceWorld {
    clubID: number;
    /** The club's members: left = LeftDate on or before today. */
    members: Array<{ MemberID: number; PersonID: number | null; Name: string; Surname: string; Left: boolean }>;
    /** Groups of the club with whether they are of the current season and active, and their section. */
    groups: Array<{ GroupID: number; SectionID: number; Current: boolean }>;
    /** OPEN stays (ToDate NULL). */
    stays: Array<{ MemberID: number; GroupID: number }>;
    /** ACTIVE guardian links. */
    guardians: Array<{ ChildPersonID: number; AdultUserID: number; Level: 'full' | 'helper'; Relation: string }>;
    /** Persons with an own account. */
    personAccounts: Array<{ PersonID: number; UserID: number }>;
    contacts: Array<{ ContactID: number; MemberID: number; Relation: string; Email: string; UserID: number | null }>;
    /** ACTIVE roles of the club. */
    roles: Array<{ ClubRoleID: number; UserID: number; Role: string }>;
    groupCoaches: Array<{ GroupID: number; ClubRoleID: number }>;
    /** Accounts: usable = not erased and active. */
    users: Array<{ UserID: number; Email: string; Usable: boolean }>;
    /** Every e-mail any account has (a contact with one of them is that account's, not a contact). */
    accountEmails: ReadonlySet<string>;
    prefs: Array<{ UserID: number; PushOn: boolean; EmailOn: boolean }>;
}

export interface ViaEntry { MemberID: number; PersonID: number; Name: string; Relation: string }
export interface AudienceRow {
    UserID: number;      // 0 for a contact
    ContactID: number;   // 0 for an account
    Kinds: RecipientKind[];
    Via: ViaEntry[];
    Push: boolean;
    MailState: 'queued' | 'off' | 'noEmail';
}

const KIND_ORDER = (k: RecipientKind): number => RECIPIENT_KINDS.indexOf(k);

/** The ONE audience rule, as the proc has it (see its header). Rows sorted by (UserID, ContactID). */
export const resolveAudience = (w: AudienceWorld, authorUserID: number, a: Audience, important: boolean): AudienceRow[] => {
    const scopeGroups = new Set(w.groups.filter((g) => g.Current && (
        a.scope === 'club' || (a.scope === 'sections' && a.sectionIDs.includes(g.SectionID)) || (a.scope === 'groups' && a.groupIDs.includes(g.GroupID))
    )).map((g) => g.GroupID));
    const live = w.members.filter((m) => !m.Left);
    const inScope = a.scope === 'club' ? live : live.filter((m) => w.stays.some((s) => s.MemberID === m.MemberID && scopeGroups.has(s.GroupID)));
    const raw = new Map<string, { UserID: number; ContactID: number; kinds: Set<RecipientKind>; via: Map<number, ViaEntry> }>();
    const add = (userID: number, contactID: number, kind: RecipientKind, via?: ViaEntry): void => {
        const key = `${String(userID)}:${String(contactID)}`;
        const row = raw.get(key) ?? { UserID: userID, ContactID: contactID, kinds: new Set<RecipientKind>(), via: new Map<number, ViaEntry>() };
        row.kinds.add(kind);
        if (via && !row.via.has(via.MemberID)) row.via.set(via.MemberID, via);
        raw.set(key, row);
    };
    const full = (m: { Name: string; Surname: string }): string => `${m.Name} ${m.Surname}`.trim();
    for (const m of inScope) {
        const personID = m.PersonID ?? 0;
        if (a.toParents && personID > 0) {
            for (const g of w.guardians.filter((x) => x.ChildPersonID === personID)) {
                add(g.AdultUserID, 0, g.Level === 'full' ? 'parent' : 'helper', { MemberID: m.MemberID, PersonID: personID, Name: full(m), Relation: g.Relation });
            }
        }
        if (a.toPlayers && personID > 0) {
            for (const p of w.personAccounts.filter((x) => x.PersonID === personID)) {
                add(p.UserID, 0, 'player', { MemberID: m.MemberID, PersonID: personID, Name: full(m), Relation: 'self' });
            }
        }
    }
    if (a.toCoaches) {
        const coachRoles = w.roles.filter((r) => r.Role === 'coach' || r.Role === 'team_manager');
        if (a.scope === 'club') for (const r of coachRoles) add(r.UserID, 0, 'coach');
        else for (const gc of w.groupCoaches.filter((x) => scopeGroups.has(x.GroupID))) {
            const r = coachRoles.find((x) => x.ClubRoleID === gc.ClubRoleID);
            if (r) add(r.UserID, 0, 'coach');
        }
    }
    if (a.toBoard) for (const r of w.roles.filter((x) => ['president', 'treasurer', 'secretary'].includes(x.Role))) add(r.UserID, 0, 'board');
    // contacts without an account anywhere: one per address (its lowest ContactID), every child it is on
    const contactRows = inScope.flatMap((m) => w.contacts
        .filter((c) => c.MemberID === m.MemberID && c.UserID === null && c.Email.trim() !== ''
            && ((a.toParents && c.Relation !== 'self') || (a.toPlayers && c.Relation === 'self'))
            && !w.accountEmails.has(c.Email.trim().toLowerCase()))
        .map((c) => ({ c, m })));
    const first = new Map<string, number>();
    for (const { c } of contactRows) {
        const e = c.Email.trim().toLowerCase();
        first.set(e, Math.min(first.get(e) ?? Number.MAX_SAFE_INTEGER, c.ContactID));
    }
    for (const { c, m } of contactRows) {
        add(0, first.get(c.Email.trim().toLowerCase()) ?? c.ContactID, 'contact', { MemberID: m.MemberID, PersonID: m.PersonID ?? 0, Name: full(m), Relation: c.Relation });
    }
    const out: AudienceRow[] = [];
    for (const r of raw.values()) {
        if (r.UserID > 0) {
            const u = w.users.find((x) => x.UserID === r.UserID);
            if (r.UserID === authorUserID || !u || !u.Usable) continue;
            const pref = w.prefs.find((p) => p.UserID === r.UserID);
            out.push({
                UserID: r.UserID, ContactID: 0, Kinds: [...r.kinds].sort((x, y) => KIND_ORDER(x) - KIND_ORDER(y)), Via: [...r.via.values()],
                Push: pref ? pref.PushOn : true, MailState: mailStateFor(important, pref ? pref.EmailOn : null, u.Email.trim() !== ''),
            });
        } else {
            out.push({ UserID: 0, ContactID: r.ContactID, Kinds: [...r.kinds], Via: [...r.via.values()], Push: false, MailState: 'queued' });
        }
    }
    return out.sort((x, y) => x.UserID - y.UserID || x.ContactID - y.ContactID);
};

// ---------------------------------------------------------------------------------------------------------------------
// WHO SEES ONE (ClubAnnouncementAccess) AND WHAT A RECIPIENT OF A WITHDRAWN ONE GETS
// ---------------------------------------------------------------------------------------------------------------------

export interface AccessFacts { isRecipient: boolean; isAuthor: boolean; isBoard: boolean; withdrawn: boolean }
export const announcementAccess = (f: AccessFacts): { read: boolean; manage: boolean; seenBy: boolean; hidden: boolean } => {
    const staff = f.isAuthor || f.isBoard;
    return {
        read: f.isRecipient || staff,
        manage: staff && !f.withdrawn,
        seenBy: staff,
        hidden: f.withdrawn && !staff,
    };
};

// ---------------------------------------------------------------------------------------------------------------------
// THE FIELDS (the DTO checks them too; the controller once more for a multipart form)
// ---------------------------------------------------------------------------------------------------------------------

export const titleOk = (t: unknown): boolean => typeof t === 'string' && t.trim().length >= TITLE_MIN && t.trim().length <= TITLE_MAX && !/[\r\n]/.test(t);
export const bodyOk = (b: unknown): boolean => typeof b === 'string' && b.trim().length >= BODY_MIN && b.length <= BODY_MAX;
export const audienceOk = (a: Audience): boolean => a.toParents || a.toPlayers || a.toCoaches || a.toBoard;

/** "1,2,3" | [1, 2] | undefined -> unique positive ids. */
export const idList = (v: unknown): number[] => {
    const raw = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : v === undefined || v === null ? [] : [v];
    return [...new Set(raw.map((x) => Number(String(x).trim())).filter((n) => Number.isInteger(n) && n > 0))];
};

/** The Via column as the procs give it (parsed JSON, a string, or NULL). */
export const viaOf = (v: unknown): ViaEntry[] => {
    let arr: unknown = v;
    if (typeof v === 'string') {
        try { arr = JSON.parse(v); } catch { arr = []; }
    }
    if (!Array.isArray(arr)) return [];
    return arr.filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null).map((x) => ({
        MemberID: Number(x['MemberID'] ?? 0), PersonID: Number(x['PersonID'] ?? 0), Name: String(x['Name'] ?? ''), Relation: String(x['Relation'] ?? ''),
    }));
};

/** announcements/<ClubID>/<uuid>.<ext> -- under the club's own prefix (swept: s3Sweep.ts SWEPT_PREFIXES). */
export const announcementFileKey = (clubID: number, uuid: string, ext: string): string => `announcements/${String(clubID)}/${uuid}.${ext}`;

/** A file name a person may see: no path, no control characters, at most 160 characters, the extension of what it IS. */
export const fileNameFor = (original: string | undefined, ext: string): string => {
    const base = String(original ?? '').split(/[\\/]/).pop() ?? '';
    // eslint-disable-next-line no-control-regex
    const clean = base.replace(/[\u0000-\u001f\u007f"<>|*?:]/g, '').trim();
    const stem = clean.replace(/\.[A-Za-z0-9]{1,5}$/, '').slice(0, 150) || 'privitak';
    return `${stem}.${ext}`;
};
