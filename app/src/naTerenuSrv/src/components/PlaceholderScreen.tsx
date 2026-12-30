import React from 'react';
import { useTranslation } from 'react-i18next';
import { useHeaderTools } from '@/components/AppShell';
import { Notice, Panel } from '@/components/ui';
import { MENU, menuLabelKey } from '@/navigation/menu';
import { useClub } from '@/providers/ClubProvider';

/**
 * A menu item a later build task fills (PLAN §2.5, §11): its title, what it will hold, and the task that builds it.
 * The menu shows it on purpose, so the board and our admin see the whole console from day one. Both builds' routers name it
 * (task 75 moved it to components/), each for its own menu's entries.
 */
export const PlaceholderScreen: React.FC<{ entryKey: string }> = ({ entryKey }) => {
    const { t } = useTranslation('srv');
    const { club } = useClub();
    const entry = MENU.find((e) => e.key === entryKey);
    const title = entry ? t(menuLabelKey(entry)) : entryKey;

    useHeaderTools(title, [], [title], entry?.audience === 'club' && club ? club.ShortName : undefined);

    return (
        <div className="page placeholder" data-testid={`placeholder-${entryKey}`}>
            <Panel title={title}>
                <p className="placeholder__task">{t('placeholder.comesWith', { task: entry?.task ?? '?' })}</p>
                <p>{t(`placeholder.what.${entryKey}`)}</p>
                <Notice kind="info">{t('placeholder.note')}</Notice>
            </Panel>
        </div>
    );
};
