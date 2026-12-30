import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';

import { AppShell } from '@/components/AppShell';
import { LandingRedirect, RequireAudience, RequireConsole } from '@/components/RequireAdmin';
import { ToKlub } from '@/components/ToKlub';
import { IS_KLUB } from '@/environment/console';
import { MENU } from '@/navigation/menu';
import { PlaceholderScreen } from '@/components/PlaceholderScreen';
import { PollsScreen } from '@/screens/club/PollsScreen';
import { PollFormScreen } from '@/screens/club/PollFormScreen';
import { PollScreen } from '@/screens/club/PollScreen';
import { DecisionsScreen } from '@/screens/club/DecisionsScreen';
import { DecisionFormScreen } from '@/screens/club/DecisionFormScreen';
import { DecisionScreen } from '@/screens/club/DecisionScreen';
import { AppOnlyScreen } from '@/screens/club/AppOnlyScreen';
import { ClubSettingsScreen } from '@/screens/club/ClubSettingsScreen';
import { ClubExportScreen } from '@/screens/club/ClubExportScreen';
import { ClubSupportScreen } from '@/screens/admin/ClubSupportScreen';
import { RolesScreen } from '@/screens/club/RolesScreen';
import { OnboardingScreen } from '@/screens/club/OnboardingScreen';
import { MembersImportScreen } from '@/screens/club/MembersImportScreen';
import { MembersScreen } from '@/screens/club/MembersScreen';
import { MemberInvitesScreen } from '@/screens/club/MemberInvitesScreen';
import { MemberRequestsScreen } from '@/screens/club/MemberRequestsScreen';
import { SignupsScreen } from '@/screens/club/SignupsScreen';
import { SignupRequestScreen } from '@/screens/club/SignupRequestScreen';
import { SignupFormScreen } from '@/screens/club/SignupFormScreen';
import { ClubAnnouncementsScreen } from '@/screens/club/ClubAnnouncementsScreen';
import { AnnouncementFormScreen } from '@/screens/club/AnnouncementFormScreen';
import { AnnouncementScreen } from '@/screens/club/AnnouncementScreen';
import { ConsentsScreen } from '@/screens/club/ConsentsScreen';
import { MemberScreen } from '@/screens/club/MemberScreen';
import { StructureScreen } from '@/screens/club/StructureScreen';
import { FeePlansScreen } from '@/screens/club/FeePlansScreen';
import { FeeRunsScreen } from '@/screens/club/FeeRunsScreen';
import { FeeRunScreen } from '@/screens/club/FeeRunScreen';
import { FeeChargesScreen } from '@/screens/club/FeeChargesScreen';
import { FeeSlipsScreen } from '@/screens/club/FeeSlipsScreen';
import { FeeCardsScreen } from '@/screens/club/FeeCardsScreen';
import { MemberFeesScreen } from '@/screens/club/MemberFeesScreen';
import { FeeRulesScreen } from '@/screens/club/FeeRulesScreen';
import { FeeOpeningsScreen } from '@/screens/club/FeeOpeningsScreen';
import { FeeCreditsScreen, FeeInstalmentRequestsScreen } from '@/screens/club/FeeFamilyScreens';
import { PaymentsScreen } from '@/screens/club/PaymentsScreen';
import { TreasuryScreen } from '@/screens/club/TreasuryScreen';
import { TreasuryEntryScreen } from '@/screens/club/TreasuryEntryScreen';
import { TreasuryAccountsScreen } from '@/screens/club/TreasuryAccountsScreen';
import { TreasuryBooksScreen } from '@/screens/club/TreasuryBooksScreen';
import { StatementScreen } from '@/screens/club/StatementScreen';
import { StatementsScreen } from '@/screens/club/StatementsScreen';
import { DebtorsScreen } from '@/screens/club/DebtorsScreen';
import { CalendarScreen } from '@/screens/club/CalendarScreen';
import { CourtsScreen } from '@/screens/club/CourtsScreen';
import { BookingsScreen } from '@/screens/club/BookingsScreen';
import { LessonsScreen } from '@/screens/club/LessonsScreen';
import { LaddersScreen } from '@/screens/club/LaddersScreen';
import { TournamentsScreen } from '@/screens/club/TournamentsScreen';
import { MatchesScreen } from '@/screens/club/MatchesScreen';
import { VotesScreen } from '@/screens/club/VotesScreen';
import { VoteScreen } from '@/screens/club/VoteScreen';
import { SessionNewScreen } from '@/screens/club/SessionNewScreen';
import { SessionScreen } from '@/screens/club/SessionScreen';
import { StatuteScreen } from '@/screens/club/StatuteScreen';
import { VolunteersScreen } from '@/screens/club/VolunteersScreen';
import { VolunteerActionFormScreen } from '@/screens/club/VolunteerActionFormScreen';
import { VolunteerActionScreen } from '@/screens/club/VolunteerActionScreen';
import { VolunteerScreen } from '@/screens/club/VolunteerScreen';
import { VolunteersReportScreen } from '@/screens/club/VolunteersReportScreen';
import { AttendanceScreen } from '@/screens/club/AttendanceScreen';
import { MedicalScreen } from '@/screens/club/MedicalScreen';
import { SensitiveLogScreen } from '@/screens/club/SensitiveLogScreen';
import { CoachesScreen } from '@/screens/club/CoachesScreen';
import { ObligationsScreen } from '@/screens/club/ObligationsScreen';
import { OverviewScreen } from '@/screens/club/OverviewScreen';
import { BackgroundScreen } from '@/screens/club/BackgroundScreen';
import { DunningTodayScreen } from '@/screens/club/DunningTodayScreen';
import { DunningSentScreen } from '@/screens/club/DunningSentScreen';
import { DunningSettingsScreen } from '@/screens/club/DunningSettingsScreen';
import { ClubPlanScreen } from '@/screens/club/ClubPlanScreen';
import { RnoScreen } from '@/screens/admin/RnoScreen';
import { ClubRequestDetailScreen, ClubRequestsScreen } from '@/screens/admin/ClubRequestsScreen';
import { ClubsScreen } from '@/screens/admin/ClubsScreen';
import { ClubDetailScreen } from '@/screens/admin/ClubDetailScreen';
import { ContractsPlansScreen } from '@/screens/admin/ContractsPlansScreen';
import { SportsScreen } from '@/screens/admin/SportsScreen';
import { SubscriptionsScreen } from '@/screens/admin/SubscriptionsScreen';
import { SubscriptionScreen } from '@/screens/admin/SubscriptionScreen';
import { SubscriptionPricesScreen } from '@/screens/admin/SubscriptionPricesScreen';
import { SubscriptionSwitchScreen } from '@/screens/admin/SubscriptionSwitchScreen';
import { HomeScreen } from '@/screens/HomeScreen';
import { UsersScreen } from '@/screens/UsersScreen';
import { UserDetailScreen } from '@/screens/UserDetailScreen';
import { DeletionRequestsScreen } from '@/screens/DeletionRequestsScreen';
import { SystemScreen } from '@/screens/SystemScreen';
import { AnnouncementsScreen } from '@/screens/AnnouncementsScreen';
import { AuditScreen } from '@/screens/AuditScreen';
import { S3SweepScreen } from '@/screens/S3SweepScreen';
import { ConfigScreen } from '@/screens/ConfigScreen';
import { DatabaseScreen } from '@/screens/DatabaseScreen';
import { I18nScreen } from '@/screens/I18nScreen';
import { LogsScreen } from '@/screens/LogsScreen';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { ReferenceScreen } from '@/screens/ReferenceScreen';
import { MailLogScreen } from '@/screens/MailLogScreen';
import { LoginScreen } from '@/screens/auth/LoginScreen';
import { ForgotPasswordScreen } from '@/screens/auth/ForgotPasswordScreen';

