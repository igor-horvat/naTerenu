// Import polyfills first to fix DOMException conflict
import './polyfills';

import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { View, ActivityIndicator, AccessibilityInfo, Animated, PanResponder, Dimensions, StyleSheet, BackHandler, AppState, Keyboard, Platform, useWindowDimensions } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { AllProviders, RealtimeProvider, reportUnauthorized, useAuth } from '@library/providers';
import { DialogScreen } from '@library/screens/DialogScreen';
import { AppDialogHost } from '@library/components/AppDialogHost';
import { makeBasicStyles } from '@library/stylesheets/basic';
import { isAnySwipeBackViewActive, dismissTopSwipeBackView } from '@library/components/SwipeBackView';
import { updateStoreName } from '@library/utils/storeLink';
import { subscribeAppDialogs } from '@library/utils/appAlert';
import { useCheckService } from '@library/services/checkService';

import { AppThemeProvider, useTheme, useThemedStyles } from './providers/ThemeProvider';
import HomeScreen from './screens/HomeScreen';
import YouScreen from './screens/YouScreen';
import MessagesScreen from './screens/MessagesScreen';
import ConcernScreen from './screens/ConcernScreen';
import KlubSafeguardingScreen from './screens/KlubSafeguardingScreen';
import { useChatStore } from './stores/useChatStore';
import SignInScreen from './screens/SignInScreen';
import SignupScreen from './screens/SignupScreen';
import ClaimScreen from './screens/ClaimScreen';
import ConsentsScreen from './screens/ConsentsScreen';
import FeesScreen from './screens/FeesScreen';
import SlipScreen from './screens/SlipScreen';
import KlubCashScreen from './screens/KlubCashScreen';
import KlubCashFamilyScreen from './screens/KlubCashFamilyScreen';
import FamilySlipScreen from './screens/FamilySlipScreen';
import CardsScreen from './screens/CardsScreen';
import KlubDebtorsScreen from './screens/KlubDebtorsScreen';
import KlubObligationsScreen from './screens/KlubObligationsScreen';
import KlubTreasuryScreen from './screens/KlubTreasuryScreen';
import KlubMedicalScreen from './screens/KlubMedicalScreen';
import KlubCoachProfileScreen from './screens/KlubCoachProfileScreen';
import BackgroundMineScreen from './screens/BackgroundMineScreen';
import KlubSignupsScreen from './screens/KlubSignupsScreen';
import ScheduleScreen from './screens/ScheduleScreen';
import EventScreen from './screens/EventScreen';
import BookCourtScreen from './screens/BookCourtScreen';
import BookingScreen from './screens/BookingScreen';
import KlubCourtsScreen from './screens/KlubCourtsScreen';
import KlubLadderScreen from './screens/KlubLadderScreen';
import KlubLessonsScreen from './screens/KlubLessonsScreen';
import LadderScreen from './screens/LadderScreen';
import TournamentsScreen from './screens/TournamentsScreen';
import TournamentMatchScreen from './screens/TournamentMatchScreen';
import KlubTournamentsScreen from './screens/KlubTournamentsScreen';
import TeamMatchScreen from './screens/TeamMatchScreen';
import KlubMatchesScreen from './screens/KlubMatchesScreen';
import ChallengeScreen from './screens/ChallengeScreen';
import LessonScreen from './screens/LessonScreen';
import LessonsScreen from './screens/LessonsScreen';
import KlubTodayScreen from './screens/KlubTodayScreen';
import KlubEventFormScreen from './screens/KlubEventFormScreen';
import { GetAppBar } from './components/GetAppBar';
import ChildrenScreen from './screens/ChildrenScreen';
import ClubsScreen from './screens/ClubsScreen';
import ClubRequestScreen from './screens/ClubRequestScreen';
import GroupsTabScreen from './screens/GroupsTabScreen';
import GroupsScreen from './screens/GroupsScreen';
import RosterScreen from './screens/RosterScreen';
import MemberScreen from './screens/MemberScreen';
import MemberSearchScreen from './screens/MemberSearchScreen';
import MembershipScreen from './screens/MembershipScreen';
import MembersListScreen from './screens/MembersListScreen';
import AlertsScreen from './screens/AlertsScreen';
import ProfileScreen from './screens/ProfileScreen';
import SettingsScreen from './screens/SettingsScreen';
import AboutScreen from './screens/AboutScreen';
import WhatsNewScreen from './screens/AboutScreen/WhatsNewScreen';
import HelpScreen from './screens/HelpScreen';
import SizeScreen from './screens/SizeScreen';
import WhatIsScreen from './screens/WhatIsScreen';
import PersonPickScreen from './screens/PersonPickScreen';
import configEnv from './environment/configEnv';
import {
    useAppNavigationStore, isPublicScreen, keptNavStack, visibleNavStack, type NavScreen,
} from './stores/useAppNavigationStore';
import { initWebHistory, replaceNextWebEntry, useWebHistory } from './navigation/webHistory';
import type { HelpArticleID } from './assets/helpContent';
import type { WhatIsParams } from './utils/whatIsView';
import type { ScreenNavigationProps, TabName } from './navigation/types';
import { firstTab, tabPrev } from './navigation/appTabs';
import { useFooterTabs, footerTabsNow } from './hooks/useFooterTabs';
import { useSettingsService } from './services/settingsService';
import { useUserSettingsStore } from './stores/useUserSettingsStore';
import { useClubsStore, activeClubOf } from './stores/useClubsStore';
import { screenBlocked } from './utils/featureGate';
import { klubEntry } from './utils/clubMode';
import { alertTarget, type AlertTarget } from './utils/alertTarget';
import { useAppModeStore, type AppMode } from './stores/useAppModeStore';
import { openClaimScreen } from './stores/useClaimDraftStore';
import { useClubs } from './hooks/useClubs';
import { usePersons } from './hooks/usePersons';
import { useMemberships } from './hooks/useMemberships';
import { useSchedule } from './hooks/useSchedule';
import { useClubAnnouncements } from './hooks/useClubAnnouncements';
import { usePolls } from './hooks/usePolls';
import { useHome } from './hooks/useHome';
import { usePollsStore } from './stores/usePollsStore';
import AnnouncementScreen from './screens/AnnouncementScreen';
import KlubAnnouncementsScreen from './screens/KlubAnnouncementsScreen';
import KlubAnnouncementFormScreen from './screens/KlubAnnouncementFormScreen';
import PollScreen from './screens/PollScreen';
import KlubPollsScreen from './screens/KlubPollsScreen';
import KlubPollFormScreen from './screens/KlubPollFormScreen';
import DecisionsScreen from './screens/DecisionsScreen';
import DecisionScreen from './screens/DecisionScreen';
import VotesScreen from './screens/VotesScreen';
import VoteScreen from './screens/VoteScreen';
import VolunteeringScreen from './screens/VolunteeringScreen';
import VolunteerActionScreen from './screens/VolunteerActionScreen';
import { useClubAnnouncementsStore } from './stores/useClubAnnouncementsStore';
import { AttendanceOutboxRunner } from './components/AttendanceOutboxRunner';
import { pendingCount, useAttendanceOutboxStore } from './stores/useAttendanceOutboxStore';
import { matchTapsWaiting, useTeamMatchOutboxStore } from './stores/useTeamMatchOutboxStore';
import AttendanceSheetScreen from './screens/AttendanceSheetScreen';
import KlubAttendanceScreen from './screens/KlubAttendanceScreen';
import { useAppLinks } from './hooks/useAppLinks';
import { useNotificationPolling } from './hooks/useNotificationPolling';
import { usePushTokenRegistration } from './hooks/usePushTokenRegistration';
import { onPushOpened } from './services/pushNotifications';
import { usePermissionCheckStore, notificationPermsDueToday, permissionTodayDateString } from './stores/usePermissionCheckStore';
import { requestNotificationPermission } from './utils/permissions';
import { useOfflineModeStore, shouldBlockWhileOffline } from './stores/useOfflineModeStore';
import i18n, { LANG_CODE_MAP } from './i18n/i18n';
import appJson from './app.json';
import { topSwipeBackLevel, goUpSwipeBackLevel, SwipeBackScope, Freeze, type SwipeBackLevel } from './components/SwipeBackWrapper';
import { navLayerKey, navLayers } from './utils/navLayers';
import { reduceMotion, watchReduceMotion } from './utils/reduceMotion';
import { appMaxWidthOf, wideModeOf } from './utils/wideLayout';
import { useVersionCheckStore } from './stores/useVersionCheckStore';
import { useVersionGate, openStoreListing } from './hooks/useVersionGate';
import { useOtaUpdateCheck } from './hooks/useOtaUpdateCheck';
import { countWrite } from './stores/useSavingStore';
import { useMaintenanceStore } from './stores/useMaintenanceStore';
import { useRealtimeStore } from './stores/useRealtimeStore';

const config = configEnv();

// The web app: the address typed or opened (/k/<slug>/upis, /p/<code>, /raspored, /klub/…)
// becomes the first screen before anything renders (navigation/webHistory.ts). Nothing on a phone.
initWebHistory();

const SCREEN_WIDTH = Dimensions.get('window').width;
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.3;
const EDGE_ZONE = 40;

/**
 * The web only (task 47, docs/LAYOUT-ONE-HAND.md §2 "A wide window": Tab moves through the targets in the order they are
 * drawn): a layer that is covered -- the tab under a pushed screen, a stack layer under the top -- takes no keyboard focus
 * and no click. It stays drawn (the swipe reveals it) and hidden from VoiceOver as before; react-native-web does not pass the
 * DOM's `inert`, so it is set on the layer's element from its ref (an Animated.View's ref is that element on the web).
 * Without it, Tab went through the covered tab's header and tab bar before a pushed screen's ‹ Natrag.
 */
