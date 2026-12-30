import { create } from 'zustand';
import type { AuthRoutedView } from '@library/screens/AuthScreen';
import type { TabName } from '../navigation/types';
import type { HelpArticleID } from '../assets/helpContent';
import type { WhatIsParams } from '../utils/whatIsView';

/**
 * Screens that are pushed on top of the current tab rather than replacing it.
 * A new screen is one more line here and one more case in App.tsx's renderNavScreen -- and,
 * if it has an address on the web, a row in navigation/webRoutes.ts (and, if anybody may open
 * it signed out, PUBLIC_SCREENS).
 */
export type NavScreen =
    | { screen: 'alerts' }
    | { screen: 'profile' }
    | { screen: 'settings' }
    // Task 39 (weAndMe's task 38): Postavke' last section, O aplikaciji Na Terenu (the version, the updates, the legal pages,
    // contact; /postavke/o-aplikaciji), and NOVOSTI (from O aplikaciji › Verzija and from Postavke; /postavke/novosti).
    | { screen: 'about' }
    | { screen: 'whatsnew' }
    // Task 46 (weAndMe's task 51; docs/LAYOUT-ONE-HAND.md §7.2): Postavke › Prikaz › Veličina's one question, Koliko veliko?
    // (Manja · Srednja · Veća). No web address of its own: it keeps /postavke.
    | { screen: 'size' }
    // Task 46: Što je ovo?, a page's last row (components/WhatIsRow): the page's name, its texts as i18n keys with their
    // variables and its help articles, small and JSON-safe (utils/whatIsView.ts WhatIsParams; the layers are keyed by them).
    // No web address: it keeps the page's. Public, because the sign-up form has one (task 61).
    | { screen: 'whatIs' } & WhatIsParams
    // Task 48 (docs/LAYOUT-ONE-HAND.md §2 "Početna", §6 question 5): Za koga?, Početna's person pick with more than one child
    // (Svi, each child, Ja as Choice buttons; a tap picks and goes back). No params: the pick is usePersonsStore `selected`.
    // No web address: it keeps Početna's.
    | { screen: 'personPick' }
    // "Moja djeca": my children, a child's adults, the invitations (PLAN §3.2 steps 4-5).
    // `childID` opens that child's page straight away (Home's people row, an alert).
    | { screen: 'children'; childID?: number }
    // My clubs: the clubs where I hold a role, and the "Klub" mode switcher (PLAN §2.3).
    | { screen: 'clubs' }
    // Prijava kluba (/prijava-kluba, PLAN §3.1 steps 1-3; task 07): the lookup by OIB, the club
    // request and its status. Needs an account; the site's "Prijavite klub" links here.
    | { screen: 'clubRequest' }
    // Task 08, "Klub" mode: ☰ › Popis grupe (the groups, as the tab Grupe), a group's roster
    // (/klub/grupe/<id>), ☰ › Članovi (the member search) and a member's page (/klub/clanovi/<id>).
    | { screen: 'klubGroups' }
    | { screen: 'klubGroup'; groupID: number }
    | { screen: 'klubMembers' }
    | { screen: 'klubMember'; memberID: number }
    // task 14: cash for a fee (the treasurer, the president)
    | { screen: 'klubCash'; memberID: number }
    // task 77: Naplata za cijelu obitelj (/klub/clanovi/<id>/gotovina-obitelj): one cash entry for a member and the brothers and
    // sisters by a common payer, one confirmation (Naplata u gotovini's row; the treasurer, the president)
    | { screen: 'klubCashFamily'; memberID: number }
    // task 15: ☰ › Dužnici (/klub/duznici): who owes, as my role sees it
    | { screen: 'klubDebtors' }
    // task 25: ☰ › Obveze (/klub/obveze): the club's obligations for the board (from the data and the calendar of the law)
    | { screen: 'klubObligations' }
    // task 22: ☰ › Blagajna (/klub/blagajna): the cash box's balance, a quick cash entry with the bill's photo
    | { screen: 'klubTreasury' }
    | { screen: 'klubMedical' }
    // task 21: "Klub" ☰ › Moj profil trenera (/klub/profil-trenera: the coach's own profile in the active club, the proposal),
    // "Moje" ☰ › Posebno uvjerenje (/posebno-uvjerenje: my criminal-record records in every club and who looked at them)
    | { screen: 'klubCoachProfile' }
    | { screen: 'backgroundMine' }
    // task 16: one event (date = the occurrence's day; none = the event and my next occurrences of it), ☰ › Termini
    // (/klub/dogadaji), the event's form (no eventID = a new one)
    | { screen: 'event'; eventID: number; date?: string }
    | { screen: 'klubEvents' }
    | { screen: 'klubEventForm'; eventID?: number; date?: string }
    // Task 70 (PLAN §4.18): ☰ › Rezerviraj teren (/rezervacija; "Klub" › Tereni opens it with the club, a day, a court and a
    // time picked: Rezerviraj za nekoga), one booking's page (/rezervacija/<id>: Raspored, Početna, an alert), "Klub" ☰ › Tereni
    // (/klub/tereni: the day's sheet per court, a block).
    | { screen: 'bookCourt'; clubID?: number; day?: string; placeID?: number; start?: string; challengeID?: number }
    | { screen: 'booking'; bookingID: number }
    | { screen: 'klubCourts' }
    // Task 72 (PLAN §4.19): "Moje" ☰ › Privatni sati (/privatni-sati: my lessons and packs, Rezerviraj sat), one lesson's page
    // (/privatni-sati/<id>: Raspored, an alert, the coach's times), "Klub" ☰ › Privatni sati (/klub/privatni-sati: the coach's own).
    | { screen: 'lessons' }
    | { screen: 'lesson'; lessonID: number }
    | { screen: 'klubLessons' }
    // Task 73 (PLAN §4.20): "Moje" ☰ › Rang-lista (/rang-lista: my clubs' ladders; /rang-lista/<id> one ladder, also "Klub"'s and an
    // alert's), one challenge's page (/izazov/<id>: the ladder, an alert), "Klub" ☰ › Rang-liste (/klub/rang-liste: disputes, the ladders,
    // Nova rang-lista). Rezerviraj teren from a challenge is `bookCourt` with its `challengeID`.
    | { screen: 'ladder'; ladderID?: number }
    | { screen: 'challenge'; challengeID: number }
    | { screen: 'klubLadder' }
    // Task 74 (PLAN §4.21): "Moje" ☰ › Turniri (/turniri: my clubs' tournaments; /turniri/<id> one tournament -- an alert of a partner's
    // question or an entry --; /turniri/disciplina/<id> one event: entering, the draw round by round -- the draw's alert --), one match's
    // page (/turnir-mec/<id>: the result, confirm, dispute; Početna's Meč danas, its alerts), "Klub" ☰ › Turniri (/klub/turniri: the day's
    // order of play per court, results from the court side).
    | { screen: 'tournaments'; tournamentID?: number; eventID?: number }
    | { screen: 'tournamentMatch'; matchID: number }
    | { screen: 'klubTournaments' }
    // Task 79 (PLAN §4.24): one team match's page (/utakmica/<event>/<day> -- Termin's Utakmica row, "Klub" › Utakmice; an alert's
    // match_called / match_result opens it by its TeamMatchID, /utakmica/<id>), and "Klub" ☰ › Utakmice (/klub/utakmice).
    | { screen: 'teamMatch'; eventID?: number; date?: string; teamMatchID?: number }
    | { screen: 'klubMatches' }
    // Task 17: one occurrence's attendance sheet (/klub/evidencija/<event>/<day>), and ☰ › Evidencija (/klub/evidencija).
    | { screen: 'attendance'; eventID: number; date: string }
    | { screen: 'klubAttendance' }
    // Task 18: ☰ › Prijavi zabrinutost (/zabrinutost, both modes: rule 10), and "Klub" ☰ › Zaštita djece (/klub/zastita: the
    // safeguarding contact's and the president's reports, kept copies and concerns; from an alert, straight to one).
    | { screen: 'concern' }
    | { screen: 'klubSafeguarding'; reportID?: number; concernID?: number }
    // Task 19: one club announcement (/obavijest/<id>, both modes: what it shows is the API's), "Klub" ☰ › Obavijesti
    // (/klub/obavijesti: the club's for those who write them), and the form (/klub/obavijesti/nova; with an id the
    // correction, /obavijest/<id>/ispravak).
    | { screen: 'announcement'; announcementID: number }
    | { screen: 'klubAnnouncements' }
    | { screen: 'klubAnnouncementForm'; announcementID?: number }
    // Task 24: Glas kluba -- one poll (/anketa/<id>, both modes), "Klub" ☰ › Ankete (/klub/ankete) and a new poll
    // (/klub/ankete/nova); ☰ › Odluke (/odluke; "Klub" mode /klub/odluke: the active club's) and one decision (/odluka/<id>).
    // Task 57: "Klub" ☰ › Odluke is `activeClub: true` (navigation/appTabs.ts KLUB_MENU), and AppContent hands the screen the
    // active club's id (it passed none, so the list showed every club's); a menu row cannot hold the id itself (it changes).
    | { screen: 'poll'; pollID: number }
    | { screen: 'klubPolls' }
    | { screen: 'klubPollForm' }
    | { screen: 'decisions'; clubID?: number; activeClub?: true }
    | { screen: 'decision'; decisionID: number }
    // Task 80 (PLAN §4.25): "Moje" ☰ › Glasanja (/glasanja): the club votes called for me and my children -- "Imaš pravo glasa"
    // or why not, the parent's written consent for a minor (14-17) --, and one vote (/glasanje/<id>): its rules with their
    // articles, my rows on its frozen roll, an objection before it opens. Calling a vote and the statute are the console's.
    | { screen: 'votes' }
    | { screen: 'vote'; voteID: number }
    // Task 83 (PLAN §4.28): "Moje" ☰ › Više › Volontiranje (/volontiranje): the clubs' open actions, a minor's written consent (čl. 12),
    // the hours the leader entered to confirm, my sign-ups, "Trebam potvrdu"; and one action (/volontiranje/<id>): sign up (a question
    // per page), withdraw, the contract's PDF, and for its leader the volunteers, Prihvati · Odbij and the hours. The rest is the console's.
    | { screen: 'volunteering' }
    | { screen: 'volunteerAction'; actionID: number }
    // Task 08, "Moje" mode: one of my memberships or my child's (/klubovi/clanstvo/<id>), and
    // the members list for a member of that club (/klubovi/<club>/popis-clanova).
    | { screen: 'membership'; memberID: number }
    | { screen: 'membersList'; clubID: number }
    // The club's sign-up form (/k/<slug>/upis, PLAN §3.3; task 11): READABLE SIGNED OUT, sending
    // needs an account.
    | { screen: 'signup'; slug: string }
    // Claiming a member with the personal code from the club's letter (/p/<code>, PLAN §3.2).
    // `code` '' = opened from "Imam kod za povezivanje": the code is typed or scanned there.
    | { screen: 'claim'; code: string }
    // Task 11. ☰ › Privole (/privole): everybody I sign for; with a member (/privole/<id>) that
    // member's consents, texts and history. "Klub" mode › Upisi (/klub/upisi): the active club's
    // sign-up requests, and one request with its decision (/klub/upisi/<id>).
    | { screen: 'consents'; memberID?: number }
    // Task 12. ☰ › Članarine (/clanarine): everybody whose fees I may see; with a member (/clanarine/<id>) that member's card.
    | { screen: 'fees'; memberID?: number }
    // Task 13. "Plati" on an open charge (/clanarine/<member>/uplatnica/<charge>): the slip with its barcode, copy, share.
    | { screen: 'slip'; memberID: number; chargeID: number }
    // Task 77. Članarine's Zajednička uplatnica (/clanarine/zajednicka): the open charges of several children of one club on one
    // slip; with an id (/clanarine/zajednicka/<id>) one family slip of mine.
    | { screen: 'familySlip'; familySlipID?: number }
    // Task 78. ☰ › Članska iskaznica (/iskaznica): my card and my children's -- the code that changes every 30 seconds, the
    // printed card, the photo on this phone. It opens with no signal (stores/useCardsStore).
    | { screen: 'cards' }
    | { screen: 'klubSignups' }
    | { screen: 'klubSignup'; requestID: number }
    // Sign in / sign up: the only thing a signed-out person sees besides the sign-up form
    // (PLAN §2.4). App.tsx keeps it on top while nobody is signed in and drops it the moment
    // somebody is, which reveals what waited underneath (requireAccount) -- on the web its
    // address too. Which form shows is `authView` (/prijava, /registracija).
    | { screen: 'auth' }
    // How to: no articleId is the index, one is that article. Index and article
    // are separate entries so Back walks article → index → wherever it came from.
    | { screen: 'help'; articleId?: HelpArticleID };

