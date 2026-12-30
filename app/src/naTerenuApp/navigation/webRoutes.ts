import type { AuthRoutedView } from '@library/screens/AuthScreen';
import type { NavScreen } from '../stores/useAppNavigationStore';
import { keptNavStack } from '../stores/useAppNavigationStore';
import type { AppMode } from '../stores/useAppModeStore';
import { KLUB_MENU, MOJE_MENU, menuScreen, type MenuItemDef } from './appTabs';
import type { TabName } from './types';

/**
 * THE route table: every address the app answers on the web, in one place (PLAN §2.4; task 06,
 * naRedu's webRoutes.ts by way of mojaRunda's). The phone app uses the same table for the links
 * that open it (universal links / App Links for /k/* and /p/*: appLinks.js, utils/appLinks.ts).
 *
 * The app navigates with stores (useAppNavigationStore: a tab, a stack of pushed screens, the
 * sign-in form; useAppModeStore: "Moje" or "Klub"), not a router. On the web,
 * navigation/webHistory.ts turns an address into that state at a cold load and the state back
 * into an address on every change.
 *
 *   /                    Početna -- or, on a device in "Klub" mode, Danas (the device's mode)
 *   /raspored, /poruke, /izbornik          "Moje" mode's tabs
 *   /klub, /klub/grupe, /klub/poruke, /klub/izbornik     "Klub" mode's tabs
 *   /k/<slug>/upis       the club's sign-up form (PLAN §3.3; task 11) -- THE ONE SCREEN THAT
 *                        OPENS SIGNED OUT. /k/<slug> alone opens it too (the club's public page
 *                        is the site's)
 *   /p/<code>            claiming a member with the code from the club's letter (task 10:
 *                        XXXXX-XXXXX; opened from a button with no code it has no address)
 *                        -- PRINTED ON LETTERS
 *   /prijava             sign in   (the `auth` screen)
 *   /registracija        sign up
 *   /djeca, /djeca/<id>  "Moja djeca", one child
 *   /klub/grupe/<id>     a group's roster; /klub/clanovi/<id> a member's page (task 08)
 *   /klubovi/clanstvo/<id>             my membership or my child's (the member record's id)
 *   /klubovi/<club>/popis-clanova      the members list for a member of that club
 *   /clanarine/<member>/uplatnica/<charge>   the Uplatnica: one charge's slip with its barcode (task 13; "Plati" until task 58)
 *   /clanarine/zajednicka, /clanarine/zajednicka/<id>   Zajednička uplatnica: one slip for several children (task 77)
 *   /klub/clanovi/<id>/gotovina-obitelj   Naplata za cijelu obitelj: one cash entry for the family (task 77)
 *   /termin/<event>/<day>, /termin/<event>     one event: its occurrence on that day, or the event alone (task 16)
 *   /klub/dogadaji/novi, /klub/dogadaji/<event>[/<day>]/uredi   a new event, a change (task 16)
 *   /klub/evidencija/<event>/<day>     one occurrence's attendance sheet (task 17; ☰ › Dolasci is /klub/evidencija)
 *   /obavijest/<id>                    one club announcement (task 19; its mail links here), /obavijest/<id>/ispravak its correction
 *   /klub/obavijesti/nova              a new announcement ("Klub" mode; ☰ › Obavijesti kluba is /klub/obavijesti)
 *   /anketa/<id>                       one poll (task 24; its alert opens it), /klub/ankete/nova a new poll ("Klub" ☰ › Ankete is /klub/ankete)
 *   /odluka/<id>                       one decision of a club's register (task 24; ☰ › Odluke is /odluke, "Klub" mode /klub/odluke)
 *   /rezervacija/<id>                  one court booking (task 70; ☰ › Rezerviraj teren is /rezervacija, "Klub" ☰ › Tereni /klub/tereni)
 *   /privatni-sati/<id>                one private lesson (task 72; ☰ › Privatni sati is /privatni-sati, "Klub" ☰ › /klub/privatni-sati)
 *   /rang-lista/<id>, /izazov/<id>     one ladder, one challenge (task 73; ☰ › Rang-lista is /rang-lista, "Klub" ☰ › /klub/rang-liste)
 *   /turniri/<id>, /turniri/disciplina/<id>, /turnir-mec/<id>   one tournament, one event, one match (task 74; ☰ › Turniri is /turniri,
 *                                      "Klub" ☰ › /klub/turniri)
 *   /volontiranje/<id>                 one volunteering action (task 83; ☰ › Volontiranje is /volontiranje)
 *   /utakmica/<event>/<day>, /utakmica/<id>   one team match (task 79: Termin's Utakmica tile; an alert's by its id; "Klub" ☰ › /klub/utakmice)
 *   /postavke/o-aplikaciji, /postavke/novosti   Postavke › O aplikaciji Na Terenu and NOVOSTI (task 39; ☰ › Postavke is /postavke)
 *   ☰'s rows             each MenuItemDef's `path` (navigation/appTabs.ts): /klubovi, /clanarine,
 *                        /privole, /profil, /postavke, /pomoc, /obavijesti; "Klub" mode's
 *                        /klub/dogadaji, /klub/evidencija, /klub/popis, /klub/clanovi, /klub/upisi,
 *                        /klub/obavijesti, /klub/lijecnicki, /klub/duznici, /klub/blagajna,
 *                        /klub/ankete, /klub/obveze; task 70's /rezervacija and /klub/tereni (shown only while the
 *                        club's feature `booking` is on: utils/featureGate.ts)
 *
 * A row is a pattern (`:name` is one path segment). A screen with no row keeps the address of
 * the nearest screen below it that has one (its tab's at the bottom); a reload restores it from
 * the browser's history entry. Adding an address is one row here -- or, for a ☰ row, its `path`
 * in appTabs.ts. An unknown address goes to the start. /k/ and /p/ are in the universal-link
 * files (appLinks.js), and /p/<code> is printed on the clubs' letters (PLAN §1.5: never change
 * it). The mailed account links (/verifyemail, /newpassword, /invite) and the slip (/u/<token>)
 * are the SITE's (naTerenuWeb), not this app's.
 *
 * An address only opens a screen: what a person may see or do there is the API's decision on
 * every call (a "Klub" row typed by somebody without that role shows what the API allows).
 */

