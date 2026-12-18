/**
 * A club's announcements for one hand (task 56; docs/LAYOUT-ONE-HAND.md §2 "Announcements", "The coach on the field, counted",
 * §6 13 and 24, Appendix A.18 items 172–182), pure so it can be tested:
 *   - **Obavijest** (screens/AnnouncementScreen): the answer (❗ and the title, the author line), the withdrawn and corrected lines,
 *     Za and Dobili ste je kao as Facts, and Više (Prije ispravka, Tko je pročitao, Ispravi, Povuci obavijest) for EXACTLY whom the
 *     old cards showed them; a person on Tko je pročitao (names, never a contact);
 *   - **Obavijesti kluba** (screens/KlubAnnouncementsScreen): the answer, its line (the setup note), each row in words;
 *   - **Nova obavijest** (screens/KlubAnnouncementFormScreen): the audience prefilled AS BEFORE (the whole club where the API offers
 *     it, else a coach's only group; Roditelji i pratnja on), the Kome row's words, why Pošalji is off (the old `blocked`, in its
 *     order), WHAT IS SENT (the old form's audience, handed to the library's `announcementFormFields` unchanged), the pictures, and
 *     whether leaving asks.
 *
 * WHO SEES WHAT IS UNCHANGED: every part is the API's (`my.CanManage`, `my.CanSeeSeen` through `counts`, `my.IsRecipient`, the
 * edits it sends, `access.CanWrite`, `access.Scopes`, `access.MayBoard`); nothing here decides anew.
 */
import {
    ANNOUNCEMENT_AUDIENCES, ANNOUNCEMENT_LIMITS, recipientKinds, type AnnouncementAudience, type AnnouncementAudienceKey, type AnnouncementDetail,
    type AnnouncementOptions, type AnnouncementPreview, type AnnouncementScope, type AnnouncementSeenByRow, type ClubAnnouncementRow,
    type ClubAnnouncementsList,
} from '@library/services/clubAnnouncementsService';
import { ANN_AUDIENCE_KEY, ANN_KIND_KEY, ANN_MAIL_KEY, ANN_SCOPE_KEY, annWhen, authorLine, viaLine } from './announcements';
import type { ToneKind } from './tone';

type Tr = (key: string, options?: Record<string, unknown>) => string;
type Announcement = NonNullable<AnnouncementDetail['announcement']>;

/** The four audiences, in the old form's order. */
export const AUDIENCES: readonly AnnouncementAudienceKey[] = ANNOUNCEMENT_AUDIENCES;

/** The audiences' short words for the Kome row ("U11 · roditelji · 14 osoba"); spelled out, so the code scan sees every key. */
export const ANN_AUDIENCE_SHORT_KEY: Record<AnnouncementAudienceKey, string> = {
    ToParents: 'app:ann.audienceShort.parents', ToPlayers: 'app:ann.audienceShort.players', ToCoaches: 'app:ann.audienceShort.coaches',
    ToBoard: 'app:ann.audienceShort.board',
};

/** A page's way back through its own pages (inner levels): one level up, or out of the screen. */
export const levelBack = <T>(steps: readonly T[]): T[] | 'close' => (steps.length > 0 ? steps.slice(0, -1) : 'close');

// ── Obavijest ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The answer (A 173): "❗ Roditeljski sastanak" and "NK Primjer · Ana Horvat, trener · 13.11. 14:05". */
export const announcementAnswer = (a: Announcement, t: Tr): { value: string; line: string } => ({
    value: `${a.IsImportant === 1 ? '❗ ' : ''}${a.Title}`,
    line: `${a.ClubName} · ${authorLine(a.AuthorName, a.AuthorRole, t)} · ${annWhen(a.SentAt)}`,
});

/** "Obavijest je povukao/la …, …. Razlog: …" (A 173), or null while it stands. */
export const withdrawnLine = (a: Announcement, t: Tr): string | null => (a.WithdrawnAt
    ? `${t('ann.withdrawnBy', { who: a.WithdrawnByName, when: annWhen(a.WithdrawnAt) })}${a.WithdrawReason ? ` ${t('ann.reason', { reason: a.WithdrawReason })}` : ''}`
    : null);