/**
 * The ONLY screens that work signed out (PLAN §2.4: "nothing works signed out except reading
 * the sign-up form"): the form and, since task 46, its Što je ovo? page (docs/LAYOUT-ONE-HAND.md §2
 * "What is this?"; it shows texts only, nothing of an account). Signed out, every other pushed screen
 * waits under the sign-in screen and shows after signing in; with no sign-in screen above it, it is
 * dropped (App.tsx). A help article opened from Što je ovo? signed out waits so too (help is not public).
 */
const PUBLIC_SCREENS: ReadonlySet<NavScreen['screen']> = new Set(['signup', 'whatIs']);

export const isPublicScreen = (s: NavScreen): boolean => PUBLIC_SCREENS.has(s.screen);

/**
 * The stack as it is KEPT (and as a history entry records it): signed in, every screen but
 * sign-in; signed out, the public screens, sign-in, and a private screen only while a sign-in
 * screen above it is waiting to open it.
 */
export const keptNavStack = (stack: NavScreen[], signedIn: boolean): NavScreen[] => {
    if (signedIn) return stack.filter((s) => s.screen !== 'auth');
    const lastAuth = stack.map((s) => s.screen).lastIndexOf('auth');
    return stack.filter((s, i) => s.screen === 'auth' || isPublicScreen(s) || i < lastAuth);
};

