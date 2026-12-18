import React from 'react';
import { useTranslation } from 'react-i18next';
import type { AnnouncementMailState, AnnouncementRecipientKind, AnnouncementScope, AnnouncementVia } from '@library/services/clubAnnouncementsService';
import { Badge } from '@/components/ui';

/**
 * The club's announcements in the console (task 19): the key maps (spelled out, so the code scan sees every key) and the small
 * pieces the three screens share.
 */
export const SCOPE_KEY: Record<AnnouncementScope, string> = { club: 'clubAnn.scope.club', sections: 'clubAnn.scope.sections', groups: 'clubAnn.scope.groups' };
export const AUDIENCE_KEY: Record<'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard', string> = {
    ToParents: 'clubAnn.audience.parents', ToPlayers: 'clubAnn.audience.players', ToCoaches: 'clubAnn.audience.coaches', ToBoard: 'clubAnn.audience.board',
};
export const AUDIENCE_HINT_KEY: Record<'ToParents' | 'ToPlayers' | 'ToCoaches' | 'ToBoard', string> = {
    ToParents: 'clubAnn.audience.parentsHint', ToPlayers: 'clubAnn.audience.playersHint', ToCoaches: 'clubAnn.audience.coachesHint', ToBoard: 'clubAnn.audience.boardHint',
};
export const KIND_KEY: Record<AnnouncementRecipientKind, string> = {
    parent: 'clubAnn.kind.parent', helper: 'clubAnn.kind.helper', player: 'clubAnn.kind.player', coach: 'clubAnn.kind.coach', board: 'clubAnn.kind.board',
    contact: 'clubAnn.kind.contact',
};
export const MAIL_KEY: Record<AnnouncementMailState, string> = {
    off: 'clubAnn.mail.off', noEmail: 'clubAnn.mail.noEmail', queued: 'clubAnn.mail.queued', sending: 'clubAnn.mail.queued', sent: 'clubAnn.mail.sent',
    failed: 'clubAnn.mail.failed', dropped: 'clubAnn.mail.dropped',
};
export const ROLE_KEY: Record<string, string> = {
    president: 'clubAnn.role.president', secretary: 'clubAnn.role.secretary', coach: 'clubAnn.role.coach', team_manager: 'clubAnn.role.team_manager',
};
export const RELATION_KEY: Record<string, string> = {
    mother: 'clubAnn.relation.mother', father: 'clubAnn.relation.father', legal_guardian: 'clubAnn.relation.legal_guardian',
    grandmother: 'clubAnn.relation.grandmother', grandfather: 'clubAnn.relation.grandfather', other: 'clubAnn.relation.other', self: 'clubAnn.relation.self',
};

/** "mama · Luka Horvat, baka · Ema Kovač" -- how a person is in the audience, never a contact. */
export const ViaText: React.FC<{ via: AnnouncementVia[] }> = ({ via }) => {
    const { t } = useTranslation('srv');
    if (via.length === 0) return null;
    return <>{via.map((v) => `${RELATION_KEY[v.Relation] ? t(RELATION_KEY[v.Relation]) : v.Relation} · ${v.Name}`).join(', ')}</>;
};

export const AnnouncementMarks: React.FC<{ important: number; corrected: string | null; withdrawn: string | null; when: (v: unknown) => string }> = ({ important, corrected, withdrawn, when }) => {
    const { t } = useTranslation('srv');
    return (
        <>
            {important === 1 ? <> <Badge tone="danger">{t('clubAnn.important')}</Badge></> : null}
            {corrected ? <> <Badge tone="warning" title={when(corrected)}>{t('clubAnn.corrected', { when: when(corrected) })}</Badge></> : null}
            {withdrawn ? <> <Badge tone="neutral" title={when(withdrawn)}>{t('clubAnn.withdrawn', { when: when(withdrawn) })}</Badge></> : null}
        </>
    );
};
