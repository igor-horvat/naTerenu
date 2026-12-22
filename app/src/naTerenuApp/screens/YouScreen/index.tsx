import React, { useState } from 'react';
import { Image, Linking, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@library/providers';
import { isBoardOf } from '@library/services/clubsService';
import { AppHeaderNav } from '../../components/AppHeaderNav';
import { AppFooterNav } from '../../components/AppFooterNav';
import { KlubBar } from '../../components/KlubBar';
import type { HeaderNavAction } from '../../components/AppHeaderNav';
import { Page } from '../../components/Page';
import { Tile } from '../../components/Tile';
import { Row } from '../../components/Row';
import { MoreGroup } from '../../components/MoreGroup';
import { WhatIsRow } from '../../components/WhatIsRow';
import { PrivateImage } from '../../components/PrivateImage';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';
import { menuScreen, type MenuItemDef } from '../../navigation/appTabs';
import { useAppNavigationStore } from '../../stores/useAppNavigationStore';
import { useAppModeStore } from '../../stores/useAppModeStore';
import { useClubsStore, klubClubs, activeClubOf, rolesOf } from '../../stores/useClubsStore';
import { usePersonsStore } from '../../stores/usePersonsStore';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useClubs } from '../../hooks/useClubs';
import { useSizes } from '../../hooks/useSizes';
import { useThemedStyles } from '../../providers/ThemeProvider';
import configEnv from '../../environment/configEnv';
import { ROLE_KEY } from '../../utils/labels';
import { accountCardView } from '../../utils/settingsView';
import { menuRowValue, menuView, modeTileView } from '../../utils/menuView';
import { menuItemShown } from '../../utils/featureGate';
import { makeStyles } from './styles';

/**
 * ☰ Izbornik, the Menu tab of both footers (PLAN §2.3; 'you' is its key). Task 48 rebuilt it for one hand
 * (docs/LAYOUT-ONE-HAND.md §2 "Izbornik"): rows where it had two columns of tiles. Top to bottom:
 *
 *   - THE ACCOUNT TILE: the photo or the initial, the name, the e-mail -> Profil (the header's 👤 and the Profil tile until
 *     task 48; Postavke' card opens Profil too);
 *   - THE MODE TILE, only for somebody with a club role in a club that is not closed (`klubClubs`), one tap, no question:
 *       "Moje"  "Klub: NK Primjer" (or "Klub: odaberite klub" -> Moji klubovi) -> "Klub" mode on Danas, a spinner while it
 *               switches, off offline with its line;
 *       "Klub"  "Natrag u Moje" (with the club and my roles) -> "Moje" on Početna (works offline), then the rows
 *               Promijeni klub (several clubs; off offline, as before) and Otvori konzolu ↗ (the board, `isBoardOf`);
 *   - THE ROWS OF MY ROLE (utils/menuView.ts places them; who sees a row is navigation/appTabs.ts `MOJE_MENU` / `KLUB_MENU`
 *     with each row's `roles`, as the grid read them): each a Row with the tile's description as its second line and, where
 *     the tile had a badge, its value in words ("Nepročitano: 3", "Poziva: 1");
 *   - Više: the paperwork (Privole, Odluke kluba, Posebno uvjerenje, Prijava kluba; Dužnici, Blagajna, Liječničke svjedodžbe,
 *     Obveze kluba, Odluke, Zaštita djece), each for exactly its roles of before;
 *   - Što je ovo?: the mode's hint and Kako: Način „Klub” (with a club role).
 *
 * A row opens the screen its row names (`menuScreen(item)`): weAndMe's one exception, its YouScreen's `pushScreen`
 * (stores/__tests__/navigationProps.test.ts names it). Everything else is a callback.
 */
