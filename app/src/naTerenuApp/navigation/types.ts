import type { HelpArticleID } from '../assets/helpContent';
import type { AppMode } from '../stores/useAppModeStore';
import type { WhatIsParams } from '../utils/whatIsView';

/**
 * The tabs of both footers (PLAN §2.3), as navigation/appTabs.ts draws them:
 *   "Moje" mode   Početna · Raspored · Poruke · ☰ Izbornik      home · schedule · messages · you
 *   "Klub" mode   Danas · Grupe · Poruke · ☰                    today · groups · clubMessages · you
 * 'you' is the ☰ Menu's key in both (weAndMe's name for it, kept so ported code reads the
 * same). Which footer shows is stores/useAppModeStore (moje | klub).
 */
export type MojeTabName = 'home' | 'schedule' | 'messages' | 'you';
export type KlubTabName = 'today' | 'groups' | 'clubMessages' | 'you';
export type TabName = MojeTabName | KlubTabName;

/**
 * What a tab screen may do, as App.tsx's AppContent hands it to every tab (task 45, weAndMe's `ScreenNavigationProps`):
 * only AppContent pushes, pops and switches tabs, a tab screen calls these. Every one is required (tempoLab's choice,
 * not weAndMe's optional ones), so the type checker sees AppContent pass each. A new place a tab opens is one more line
 * here and in AppContent's `screenProps` (`stores/__tests__/navigationProps.test.ts`).
 */
export interface ScreenNavigationProps {
    activeTab: TabName;
    onTabPress: (tab: TabName) => void;
    onLogoutRequest: () => void;
    onOpenAlerts: () => void;
    onOpenProfile: () => void;
    onOpenSettings: () => void;
    /** No id opens the How-to index. */
    onOpenHelp: (articleId?: HelpArticleID) => void;
    /** Task 46: a page's Što je ovo? (components/WhatIsRow → screens/WhatIsScreen), with the page's texts and articles. */
    onOpenWhatIs: (params: WhatIsParams) => void;
    /** Task 48: Početna's Za koga? (more than one child): the pick as Choice buttons. */
    onOpenPersonPick: () => void;
    /** Moji klubovi, the switcher: KlubBar's club, ☰'s "Promijeni klub", "Klub: …" with several clubs and none chosen. */
    onOpenClubs: () => void;
    /** A mode opened (hooks/useClubs: "Klub: …", "Natrag u Moje", the switcher's pick): its first tab, nothing pushed. */
    onOpenMode: (mode: AppMode) => void;
    /** Moja djeca; with a child, that child's page. */
    onOpenChildren: (childID?: number) => void;
    onOpenMembership: (memberID: number) => void;
    /** "Imam kod za povezivanje": the claim by code, starting clean. */
    onOpenClaim: () => void;
    /** Privole; with a member, that member's. */
    onOpenConsents: (memberID?: number) => void;
    /** Članarine; with a member, that member's card. */
    onOpenFees: (memberID?: number) => void;
    /** One event; with a day, that occurrence. */
    onOpenEvent: (eventID: number, date?: string) => void;
    onOpenAnnouncement: (announcementID: number) => void;
    onOpenPoll: (pollID: number) => void;
    /** Poruke's "+ Nova obavijest" and "+ Nova anketa", for a writer. */
    onOpenAnnouncementForm: () => void;
    onOpenPollForm: () => void;
    /** "Klub" mode: a group's roster (Grupe, Danas' groups). */
    onOpenGroup: (groupID: number) => void;
    /** "Klub" mode, Danas: an occurrence's attendance sheet, "+ Novi termin", and the cards of my roles. */
    onOpenAttendance: (eventID: number, date: string) => void;
    onOpenEventForm: () => void;
    onOpenSignups: () => void;
    onOpenDebtors: () => void;
    onOpenObligations: () => void;
    /** Task 50: Danas' Blagajna tile (Brzi unos), for the roles KLUB_MENU gives Blagajna. */
    onOpenTreasury: () => void;
    /** Task 70: one court booking (Raspored's rows, Početna's tile). */
    onOpenBooking: (bookingID: number) => void;
    /** Task 74: one tournament match's page (Početna's Meč danas tile). */
    onOpenTournamentMatch: (matchID: number) => void;
    /** Task 72: one private lesson (Raspored's row). */
    onOpenLesson: (lessonID: number) => void;
}
