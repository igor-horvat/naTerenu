import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useClubsService } from '@library/services/clubsService';
import { useHeaderTools } from '@/components/AppShell';
import { Notice } from '@/components/ui';
import { useClub } from '@/providers/ClubProvider';
import { ChecklistPanel } from '@/components/ChecklistPanel';

/**
 * Pokretanje kluba (PLAN §3.1; task 07): the board's onboarding checklist for the club picked in the header, with
 * "go active" for the president. Where each line is done: club data, sports, places, the IBAN and the safeguarding
 * contact in Postavke kluba; the board in Uloge; the DPA is ours (our admin records it).
 */
export const OnboardingScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { club, access, reload: reloadClubs } = useClub();
    const svc = useClubsService();
    const [key, setKey] = useState(0);
    const clubID = club?.ClubID ?? 0;

    useHeaderTools(t('menu.onboarding'), [
        { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: () => setKey((k) => k + 1) },
    ], [t], club?.ShortName);

    if (!club) return <div className="page"><Notice kind="info">{t('clubCommon.noClub')}</Notice></div>;
    return (
        <div className="page" data-testid="club-onboarding">
            <ChecklistPanel
                clubName={club.ShortName}
                reloadKey={`${String(clubID)}-${String(key)}`}
                load={() => svc.checklist(clubID)}
                goActive={() => svc.goActive(clubID)}
                onChanged={() => { void reloadClubs(); }}
                previewPath={access.president || access.secretary ? '/club/members/invites' : undefined}
            />
            <p className="panel__hint">
                {t('checklist.where')}{' '}
                {access.president ? <Link to="/club/settings">{t('menu.settings')}</Link> : null}
                {access.president ? ' · ' : ''}
                {access.president || access.secretary ? <Link to="/club/roles">{t('menu.roles')}</Link> : null}
                {access.president || access.secretary ? <> · <Link to="/club/groups">{t('menu.groups')}</Link> · <Link to="/club/members">{t('menu.members')}</Link></> : null}
            </p>
        </div>
    );
};