/** "✎ Ispravljeno 14.11. 09:10" (A 173), or null. */
export const correctedLine = (a: Announcement, t: Tr): string | null => (a.CorrectedAt ? `✎ ${t('ann.corrected', { when: annWhen(a.CorrectedAt) })}` : null);

/**
 * Za and Dobili ste je kao (A 174) as Facts: the targets' names (or the scope's words) and the audiences ("U11 · Roditelji i
 * pratnja, Igrači"); how I am in the audience only for a recipient the API names a way for ("roditelj · Luka" as before).
 */
export const announcementFacts = (d: AnnouncementDetail, t: Tr): [string, string][] => {
    const a = d.announcement;
    if (!a) return [];
    const to = d.targets.length ? d.targets.map((x) => x.Name ?? '').join(', ') : t(ANN_SCOPE_KEY[a.Scope] ?? '');
    const who = AUDIENCES.filter((k) => a[k] === 1).map((k) => t(ANN_AUDIENCE_KEY[k])).join(', ');
    const items: [string, string][] = [[t('ann.forLabel'), `${to} · ${who}`]];
    if (d.my.IsRecipient === 1 && d.my.Via.length > 0) items.push([t('ann.youAsLabel'), viaLine(d.my.Via, t)]);
    return items;
};

/** Obavijest's Više rows. */
export type AnnouncementMore = 'edits' | 'seen' | 'correct' | 'withdraw';

/**
 * Više (A 175–177), for exactly whom the old cards showed them: Prije ispravka (n) when the API sent edits; Tko je pročitao when
 * it sent the counts (only to `my.CanSeeSeen`: the author, the president, the secretary); Ispravi and Povuci obavijest for
 * `my.CanManage` (the author, PR, SE), as the old card (also on a withdrawn one: the API answers that).
 */
export const announcementMore = (d: AnnouncementDetail): AnnouncementMore[] => [
    ...(d.edits.length > 0 ? ['edits' as const] : []),
    ...(d.counts ? ['seen' as const] : []),
    ...(d.my.CanManage === 1 ? ['correct' as const, 'withdraw' as const] : []),
];

/** Tko je pročitao's value: "Otvorilo 12 od 14". */
export const seenValue = (c: { Seen: number; Recipients: number }, t: Tr): string => t('ann.seenValue', { n: c.Seen, of: c.Recipients });

/**
 * One person on Tko je pročitao (A 176), as the old list: ✓ / ○ and the name ("bez aplikacije" for a contact), how they are in
 * the audience, "Otvoreno …" (in the good tone) or the mail's state in words. Names and relations only, NEVER a contact.
 */
export const seenPerson = (p: AnnouncementSeenByRow, t: Tr): { title: string; kinds: string; state: string; tone: ToneKind | null } => ({
    title: `${p.SeenAt ? '✓ ' : '○ '}${p.Name || t('ann.noName')}${p.Kind === 'contact' ? ` (${t('ann.noApp')})` : ''}`,
    kinds: `${recipientKinds(p.Kinds).map((k) => t(ANN_KIND_KEY[k])).join(', ')}${p.Via.length ? ` · ${viaLine(p.Via, t)}` : ''}`,
    state: p.SeenAt ? t('ann.openedAt', { when: annWhen(p.SeenAt) }) : t(ANN_MAIL_KEY[p.MailState]),
    tone: p.SeenAt ? 'good' : null,
});

// ── Obavijesti kluba ──────────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * The answer (A 178): "Obavijesti: 12" and, where the club may not send (`access.CanWrite` ≠ 1), "Klub je u pripremi: …" as its
 * line; ＋ Nova obavijest is the bottom button only with `CanWrite`, as before.
 */
export const clubListAnswer = (d: ClubAnnouncementsList, t: Tr): { value: string; line: string | null; canWrite: boolean } => ({
    value: t('ann.clubCount', { n: d.total }),
    line: d.access.CanWrite === 1 ? null : t('ann.setupNote'),
    canWrite: d.access.CanWrite === 1,
});