const inertOnWeb = (on: boolean) => (node: unknown) => {
    if (Platform.OS !== 'web' || !node || typeof node !== 'object' || !('setAttribute' in node)) return;
    (node as unknown as { inert: boolean }).inert = on;
};

/** My clubs and my people are re-read on return to the foreground at most this often. */
const MINE_REREAD_MS = 60 * 1000;

/**
 * Navigation is manual, not expo-router (PLAN §2.3: weAndMe's, unchanged): a tab plus a
 * stack of pushed screens, both driven by useAppNavigationStore. Two footers -- "Moje" mode
 * (Početna · Raspored · Poruke · ☰) and "Klub" mode (Danas · Grupe · Poruke · ☰) -- chosen
 * by useAppModeStore, listed in navigation/appTabs.ts. No screen owns the gesture surface, so the swipe-back handler here
 * is the only one. The order, for the left-edge swipe and Android back alike:
 *   1. a nested SwipeBackView (a sub-modal of the library),
 *   2. a screen's inner level (components/SwipeBackWrapper): its own back step,
 *   3. the nav stack: pop,
 *   4. a tab: one stop left along the footer (tabPrev), down to the first tab,
 *   5. the first tab with nothing pushed: Android leaves the app.
 *
 * SIGNED OUT (PLAN §2.4: "nothing works signed out except reading the sign-up form"): the
 * sign-in screen is a pushed screen (`auth`) that an effect below keeps on top while nobody is
 * signed in, unless the top is the club's sign-up form (the one public screen). No tab is
 * drawn. What needs an account goes through `requireAccount`: the screen waits under the
 * sign-in screen and shows the moment somebody signs in. The same on a phone and on the web.
 *
 * THE WEB (task 06): the address bar and the browser's back button follow these stores
 * (navigation/webRoutes.ts, webHistory.ts).
 */