/** The stack as it is SHOWN: signed out, a private screen waiting for a sign-in is not drawn. */
export const visibleNavStack = (stack: NavScreen[], signedIn: boolean): NavScreen[] =>
    keptNavStack(stack, signedIn).filter((s) => signedIn || s.screen === 'auth' || isPublicScreen(s));

const sameScreen = (a: NavScreen, b: NavScreen): boolean => JSON.stringify(a) === JSON.stringify(b);

interface AppNavigationState {
    activeTab: TabName;
    showLogoutQuestion: boolean;
    unreadNotificationsCount: number;
    navStack: NavScreen[];
    /**
     * Which form the `auth` screen shows. Here, not inside AuthScreen, so the web app's
     * addresses (/prijava, /registracija) and the browser's back button can steer it.
     */
    authView: AuthRoutedView;

    setActiveTab: (tab: TabName) => void;
    setShowLogoutQuestion: (show: boolean) => void;
    pushScreen: (screen: NavScreen) => void;
    popScreen: () => void;
    clearNavStack: () => void;
    replaceNavStack: (stack: NavScreen[]) => void;
    setAuthView: (view: AuthRoutedView) => void;
    setUnreadNotificationsCount: (count: number) => void;
}

export const useAppNavigationStore = create<AppNavigationState>((set) => ({
    activeTab: 'home',
    showLogoutQuestion: false,
    unreadNotificationsCount: 0,
    navStack: [],
    authView: 'login',

    setActiveTab: (activeTab) => set({ activeTab }),
    setShowLogoutQuestion: (showLogoutQuestion) => set({ showLogoutQuestion }),
    pushScreen: (screen) => set((state) => {
        const top = state.navStack[state.navStack.length - 1];
        // Never the same screen twice in a row: a second tap pushes nothing. Screens
        // with a parameter (a help article, a child) are the same only with the same one.
        if (top && sameScreen(top, screen)) return state;
        return { navStack: [...state.navStack, screen] };
    }),
    popScreen: () => set((state) => ({ navStack: state.navStack.slice(0, -1) })),
    clearNavStack: () => set({ navStack: [] }),
    replaceNavStack: (navStack) => set({ navStack }),
    setAuthView: (authView) => set((state) => (state.authView === authView ? state : { authView })),
    setUnreadNotificationsCount: (unreadNotificationsCount) => set({ unreadNotificationsCount }),
}));