/**
 * A row (A 178): the title with 📎, the state's words first so they are never cut ("ispravljeno · povučeno · otvorilo 12/14"),
 * then the targets, the author and when; "❗ Važno" on the right in the danger tone. A withdrawn one is no longer dimmed (its
 * word says it, and a dimmed Row takes no tap).
 */
export const clubAnnouncementRow = (a: ClubAnnouncementRow, t: Tr): { title: string; line: string; value: string | null; valueTone: ToneKind | null } => ({
    title: `${a.Title}${a.Files > 0 ? ' 📎' : ''}`,
    line: [a.CorrectedAt ? t('ann.correctedShort') : '', a.WithdrawnAt ? t('ann.withdrawnShort') : '', t('ann.seenShort', { n: a.Seen, of: a.Recipients }),
        a.Targets ?? '', a.AuthorName, annWhen(a.SentAt)].filter(Boolean).join(' · '),
    value: a.IsImportant === 1 ? `❗ ${t('home.important')}` : null,
    valueTone: a.IsImportant === 1 ? 'bad' : null,
});

// ── Nova obavijest ────────────────────────────────────────────────────────────────────────────────────────────────────────

/** The form's audience and "Važno", as the old form held them. */
export interface AudienceState {
    scope: AnnouncementScope;
    sectionIDs: number[];
    groupIDs: number[];
    to: Record<AnnouncementAudienceKey, boolean>;
    important: boolean;
}

/** Before the options come: groups, none chosen, Roditelji i pratnja on (the old form's first state). */
export const emptyAudience = (): AudienceState => ({
    scope: 'groups', sectionIDs: [], groupIDs: [], to: { ToParents: true, ToPlayers: false, ToCoaches: false, ToBoard: false }, important: false,
});

/** When the options come (A 181), as before: the whole club where the API offers it, else a coach's only group preselected. */
export const prefillAudience = (s: AudienceState, opts: AnnouncementOptions): AudienceState => {
    if (opts.access.Scopes.includes('club')) return { ...s, scope: 'club' };
    if (opts.groups.length === 1) return { ...s, groupIDs: [opts.groups[0].GroupID] };
    return s;
};

/** The scopes the API offers ("club,sections,groups" or a coach's "groups"). The Segment shows only with more than one. */
export const scopesOf = (opts: AnnouncementOptions | null): AnnouncementScope[] => (opts?.access.Scopes ?? 'groups').split(',') as AnnouncementScope[];

/** The audiences offered: Uprava only with `MayBoard` (A 181). */
export const shownAudiences = (opts: AnnouncementOptions): AnnouncementAudienceKey[] => AUDIENCES.filter((k) => k !== 'ToBoard' || opts.access.MayBoard === 1);

/** A section or a group chosen, or not (the old chips' toggle). */
export const toggleID = (list: readonly number[], id: number): number[] => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

/** No section or group chosen for that scope. */
export const scopeEmpty = (s: AudienceState): boolean => (s.scope === 'sections' && s.sectionIDs.length === 0) || (s.scope === 'groups' && s.groupIDs.length === 0);

/** No audience switched on. */
export const nobody = (s: AudienceState): boolean => !AUDIENCES.some((k) => s.to[k]);

/** What the preview and the send get: the old form's object, field for field. */
export const audienceOf = (s: AudienceState): AnnouncementAudience => ({
    Scope: s.scope, SectionIDs: s.sectionIDs, GroupIDs: s.groupIDs, Important: s.important ? 1 : 0,
    ToParents: s.to.ToParents ? 1 : 0, ToPlayers: s.to.ToPlayers ? 1 : 0, ToCoaches: s.to.ToCoaches ? 1 : 0, ToBoard: s.to.ToBoard ? 1 : 0,
});

/** The live preview is asked for (300 ms after the last change, as before) only for a new one with an audience. */
export const previewWanted = (correcting: boolean, opts: AnnouncementOptions | null, s: AudienceState): boolean =>
    !correcting && !!opts && !scopeEmpty(s) && !nobody(s);

/**
 * Why Pošalji / Spremi ispravak is off (A 182), in the old order and words; null = it may go. The title (3 characters), the text;
 * a correction needs nothing else; then a section or group, an audience, the API's SendCode (the club in setup, paused, closed),
 * nobody in the audience.
 */
