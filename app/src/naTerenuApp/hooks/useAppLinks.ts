import { useCallback, useEffect, useRef } from 'react';
import { Linking, Platform } from 'react-native';
import { appAlert } from '@library/utils/appAlert';
import { useTranslation } from 'react-i18next';
import { useInvitesService } from '@library/services/invitesService';

import configEnv from '../environment/configEnv';
import { parseAppLink, type AppLink } from '../utils/appLinks';
import type { NavScreen } from '../stores/useAppNavigationStore';
import { RELATION_KEY, ROLE_KEY } from '../utils/labels';
import { useClubs } from './useClubs';
import { usePersons } from './usePersons';
import { usePersonsStore } from '../stores/usePersonsStore';

/**
 * Links that open the app (mounted once, in App.tsx): a link that launched it and links that
 * arrive while it runs (utils/appLinks.ts).
 *
 *   invite/<token>   an invitation from the site's /invite page: who invites to what, then
 *                    "Prihvati" -> POST /invites/:token/accept (only the account whose verified
 *                    e-mail is the invitation's; the API says so otherwise). A club role, a
 *                    guardian link or a child's own account. A CLUB'S invitation to a member
 *                    record (Kind member, task 10) is not accepted from a dialog: it asks who I
 *                    am (mama / tata / skrbnik, the same child?), so "Moja djeca" opens with its
 *                    card (components/ClubInvites) -- it waits there for the invited e-mail's account.
 *   k/<slug>/upis    a club's sign-up form, p/<code> a claim code (the app's scheme, or the app
 *                    host's https links through universal links / App Links, appLinks.js):
 *                    `openScreen` (App.tsx requireAccount) shows the form at once, signed in or
 *                    not, and the claim after sign-in.
 *
 * Signed out, an invitation waits until somebody signs in. The web build reads its address
 * instead (navigation/webRoutes.ts, webHistory.ts; task 06).
 */
export function useAppLinks(isAuthenticated: boolean, openScreen: (screen: NavScreen) => void): void {
    const { t } = useTranslation('app');
    const { read, accept } = useInvitesService();
    const { loadMine } = useClubs();
    const { loadPersons } = usePersons();
    const pending = useRef<AppLink | null>(null);
    const authed = useRef(isAuthenticated);
    authed.current = isAuthenticated;

    const openRef = useRef(openScreen);
    openRef.current = openScreen;

    const handleInvite = useCallback(async (token: string) => {
        const info = await read(token);
        if (!info.success || !info.data) {
            appAlert(t('invite.failed'), info.error ?? '');
            return;
        }
        const inv = info.data;
        if (inv.Kind === 'member') {
            await loadPersons();
            if (usePersonsStore.getState().clubInvites.length > 0) openRef.current({ screen: 'children' });
            else appAlert(t('invite.title'), t('invite.bodyMember', { club: inv.ClubName ?? '', member: inv.Children ?? '', email: inv.Email }));
            return;
        }
        const name = inv.InviterFirstName ?? '';
        const body = inv.Kind === 'club_role'
            ? t('invite.bodyClub', { role: t(ROLE_KEY[inv.Role ?? ''] ?? 'app:role.unknown'), club: inv.ClubName ?? '' })
            : inv.Kind === 'own_account'
                ? t('invite.bodyOwn', { name, child: inv.Children ?? '' })
                : t('invite.bodyGuardian', { name, children: inv.Children ?? '', relation: t(RELATION_KEY[inv.Relation ?? ''] ?? 'app:relation.other') });
        appAlert(t('invite.title'), body, [
            { text: t('invite.later'), style: 'cancel' },
            {
                text: t('invite.accept'), onPress: () => {
                    void (async () => {
                        const res = await accept(token);
                        if (!res.success) { appAlert(t('invite.failed'), res.error ?? ''); return; }
                        await Promise.all([loadMine(), loadPersons()]);
                        appAlert(t('invite.done'), t('invite.doneBody'));
                    })();
                },
            },
        ]);
        // read / accept are fresh closures every render; the calls never change.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [t, loadMine, loadPersons]);

    const handle = useCallback((link: AppLink) => {
        if (link.kind === 'screen') openRef.current(link.screen);
        else void handleInvite(link.token);
    }, [handleInvite]);

    const take = useCallback((url: string | null) => {
        const link = parseAppLink(url, configEnv().web.appUrl);
        if (!link) return;
        // A screen goes through requireAccount, which knows what may show signed out.
        if (authed.current || link.kind === 'screen') handle(link);
        else pending.current = link;
    }, [handle]);

    useEffect(() => {
        if (Platform.OS === 'web') return;
        void Linking.getInitialURL().then(take).catch(() => {});
        const sub = Linking.addEventListener('url', ({ url }) => take(url));
        return () => sub.remove();
    }, [take]);

    // Signed in after opening the link: now it can be shown.
    useEffect(() => {
        if (isAuthenticated && pending.current) {
            const link = pending.current;
            pending.current = null;
            handle(link);
        }
    }, [isAuthenticated, handle]);
}