// Browser history, not hashes; public/.htaccess rewrites anything that isn't a
// real file to index.html so a deep route resolves on a cold load.
//
// /verifyemail/<uuid> and /newpassword/<uuid> live on naTerenuWeb, which owns
// naterenu.app — the host the API's fixLinks point at. The consoles are on
// admin.naterenu.app (ours) and klub.naterenu.app (the clubs'; dev: admin.dev / klub.dev)
// and never render them.
//
// /forgotpassword stays in both: somebody who cannot sign in still needs to trigger the
// reset from here. The mail it sends links to naTerenuWeb, which is where the
// single implementation of the reset form lives.
//
// There is no /register: accounts are created in the app or by an invitation (the
// site's /invite/<token>); our admin is Users.Role 0, set by a manual UPDATE.
//
// TWO ROUTE TABLES (task 75, environment/console.ts): `klubRoutes` for the clubs' build, `staffRoutes` for ours. The
// router takes this build's; the other function, and every screen only it names, is folded out of the bundle. Paths did
// not move: the club's screens are /club/... on klub as they were on admin, and admin sends its old /club/... and /app-only
// links to the same path on klub (ToKlub). The API checks every call again.
//
// The menu's placeholders (navigation/menu.ts `task`): one route each, naming the task that builds it.
const placeholders = (audience: 'club' | 'ourAdmin'): RouteObject[] =>
    MENU.filter((e) => e.task && e.audience === audience).map((e) => ({ path: e.path, element: <PlaceholderScreen entryKey={e.key} /> }));