function AppContent() {
    const { colors } = useTheme();
    const basicStyles = useThemedStyles(makeBasicStyles);
    const { isAuthenticated, isLoading, logout, accessToken } = useAuth();
    const updateRequired = useVersionCheckStore((s) => s.updateRequired);
    // Maintenance: set by a 503 or by /check/version, cleared by Try again.
    const maintenanceMessage = useMaintenanceStore((s) => s.message);
    const { t } = useTranslation('app');
    const { versionCheck } = useCheckService();
    const minVersionFromServer = useVersionCheckStore((s) => s.minVersion);
    // The forced update: at every start, and on return to the foreground (see hooks/useVersionGate).
    const versionGate = useVersionGate();
    // EAS Update (task 28): a newer JS bundle is downloaded in the background and starts at the next
    // cold start (hooks/useOtaUpdateCheck; not in offline mode, not on web, not in a build without updates),
    // or when the person taps Restart (task 37: the bar above the tab bar, Postavke › O aplikaciji › Verzija; never on its own).
    useOtaUpdateCheck();
    const { getUserSettings } = useSettingsService();
    const { setSettings, setAppVersion, clearSettings } = useUserSettingsStore();
    const isOffline = useOfflineModeStore((s) => s.isOffline);
    const { loadMine, switchClub } = useClubs();
    const { loadPersons } = usePersons();
    const { loadMemberships } = useMemberships();
    // Task 16: Raspored (all my people's occurrences), read with my memberships.
    const { loadSchedule } = useSchedule();
    const { loadAnnouncements } = useClubAnnouncements();
    const { loadPolls } = usePolls();
    // Task 25: Početna in one call (GET /home/mine).
    const { loadHome } = useHome();
    const unsentAttendance = useAttendanceOutboxStore((s) => Object.values(s.sheets).reduce((n, x) => n + pendingCount(x), 0));
    // task 79: a match's taps still on the phone are lost by a sign-out as well
    const unsentMatchTaps = useTeamMatchOutboxStore((s) => matchTapsWaiting(s.matches));
    const mode = useAppModeStore((s) => s.mode);
    const tabs = useFooterTabs();
    const {
        activeTab,
        showLogoutQuestion,
        navStack,
        authView,
        setActiveTab,
        setShowLogoutQuestion,
        setAuthView,
        pushScreen,
        popScreen: popStackTop,
        clearNavStack,
        replaceNavStack,
    } = useAppNavigationStore();
    // What is drawn: signed out, a private screen waiting for a sign-in is not (it shows after).
    const visibleStack = visibleNavStack(navStack, isAuthenticated);
    const currentScreen = visibleStack[visibleStack.length - 1] ?? null;
    const signedInRef = useRef(isAuthenticated);
    signedInRef.current = isAuthenticated;

    // Natrag on the sign-in screen: it goes, and with it the private screen that waited for it
    // (requireAccount pushed both). Anywhere else: the top screen goes.
    const popScreen = useCallback(() => {
        const stack = useAppNavigationStore.getState().navStack;
        const top = stack[stack.length - 1];
        if (!top || top.screen !== 'auth') {
            popStackTop();
            return;
        }
        let keep = stack.length - 1;
        while (keep > 0 && !signedInRef.current && stack[keep - 1].screen !== 'auth' && !isPublicScreen(stack[keep - 1])) keep--;
        replaceNavStack(stack.slice(0, keep));
    }, [popStackTop, replaceNavStack]);

    // What needs an account (PLAN §2.4): at once when signed in (or when the screen is the public
    // one), else the sign-in screen over it, with the screen waiting underneath: the clean-up
    // below drops the sign-in screen once signed in, which reveals it -- on the web its address
    // too. One change of the stack, so one step in the browser's history. With no screen: the
    // sign-in screen over what is there (the sign-up form's "Pošalji").
    // Task 69 (PLAN §4.17): a club feature's screen (a typed address, an old link) is taken off once my clubs are read and the
    // feature is off for the active club ("Klub") or for every club of mine ("Moje"): utils/featureGate.ts. No screen has one yet.
    const clubFeatures = useClubsStore((s) => s.features);
    const clubsLoaded = useClubsStore((s) => s.loadedAt > 0);
    const activeClubIDForGate = useClubsStore((s) => s.activeClubID);
    useEffect(() => {
        if (screenBlocked(currentScreen, { mode, activeClubID: activeClubIDForGate, features: clubFeatures }, clubsLoaded)) popScreen();
    }, [currentScreen, mode, activeClubIDForGate, clubFeatures, clubsLoaded, popScreen]);

    const requireAccount = useCallback((then?: NavScreen) => {
        if (signedInRef.current || (then && isPublicScreen(then))) {
            if (then) pushScreen(then);
            return;
        }
        setAuthView('login');
        const stack = useAppNavigationStore.getState().navStack.filter((s) => s.screen !== 'auth');
        replaceNavStack([...stack, ...(then ? [then] : []), { screen: 'auth' }]);
    }, [pushScreen, setAuthView, replaceNavStack]);

    // Task 45 (weAndMe's rule: only AppContent moves). A mode opened by hooks/useClubs ("Klub: …", "Natrag u Moje", the
    // switcher's pick; the hook has set the mode): that footer's first tab, nothing pushed.
    const openMode = useCallback((m: AppMode) => {
        clearNavStack();
        setActiveTab(firstTab(m));
    }, [clearNavStack, setActiveTab]);
    // Poruke with that conversation open (a tapped chat push, a member's "Poruka igraču i roditeljima", a group's chats on its
    // roster): the chat store opens it once the tab is drawn, the stack goes, the mode's Poruke tab.
    const openConversation = useCallback((conversationID: number) => {
        useChatStore.getState().openLater(conversationID);
        replaceNavStack([]);
        setActiveTab(useAppModeStore.getState().mode === 'klub' ? 'clubMessages' : 'messages');
    }, [replaceNavStack, setActiveTab]);
    // Where an alert opens (task 64: utils/alertTarget.ts, one table): a tapped push and Obavijesti' Otvori.
    const openAlertTarget = useCallback((target: AlertTarget) => {
        if ('push' in target) pushScreen(target.push); else openConversation(target.conversationID);
    }, [pushScreen, openConversation]);
    /** The saved session has been read once: after that a sign-in never swaps the screen for a spinner. */
    const startedRef = useRef(false);

    // ── app-level swipe-back ───────────────────────────────────────────────────
    const tabSwipeX = useRef(new Animated.Value(0)).current;
    // What Back (the swipe, Android's button) may pop: the screens shown, but never the sign-in
    // screen when it is all there is.
    const navStackRef = useRef(visibleStack);
    navStackRef.current = visibleStack.length === 1 && visibleStack[0].screen === 'auth' ? [] : visibleStack;
    // Every stack layer slides on its own value (myMails 0.3.3, checked on the iPhone 2026-12-07): a push slides the new
    // top in on its value, a swipe drags the top's value, and a covered layer's value stays at 0, so no view ever stops
    // following one value for another. One shared swipeX handed from layer to layer failed on the iPhone: a push set it
    // to SCREEN_WIDTH before the screen it covered had let go of it (React Native lets go a microtask after the commit;
    // a tap's effects run first), the native driver wrote that straight into the covered screen's view, and under
    // Fabric a view that lets go of a value stays where it was put (RCTPropsAnimatedNode's restoreDefaultValues does
    // nothing there). So the screen under the top sat a screen to the right: a swipe back showed the page under the
    // stack, and the screen it landed on took no taps until the next swipe's touch moved the value again. The web
    // build has no native driver, so it never showed there.
    // The entries the layers are drawn from (their keys), for topX() in the PanResponder and the push effect.
    const layerStackRef = useRef(visibleStack);
    layerStackRef.current = visibleStack;
    const layerX = useRef(new Map<string, Animated.Value>()).current;
    // `start`: where a new value starts; a pushed top starts off to the right, so its first frame is not in place.
    const xOf = (key: string, start = 0): Animated.Value => {
        let x = layerX.get(key);
        if (!x) {
            x = new Animated.Value(start);
            layerX.set(key, x);
        }
        return x;
    };
    /** The top layer's value: what a push slides in and a nav swipe drags. */
    const topX = (): Animated.Value | null => {
        const stack = layerStackRef.current;
        return stack.length ? xOf(navLayerKey(stack.length - 1, stack[stack.length - 1])) : null;
    };
    // The value the nav swipe in flight drags, taken at its grant (a placeholder until the first one).
    const swipeXRef = useRef(new Animated.Value(0));
    // A layer that left the stack lets go of its value; one pushed again starts from a new one.
    useEffect(() => {
        const kept = new Set(layerStackRef.current.map((entry, i) => navLayerKey(i, entry)));
        for (const key of [...layerX.keys()]) if (!kept.has(key)) layerX.delete(key);
    }, [visibleStack, layerX]);
    const activeTabRef = useRef(activeTab);
    activeTabRef.current = activeTab;
    const isNavGestureRef = useRef(false);
    // A screen's inner level (an open sheet over its screen) taken by this swipe: it is
    // driven instead of the nav stack, so the swipe goes up one level like the back
    // button (components/SwipeBackWrapper).
    const levelRef = useRef<SwipeBackLevel | null>(null);
    /** The tab one stop left along the footer shown NOW (the mode can change between gestures). */
    const prevTabNow = (): TabName | undefined => (signedInRef.current ? tabPrev(footerTabsNow(), activeTabRef.current) : undefined);

    // The destination tab / nav screen is captured when the gesture starts and kept
    // rendered behind the sliding screen through the hand-off, so the leaving screen
    // never snaps back to 0 over the destination (a one-frame flash otherwise).
    const [isTabSwiping, setIsTabSwiping] = useState(false);
    const [swipeTargetTab, setSwipeTargetTab] = useState<TabName | null>(null);
    const [isNavSwiping, setIsNavSwiping] = useState(false);
    const [navSwipeTarget, setNavSwipeTarget] = useState<NavScreen | null>(null);

    // Reduce Motion (task 44, weAndMe's 46: utils/reduceMotion.ts): read at each slide, below.
    useEffect(() => watchReduceMotion(AccessibilityInfo), []);

    // The end of a swipe: the top's value / tabSwipeX slide to `to` (off to the right, or back to 0)
    // and then `done` runs. With Reduce Motion the value is there at once and `done` runs
    // straight away: the same hand-off, without the animation.
    const settle = (value: Animated.Value, to: number, done?: () => void) => {
        if (reduceMotion()) {
            value.stopAnimation();
            value.setValue(to);
            done?.();
        } else if (to === 0) {
            Animated.spring(value, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start(() => done?.());
        } else {
            Animated.timing(value, { toValue: to, duration: 180, useNativeDriver: true }).start(() => done?.());
        }
    };

    // Setters and refs only, so the copies the PanResponder and the Android
    // handler captured on the first render stay good.
    const clearNavSwipe = () => {
        setIsNavSwiping(false);
        setNavSwipeTarget(null);
    };
    const clearTabSwipe = () => {
        setIsTabSwiping(false);
        setSwipeTargetTab(null);
    };

    const goBackNav = useRef<() => void>(() => {});
    goBackNav.current = () => {
        // Pop FIRST: the leaving screen unmounts off-screen, and the destination -- the
        // layer that was revealed, the same one, not built again (task 40, weAndMe's 41:
        // utils/navLayers.ts) -- is the top, still in place: its own value never left 0
        // (every layer slides on its own: layerX, above). The swipe is cleared after the
        // pop.
        popScreen();
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(clearNavSwipe)));
    };

    const goBackTab = useRef<() => void>(() => {});
    goBackTab.current = () => {
        const target = swipeTargetTab ?? prevTabNow();
        if (target && target !== activeTabRef.current) setActiveTab(target);
        requestAnimationFrame(() => {
            tabSwipeX.setValue(0);
            requestAnimationFrame(() => requestAnimationFrame(clearTabSwipe));
        });
    };

    const swipePanNav = useRef(PanResponder.create({
        onStartShouldSetPanResponder: (evt) => {
            if (evt.nativeEvent.locationX > EDGE_ZONE) return false;
            // A nested SwipeBackView (a sub-modal) owns the left-edge swipe while it
            // is mounted, so dismissing it does not also pop the screen behind it.
            if (isAnySwipeBackViewActive()) return false;
            if (topSwipeBackLevel()) return true;
            return navStackRef.current.length > 0 || prevTabNow() !== undefined;
        },
        onPanResponderGrant: () => {
            levelRef.current = topSwipeBackLevel();
            if (levelRef.current) {
                levelRef.current.begin();
                return;
            }
            isNavGestureRef.current = navStackRef.current.length > 0;
            if (isNavGestureRef.current) {
                const x = topX() ?? swipeXRef.current;
                swipeXRef.current = x;
                x.stopAnimation(); x.setValue(0);
                setNavSwipeTarget(navStackRef.current[navStackRef.current.length - 2] ?? null);
                setIsNavSwiping(true);
            } else {
                tabSwipeX.stopAnimation(); tabSwipeX.setValue(0);
                setSwipeTargetTab(prevTabNow() ?? null);
                setIsTabSwiping(true);
            }
        },
        onPanResponderMove: (_, gs) => {
            if (gs.dx <= 0) return;
            if (levelRef.current) levelRef.current.move(gs.dx);
            else if (isNavGestureRef.current) swipeXRef.current.setValue(gs.dx);
            else tabSwipeX.setValue(gs.dx);
        },
        onPanResponderRelease: (_, gs) => {
            const shouldComplete = gs.dx > SWIPE_THRESHOLD && Math.abs(gs.dx) > Math.abs(gs.dy) * 1.5;
            if (levelRef.current) {
                levelRef.current.release(shouldComplete);
                levelRef.current = null;
            } else if (isNavGestureRef.current) {
                if (shouldComplete) settle(swipeXRef.current, SCREEN_WIDTH, () => goBackNav.current());
                else settle(swipeXRef.current, 0, clearNavSwipe);
            } else {
                if (shouldComplete) settle(tabSwipeX, SCREEN_WIDTH, () => goBackTab.current());
                else settle(tabSwipeX, 0, clearTabSwipe);
            }
        },
        onPanResponderTerminate: () => {
            if (levelRef.current) {
                levelRef.current.release(false);
                levelRef.current = null;
                return;
            }
            settle(swipeXRef.current, 0);
            settle(tabSwipeX, 0);
            clearTabSwipe();
            clearNavSwipe();
        },
        onPanResponderTerminationRequest: () => true,
    })).current;

    // A pushed screen covers the one below, which now stays mounted (task 40, weAndMe's 41):
    // a field focused there would keep the keyboard, and what is typed would go into a
    // screen no one sees. Before, the push unmounted it, and that let go of the focus. A
    // layout effect, so it runs before the pushed screen's own autoFocus reports back.
    const keyboardStackLenRef = useRef(visibleStack.length);
    useLayoutEffect(() => {
        if (visibleStack.length > keyboardStackLenRef.current) Keyboard.dismiss();
        keyboardStackLenRef.current = visibleStack.length;
    }, [visibleStack.length]);

    // Slide new nav screens in from the right when pushed; with Reduce Motion it is
    // simply there (utils/reduceMotion.ts).
    const prevNavStackLenRef = useRef(0);
    // A push that slides in (the push effect's own condition): the new top's value starts off to the right.
    const slideIn = visibleStack.length > prevNavStackLenRef.current && !reduceMotion();
    useEffect(() => {
        const x = topX();
        if (x && visibleStack.length > prevNavStackLenRef.current) {
            if (reduceMotion()) {
                x.stopAnimation();
                x.setValue(0);
            } else {
                x.setValue(SCREEN_WIDTH);
                Animated.timing(x, { toValue: 0, duration: 250, useNativeDriver: true }).start();
            }
        }
        prevNavStackLenRef.current = visibleStack.length;
    }, [visibleStack.length]);

    // ── Android hardware back → mirror swipe-back (instant, no slide) ─────────
    useEffect(() => {
        const onBack = (): boolean => {
            if (isAnySwipeBackViewActive()) {
                dismissTopSwipeBackView();
                return true;
            }
            // The logout dialog must be answered, not dismissed.
            if (useAppNavigationStore.getState().showLogoutQuestion) return true;
            // A screen's inner level: its own back step, one level up.
            if (goUpSwipeBackLevel()) return true;
            if (navStackRef.current.length > 0) {
                popScreen();
                return true;
            }
            const prev = prevTabNow();
            if (prev) {
                setActiveTab(prev);
                return true;
            }
            // On the first tab → let Android background the app
            return false;
        };
        const sub = BackHandler.addEventListener('hardwareBackPress', onBack);
        return () => sub.remove();
    }, []); // refs stay current, so no deps needed

    // ── VoiceOver's Back, the two-finger scrub (a Z) (task 44, weAndMe's 46) ───
    // On the stack's top layer only (tempoLab's SwipeLayer): what that screen's Back button
    // does. An open inner level goes up one level (components/SwipeBackWrapper), as the swipe
    // and Android back do; otherwise the screen pops -- unless it is the sign-in screen with
    // nothing under it (navStackRef is then empty: it has no Natrag, and Back never pops it).
    // The tab has none: on a tab screen the scrub does nothing.
    const accessibilityBack = () => {
        if (goUpSwipeBackLevel()) return;
        if (navStackRef.current.length > 0) popScreen();
    };

    // ── Esc on the web: Natrag from the keyboard (task 47, docs/LAYOUT-ONE-HAND.md §2 "A wide window") ──
    // In Back's order: a library sub-modal (SwipeBackView) first, as Android's back, then what VoiceOver's scrub does
    // (accessibilityBack: an open inner level goes up one level, else the top screen pops, never the lone sign-in screen;
    // nothing on a tab). Not while a question is up that must be answered with its buttons: the sign-out question,
    // maintenance, the version gate (AppContent draws them in place of the app; escBlockedRef, set below) or the app's own
    // dialog (appAlert's AppDialogHost). The web only: a phone has no Esc (Android's back is above). Tab moves through the
    // same targets, which are buttons (react-native-web focuses a Pressable), in the order they are drawn.
    const escBlockedRef = useRef(false);
    const escBackRef = useRef(accessibilityBack);
    escBackRef.current = accessibilityBack;
    useEffect(() => {
        if (Platform.OS !== 'web' || typeof document === 'undefined') return;
        let dialogOpen = false;
        const unsubscribe = subscribeAppDialogs((queue) => { dialogOpen = queue.length > 0; });
        const onKey = (e: KeyboardEvent) => {
            if (e.key !== 'Escape' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            if (dialogOpen || escBlockedRef.current) return;
            if (isAnySwipeBackViewActive()) {
                dismissTopSwipeBackView();
                return;
            }
            escBackRef.current();
        };
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('keydown', onKey);
            unsubscribe();
        };
    }, []);

    // The web app's address bar and back button follow the screens (navigation/webHistory.ts).
    useWebHistory(isAuthenticated, isLoading);

    // Clean-ups when the session or the stack changes, so the stack only holds what may show.
    // Signed in: the sign-in screen goes (revealing the screen that asked for it). Signed out:
    // every private screen goes that no sign-in screen is waiting to open (a sign-out, an old
    // history entry), and the sign-in screen is put on top unless the top is the sign-up form
    // -- so a private address opened signed out (/raspored, /klub/…, /p/<code>) shows sign-in
    // and, once signed in, itself. On the web these correct the current history entry rather
    // than add one.
    useEffect(() => {
        if (isLoading) return;
        const state = useAppNavigationStore.getState();
        let stack = state.navStack;
        const top = stack[stack.length - 1];
        if (!isAuthenticated && (!top || (top.screen !== 'auth' && !isPublicScreen(top)))) {
            stack = [...stack, { screen: 'auth' }];
        }
        const kept = keptNavStack(stack, isAuthenticated);
        const resetForm = isAuthenticated && state.authView !== 'login';
        if (kept.length === state.navStack.length && kept.every((sc, i) => sc === state.navStack[i]) && !resetForm) return;
        replaceNextWebEntry();
        useAppNavigationStore.setState({ navStack: kept, ...(resetForm ? { authView: 'login' as const } : {}) });
    }, [isAuthenticated, isLoading, navStack]);

    // ── push (expo-notifications, as naRedu restored it) ───────────────────────
    // The token is registered after sign-in and dropped by AuthProvider.logout BEFORE the
    // session goes (utils/unregisterPushToken.ts). Nothing on the web, nothing in a build
    // without the entitlement (app.config.js `extra.push`).
    usePushTokenRegistration(isAuthenticated, isLoading);
    // A tapped push (also the one that started the app) opens where its alert's kind opens -- a club role -> my clubs, a guardian
    // link or invitation -> "Moja djeca", a club's answer to my request -> the membership, … -- by utils/alertTarget.ts, the one
    // table Obavijesti' Otvori reads too (task 64); a kind that opens nothing -> the alerts.
    useEffect(() => {
        if (!isAuthenticated) return;
        return onPushOpened((data) => {
            const target = alertTarget(data.type, data.refID, data.conversationID);
            if (target) openAlertTarget(target);
            else if (data.type) pushScreen({ screen: 'alerts' });
        });
        // pushScreen is the store's own, stable; openAlertTarget only calls the store's.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated]);
    // After each sign-in, ask for the notification permission again if it was refused
    // -- at most once a day, so restarts do not nag (stores/usePermissionCheckStore).
    useEffect(() => {
        if (!isAuthenticated || !notificationPermsDueToday()) return;
        void requestNotificationPermission((k) => t(k)).then(() => {
            usePermissionCheckStore.getState().setNotificationPermsLastCheckedDate(permissionTodayDateString());
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated]);
    // Offline mode stops the poll (and, below, the socket); the badge keeps its count.
    useNotificationPolling(isAuthenticated, isOffline);
    // naterenu://invite/<token> (the site's invitation page, "Otvori aplikaciju"), and the app
    // host's /k/<slug>/upis and /p/<code> (universal links / App Links).
    useAppLinks(isAuthenticated, requireAccount);

    // Sync UI language whenever the user changes their language setting
    const { LangID } = useUserSettingsStore();
    useEffect(() => {
        const code = LANG_CODE_MAP[LangID] ?? 'hr';
        void i18n.changeLanguage(code);
    }, [LangID]);

    useEffect(() => {
        setAppVersion(appJson.expo.version);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ── load settings, my clubs and my people after login / clear on logout ──
    // Not while the saved session is still being read: `isAuthenticated` is false then
    // too, and clearing would wipe the saved theme and language at every start (a weAndMe
    // bug iZgrada fixed).
    const mineReadAtRef = useRef(0);
    /** GET /clubs has answered in THIS session (the persisted cache alone decides nothing below). */
    const [clubsFresh, setClubsFresh] = useState(false);
    const loadAllMine = useCallback(() => {
        mineReadAtRef.current = Date.now();
        void loadMine().then((ok) => { if (ok) setClubsFresh(true); });
        void loadPersons();
        // My memberships and my children's (task 08): the clubs where I am a member or a parent.
        void loadMemberships();
        // Task 16: their occurrences (Raspored, Početna's "Sljedeći termini").
        void loadSchedule();
        // Task 19: the clubs' announcements that reached me (Poruke › Obavijesti, Početna).
        void loadAnnouncements();
        // Task 24: the polls asked of me and by me (Poruke › Ankete, Početna).
        void loadPolls();
        // Task 25: Početna's answer (every part through its own check on the API).
        void loadHome();
    }, [loadMine, loadPersons, loadMemberships, loadSchedule, loadAnnouncements, loadPolls, loadHome]);
    useEffect(() => {
        if (isLoading) return;
        if (!isAuthenticated) {
            clearSettings();
            setClubsFresh(false);
            return;
        }
        void getUserSettings().then((res) => {
            if (res.success && res.data) setSettings(res.data);
        });
        loadAllMine();
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isAuthenticated, isLoading]);

    // Again on every return to the foreground, at most once a minute and never offline: the
    // active club switched on another device, a role given or taken, a child added by the
    // other parent.
    useEffect(() => {
        if (!isAuthenticated) return;
        const sub = AppState.addEventListener('change', (state) => {
            if (state !== 'active' || useOfflineModeStore.getState().isOffline) return;
            if (Date.now() - mineReadAtRef.current < MINE_REREAD_MS) return;
            loadAllMine();
        });
        return () => sub.remove();
    }, [isAuthenticated, loadAllMine]);

    // "Klub" mode needs an active club. Once the server has answered (not from the offline
    // cache alone), no active club -- the role taken away, the club closed, the club cleared
    // on another device -- means back to "Moje" on this device.
    // Task 06: "Klub" mode can now also come from an address (/klub/… typed or bookmarked on a
    // laptop that never switched). Then, as hooks/useClubs enterKlub does: my only club is set
    // on the server and the screen asked for stays; with several, back to "Moje" with the
    // switcher (Moji klubovi) open. A correction, not a step in the browser's history.
    const activeClub = useClubsStore((s) => activeClubOf(s));
    const myKlubClubs = useClubsStore((s) => s.clubs);
    const pickingClubRef = useRef(false);
    useEffect(() => {
        if (mode !== 'klub' || !isAuthenticated || !clubsFresh || isOffline) return;
        if (activeClub || pickingClubRef.current) return;
        // The same decision as "Klub: …" (utils/clubMode.ts klubEntry): no club -> "Moje"; several -> "Moje" with
        // the switcher; one -> set on the server, the screen asked for kept. (`open` cannot come here: no active club.)
        const entry = klubEntry(myKlubClubs, null);
        const toMoje = (open?: NavScreen) => {
            replaceNextWebEntry();
            useAppModeStore.getState().setMode('moje');
            useAppNavigationStore.setState({ activeTab: firstTab('moje'), navStack: open ? [open] : [] });
        };
        if (entry.kind === 'none') {
            toMoje();
        } else if (entry.kind === 'pick') {
            toMoje({ screen: 'clubs' });
        } else if (entry.kind === 'switch') {
            pickingClubRef.current = true;
            const { activeTab: tab, navStack: stack } = useAppNavigationStore.getState();
            void switchClub(entry.clubID, openMode).then((r) => {
                pickingClubRef.current = false;
                if (!r.ok) { toMoje(); return; }
                // switchClub opens "Klub" mode on its first tab: put back what the address asked for.
                replaceNextWebEntry();
                useAppNavigationStore.setState({ activeTab: tab, navStack: stack });
            });
        }
    }, [mode, activeClub, myKlubClubs, clubsFresh, isAuthenticated, isOffline, switchClub, openMode]);

    // The tab must be one of the footer shown: after a mode switch, land on its first tab.
    // A correction, not a step: on the web it replaces the history entry (`/` opened on a
    // device in "Klub" mode becomes /klub). Not before the device's stored mode has been read:
    // until then the mode an address named (/klub/grupe) may still be overwritten and set again
    // (navigation/webHistory.ts), and the tab would be lost on the way.
    const [modeRead, setModeRead] = useState(() => useAppModeStore.persist.hasHydrated());
    useEffect(() => {
        if (useAppModeStore.persist.hasHydrated()) { setModeRead(true); return; }
        return useAppModeStore.persist.onFinishHydration(() => setModeRead(true));
    }, []);
    useEffect(() => {
        if (!modeRead || tabs.some((tab) => tab.key === activeTab)) return;
        replaceNextWebEntry();
        setActiveTab(firstTab(mode));
    }, [tabs, activeTab, mode, setActiveTab, modeRead]);

    const handleTabPress = useCallback((tab: TabName) => {
        setActiveTab(tab);
    }, [setActiveTab]);

    // The full-screen spinner is for the start only, while AuthProvider reads the saved session
    // (naRedu's fix). A sign-in sets isLoading too, and swapping the form for a spinner then
    // unmounted it: a wrong password came back to an empty e-mail field. The form has its own.
    if (!isLoading) startedRef.current = true;
    // Esc waits while AppContent draws a question or the start's spinner in place of the app (the effect above).
    escBlockedRef.current = (isLoading && !startedRef.current) || !!maintenanceMessage || (updateRequired && !isOffline)
        || (isAuthenticated && showLogoutQuestion);
    if (isLoading && !startedRef.current) {
        return (
            <View style={basicStyles.loadingContainer}>
                <ActivityIndicator size="large" color={colors.primaryBright} />
            </View>
        );
    }

    if (maintenanceMessage) {
        const tryAgain = () => {
            void versionCheck(useUserSettingsStore.getState().appVersion || '0.0.0').then((res) => {
                const m = res.data?.maintenance;
                if (res.success && m && !m.enabled) useMaintenanceStore.getState().clear();
                else if (res.success && m?.enabled) useMaintenanceStore.getState().set(m.message);
            });
        };
        return (
            <DialogScreen
                title={t('maintenance.title')}
                message={maintenanceMessage}
                variant="warning"
                primaryAction={{ label: t('maintenance.tryAgain'), onPress: tryAgain }}
                footerNote={t('maintenance.note')}
            />
        );
    }

    // Not in offline mode: offline mode asks the server nothing, so the gate's own checks
    // could not clear it, and the way out of offline mode (Settings) is behind it.
    if (updateRequired && !isOffline) {
        return (
            <DialogScreen
                title={t('auth.updateRequiredTitle')}
                message={`${t('auth.updateRequiredMsg', { store: updateStoreName() })}${minVersionFromServer ? `\n\n${t('auth.updateMinimum', { version: minVersionFromServer })}` : ''}`}
                variant="warning"
                primaryAction={{ label: t('auth.openStore'), onPress: () => { void openStoreListing(); } }}
                // The floor may have been lowered since: ask now rather than at the next
                // start. The gate goes away by itself if the answer allows it.
                secondaryAction={{
                    label: versionGate.checking ? t('appUpdate.checking') : t('appUpdate.checkAgain'),
                    onPress: versionGate.checkAgain,
                }}
                footerNote={versionGate.failed ? t('appUpdate.checkFailed') : undefined}
            />
        );
    }

    if (isAuthenticated && showLogoutQuestion) {
        return (
            <DialogScreen
                title={t('logout.title')}
                // task 17: a sign-out wipes this phone's data, the attendance taps that did not reach the club too
                message={[t('logout.body'), unsentAttendance > 0 ? t('attendance.logoutUnsent', { n: unsentAttendance }) : '', unsentMatchTaps > 0 ? t('match.logoutUnsent', { n: unsentMatchTaps }) : ''].filter(Boolean).join(' ')}
                variant="question"
                primaryAction={{
                    label: t('logout.confirm'),
                    onPress: async () => {
                        setShowLogoutQuestion(false);
                        await logout();
                    },
                }}
                secondaryAction={{
                    label: t('logout.cancel'),
                    onPress: () => setShowLogoutQuestion(false),
                }}
            />
        );
    }

    const onOpenHelp = (articleId?: HelpArticleID) => pushScreen({ screen: 'help', articleId });
    // What every tab screen may open (navigation/types.ts; task 45, weAndMe's AppContent). The tabs' own opens go through
    // requireAccount, as their one `onOpenScreen` did (a tab is drawn only signed in, so that is a push).
    const screenProps: ScreenNavigationProps = {
        activeTab,
        onTabPress: handleTabPress,
        onLogoutRequest: () => setShowLogoutQuestion(true),
        onOpenAlerts: () => pushScreen({ screen: 'alerts' }),
        onOpenProfile: () => pushScreen({ screen: 'profile' }),
        onOpenSettings: () => pushScreen({ screen: 'settings' }),
        onOpenHelp,
        // Task 46: a page's Što je ovo? (components/WhatIsRow); public, as the sign-up form's will be (a push, never requireAccount).
        onOpenWhatIs: (params: WhatIsParams) => pushScreen({ screen: 'whatIs', ...params }),
        // Task 48: Početna's Za koga? (more than one child).
        onOpenPersonPick: () => requireAccount({ screen: 'personPick' }),
        onOpenClubs: () => requireAccount({ screen: 'clubs' }),
        onOpenMode: openMode,
        onOpenChildren: (childID) => requireAccount({ screen: 'children', childID }),
        onOpenMembership: (memberID) => requireAccount({ screen: 'membership', memberID }),
        onOpenClaim: () => openClaimScreen(requireAccount),
        onOpenConsents: (memberID) => requireAccount({ screen: 'consents', memberID }),
        onOpenFees: (memberID) => requireAccount({ screen: 'fees', memberID }),
        onOpenEvent: (eventID, date) => requireAccount({ screen: 'event', eventID, date }),
        onOpenAnnouncement: (announcementID) => requireAccount({ screen: 'announcement', announcementID }),
        onOpenPoll: (pollID) => requireAccount({ screen: 'poll', pollID }),
        onOpenAnnouncementForm: () => requireAccount({ screen: 'klubAnnouncementForm' }),
        onOpenPollForm: () => requireAccount({ screen: 'klubPollForm' }),
        onOpenGroup: (groupID) => requireAccount({ screen: 'klubGroup', groupID }),
        onOpenAttendance: (eventID, date) => requireAccount({ screen: 'attendance', eventID, date }),
        onOpenEventForm: () => requireAccount({ screen: 'klubEventForm' }),
        onOpenSignups: () => requireAccount({ screen: 'klubSignups' }),
        onOpenDebtors: () => requireAccount({ screen: 'klubDebtors' }),
        onOpenObligations: () => requireAccount({ screen: 'klubObligations' }),
        onOpenTreasury: () => requireAccount({ screen: 'klubTreasury' }),
        onOpenBooking: (bookingID) => requireAccount({ screen: 'booking', bookingID }),
        onOpenTournamentMatch: (matchID) => requireAccount({ screen: 'tournamentMatch', matchID }),
        onOpenLesson: (lessonID) => requireAccount({ screen: 'lesson', lessonID }),
    };

    // One case per NavScreen member and no default (task 45, weAndMe's 49): with the return type said, a member added to the
    // union and forgotten here is a type error, not a screen that opens blank (stores/__tests__/navigationProps.test.ts).
    // Each screen gets what it may open as callbacks; only this function and the tabs' screenProps push.
    const renderNavScreen = (s: NavScreen | null): React.ReactElement | null => {
        if (!s) return null;
        switch (s.screen) {
            case 'alerts':
                return <AlertsScreen onClose={popScreen} onOpenAlertTarget={openAlertTarget} />;
            case 'profile':
                return <ProfileScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'settings':
                return (
                    <SettingsScreen
                        onClose={popScreen}
                        onLogout={() => setShowLogoutQuestion(true)}
                        onOpenHelp={onOpenHelp}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenProfile={() => pushScreen({ screen: 'profile' })}
                        onOpenConsents={() => pushScreen({ screen: 'consents' })}
                        onOpenAbout={() => pushScreen({ screen: 'about' })}
                        onOpenWhatsNew={() => pushScreen({ screen: 'whatsnew' })}
                        onOpenSize={() => pushScreen({ screen: 'size' })}
                    />
                );
            // Task 39: Postavke › O aplikaciji Na Terenu and NOVOSTI.
            case 'about':
                return <AboutScreen onClose={popScreen} onOpenWhatsNew={() => pushScreen({ screen: 'whatsnew' })} />;
            case 'whatsnew':
                return <WhatsNewScreen onClose={popScreen} />;
            // Task 46 (weAndMe's task 51): Postavke › Prikaz › Veličina's question, and a page's Što je ovo?.
            case 'size':
                return <SizeScreen onClose={popScreen} />;
            case 'whatIs':
                return <WhatIsScreen name={s.name} texts={s.texts} article={s.article} also={s.also} onClose={popScreen} onOpenHelp={onOpenHelp} />;
            // Task 48: Početna's Za koga? (Svi, each child, Ja); a tap picks and goes back.
            case 'personPick':
                return <PersonPickScreen onClose={popScreen} />;
            case 'help':
                return (
                    <HelpScreen
                        onClose={popScreen}
                        articleId={s.articleId}
                        onOpenArticle={(id) => pushScreen({ screen: 'help', articleId: id })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'children':
                return (
                    <ChildrenScreen
                        onClose={popScreen}
                        childID={s.childID}
                        onOpenHelp={onOpenHelp}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenEvent={(eventID, date) => pushScreen({ screen: 'event', eventID, date })}
                        onOpenFees={(memberID) => pushScreen({ screen: 'fees', memberID })}
                        onOpenMembership={(memberID) => pushScreen({ screen: 'membership', memberID })}
                        onOpenConsents={(memberID) => pushScreen({ screen: 'consents', memberID })}
                    />
                );
            case 'clubs':
                return (
                    <ClubsScreen
                        onClose={popScreen}
                        onOpenMode={openMode}
                        onOpenSignupForm={(slug) => pushScreen({ screen: 'signup', slug })}
                        onOpenMembership={(memberID) => pushScreen({ screen: 'membership', memberID })}
                        onOpenClaim={() => openClaimScreen(pushScreen)}
                        onOpenClubRequest={() => pushScreen({ screen: 'clubRequest' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'clubRequest':
                return (
                    <ClubRequestScreen
                        onClose={popScreen}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubGroups':
                return <GroupsScreen onClose={popScreen} onOpenGroup={(groupID) => pushScreen({ screen: 'klubGroup', groupID })} />;
            case 'klubGroup':
                return (
                    <RosterScreen
                        groupID={s.groupID}
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenConversation={openConversation}
                        onOpenEvent={(eventID, date) => pushScreen({ screen: 'event', eventID, date })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubMembers':
                return <MemberSearchScreen onClose={popScreen} onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })} />;
            case 'klubMember':
                return (
                    <MemberScreen
                        memberID={s.memberID}
                        onClose={popScreen}
                        onOpenCash={(memberID) => pushScreen({ screen: 'klubCash', memberID })}
                        onOpenConversation={openConversation}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 14: cash for a fee; task 62 on the one-hand blocks (Što je ovo?).
            case 'klubCash':
                return (
                    <KlubCashScreen memberID={s.memberID} onClose={popScreen} onOpenFamily={(memberID) => pushScreen({ screen: 'klubCashFamily', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />
                );
            // Task 77: Naplata za cijelu obitelj (one cash entry for brothers and sisters, one confirmation; Naplata u gotovini's row).
            case 'klubCashFamily':
                return <KlubCashFamilyScreen memberID={s.memberID} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 15: who owes; task 62 on the one-hand blocks (Što je ovo?).
            case 'klubDebtors':
                return (
                    <KlubDebtorsScreen
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 25: the club's obligations (Obveze); task 63 on the one-hand blocks (Što je ovo?).
            case 'klubObligations':
                return (
                    <KlubObligationsScreen
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenDecisions={() => pushScreen({ screen: 'decisions' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 22: the cash box (Blagajna); task 62 on the one-hand blocks (Što je ovo?).
            case 'klubTreasury':
                return <KlubTreasuryScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 20: the medical certificates list; task 63 on the one-hand blocks (Što je ovo?).
            case 'klubMedical':
                return (
                    <KlubMedicalScreen
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 21's coach register; task 53 on the one-hand blocks (Što mijenjate?, Što je ovo?).
            case 'klubCoachProfile':
                return <KlubCoachProfileScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 21: my own criminal-record certificate; task 63 on the one-hand blocks (Što je ovo?).
            case 'backgroundMine':
                return <BackgroundMineScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 16: one event (both sides), ☰ › Termini, the event's form.
            case 'event':
                return (
                    <EventScreen
                        eventID={s.eventID}
                        date={s.date}
                        onClose={popScreen}
                        onOpenEvent={(eventID, date) => pushScreen({ screen: 'event', eventID, date })}
                        onOpenEventForm={(eventID, date) => pushScreen({ screen: 'klubEventForm', eventID, date })}
                        onOpenAttendance={(eventID, date) => pushScreen({ screen: 'attendance', eventID, date })}
                        onOpenMatch={(eventID, date) => pushScreen({ screen: 'teamMatch', eventID, date })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubEvents':
                return (
                    <KlubTodayScreen
                        variant="list"
                        onClose={popScreen}
                        onOpenEvent={(eventID, date) => pushScreen({ screen: 'event', eventID, date })}
                        onOpenAttendance={(eventID, date) => pushScreen({ screen: 'attendance', eventID, date })}
                        onOpenEventForm={() => pushScreen({ screen: 'klubEventForm' })}
                    />
                );
            // Task 70: Rezerviraj teren (☰, or "Klub" › Tereni with a club / day / court / time), one booking, "Klub" ☰ › Tereni.
            case 'bookCourt':
                return (
                    <BookCourtScreen
                        clubID={s.clubID}
                        day={s.day}
                        placeID={s.placeID}
                        start={s.start}
                        challengeID={s.challengeID}
                        onClose={popScreen}
                        onOpenBooking={(bookingID) => pushScreen({ screen: 'booking', bookingID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'booking':
                return <BookingScreen bookingID={s.bookingID} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'klubCourts':
                return (
                    <KlubCourtsScreen
                        onClose={popScreen}
                        onOpenBooking={(bookingID) => pushScreen({ screen: 'booking', bookingID })}
                        onOpenBookCourt={(p) => pushScreen({ screen: 'bookCourt', ...p })}
                        onOpenEvent={(eventID, date) => pushScreen({ screen: 'event', eventID, date })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 72: "Moje" ☰ › Privatni sati (my lessons, packs, Rezerviraj sat), one lesson, "Klub" ☰ › Privatni sati (the coach's own).
            case 'lessons':
                return (
                    <LessonsScreen
                        onClose={popScreen}
                        onOpenLesson={(lessonID) => pushScreen({ screen: 'lesson', lessonID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'lesson':
                return <LessonScreen lessonID={s.lessonID} onClose={popScreen} onOpenConversation={openConversation} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'klubLessons':
                return (
                    <KlubLessonsScreen
                        onClose={popScreen}
                        onOpenLesson={(lessonID) => pushScreen({ screen: 'lesson', lessonID })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 73: "Moje" ☰ › Rang-lista (or one ladder), one challenge (no chat: its fields), "Klub" ☰ › Rang-liste.
            case 'ladder':
                return (
                    <LadderScreen
                        ladderID={s.ladderID}
                        onClose={popScreen}
                        onOpenChallenge={(challengeID) => pushScreen({ screen: 'challenge', challengeID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'challenge':
                return (
                    <ChallengeScreen
                        challengeID={s.challengeID}
                        onClose={popScreen}
                        onOpenLadder={(ladderID) => pushScreen({ screen: 'ladder', ladderID })}
                        onOpenBookCourt={(p) => pushScreen({ screen: 'bookCourt', clubID: p.clubID, challengeID: p.challengeID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubLadder':
                return (
                    <KlubLadderScreen
                        onClose={popScreen}
                        onOpenLadder={(ladderID) => pushScreen({ screen: 'ladder', ladderID })}
                        onOpenChallenge={(challengeID) => pushScreen({ screen: 'challenge', challengeID })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 74: "Moje" ☰ › Turniri (or one tournament / event: entering, the draw round by round), one match (the result), "Klub" ☰ › Turniri.
            case 'tournaments':
                return (
                    <TournamentsScreen
                        tournamentID={s.tournamentID}
                        eventID={s.eventID}
                        onClose={popScreen}
                        onOpenMatch={(matchID) => pushScreen({ screen: 'tournamentMatch', matchID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'tournamentMatch':
                return (
                    <TournamentMatchScreen
                        matchID={s.matchID}
                        onClose={popScreen}
                        onOpenEvent={(eventID) => pushScreen({ screen: 'tournaments', eventID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubTournaments':
                return (
                    <KlubTournamentsScreen
                        onClose={popScreen}
                        onOpenMatch={(matchID) => pushScreen({ screen: 'tournamentMatch', matchID })}
                        onOpenTournament={(tournamentID) => pushScreen({ screen: 'tournaments', tournamentID })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 79: one team match (Termin's Utakmica tile, "Klub" › Utakmice, an alert), and "Klub" ☰ › Utakmice.
            case 'teamMatch':
                return (
                    <TeamMatchScreen
                        eventID={s.eventID}
                        date={s.date}
                        teamMatchID={s.teamMatchID}
                        onClose={popScreen}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubMatches':
                return (
                    <KlubMatchesScreen
                        onClose={popScreen}
                        onOpenMatch={(eventID, date) => pushScreen({ screen: 'teamMatch', eventID, date })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 53: one question per screen (utils/eventFormSteps.ts), Što je ovo? on its summary.
            case 'klubEventForm':
                return <KlubEventFormScreen eventID={s.eventID} date={s.date} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 17: the attendance sheet (from Danas, an event, ☰ › Dolasci) and ☰ › Dolasci (task 51: both on the one-hand blocks).
            case 'attendance':
                return <AttendanceSheetScreen eventID={s.eventID} date={s.date} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'klubAttendance':
                return (
                    <KlubAttendanceScreen
                        onClose={popScreen}
                        onOpenAttendance={(eventID, date) => pushScreen({ screen: 'attendance', eventID, date })}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 18: a concern (rule 10); the safeguarding contact's and the president's reports, kept copies, concerns.
            // Task 63 on the one-hand blocks (the concern's Što je ovo?).
            case 'concern':
                return <ConcernScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'klubSafeguarding':
                return <KlubSafeguardingScreen onClose={popScreen} reportID={s.reportID} concernID={s.concernID} />;
            // Task 19: one announcement, the club's list for its writers, the form (new / a correction).
            case 'announcement':
                return (
                    <AnnouncementScreen
                        announcementID={s.announcementID}
                        onClose={popScreen}
                        onOpenCorrection={(announcementID) => pushScreen({ screen: 'klubAnnouncementForm', announcementID })}
                    />
                );
            case 'klubAnnouncements':
                return (
                    <KlubAnnouncementsScreen
                        onClose={popScreen}
                        onOpenAnnouncementForm={() => pushScreen({ screen: 'klubAnnouncementForm' })}
                        onOpenAnnouncement={(announcementID) => pushScreen({ screen: 'announcement', announcementID })}
                    />
                );
            case 'klubAnnouncementForm':
                return (
                    <KlubAnnouncementFormScreen
                        announcementID={s.announcementID}
                        onClose={popScreen}
                        onOpenAnnouncement={(announcementID) => pushScreen({ screen: 'announcement', announcementID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 24: Glas kluba -- a poll, the club's polls for those who ask, a new poll; the decisions I may read, one decision.
            case 'poll':
                return <PollScreen pollID={s.pollID} onClose={popScreen} onOpenDecisions={() => pushScreen({ screen: 'decisions' })} />;
            case 'klubPolls':
                return (
                    <KlubPollsScreen
                        onClose={popScreen}
                        onOpenPollForm={() => pushScreen({ screen: 'klubPollForm' })}
                        onOpenPoll={(pollID) => pushScreen({ screen: 'poll', pollID })}
                    />
                );
            case 'klubPollForm':
                return <KlubPollFormScreen onClose={popScreen} onOpenPoll={(pollID) => pushScreen({ screen: 'poll', pollID })} />;
            // Task 57: "Klub" ☰ › Odluke (`activeClub`) shows the active club's decisions under its club bar; who sees which stays the API's.
            case 'decisions':
                return (
                    <DecisionsScreen
                        clubID={s.clubID ?? (s.activeClub ? activeClub?.ClubID : undefined)}
                        klubBar={!!s.activeClub}
                        onClose={popScreen}
                        onOpenDecision={(decisionID) => pushScreen({ screen: 'decision', decisionID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'decision':
                return (
                    <DecisionScreen
                        decisionID={s.decisionID}
                        onClose={popScreen}
                        onOpenDecision={(decisionID) => pushScreen({ screen: 'decision', decisionID })}
                        onOpenPoll={(pollID) => pushScreen({ screen: 'poll', pollID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 80 (PLAN §4.25): ☰ › Glasanja -- the votes called for me and my children, a minor's written consent -- and one vote
            // (its notice first, my rows on the frozen roll, the rules with their articles, an objection). The board's side is the console's.
            case 'votes':
                return (
                    <VotesScreen
                        onClose={popScreen}
                        onOpenVote={(voteID) => pushScreen({ screen: 'vote', voteID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'vote':
                return (
                    <VoteScreen
                        voteID={s.voteID}
                        onClose={popScreen}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                        onOpenVote={(voteID) => pushScreen({ screen: 'vote', voteID })}
                    />
                );
            // Task 83 (PLAN §4.28): ☰ › Volontiranje -- the clubs' actions, a minor's consent, the hours to confirm, the confirmations --
            // and one action (sign up, withdraw, the contract's PDF; its leader's volunteers and hours)
            case 'volunteering':
                return (
                    <VolunteeringScreen
                        onClose={popScreen}
                        onOpenAction={(actionID) => pushScreen({ screen: 'volunteerAction', actionID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'volunteerAction':
                return (
                    <VolunteerActionScreen
                        actionID={s.actionID}
                        onClose={popScreen}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'membership':
                return (
                    <MembershipScreen
                        memberID={s.memberID}
                        onClose={popScreen}
                        onOpenMembersList={(clubID) => pushScreen({ screen: 'membersList', clubID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'membersList':
                return <MembersListScreen clubID={s.clubID} onClose={popScreen} />;
            case 'signup':
                // The one screen that opens signed out; "Pošalji" asks for an account and comes back.
                return (
                    <SignupScreen
                        slug={s.slug}
                        signedIn={isAuthenticated}
                        onClose={popScreen}
                        onNeedAccount={() => requireAccount()}
                        onOpenMembership={(memberID) => pushScreen({ screen: 'membership', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'claim':
                return (
                    <ClaimScreen
                        code={s.code}
                        onClose={popScreen}
                        onOpenConsents={(memberID) => pushScreen({ screen: 'consents', memberID })}
                        onOpenMembership={(memberID) => pushScreen({ screen: 'membership', memberID })}
                        onOpenClubs={() => pushScreen({ screen: 'clubs' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 11: ☰ › Privole, and "Klub" mode › Upisi (task 58: one question per screen, its Što je ovo?).
            case 'consents':
                return (
                    <ConsentsScreen
                        memberID={s.memberID}
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'consents', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 12: ☰ › Članarine i uplate (task 58: the charges as rows, its levels, its Što je ovo?).
            case 'fees':
                return (
                    <FeesScreen
                        memberID={s.memberID}
                        onClose={popScreen}
                        onOpenMember={(memberID) => pushScreen({ screen: 'fees', memberID })}
                        onOpenSlip={(memberID, chargeID) => pushScreen({ screen: 'slip', memberID, chargeID })}
                        onOpenFamilySlip={() => pushScreen({ screen: 'familySlip' })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            // Task 13: the Uplatnica (a charge's row on Članarine; it was "Plati").
            case 'slip':
                return <SlipScreen chargeID={s.chargeID} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 77: Zajednička uplatnica (one slip for several children of one club; the list's row, or one slip of mine).
            case 'familySlip':
                return <FamilySlipScreen familySlipID={s.familySlipID} onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            case 'cards':
                return <CardsScreen onClose={popScreen} onOpenWhatIs={screenProps.onOpenWhatIs} onOpenHelp={onOpenHelp} />;
            // Task 11: Upisi, the list and one request; task 63 on the one-hand blocks (Što je ovo?).
            case 'klubSignups':
                return (
                    <KlubSignupsScreen
                        onClose={popScreen}
                        onOpenRequest={(requestID) => pushScreen({ screen: 'klubSignup', requestID })}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'klubSignup':
                return (
                    <KlubSignupsScreen
                        requestID={s.requestID}
                        onClose={popScreen}
                        onOpenRequest={(requestID) => pushScreen({ screen: 'klubSignup', requestID })}
                        onOpenMember={(memberID) => pushScreen({ screen: 'klubMember', memberID })}
                        onOpenWhatIs={screenProps.onOpenWhatIs}
                        onOpenHelp={onOpenHelp}
                    />
                );
            case 'auth':
                // Natrag only when the sign-up form is underneath; else sign-in is all there is.
                return <SignInScreen view={authView} onViewChange={setAuthView} onClose={visibleStack.length > 1 ? popScreen : undefined} />;
        }
    };

    // No `default` (task 66: SoonTabScreen went with TAB_PLACEHOLDERS): a tab with no case is a type error (TS2366), as in
    // renderNavScreen.
    const renderTabScreen = (tab: TabName): React.ReactElement | null => {
        // Signed out no tab is drawn: the sign-in screen or the sign-up form covers it.
        if (!isAuthenticated) return null;
        // activeTab per copy: a pre-rendered tab lights its own footer key.
        switch (tab) {
            case 'home': return <HomeScreen {...screenProps} activeTab={tab} />;
            case 'you': return <YouScreen {...screenProps} activeTab={tab} />;
            case 'groups': return <GroupsTabScreen {...screenProps} activeTab={tab} />;
            // Task 16: Raspored ("Moje") and Danas ("Klub").
            case 'schedule': return <ScheduleScreen {...screenProps} activeTab={tab} />;
            case 'today': return <KlubTodayScreen {...screenProps} activeTab={tab} variant="today" />;
            // Task 18: Poruke in both modes ("Moje": every club, a filter per club; "Klub": the active club's).
            case 'messages':
            case 'clubMessages': return <MessagesScreen {...screenProps} activeTab={tab} />;
        }
    };

    return (
        <RealtimeProvider
            baseUrl={config.api.baseUrl}
            // Offline mode: no socket either. Off again, it reconnects and the
            // polling hook catches up on what was missed. The token is the login state's
            // (AuthProvider), never read from storage (task 36).
            token={isAuthenticated && !isOffline ? accessToken : null}
            onConnectionChange={(connected) => useRealtimeStore.getState().setConnected(connected)}
            onAnyEvent={(event, payload) => {
                useRealtimeStore.getState().bump();
                // My clubs changed: a role given, changed or taken (the API's clubsNotify), the
                // active club switched on another device.
                if (event === 'clubs:changed') void loadMine();
                // My people changed: a child added, a link made, ended or changed, an invitation.
                if (event === 'persons:changed') void loadPersons();
                // A club's member records changed (task 08; payload { ClubID, What }): my
                // memberships read again. The open club screens listen for it themselves.
                // (task 12) ... or its fees: what I owe is read with them.
                if (event === 'club:changed' && ['members', 'fees'].includes((payload as { What?: string } | null | undefined)?.What ?? '')) void loadMemberships();
                // (task 14) A payment reached the club for a member whose fees I see ("Plaćeno" at once): to my own room.
                if (event === 'fees:changed') void loadMemberships();
                // (task 16) An event of my people changed, or somebody answered for one of them: Raspored reads again.
                if (event === 'events:changed' || (event === 'club:changed' && (payload as { What?: string } | null | undefined)?.What === 'events')) void loadSchedule();
                // (task 18) The chat: a new message to my own room (its text is a member's to read: it is appended to the open
                // thread and the list re-reads), a change in the open conversation's room, my list moved (the roster).
                if (event === 'message:new') {
                    const m = payload as { ConversationID?: number; MessageID?: number; FromUserID?: number; FromName?: string; Kind?: string; Body?: string; ReplyToMessageID?: number | null; SentAt?: string } | null;
                    const chatState = useChatStore.getState();
                    if (m?.ConversationID && m.ConversationID === chatState.openConversationID && m.Kind === 'text' && !m.ReplyToMessageID) {
                        chatState.appendMessage({ MessageID: Number(m.MessageID), ConversationID: m.ConversationID, FromUserID: m.FromUserID ?? null, FromName: m.FromName ?? '', Kind: 'text', Body: m.Body ?? '', SentAt: String(m.SentAt ?? new Date().toISOString()) });
                    } else if (m?.ConversationID && m.ConversationID === chatState.openConversationID) chatState.bumpThread();
                    chatState.bumpRevision();
                }
                if (event === 'message:changed') useChatStore.getState().bumpThread();
                if (event === 'message:read') {
                    const r = payload as { ConversationID?: number; UserID?: number; LastReadMessageID?: number } | null;
                    if (r?.ConversationID && r.UserID) useChatStore.getState().updateRead(r.ConversationID, r.UserID, Number(r.LastReadMessageID ?? 0));
                }
                if (event === 'conversations:changed') useChatStore.getState().bumpRevision();
                // (task 19) A club's announcement reached me, was corrected or withdrawn, or somebody opened one I wrote.
                if (event === 'announcements:changed' || (event === 'club:changed' && (payload as { What?: string } | null | undefined)?.What === 'announcements')) {
                    void loadAnnouncements();
                    useClubAnnouncementsStore.getState().bump();
                }
                // (task 24) A poll was asked of me, closed, or answered (mine: the counts); the club's polls or decisions changed.
                if (event === 'polls:changed' || (event === 'club:changed' && (payload as { What?: string } | null | undefined)?.What === 'polls')) {
                    void loadPolls();
                }
                // (task 25) Početna reads its one answer again when one of its parts may have changed.
                if (['events:changed', 'fees:changed', 'announcements:changed', 'polls:changed', 'persons:changed'].includes(event)
                    || (event === 'club:changed' && ['events', 'fees', 'announcements', 'polls', 'members', 'consents', 'medical'].includes((payload as { What?: string } | null | undefined)?.What ?? ''))) {
                    void loadHome();
                }
                if (event === 'conversation:typing') {
                    const ty = payload as { ConversationID?: number; UserID?: number } | null;
                    if (ty?.ConversationID && ty.UserID) useChatStore.getState().setTyping(ty.ConversationID, ty.UserID);
                }
                if (event === 'notification:new') {
                    const type = (payload as { Type?: string } | null | undefined)?.Type ?? '';
                    if (type === 'club_role_added' || type === 'club_request_approved') void loadMine();
                    // A club's invitation (task 10) is read with my people.
                    if (type.startsWith('guardian_') || type === 'member_invite') void loadPersons();
                    // The club answered my request: an accepted leave or correction changes my memberships.
                    if (type === 'member_request_decided') void loadMemberships();
                }
            }}
        >
            <View style={{ flex: 1, backgroundColor: colors.appBackground }} {...swipePanNav.panHandlers}>
                {/* Task 17: attendance taps still on this phone are sent when the connection is back. */}
                {isAuthenticated ? <AttendanceOutboxRunner /> : null}
                {/* Previous tab — only mounted while a tab-swipe is in flight. */}
                {isTabSwiping && swipeTargetTab && (
                    <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.appBackground }]} pointerEvents="none">
                        <SwipeBackScope live={false}>{renderTabScreen(swipeTargetTab)}</SwipeBackScope>
                    </View>
                )}

                {/* Main tab content — slides right during a tab swipe. Under a pushed
                    screen it is hidden from VoiceOver / TalkBack like a covered layer
                    (task 44, weAndMe's 46), so swiping past the screen's last element does
                    not reach the tab's (Početna, Danas, Poruke …). */}
                <Animated.View
                    ref={inertOnWeb(!!currentScreen)}
                    style={[StyleSheet.absoluteFill, { backgroundColor: colors.appBackground, transform: [{ translateX: tabSwipeX }] }]}
                    accessibilityElementsHidden={!!currentScreen}
                    importantForAccessibility={currentScreen ? 'no-hide-descendants' : 'auto'}
                >
                    <SwipeBackScope live={!currentScreen}>{renderTabScreen(activeTab)}</SwipeBackScope>
                </Animated.View>

                {/* The stack (task 40, weAndMe's 41: utils/navLayers.ts): one layer per entry
                    of the stack as shown, the top five mounted, keyed so a push or a pop
                    leaves the others alone -- Back finds a screen as it was left (its scroll,
                    the rows it loaded, a typed search, a chosen filter). The top takes the
                    touches, is live and slides on its own value (layerX: a push slides the
                    top in, a swipe slides it out, a covered layer stays at 0); the one under
                    it is drawn, and is what the swipe reveals; deeper ones are hidden. The
                    pop at the end of a swipe lands on the layer already shown, in place. A
                    covered layer is frozen: App's re-renders skip it. The top has no
                    backgroundColor on purpose: nested SwipeBackViews need the layer below to
                    show through, and every screen paints its own background. */}
                {navLayers(visibleStack, isNavSwiping ? navSwipeTarget : null).map((layer) => (
                    <Animated.View
                        key={layer.key}
                        ref={inertOnWeb(!layer.live)}
                        style={[
                            StyleSheet.absoluteFill,
                            !layer.live && { backgroundColor: colors.appBackground },
                            !layer.visible && { opacity: 0 },
                            { transform: [{ translateX: xOf(layer.key, layer.live && slideIn ? SCREEN_WIDTH : 0) }] },
                        ]}
                        pointerEvents={layer.live ? 'auto' : 'none'}
                        accessibilityElementsHidden={!layer.live}
                        importantForAccessibility={layer.live ? 'auto' : 'no-hide-descendants'}
                        onAccessibilityEscape={layer.live ? accessibilityBack : undefined}
                    >
                        <SwipeBackScope live={layer.live}>
                            <Freeze frozen={!layer.live}>{renderNavScreen(layer.screen)}</Freeze>
                        </SwipeBackScope>
                    </Animated.View>
                ))}
            </View>
        </RealtimeProvider>
    );
}

const rootStyles = StyleSheet.create({
    root: { flex: 1 },
    // The window round the app: the column sits in its middle (utils/wideLayout.ts).
    window: { flex: 1, alignItems: 'center' },
    column: { flex: 1, width: '100%', overflow: 'hidden' },
});

/**
 * A wide window (task 47; docs/LAYOUT-ONE-HAND.md §2 "A wide window", utils/wideLayout.ts): above about 700 pt the whole app
 * -- the get-the-app bar, the tab layer and every layer of the stack (the header, the club bar, the page, the bottom buttons,
 * the tab bar) -- in one centred column of at most 600 pt, the app's background outside it, a hairline at its edges; up to
 * 700 the whole window, as before. The same tree at every width (only the column's styles change), so a window made wider or
 * narrower keeps every screen and the stack as they are. Its `overflow: 'hidden'` keeps a sliding layer inside it.
 */
function AppColumn({ children }: { children: React.ReactNode }) {
    const { colors } = useTheme();
    const { width } = useWindowDimensions();
    const max = appMaxWidthOf(wideModeOf(width));
    const edges = max === null ? null : { maxWidth: max, borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth, borderColor: colors.headerBorder };
    return (
        <View style={[rootStyles.window, { backgroundColor: colors.appBackground }]}>
            <View style={[rootStyles.column, edges]}>{children}</View>
        </View>
    );
}

export default function App() {
    return (
        <SafeAreaProvider>
            {/* Theme only reads the persisted settings store, so it sits above
                AllProviders — every screen, including AuthScreen, is themed. */}
            <AppThemeProvider>
                <AllProviders
                    apiConfig={{
                        baseUrl: config.api.baseUrl,
                        timeout: config.api.timeout,
                        // Picks the AppConfig.min_required_version_naterenu row (PLAN §1.2:
                        // the app, native and web), so the app's floor is its own.
                        appName: 'naterenu',
                        // Offline mode (Settings): refuse every request but the
                        // session calls, read at send time from the store.
                        shouldBlockRequest: shouldBlockWhileOffline,
                        // A 503 with the operator's message puts up the maintenance screen.
                        onMaintenance: (message) => useMaintenanceStore.getState().set(message),
                        // Task 37: every write in flight is counted, so a restart into an over-the-air
                        // update waits for a save, a payment recorded, a message or an upload.
                        onWriteChange: countWrite,
                        // A 401 on any call (4001 / 4002: signed out elsewhere, "Odjavi sa svih
                        // uređaja" in the console, a password changed or reset): the session ends at
                        // once if that call's token is still the login (task 43, weAndMe's 45, AuthProvider).
                        onUnauthorized: reportUnauthorized,
                    }}
                    storageConfig={{
                        namespace: 'naTerenuApp',
                    }}
                >
                    <View style={rootStyles.root}>
                        {/* Task 47: a wide window draws the app in a centred column (AppColumn, utils/wideLayout.ts). */}
                        <AppColumn>
                            {/* Web, in a phone's browser only: "get the app" -- its own row, never
                                in front of a form, never in the phone app (PLAN §2.4). */}
                            <GetAppBar />
                            <View style={rootStyles.root}>
                                <AppContent />
                            </View>
                        </AppColumn>
                        {/* The app's own dialog: what appAlert shows in a browser, over the whole window. */}
                        <AppDialogHost />
                    </View>
                </AllProviders>
            </AppThemeProvider>
        </SafeAreaProvider>
    );
}