type Params = Record<string, string>;

interface ScreenRoute {
    pattern: string;
    /** The screen this address opens, pushed over its base tab; null = not a valid address. */
    open: (p: Params) => NavScreen | null;
    /** This route's parameters when `s` is its screen, else null (an alias never matches). */
    match: (s: NavScreen) => Params | null;
    /** The mode and tab under it on a cold load (default: "Moje" mode, Početna). */
    base?: { mode: AppMode; tab: TabName };
}

/** The API's club slug (clubRules.SLUG_RE): 3-60 lower-case letters, digits and single dashes. */
const SLUG = /^(?=.{3,60}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;
/**
 * A claim code as printed on a club's letter (task 10; the library's CLAIM_CODE_PATTERN, the API's
 * claimRules.ts): ten symbols of 23456789ABCDEFGHJKMNPQRSTUVWXYZ (no 0 / O / 1 / I / L), upper or
 * lower case, with an optional dash after the fifth.
 */
const CLAIM_CODE = /^[2-9A-HJKMNP-Za-hjkmnp-z]{5}-?[2-9A-HJKMNP-Za-hjkmnp-z]{5}$/;
const ID = /^[1-9][0-9]{0,14}$/;
/** An occurrence's day (task 16). */
const DAY = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

const same = (a: NavScreen, b: NavScreen): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A ☰ row's address: its own screen, or the placeholder that names its tasks. */
const menuRoute = (item: MenuItemDef, mode: AppMode): ScreenRoute => ({
    pattern: item.path,
    open: () => menuScreen(item),
    match: (s) => (same(s, menuScreen(item)) ? {} : null),
    base: { mode, tab: 'you' },
});

const SCREEN_ROUTES: ScreenRoute[] = [
    {
        pattern: '/k/:slug/upis',
        open: (p) => (SLUG.test(p.slug.toLowerCase()) ? { screen: 'signup', slug: p.slug.toLowerCase() } : null),
        match: (s) => (s.screen === 'signup' ? { slug: s.slug } : null),
    },
    {
        // The club's page is the site's; on the app host the same address is the form.
        pattern: '/k/:slug',
        open: (p) => (SLUG.test(p.slug.toLowerCase()) ? { screen: 'signup', slug: p.slug.toLowerCase() } : null),
        match: () => null,
    },
    {
        pattern: '/p/:code',
        open: (p) => (CLAIM_CODE.test(p.code) ? { screen: 'claim', code: p.code } : null),
        // Opened with no code ("Imam kod za povezivanje"): it keeps the address under it.
        match: (s) => (s.screen === 'claim' && s.code ? { code: s.code } : null),
    },
    {
        pattern: '/djeca/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'children', childID: Number(p.id) } : null),
        match: (s) => (s.screen === 'children' && s.childID ? { id: String(s.childID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 08. "Klub" mode: a group's roster and a member's page (from a roster or the search).
    {
        pattern: '/klub/grupe/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'klubGroup', groupID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubGroup' ? { id: String(s.groupID) } : null),
        base: { mode: 'klub', tab: 'groups' },
    },
    // Task 77. One cash entry for the family, from Naplata u gotovini.
    {
        pattern: '/klub/clanovi/:id/gotovina-obitelj',
        open: (p) => (ID.test(p.id) ? { screen: 'klubCashFamily', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubCashFamily' ? { id: String(s.memberID) } : null),
        base: { mode: 'klub', tab: 'groups' },
    },
    // Task 14. Cash for a fee, from the member's page (the treasurer, the president).
    {
        pattern: '/klub/clanovi/:id/gotovina',
        open: (p) => (ID.test(p.id) ? { screen: 'klubCash', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubCash' ? { id: String(s.memberID) } : null),
        base: { mode: 'klub', tab: 'groups' },
    },
    {
        pattern: '/klub/clanovi/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'klubMember', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubMember' ? { id: String(s.memberID) } : null),
        base: { mode: 'klub', tab: 'groups' },
    },
    // Task 08. "Moje" mode: my (or my child's) membership, and that club's members list for members.
    {
        pattern: '/klubovi/clanstvo/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'membership', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'membership' ? { id: String(s.memberID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    {
        pattern: '/klubovi/:id/popis-clanova',
        open: (p) => (ID.test(p.id) ? { screen: 'membersList', clubID: Number(p.id) } : null),
        match: (s) => (s.screen === 'membersList' ? { id: String(s.clubID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 11. One member's consents (☰ › Privole › a member), and one sign-up request in "Klub" mode.
    // Task 77. Zajednička uplatnica: one family slip of mine, and the pick (before /clanarine/:id).
    {
        pattern: '/clanarine/zajednicka/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'familySlip', familySlipID: Number(p.id) } : null),
        match: (s) => (s.screen === 'familySlip' && s.familySlipID ? { id: String(s.familySlipID) } : null),
    },
    {
        pattern: '/clanarine/zajednicka',
        open: () => ({ screen: 'familySlip' }),
        match: (s) => (s.screen === 'familySlip' && !s.familySlipID ? {} : null),
    },
    // Task 78. Članska iskaznica: my card and my children's.
    {
        pattern: '/iskaznica',
        open: () => ({ screen: 'cards' }),
        match: (s) => (s.screen === 'cards' ? {} : null),
    },
    // Task 13. The Uplatnica ("Plati" until task 58): one charge's slip (the barcode, copy, share), under its member's card.
    {
        pattern: '/clanarine/:id/uplatnica/:charge',
        open: (p) => (ID.test(p.id) && ID.test(p.charge) ? { screen: 'slip', memberID: Number(p.id), chargeID: Number(p.charge) } : null),
        match: (s) => (s.screen === 'slip' ? { id: String(s.memberID), charge: String(s.chargeID) } : null),
    },
    {
        pattern: '/clanarine/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'fees', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'fees' && s.memberID ? { id: String(s.memberID) } : null),
    },
    {
        pattern: '/privole/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'consents', memberID: Number(p.id) } : null),
        match: (s) => (s.screen === 'consents' && s.memberID ? { id: String(s.memberID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    {
        pattern: '/klub/upisi/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'klubSignup', requestID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubSignup' ? { id: String(s.requestID) } : null),
        base: { mode: 'klub', tab: 'you' },
    },
    // Task 16. One event (both modes: what it shows is the API's answer), and the event's form in "Klub" mode.
    {
        pattern: '/termin/:id/:date',
        open: (p) => (ID.test(p.id) && DAY.test(p.date) ? { screen: 'event', eventID: Number(p.id), date: p.date } : null),
        match: (s) => (s.screen === 'event' && s.date ? { id: String(s.eventID), date: s.date } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    {
        pattern: '/termin/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'event', eventID: Number(p.id) } : null),
        match: (s) => (s.screen === 'event' && !s.date ? { id: String(s.eventID) } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    // Task 19. One club announcement (either mode: what it shows is the API's), its correction, a new one in "Klub" mode
    // (☰ › Obavijesti kluba is /klub/obavijesti, a ☰ row). Where the announcement's mail links to (<app>/obavijest/<id>).
    {
        pattern: '/obavijest/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'announcement', announcementID: Number(p.id) } : null),
        match: (s) => (s.screen === 'announcement' ? { id: String(s.announcementID) } : null),
        base: { mode: 'moje', tab: 'messages' },
    },
    {
        pattern: '/obavijest/:id/ispravak',
        open: (p) => (ID.test(p.id) ? { screen: 'klubAnnouncementForm', announcementID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubAnnouncementForm' && s.announcementID ? { id: String(s.announcementID) } : null),
        base: { mode: 'klub', tab: 'clubMessages' },
    },
    {
        pattern: '/klub/obavijesti/nova',
        open: () => ({ screen: 'klubAnnouncementForm' }),
        match: (s) => (s.screen === 'klubAnnouncementForm' && !s.announcementID ? {} : null),
        base: { mode: 'klub', tab: 'clubMessages' },
    },
    // Task 24. One poll (either mode: what it shows is the API's; where its alert / push opens), a new poll in "Klub" mode (☰ › Ankete is
    // /klub/ankete, a ☰ row), one decision of a club's register (☰ › Odluke is /odluke, "Klub" ☰ › Odluke /klub/odluke: ☰ rows).
    {
        pattern: '/anketa/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'poll', pollID: Number(p.id) } : null),
        match: (s) => (s.screen === 'poll' ? { id: String(s.pollID) } : null),
        base: { mode: 'moje', tab: 'messages' },
    },
    {
        pattern: '/klub/ankete/nova',
        open: () => ({ screen: 'klubPollForm' }),
        match: (s) => (s.screen === 'klubPollForm' ? {} : null),
        base: { mode: 'klub', tab: 'you' },
    },
    {
        pattern: '/odluka/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'decision', decisionID: Number(p.id) } : null),
        match: (s) => (s.screen === 'decision' ? { id: String(s.decisionID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 80. One club vote (☰ › Glasanja is /glasanja, a ☰ row; where its alert / push opens).
    {
        pattern: '/glasanje/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'vote', voteID: Number(p.id) } : null),
        match: (s) => (s.screen === 'vote' ? { id: String(s.voteID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 83. One volunteering action (☰ › Volontiranje is /volontiranje, a ☰ row; where its alerts open).
    {
        pattern: '/volontiranje/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'volunteerAction', actionID: Number(p.id) } : null),
        match: (s) => (s.screen === 'volunteerAction' ? { id: String(s.actionID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 70. One court booking (Raspored, Početna, the alert of a cancelled one; both modes: what it shows is the API's answer).
    {
        pattern: '/rezervacija/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'booking', bookingID: Number(p.id) } : null),
        match: (s) => (s.screen === 'booking' ? { id: String(s.bookingID) } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    // Task 72. One private lesson (Raspored, Privatni sati, the coach's times, an alert; both modes: what it shows is the API's answer).
    {
        pattern: '/privatni-sati/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'lesson', lessonID: Number(p.id) } : null),
        match: (s) => (s.screen === 'lesson' ? { id: String(s.lessonID) } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    // Task 73. One ladder ("Klub" › Rang-liste, an alert of a hand move; ☰ › Rang-lista is /rang-lista) and one challenge (its alerts).
    {
        pattern: '/rang-lista/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'ladder', ladderID: Number(p.id) } : null),
        match: (s) => (s.screen === 'ladder' && s.ladderID ? { id: String(s.ladderID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    {
        pattern: '/izazov/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'challenge', challengeID: Number(p.id) } : null),
        match: (s) => (s.screen === 'challenge' ? { id: String(s.challengeID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 74. One tournament (an alert: a partner's question, an entry), one event (the draw's alert) and one match (its alerts, Meč danas).
    {
        pattern: '/turniri/disciplina/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'tournaments', eventID: Number(p.id) } : null),
        match: (s) => (s.screen === 'tournaments' && s.eventID ? { id: String(s.eventID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    {
        pattern: '/turniri/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'tournaments', tournamentID: Number(p.id) } : null),
        match: (s) => (s.screen === 'tournaments' && s.tournamentID && !s.eventID ? { id: String(s.tournamentID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 79. One team match: by its occurrence (Termin's tile, "Klub" › Utakmice) or by its id (an alert).
    {
        pattern: '/utakmica/:id/:date',
        open: (p) => (ID.test(p.id) && DAY.test(p.date) ? { screen: 'teamMatch', eventID: Number(p.id), date: p.date } : null),
        match: (s) => (s.screen === 'teamMatch' && s.eventID && s.date ? { id: String(s.eventID), date: s.date } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    {
        pattern: '/utakmica/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'teamMatch', teamMatchID: Number(p.id) } : null),
        match: (s) => (s.screen === 'teamMatch' && !(s.eventID && s.date) && s.teamMatchID ? { id: String(s.teamMatchID) } : null),
        base: { mode: 'moje', tab: 'schedule' },
    },
    {
        pattern: '/turnir-mec/:id',
        open: (p) => (ID.test(p.id) ? { screen: 'tournamentMatch', matchID: Number(p.id) } : null),
        match: (s) => (s.screen === 'tournamentMatch' ? { id: String(s.matchID) } : null),
        base: { mode: 'moje', tab: 'you' },
    },
    // Task 17. One occurrence's attendance sheet (opened from Danas, an event, ☰ › Dolasci = /klub/evidencija).
    {
        pattern: '/klub/evidencija/:id/:date',
        open: (p) => (ID.test(p.id) && DAY.test(p.date) ? { screen: 'attendance', eventID: Number(p.id), date: p.date } : null),
        match: (s) => (s.screen === 'attendance' ? { id: String(s.eventID), date: s.date } : null),
        base: { mode: 'klub', tab: 'today' },
    },
    {
        pattern: '/klub/dogadaji/novi',
        open: () => ({ screen: 'klubEventForm' }),
        match: (s) => (s.screen === 'klubEventForm' && !s.eventID ? {} : null),
        base: { mode: 'klub', tab: 'today' },
    },
    {
        pattern: '/klub/dogadaji/:id/uredi',
        open: (p) => (ID.test(p.id) ? { screen: 'klubEventForm', eventID: Number(p.id) } : null),
        match: (s) => (s.screen === 'klubEventForm' && s.eventID && !s.date ? { id: String(s.eventID) } : null),
        base: { mode: 'klub', tab: 'today' },
    },
    {
        pattern: '/klub/dogadaji/:id/:date/uredi',
        open: (p) => (ID.test(p.id) && DAY.test(p.date) ? { screen: 'klubEventForm', eventID: Number(p.id), date: p.date } : null),
        match: (s) => (s.screen === 'klubEventForm' && s.eventID && s.date ? { id: String(s.eventID), date: s.date } : null),
        base: { mode: 'klub', tab: 'today' },
    },
    // Task 39. Postavke' last section, its own pages (☰ › Postavke is /postavke, a ☰ row): over ☰ on a cold load, as a ☰ row.
    {
        pattern: '/postavke/o-aplikaciji',
        open: () => ({ screen: 'about' }),
        match: (s) => (s.screen === 'about' ? {} : null),
        base: { mode: 'moje', tab: 'you' },
    },
    {
        pattern: '/postavke/novosti',
        open: () => ({ screen: 'whatsnew' }),
        match: (s) => (s.screen === 'whatsnew' ? {} : null),
        base: { mode: 'moje', tab: 'you' },
    },
    ...MOJE_MENU.map((item) => menuRoute(item, 'moje')),
    ...KLUB_MENU.map((item) => menuRoute(item, 'klub')),
];

/** The tabs' addresses, per mode. Početna is `/`, the start (see parsePath). */
const TAB_ROUTES: { pattern: string; mode: AppMode; tab: TabName }[] = [
    { pattern: '/raspored', mode: 'moje', tab: 'schedule' },
    { pattern: '/poruke', mode: 'moje', tab: 'messages' },
    { pattern: '/izbornik', mode: 'moje', tab: 'you' },
    { pattern: '/klub', mode: 'klub', tab: 'today' },
    { pattern: '/klub/grupe', mode: 'klub', tab: 'groups' },
    { pattern: '/klub/poruke', mode: 'klub', tab: 'clubMessages' },
    { pattern: '/klub/izbornik', mode: 'klub', tab: 'you' },
];

/** The sign-in screen's two addresses. Its other forms (forgot password…) keep /prijava. */
const AUTH_ROUTES: { pattern: string; view: AuthRoutedView }[] = [
    { pattern: '/prijava', view: 'login' },
    { pattern: '/registracija', view: 'register' },
];

export const HOME_PATH = '/';

/** The navigation state an address stands for, and a history entry keeps. */
export interface NavSnapshot {
    /** Absent only in what parsePath gives for `/` and sign-in: the device's own mode stays. */
    mode?: AppMode;
    tab: TabName;
    stack: NavScreen[];
    /** Only while the sign-in screen is what shows (`auth` on top). */
    authView?: AuthRoutedView;
}

const segments = (path: string): string[] => path.split('/').filter(Boolean);

function matchPattern(pattern: string, path: string): Params | null {
    const want = segments(pattern);
    const got = segments(path);
    if (want.length !== got.length) return null;
    const params: Params = {};
    for (let i = 0; i < want.length; i++) {
        if (want[i].startsWith(':')) {
            let value: string;
            try { value = decodeURIComponent(got[i]); } catch { return null; }
            if (!value) return null;
            params[want[i].slice(1)] = value;
        } else if (want[i].toLowerCase() !== got[i].toLowerCase()) {
            return null;
        }
    }
    return params;
}

function fillPattern(pattern: string, params: Params): string {
    return '/' + segments(pattern)
        .map((seg) => (seg.startsWith(':') ? encodeURIComponent(params[seg.slice(1)] ?? '') : seg))
        .join('/');
}

/**
 * The state an address opens, or null for an address the app does not know (the caller sends
 * it to the start). A trailing slash and the letter case of the fixed parts do not matter.
 * `/` (and sign-in) keeps the device's mode (a coach's laptop bookmarked at the start opens
 * Danas); every other address names its mode.
 */
export function parsePath(pathname: string): NavSnapshot | null {
    if (segments(pathname).length === 0) return { tab: 'home', stack: [] };
    for (const r of AUTH_ROUTES) {
        if (matchPattern(r.pattern, pathname)) return { tab: 'home', stack: [{ screen: 'auth' }], authView: r.view };
    }
    for (const r of TAB_ROUTES) {
        if (matchPattern(r.pattern, pathname)) return { mode: r.mode, tab: r.tab, stack: [] };
    }
    for (const r of SCREEN_ROUTES) {
        const p = matchPattern(r.pattern, pathname);
        const screen = p ? r.open(p) : null;
        if (screen) return { mode: r.base?.mode ?? 'moje', tab: r.base?.tab ?? 'home', stack: [screen] };
    }
    return null;
}

/** The screen a link opens, for the phone app's incoming links (only screens; tabs and sign-in are no target). */
export function screenForPath(pathname: string): NavScreen | null {
    const top = parsePath(pathname)?.stack[0];
    return top && top.screen !== 'auth' ? top : null;
}

/**
 * What a history entry records: the state as it is kept (stores/useAppNavigationStore
 * keptNavStack: signed out, a private screen waits under the sign-in screen), and `authView`
 * only while the sign-in screen is the one on top.
 */
export function snapshotOf(
    state: { activeTab: TabName; navStack: NavScreen[]; authView: AuthRoutedView },
    mode: AppMode,
    signedIn: boolean,
): NavSnapshot {
    const stack = keptNavStack(state.navStack, signedIn);
    const top = stack[stack.length - 1];
    return top?.screen === 'auth'
        ? { mode, tab: state.activeTab, stack, authView: state.authView }
        : { mode, tab: state.activeTab, stack };
}

/** The address of a state: sign-in while it shows, else its top-most screen that has one, else its tab's. */
export function pathFor(snap: NavSnapshot): string {
    if (snap.authView) {
        return fillPattern((AUTH_ROUTES.find((r) => r.view === snap.authView) ?? AUTH_ROUTES[0]).pattern, {});
    }
    for (let i = snap.stack.length - 1; i >= 0; i--) {
        for (const r of SCREEN_ROUTES) {
            const p = r.match(snap.stack[i]);
            if (p) return fillPattern(r.pattern, p);
        }
    }
    const tab = TAB_ROUTES.find((r) => r.mode === (snap.mode ?? 'moje') && r.tab === snap.tab);
    return tab ? tab.pattern : HOME_PATH;
}

export const sameSnapshot = (a: NavSnapshot, b: NavSnapshot): boolean =>
    JSON.stringify(a) === JSON.stringify(b);
