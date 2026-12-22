import React, { useCallback, useEffect, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { BottomButton } from '../../components/BottomButton';
import { ClubInvitePage, ClubInviteTiles } from '../../components/ClubInvites';
import { MoreGroup } from '../../components/MoreGroup';
import { SignupRequestPage, signupDayText, useMySignupRequests } from '../../components/MySignupRequests';
import { Page } from '../../components/Page';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { SwipeBackWrapper } from '../../components/SwipeBackWrapper';
import { Tile } from '../../components/Tile';
import { WhatIsRow } from '../../components/WhatIsRow';
import type { HelpArticleID } from '../../assets/helpContent';
import { useSizes } from '../../hooks/useSizes';
import { useTheme, useThemedStyles } from '../../providers/ThemeProvider';
import { useClubsStore } from '../../stores/useClubsStore';
import { useOfflineModeStore } from '../../stores/useOfflineModeStore';
import { useClubs, type OpenMode } from '../../hooks/useClubs';
import { useMembershipsStore } from '../../stores/useMembershipsStore';
import { useMemberships } from '../../hooks/useMemberships';
import { usePersons } from '../../hooks/usePersons';
import { useOnTopAgain } from '../../hooks/useOnTopAgain';
import { clubTile, clubsOffReasons, clubsWhatIs, joinSlug, membershipRow, membershipsByClub, signupRequestRow, clubSportsLine } from '../../utils/clubsView';
import { toneColors } from '../../utils/tone';
import type { WhatIsParams } from '../../utils/whatIsView';
import { makeStyles } from './styles';

/**
 * My clubs (☰ › Moji klubovi; PLAN §2.3): the clubs where I hold a CLUB ROLE, each with my roles there, the server's active club
 * said in words. It is also "Klub" mode's switcher: a pick is PUT /clubs/active -- remembered on the server, so a second device
 * opens the same club -- and then "Klub" mode opens there. A closed club is listed and cannot be opened (the API would refuse it,
 * 117003).
 *
 * Under them THE CLUBS OF MY PEOPLE (task 08's GET /members/mine, grouped by club in task 10): being a member or a parent is not a
 * club role. Each club with its people -- "Luka (U11)", "Ema (U9)" -- whose it is, a former member marked; a tap opens that
 * membership (screens/MembershipScreen). The clubs' invitations waiting for me (components/ClubInvites), my sign-up requests
 * (task 11, components/MySignupRequests), "Imam kod za povezivanje" (the claim, task 10), "Pridruži se drugom klubu" (task 25: the
 * club's address /k/<slug> or its short name -> the club's sign-up form) and "Prijavite klub" (task 07). There is no list of clubs
 * to browse: a club's public page is reached by its own link (PLAN §2.6).
 *
 * **Task 60 rebuilt it for one hand** (docs/LAYOUT-ONE-HAND.md §2 "Moji klubovi, Kod za povezivanje, Prijava kluba, the
 * invitations", Appendix A.24 items 234–237, A.3 item 36, A.22 item 223; its rules utils/clubsView.ts), every page an inner level:
 *   the page     the invitations as TILES → each one's page (Ja sam, Je li to isto dijete?, Odbijte · Prihvatite; Odbijte asks);
 *                each club with a role A TILE THAT ACTS ("✓ Odabran", its status in words; off exactly when it was, now with its
 *                reason above the tiles: it was silently off); **Klubovi vas i vaše djece** a row per membership by club; **Moji
 *                zahtjevi za upis** a row per request → its page (Vaš odgovor klubu, Otvorite članstvo, Povucite zahtjev asking);
 *                **Više**: Imam kod za povezivanje, Pridruži se drugom klubu → its page, Prijavite klub; Što je ovo?: the lead,
 *                the foot, the memberships' hint. A failed read says so with a retry row (it was silent).
 * Who sees what is the API's, as before: the role clubs from GET /clubs, the memberships by level, an invitation its addressee,
 * the sign-up requests their sender.
 */
interface ClubsScreenProps {
    onClose: () => void;
    /** The switcher's pick: "Klub" mode opened there (its first tab, this screen gone). */
    onOpenMode: OpenMode;
    /** "Pridruži se drugom klubu": that club's sign-up form. */
    onOpenSignupForm: (slug: string) => void;
    onOpenMembership: (memberID: number) => void;
    /** "Imam kod za povezivanje": the claim by code, starting clean. */
    onOpenClaim: () => void;
    /** "Prijavite klub". */
    onOpenClubRequest: () => void;
    /** Što je ovo? (AppContent's `onOpenWhatIs`). */
    onOpenWhatIs: (params: WhatIsParams) => void;
    onOpenHelp: (articleId?: HelpArticleID) => void;
}

/** The screen's inner levels, over the page. */
type Level =
    | { kind: 'invite'; inviteID: number }
    | { kind: 'request'; requestID: number }
    | { kind: 'join' };

export default function ClubsScreen({
    onClose, onOpenMode, onOpenSignupForm, onOpenMembership, onOpenClaim, onOpenClubRequest, onOpenWhatIs, onOpenHelp,
}: ClubsScreenProps) {
    const { t, i18n } = useTranslation('app');
    const styles = useThemedStyles(makeStyles);
    const { colors } = useTheme();
    const sizes = useSizes();
    const clubs = useClubsStore((s) => s.clubs);
    const activeClubID = useClubsStore((s) => s.activeClubID);
    const clubSports = useClubsStore((s) => s.sports);
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const { loadMine, switchClub } = useClubs();
    const memberships = useMembershipsStore((s) => s.memberships);
    const { loadMemberships } = useMemberships();
    const { loadPersons } = usePersons();
    const [busy, setBusy] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [refreshing, setRefreshing] = useState(false);
    const [loadFailed, setLoadFailed] = useState(false);
    const [levels, setLevels] = useState<Level[]>([]);
    const [joinText, setJoinText] = useState('');
    const [joinError, setJoinError] = useState<string | null>(null);
    // On top again (task 40, weAndMe's 41): Moji klubovi stayed mounted under the club's sign-up form or a
    // membership, so it is where it was left; my sign-up requests are read in quietly (one sent there shows).
    const [backCount, setBackCount] = useState(0);
    useOnTopAgain(() => setBackCount((n) => n + 1));
    // Task 11: my sign-up requests and where each stands (read with the screen, on top again and on the socket's bump).
    const requests = useMySignupRequests(backCount);

    // A fresh list when the screen opens: a role given or taken since, a switch made elsewhere.
    // The clubs' invitations come with my people. A failed read now says so (it was silent).
    const loadAll = useCallback(async () => {
        const [c, m, p] = await Promise.all([loadMine(), loadMemberships(), loadPersons()]);
        setLoadFailed(!c || !m || !p);
    }, [loadMine, loadMemberships, loadPersons]);
    useEffect(() => { void loadAll(); }, [loadAll]);

    const push = (l: Level) => { setError(null); setLevels((x) => [...x, l]); };
    const back = () => {
        if (levels.length === 0) { onClose(); return; }
        setLevels((x) => x.slice(0, -1));
    };

    const pick = async (clubID: number) => {
        setBusy(clubID);
        setError(null);
        const r = await switchClub(clubID, onOpenMode);
        setBusy(null);
        if (!r.ok) setError(r.error || t('klub.switchFailed'));
        // switchClub opened "Klub" mode with an empty stack: this screen is gone.
    };

    // "Pridruži se drugom klubu": the club's /k/<slug> address (or the slug itself) -> its sign-up form
    const join = () => {
        const slug = joinSlug(joinText);
        if (!slug) { setJoinError(t('clubs.joinInvalid')); return; }
        setJoinError(null);
        onOpenSignupForm(slug);
    };

    const header = (title: string) => <ScreenHeader title={title} back={{ label: t('common.back'), onPress: back }} />;
    const byClub = membershipsByClub(memberships);
    const rows = requests.rows ?? [];

    // ── the page ──────────────────────────────────────────────────────────────────────────────────────────────────────────
    const listLevel = (
        <View style={styles.container} testID="clubs-screen">
            <Page
                header={header(t('clubs.title'))}
                refreshing={refreshing}
                onRefresh={() => {
                    setRefreshing(true);
                    void Promise.all([loadAll(), requests.load()]).finally(() => setRefreshing(false));
                }}
            >
                {loadFailed ? (
                    <Row title={t('clubs.loadFailed')} line={t('schedule.retry')} wrap onPress={() => { setLoadFailed(false); void loadAll(); }} testID="clubs-load-error" />
                ) : null}
                <ClubInviteTiles onOpen={(inviteID) => push({ kind: 'invite', inviteID })} />

                {clubs.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="clubs-roles">
                        {clubsOffReasons(clubs, isOffline).map((k) => <Text key={k} style={styles.line} testID="clubs-off">{t(k)}</Text>)}
                        {clubs.map((c) => {
                            const v = clubTile(c, { activeClubID, offline: isOffline, busyID: busy, sports: clubSportsLine(clubSports, c.ClubID, i18n.language) }, t);
                            return (
                                <Tile key={c.ClubID} label={v.label} value={v.value} context={v.context} busy={v.busy} disabled={v.disabled}
                                    onPress={() => { void pick(c.ClubID); }} testID={`club-${c.ClubID}`} />
                            );
                        })}
                        {error ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="clubs-error">{error}</Text> : null}
                    </View>
                ) : null}

                <View style={[styles.group, { gap: sizes.gap }]} testID="memberships">
                    <Text style={styles.heading} accessibilityRole="header">{t('memberships.title')}</Text>
                    {memberships.length === 0 ? <Text style={styles.line} testID="memberships-empty">{t('clubs.memberNote')}</Text> : null}
                    {byClub.map((club) => (
                        <View key={club.ClubID} style={[styles.group, { gap: sizes.gap }]} testID={`member-club-${club.ClubID}`}>
                            <Text style={styles.clubName}>{club.ClubName}</Text>
                            {clubSportsLine(clubSports, club.ClubID, i18n.language) ? (
                                <Text style={styles.line} testID={`member-club-sports-${club.ClubID}`}>{clubSportsLine(clubSports, club.ClubID, i18n.language)}</Text>
                            ) : null}
                            {club.members.map((m) => {
                                const r = membershipRow(m, t);
                                return <Row key={m.MemberID} title={r.title} line={r.line} value={r.value} onPress={() => onOpenMembership(m.MemberID)} testID={`membership-row-${m.MemberID}`} />;
                            })}
                        </View>
                    ))}
                </View>

                {requests.failed || rows.length > 0 ? (
                    <View style={[styles.group, { gap: sizes.gap }]} testID="signup-requests">
                        <Text style={styles.heading} accessibilityRole="header">{t('signup.mine.title')}</Text>
                        {requests.failed ? (
                            <Row title={t('signup.mine.loadFailed')} line={t('schedule.retry')} wrap onPress={() => { void requests.load(); }} testID="signup-requests-load-error" />
                        ) : null}
                        {rows.map((r) => {
                            const v = signupRequestRow(r, t, signupDayText);
                            return (
                                <Row key={r.RequestID} title={v.title} line={v.line} wrap value={v.value} valueLine={v.valueLine} valueTone={v.tone} valueWrap strong={v.strong}
                                    onPress={() => push({ kind: 'request', requestID: r.RequestID })} testID={`signup-request-${r.RequestID}`} />
                            );
                        })}
                    </View>
                ) : null}

                <MoreGroup>
                    <Row icon="🔑" title={t('clubs.claim')} line={t('clubs.claimBody')} wrap onPress={onOpenClaim} testID="clubs-claimCode" />
                    <Row icon="➕" title={t('clubs.join')} line={t('clubs.joinBody')} wrap onPress={() => { setJoinError(null); push({ kind: 'join' }); }} testID="clubs-joinClub" />
                    <Row icon="📝" title={t('clubs.request')} line={t('clubs.requestBody')} wrap onPress={onOpenClubRequest} testID="clubs-clubRequest" />
                </MoreGroup>
                <WhatIsRow name="menu.clubs" texts={clubsWhatIs(clubs.length, memberships.length)} onOpenWhatIs={onOpenWhatIs} onOpenHelp={onOpenHelp} testID="clubs-what-is" />
            </Page>
        </View>
    );

    // ── the levels ────────────────────────────────────────────────────────────────────────────────────────────────────────
    const renderLevel = (l: Level): React.ReactNode => {
        switch (l.kind) {
            case 'invite':
                return <ClubInvitePage inviteID={l.inviteID} onBack={back} />;
            case 'request': {
                const r = rows.find((x) => x.RequestID === l.requestID);
                if (!r) return <Page header={header(t('signup.mine.title'))}>{null}</Page>;
                return <SignupRequestPage request={r} onBack={back} onChanged={requests.load} onOpenMembership={onOpenMembership} />;
            }
            case 'join':
                return (
                    <Page
                        header={header(t('clubs.join'))}
                        bottom={<BottomButton label={t('clubs.joinOpen')} disabled={!joinText.trim()} onPress={join} testID="clubs-join-open" />}
                        testID="clubs-join-page"
                    >
                        <Text style={styles.question} accessibilityRole="header">{t('clubs.joinQuestion')}</Text>
                        <Text style={styles.line}>{t('clubs.joinBody')}</Text>
                        <TextInput
                            style={[styles.input, { minHeight: sizes.heights.bottomButton }]} value={joinText}
                            onChangeText={(v) => { setJoinText(v); setJoinError(null); }} autoCapitalize="none" autoCorrect={false} autoFocus
                            placeholder={t('clubs.joinPlaceholder')} placeholderTextColor={colors.textSecondary} accessibilityLabel={t('clubs.joinQuestion')}
                            onSubmitEditing={join} testID="clubs-join-input"
                        />
                        {joinError ? <Text style={[styles.note, { color: toneColors(colors, 'bad').text }]} accessibilityLiveRegion="polite" testID="clubs-join-error">{joinError}</Text> : null}
                    </Page>
                );
        }
    };

    // The levels nest, so the swipe, Android's back, Esc and VoiceOver's Z go back one at a time (App's top layer carries the Z).
    const nest = (i: number): React.ReactNode => (
        <SwipeBackWrapper parent={<View style={styles.container}>{renderLevel(levels[i])}</View>} onBack={back}>
            {i < levels.length - 1 ? nest(i + 1) : null}
        </SwipeBackWrapper>
    );
    return (
        <SwipeBackWrapper parent={listLevel} onBack={back}>
            {levels.length > 0 ? nest(0) : null}
        </SwipeBackWrapper>
    );
}