/** Both builds: the sign-in and the forgotten password. */
const signInRoutes = (): RouteObject[] => [
    { path: '/login', element: <LoginScreen /> },
    { path: '/forgotpassword', element: <ForgotPasswordScreen /> },
];

/** Unknown path: through the guard, which lands on the person's first screen when signed in and on /login when not. */
const unknownRoute: RouteObject = { path: '*', element: <Navigate to="/" replace /> };

/**
 * THE CLUBS' CONSOLE (klub.naterenu.app): a club's board, the `club` part of the menu by role and feature exactly as it was
 * on admin; a coach or a team manager gets /app-only. RequireConsole lets in a board role (our admin too, for their own
 * clubs only); anybody else is refused (AuthProvider.login).
 */
const klubRoutes = (): RouteObject[] => [
    ...signInRoutes(),
    // A coach or a team manager: the console is for the board (PLAN §2.2); this page says so.
    { path: '/app-only', element: <AppOnlyScreen /> },
    {
        element: <RequireConsole />,
        children: [
            {
                element: <AppShell />,
                children: [
                    { index: true, element: <LandingRedirect /> },
                    {
                        element: <RequireAudience audience="club" />,
                        children: [
                            { path: '/club/onboarding', element: <OnboardingScreen /> },
                            // Task 08 (the president and the secretary: the menu entry's roles guard both paths).
                            { path: '/club/members', element: <MembersScreen /> },
                            // Task 09: the import from Excel and CSV (under Članovi: the same roles).
                            { path: '/club/members/import', element: <MembersImportScreen /> },
                            // Task 10: invitations, letters with a code and the guardians' requests (under Članovi: the same roles).
                            { path: '/club/members/invites', element: <MemberInvitesScreen /> },
                            { path: '/club/members/requests', element: <MemberRequestsScreen /> },
                            { path: '/club/members/:memberID', element: <MemberScreen /> },
                            { path: '/club/groups', element: <StructureScreen /> },
                            // Task 11: the sign-up requests, the club's form and the consents overview (the menu entry "Upisi": the same roles).
                            { path: '/club/signups', element: <SignupsScreen /> },
                            { path: '/club/signups/form', element: <SignupFormScreen /> },
                            { path: '/club/signups/consents', element: <ConsentsScreen /> },
                            { path: '/club/signups/:requestID', element: <SignupRequestScreen /> },
                            // Task 19: the club's announcements -- the list, the form with the audience picker, one with "seen by" (the menu
                            // entry "Obavijesti": the president and the secretary; a coach writes to own groups in the app).
                            { path: '/club/announcements', element: <ClubAnnouncementsScreen /> },
                            { path: '/club/announcements/new', element: <AnnouncementFormScreen /> },
                            { path: '/club/announcements/:announcementID', element: <AnnouncementScreen /> },
                            // Task 24: Glas kluba -- polls (the list, the form with the audience picker, one with its results) and the
                            // register of decisions (the list with its PDF / Excel, a new one -- also a correction / repeal --, one with its scans).
                            { path: '/club/polls', element: <PollsScreen /> },
                            { path: '/club/polls/new', element: <PollFormScreen /> },
                            { path: '/club/polls/decisions', element: <DecisionsScreen /> },
                            { path: '/club/polls/decisions/new', element: <DecisionFormScreen /> },
                            { path: '/club/polls/decisions/:decisionID', element: <DecisionScreen /> },
                            { path: '/club/polls/:pollID', element: <PollScreen /> },
                            // Task 12: fee plans, the charge run, charges, the member card, discounts and opening balances (the menu
                            // entry "Članarine": the treasurer and the president).
                            { path: '/club/fees', element: <FeePlansScreen /> },
                            { path: '/club/fees/runs', element: <FeeRunsScreen /> },
                            { path: '/club/fees/runs/:runID', element: <FeeRunScreen /> },
                            { path: '/club/fees/charges', element: <FeeChargesScreen /> },
                            { path: '/club/fees/slips', element: <FeeSlipsScreen /> },
                            { path: '/club/fees/members', element: <FeeCardsScreen /> },
                            { path: '/club/fees/members/:memberID', element: <MemberFeesScreen /> },
                            { path: '/club/fees/rules', element: <FeeRulesScreen /> },
                            { path: '/club/fees/openings', element: <FeeOpeningsScreen /> },
                            { path: '/club/fees/instalments', element: <FeeInstalmentRequestsScreen /> },
                            { path: '/club/fees/credits', element: <FeeCreditsScreen /> },
                            // Task 14: bank statements, matching, payments (the menu entry "Izvadci i uplate": the treasurer and the president).
                            { path: '/club/statements', element: <StatementsScreen /> },
                            { path: '/club/statements/payments', element: <PaymentsScreen /> },
                            { path: '/club/statements/:statementID', element: <StatementScreen /> },
                            // Task 22: the treasury (the menu entry "Blagajna": the treasurer and the president); task 23 its books.
                            { path: '/club/treasury', element: <TreasuryScreen /> },
                            { path: '/club/treasury/accounts', element: <TreasuryAccountsScreen /> },
                            // Task 23: the books (knjiga blagajne, knjiga primitaka i izdataka), Blagajna's third tab.
                            { path: '/club/treasury/books', element: <TreasuryBooksScreen /> },
                            { path: '/club/treasury/:entryID', element: <TreasuryEntryScreen /> },
                            // Task 15: reminders and debtors (the menu entry "Dužnici i opomene": the treasurer and the president).
                            { path: '/club/debtors', element: <DebtorsScreen /> },
                            { path: '/club/debtors/today', element: <DunningTodayScreen /> },
                            { path: '/club/debtors/sent', element: <DunningSentScreen /> },
                            { path: '/club/debtors/settings', element: <DunningSettingsScreen /> },
                            // Task 16: the club's month per group and place (the menu entry "Kalendar": the board).
                            { path: '/club/calendar', element: <CalendarScreen /> },
                            // Task 70: Tereni and Rezervacije (the board; only while the club's sports switch on `courts` / `booking`).
                            { path: '/club/courts', element: <CourtsScreen /> },
                            { path: '/club/bookings', element: <BookingsScreen /> },
                            // Task 72: Privatni sati (the board; only while the club's sports switch on `lessons`).
                            { path: '/club/lessons', element: <LessonsScreen /> },
                            // Task 73: Rang-liste (the board; only while the club's sports switch on `ladder`).
                            { path: '/club/ladders', element: <LaddersScreen /> },
                            // Task 74: Turniri (the board; only while the club's sports switch on `tournaments`).
                            { path: '/club/tournaments', element: <TournamentsScreen /> },
                            // Task 79: Utakmice (the president and the secretary; only while the club's sports switch on `matches`).
                            { path: '/club/matches', element: <MatchesScreen /> },
                            // Task 80: Glasanja (every board role): the votes, the statute's rules, one vote with its frozen roll.
                            { path: '/club/votes', element: <VotesScreen /> },
                            { path: '/club/votes/statute', element: <StatuteScreen /> },
                            // Task 82: a session of a body -- its call (literal path first) and its desk.
                            { path: '/club/votes/sessions/new', element: <SessionNewScreen /> },
                            { path: '/club/votes/sessions/:voteID', element: <SessionScreen /> },
                            { path: '/club/votes/:voteID', element: <VoteScreen /> },
                            // Task 83: Volonteri (every board role; the API decides who writes): the list, the report, an action (new, edit,
                            // its page) and a volunteer's page. Literal paths first.
                            { path: '/club/volunteers', element: <VolunteersScreen /> },
                            { path: '/club/volunteers/report', element: <VolunteersReportScreen /> },
                            { path: '/club/volunteers/actions/new', element: <VolunteerActionFormScreen /> },
                            { path: '/club/volunteers/actions/:actionID/edit', element: <VolunteerActionFormScreen /> },
                            { path: '/club/volunteers/actions/:actionID', element: <VolunteerActionScreen /> },
                            { path: '/club/volunteers/people/:volunteerID', element: <VolunteerScreen /> },
                            // Task 17: attendance (the menu entry "Evidencija dolazaka": the president and the secretary).
                            { path: '/club/attendance', element: <AttendanceScreen /> },
                            // Task 20: Uprava -- the medical certificates (the president and the secretary) and the sensitive-data log (the
                            // president: the API answers 117878 to the secretary; the sub-navigation shows it to the president only).
                            { path: '/club/board', element: <MedicalScreen /> },
                            { path: '/club/board/sensitive-log', element: <SensitiveLogScreen /> },
                            // Task 21: Uprava -- the coach register (the president and the secretary) and the criminal-record
                            // certificates (the president; the secretary by the club's switch: the API answers 117891 until then).
                            { path: '/club/board/coaches', element: <CoachesScreen /> },
                            { path: '/club/board/background', element: <BackgroundScreen /> },
                            // Task 25: Uprava › Obveze (the president and the secretary through Uprava; the treasurer as its own menu item:
                            // the 'obligations' entry's roles guard the path) and Pregled (the board's first screen).
                            { path: '/club/board/obligations', element: <ObligationsScreen /> },
                            { path: '/club/overview', element: <OverviewScreen /> },
                            { path: '/club/roles', element: <RolesScreen /> },
                            { path: '/club/settings', element: <ClubSettingsScreen /> },
                            // Task 26: the club's export and closing (Postavke kluba's sub-navigation; the president: the 'clubExport' entry's roles).
                            { path: '/club/settings/export', element: <ClubExportScreen /> },
                            // Task 84: Paket kluba (the president and the treasurer: the 'plan' entry's roles).
                            { path: '/club/plan', element: <ClubPlanScreen /> },
                            ...placeholders('club'),
                        ],
                    },
                ],
            },
        ],
    },
    unknownRoute,
];

