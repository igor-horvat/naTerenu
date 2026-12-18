import type { AnnouncementMailState, AnnouncementRecipientKind, AnnouncementVia } from '@library/services/clubAnnouncementsService';
import { dateLocale } from './dateLocale';

/** A translator: react-i18next's `t` (the screens) or a test's lookup. */
type Tr = (key: string, options?: Record<string, unknown>) => string;

/** The club's announcements' words in the app (task 19): spelled out, so the code scan sees every key. */
export const ANN_KIND_KEY: Record<AnnouncementRecipientKind, string> = {
    parent: 'app:ann.kind.parent', helper: 'app:ann.kind.helper', player: 'app:ann.kind.player', coach: 'app:ann.kind.coach',
    board: 'app:ann.kind.board', contact: 'app:ann.kind.contact',
};
export const ANN_MAIL_KEY: Record<AnnouncementMailState, string> = {
    off: 'app:ann.mail.off', noEmail: 'app:ann.mail.noEmail', queued: 'app:ann.mail.queued', sending: 'app:ann.mail.queued', sent: 'app:ann.mail.sent',
    failed: 'app:ann.mail.failed', dropped: 'app:ann.mail.dropped',
};
export const ANN_ROLE_KEY: Record<string, string> = {
    president: 'app:ann.role.president', secretary: 'app:ann.role.secretary', coach: 'app:ann.role.coach', team_manager: 'app:ann.role.team_manager',
};
export const ANN_RELATION_KEY: Record<string, string> = {
    mother: 'app:ann.relation.mother', father: 'app:ann.relation.father', legal_guardian: 'app:ann.relation.legal_guardian',
    grandmother: 'app:ann.relation.grandmother', grandfather: 'app:ann.relation.grandfather', other: 'app:ann.relation.other', self: 'app:ann.relation.self',
};
export const ANN_SCOPE_KEY: Record<string, string> = { club: 'app:ann.scope.club', sections: 'app:ann.scope.sections', groups: 'app:ann.scope.groups' };
export const ANN_AUDIENCE_KEY: Record<'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard', string> = {
    ToParents: 'app:ann.audience.parents', ToPlayers: 'app:ann.audience.players', ToCoaches: 'app:ann.audience.coaches', ToBoard: 'app:ann.audience.board',
};
export const ANN_AUDIENCE_HINT_KEY: Record<'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard', string> = {
    ToParents: 'app:ann.audience.parentsHint', ToPlayers: 'app:ann.audience.playersHint', ToCoaches: 'app:ann.audience.coachesHint', ToBoard: 'app:ann.audience.boardHint',
};

/** "13.11. 14:05" (this year) or "13.11.2025. 14:05". */
export const annWhen = (v: string | null | undefined): string => {
    if (!v) return '';
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return '';
    const sameYear = d.getFullYear() === new Date().getFullYear();
    return d.toLocaleString(dateLocale(), { day: 'numeric', month: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' });
};

/** "mama · Luka Horvat" -- how somebody is in the audience (never a contact). */
export const viaLine = (via: AnnouncementVia[], t: Tr): string =>
    via.map((v) => `${ANN_RELATION_KEY[v.Relation] ? t(ANN_RELATION_KEY[v.Relation]) : v.Relation} · ${v.Name}`).join(', ');

/** "Tanja Tajnić, tajnik" */
export const authorLine = (name: string, role: string, t: Tr): string => `${name}${ANN_ROLE_KEY[role] ? `, ${t(ANN_ROLE_KEY[role])}` : ''}`;