export default function YouScreen({ activeTab, onTabPress, onOpenProfile, onOpenSettings, onOpenHelp, onOpenWhatIs, onOpenClubs, onOpenMode }: ScreenNavigationProps) {
    const { t } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { user } = useAuth();
    // The unread count, kept in the store (not navigation: rule 3 of task 45), for Obavijesti's value.
    const unread = useAppNavigationStore((s) => s.unreadNotificationsCount);
    const mode = useAppModeStore((s) => s.mode);
    const clubs = useClubsStore((s) => s.clubs);
    const activeClubID = useClubsStore((s) => s.activeClubID);
    const activeClub = useClubsStore((s) => activeClubOf(s));
    const children = usePersonsStore((s) => s.children);
    const invitesWaiting = usePersonsStore((s) => s.received.length);
    const memberships = useMembershipsStore((s) => s.memberships);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const { enterKlub, leaveKlub } = useClubs();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const mineKlub = klubClubs(clubs);
    // The server's active club when there is one, else the only one, else none named.
    const named = activeClub ?? (mineKlub.length === 1 ? mineKlub[0] : null);
    const features = useClubsStore((s) => s.features);
    const view = menuView(mode, rolesOf(activeClub), (m) => menuItemShown(m, { mode, activeClubID, features }));
    const tile = modeTileView({
        mode,
        klubClubs: mineKlub.length,
        named: named ? named.ShortName : null,
        activeClub: activeClub ? activeClub.ShortName : null,
        board: !!activeClub && isBoardOf(activeClub),
        offline: isOffline,
    });

    // Task 47 put the title on the left and the round buttons on the right; task 48: 👤 left for the account tile.
    const headerActions: HeaderNavAction[] = [
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'settings', label: t('menu.headerSettings'), icon: '⚙️' },
    ];

    // A row opens the screen its row names (navigation/appTabs.ts MOJE_MENU / KLUB_MENU `screen`): weAndMe's one exception,
    // its YouScreen's `pushScreen` (stores/__tests__/navigationProps.test.ts names it). Everything else is a callback.
    const open = (item: MenuItemDef) => {
        useAppNavigationStore.getState().pushScreen(menuScreen(item));
    };

    const goKlub = async () => {
        setBusy(true);
        setError(null);
        const r = await enterKlub(onOpenMode);
        setBusy(false);
        if (r === 'pick') onOpenClubs();
        else if (r === 'none') setError(t('klub.noRole'));
        else if (typeof r === 'object') setError(r.error || t('klub.switchFailed'));
    };

    // ── the account tile ─────────────────────────────────────────────────────────────────────────────────────────────────
    const account = accountCardView(user, { clubs, activeClubID }, children, memberships);
    const avatar = user?.avatar || null;
    const avatarBox = { width: sizes.heights.roundButton, height: sizes.heights.roundButton, borderRadius: sizes.heights.roundButton / 2 };
    const picture = avatar?.startsWith('/api/') ? <PrivateImage path={avatar} style={[styles.avatar, avatarBox]} />
        : avatar ? <Image source={{ uri: avatar }} style={[styles.avatar, avatarBox]} />
            : <View style={[styles.avatar, avatarBox]}><Text style={styles.avatarText}>{account.initial}</Text></View>;

    // ── the mode tile and its rows ───────────────────────────────────────────────────────────────────────────────────────
    const rolesWords = rolesOf(activeClub).map((r) => t(ROLE_KEY[r] ?? 'app:role.unknown')).join(', ');
    const renderMode = () => {
        if (!tile) return null;
        if (tile.kind === 'enter') {
            return (
                <View style={[styles.group, { gap: sizes.gap }]} testID="mode-card-moje">
                    <Tile
                        label={t('klub.mojeNow')}
                        value={tile.named ? t('klub.switchTo', { club: tile.named }) : t('klub.switchToPick')}
                        context={isOffline ? t('klub.offline') : error ?? t('menu.klubLine')}
                        onPress={() => { void goKlub(); }}
                        busy={busy}
                        disabled={tile.disabled}
                        testID="menu-klub-switch"
                    />
                </View>
            );
        }
        return (
            <View style={[styles.group, { gap: sizes.gap }]} testID="mode-card-klub">
                <Tile
                    label={t('klub.now')}
                    value={t('klub.backToMoje')}
                    context={[tile.club ?? t('klub.noClub'), rolesWords].filter(Boolean).join(' · ')}
                    onPress={() => leaveKlub(onOpenMode)}
                    testID="klub-leave"
                />
                {tile.change ? (
                    <Row title={t('klub.changeClub')} onPress={onOpenClubs} disabled={tile.change.disabled} testID="klub-change" />
                ) : null}
                {tile.console ? (
                    <Row title={t('klub.openConsole')} line={t('klub.consoleHint')} external
                        onPress={() => { void Linking.openURL(configEnv().web.srvUrl).catch(() => {}); }} testID="klub-console" />
                ) : null}
            </View>
        );
    };

    const renderRow = (item: MenuItemDef) => {
        const v = menuRowValue(item, { unread, invites: invitesWaiting });
        return (
            <Row
                key={item.key}
                icon={item.icon}
                title={t(item.labelKey)}
                line={t(item.descKey)}
                value={v ? t(v.key, v.vars) : null}
                onPress={() => open(item)}
                testID={`menu-${item.key}`}
            />
        );
    };

    return (
        <View style={styles.container} testID="menu-screen">
            <Page
                header={(
                    <>
                        <AppHeaderNav
                            title={t('menu.title')}
                            actions={headerActions}
                            onActionPress={(key) => {
                                if (key === 'help') onOpenHelp?.();
                                if (key === 'settings') onOpenSettings?.();
                            }}
                        />
                        {mode === 'klub' ? <KlubBar onOpenClubs={onOpenClubs} /> : null}
                    </>
                )}
                inTab
            >
                {view.account ? (
                    <Tile
                        label={t(view.account.labelKey)}
                        value={account.title}
                        context={account.subtitle}
                        picture={picture}
                        onPress={onOpenProfile}
                        accessibilityHint={t('settings.cardOpensProfile')}
                        testID={`menu-${view.account.key}`}
                    />
                ) : null}
                {renderMode()}
                {view.rows.map(renderRow)}
                <MoreGroup>{view.more.map(renderRow)}</MoreGroup>
                <WhatIsRow
                    name="menu.title"
                    texts={[
                        tile?.kind === 'enter' ? 'klub.mojeHint' : null,
                        tile?.kind === 'leave' ? 'klub.hint' : null,
                    ]}
                    article={tile ? 'klubMode' : null}
                    onOpenWhatIs={onOpenWhatIs}
                    onOpenHelp={onOpenHelp}
                    testID="menu-what-is"
                />
            </Page>
            <AppFooterNav activeKey={activeTab} onTabPress={(key) => onTabPress(key as TabName)} />
        </View>
    );
}