/**
 * OUR CONSOLE (admin.naterenu.app): our admin (Users.Role 0) and the platform (Role <= 1), without the club menu -- our admin
 * on a club's board uses klub for that club. A club's board, a coach and anybody else are refused (AuthProvider.login).
 */
const staffRoutes = (): RouteObject[] => {
    return [
        ...signInRoutes(),
        // The clubs' screens moved to klub (task 76 makes the host): an old link, a bookmark or a phone not updated yet still
        // opens admin's /club/... or /app-only, and lands on the same path and query there.
        { path: '/club', element: <ToKlub /> },
        { path: '/club/*', element: <ToKlub /> },
        { path: '/app-only', element: <ToKlub /> },
        {
            element: <RequireConsole />,
            children: [
                {
                    element: <AppShell />,
                    children: [
                        { index: true, element: <LandingRedirect /> },
                        {
                            element: <RequireAudience audience="ourAdmin" />,
                            children: [
                                { path: '/admin/clubs', element: <ClubsScreen /> },
                                { path: '/admin/clubs/:clubID', element: <ClubDetailScreen /> },
                                // Task 26: the read-only support view of a club (every opening audited; no health, criminal-record data, chat texts, OIBs).
                                { path: '/admin/clubs/:clubID/support', element: <ClubSupportScreen /> },
                                { path: '/admin/club-requests', element: <ClubRequestsScreen /> },
                                { path: '/admin/club-requests/:requestID', element: <ClubRequestDetailScreen /> },
                                { path: '/admin/rno', element: <RnoScreen /> },
                                { path: '/admin/contracts', element: <ContractsPlansScreen /> },
                                { path: '/admin/sports', element: <SportsScreen /> },
                                // Task 84: Pretplate -- the clubs and what to invoice, prices and settings, the end of the free beta, one club.
                                { path: '/admin/subscriptions', element: <SubscriptionsScreen /> },
                                { path: '/admin/subscriptions/prices', element: <SubscriptionPricesScreen /> },
                                { path: '/admin/subscriptions/switch', element: <SubscriptionSwitchScreen /> },
                                { path: '/admin/subscriptions/:clubID', element: <SubscriptionScreen /> },
                                ...placeholders('ourAdmin'),
                            ],
                        },
                        {
                            element: <RequireAudience audience="platform" />,
                            children: [
                                { path: '/home', element: <HomeScreen /> },
                                { path: '/users', element: <UsersScreen /> },
                                // A separate path rather than a nested child: a detail reached by a
                                // pasted link must not have to load the list first.
                                { path: '/users/:userID', element: <UserDetailScreen /> },
                                { path: '/notifications', element: <NotificationsScreen /> },
                                { path: '/mail-log', element: <MailLogScreen /> },
                                { path: '/deletion-requests', element: <DeletionRequestsScreen /> },
                                { path: '/announcements', element: <AnnouncementsScreen /> },
                                { path: '/audit', element: <AuditScreen /> },
                                { path: '/system', element: <SystemScreen /> },
                                { path: '/config', element: <ConfigScreen /> },
                                { path: '/reference', element: <ReferenceScreen /> },
                                // Eager since task 75 (it was the one lazy route): the bundler gives a dynamic import() its
                                // chunk even in the klub build, where this table is dead code, and that chunk pulled the whole
                                // srv text file into klub. A static import here goes with the table.
                                { path: '/i18n', element: <I18nScreen /> },
                                { path: '/s3-sweep', element: <S3SweepScreen /> },
                                { path: '/database', element: <DatabaseScreen /> },
                                { path: '/logs', element: <LogsScreen /> },
                            ],
                        },
                    ],
                },
            ],
        },
        unknownRoute,
    ];
};

export const router = createBrowserRouter(IS_KLUB ? klubRoutes() : staffRoutes());