export const blockedReason = (title: string, body: string, correcting: boolean, s: AudienceState, preview: AnnouncementPreview | null, t: Tr): string | null => {
    if (title.trim().length < ANNOUNCEMENT_LIMITS.titleMin) return t('ann.form.needTitle');
    if (body.trim().length === 0) return t('ann.form.needBody');
    if (correcting) return null;
    if (scopeEmpty(s)) return t('ann.form.needScope');
    if (nobody(s)) return t('ann.form.needAudience');
    if (preview && preview.SendCode !== 0) return t(`translation:errorcode.${String(preview.SendCode)}`);
    if (preview && preview.People === 0) return t('ann.form.nobody');
    return null;
};

/**
 * The Kome row's value (§2): where ("Cijeli klub", the chosen sections or groups by name, in the API's order), who ("roditelji,
 * igrači") and, once the preview came, how many ("14 osoba"): "U11 · roditelji · 14 osoba". Nothing chosen says so.
 */
export const komeValue = (opts: AnnouncementOptions, s: AudienceState, preview: AnnouncementPreview | null, t: Tr): string => {
    const where = s.scope === 'club' ? t(ANN_SCOPE_KEY.club)
        : s.scope === 'sections' ? opts.sections.filter((x) => s.sectionIDs.includes(x.SectionID)).map((x) => x.Sport).join(', ')
            : opts.groups.filter((g) => s.groupIDs.includes(g.GroupID)).map((g) => g.Name).join(', ');
    const who = AUDIENCES.filter((k) => s.to[k]).map((k) => t(ANN_AUDIENCE_SHORT_KEY[k])).join(', ');
    const n = preview && !scopeEmpty(s) && !nobody(s) ? t('ann.form.people', { n: preview.People }) : null;
    return [where || t('ann.form.noneChosen'), who || t('ann.form.noneChosen'), n].filter(Boolean).join(' · ');
};

/** The preview's two lines (A 181): how many, and the channels (push, mail, off, no e-mail, contacts without the app). */
export const previewLines = (p: AnnouncementPreview, t: Tr): [string, string] => [
    t('ann.form.reach', { n: p.People }),
    t('ann.form.reachChannels', { push: p.Push, mails: p.Mails, off: p.MailOff, none: p.NoEmail, contacts: p.Contacts }),
];

/** Slike's value: "2 od 5". */
export const photosValue = (n: number, t: Tr): string => t('ann.form.photosCount', { n, max: ANNOUNCEMENT_LIMITS.files });

/** Picked pictures added to the list, at most five (as before). */
export const withPicked = <P>(list: readonly P[], picked: readonly P[]): P[] => [...list, ...picked].slice(0, ANNOUNCEMENT_LIMITS.files);

/** How many more may be picked. */
export const photosLeft = (n: number): number => Math.max(0, ANNOUNCEMENT_LIMITS.files - n);

/** One picture taken off (its row's Ukloni; a draft's line, so it does not ask). */
export const withoutPhoto = <P>(list: readonly P[], i: number): P[] => list.filter((_, j) => j !== i);

/**
 * Leaving asks (§2: "leaving with a title or a text asks"): something typed that the page did not start with (a correction starts
 * with the announcement's own), or a picture picked; else the screen closes. Nothing asks while a send runs (Natrag waits).
 */
export const leaveAsks = (start: { title: string; body: string }, now: { title: string; body: string; photos: number }): boolean =>
    now.title !== start.title || now.body !== start.body || now.photos > 0;

/** Što je ovo? of Nova obavijest: "PDF-ove dodajete u konzoli." (A 180); a correction has none (its note stays on its page). */
export const formWhatIs = (correcting: boolean): readonly string[] => (correcting ? [] : ['app:ann.form.pdfInConsole']);

/** Što je ovo? of Kome?: the audience's hint, a coach's ("only your groups") or the board's (A 181). */
export const audienceWhatIs = (opts: AnnouncementOptions): readonly string[] => [opts.access.Scopes === 'groups' ? 'app:ann.form.coachHint' : 'app:ann.form.audienceHint'];
