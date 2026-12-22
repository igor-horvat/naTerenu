import { Suspense, lazy } from 'react';
import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';

import { AppShell } from '@/components/AppShell';
import { Spinner } from '@/components/ui';
import { LandingRedirect, RequireAudience, RequireConsole } from '@/components/RequireAdmin';
import { MENU } from '@/navigation/menu';
import { PlaceholderScreen } from '@/screens/club/PlaceholderScreen';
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
import { RnoScreen } from '@/screens/admin/RnoScreen';
import { ClubRequestDetailScreen, ClubRequestsScreen } from '@/screens/admin/ClubRequestsScreen';
import { ClubsScreen } from '@/screens/admin/ClubsScreen';
import { ClubDetailScreen } from '@/screens/admin/ClubDetailScreen';
import { ContractsPlansScreen } from '@/screens/admin/ContractsPlansScreen';
import { SportsScreen } from '@/screens/admin/SportsScreen';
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
import { LogsScreen } from '@/screens/LogsScreen';
import { NotificationsScreen } from '@/screens/NotificationsScreen';
import { ReferenceScreen } from '@/screens/ReferenceScreen';
import { MailLogScreen } from '@/screens/MailLogScreen';
import { LoginScreen } from '@/screens/auth/LoginScreen';
import { ForgotPasswordScreen } from '@/screens/auth/ForgotPasswordScreen';

// The ONE lazy route: it compiles in ~1.4 MB of locale files to compare them, and that
// must not ride along with every other screen. Every other screen stays eager: they
// are small, and a spinner between a click and a table is a worse trade than a few kB.
const I18nScreen = lazy(() => import('@/screens/I18nScreen').then((m) => ({ default: m.I18nScreen })));

// Browser history, not hashes; public/.htaccess rewrites anything that isn't a
// real file to index.html so a deep route resolves on a cold load.
//
// /verifyemail/<uuid> and /newpassword/<uuid> live on naTerenuWeb, which owns
// naterenu.app — the host the API's fixLinks point at. This console is on
// admin.naterenu.app (dev: admin.dev.naterenu.*) and never renders them.
//
// /forgotpassword stays: an admin who cannot sign in still needs to trigger the
// reset from here. The mail it sends links to naTerenuWeb, which is where the
// single implementation of the reset form lives.
//
// There is no /register: accounts are created in the app or by an invitation (the
// site's /invite/<token>); our admin is Users.Role 0, set by a manual UPDATE.
//
// The menu's placeholders (navigation/menu.ts `task`): one route each, naming the task that builds it.
const placeholders = (audience: 'club' | 'ourAdmin'): RouteObject[] =>
    MENU.filter((e) => e.task && e.audience === audience).map((e) => ({ path: e.path, element: <PlaceholderScreen entryKey={e.key} /> }));

const routes: RouteObject[] = [
    { path: '/login', element: <LoginScreen /> },
    { path: '/forgotpassword', element: <ForgotPasswordScreen /> },
    // A coach or a team manager: the console is for the board (PLAN §2.2); this page says so.
    { path: '/app-only', element: <AppOnlyScreen /> },

    // The console: signed in, and our admin / platform staff, or a board role in a club
    // (RequireConsole). Each part of the menu has its own guard (RequireAudience; a club
    // entry also by role); the API checks every call again.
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
                            ...placeholders('club'),
                        ],
                    },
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
                            {
                                path: '/i18n',
                                element: (
                                    <Suspense fallback={<Spinner />}>
                                        <I18nScreen />
                                    </Suspense>
                                ),
                            },
                            { path: '/s3-sweep', element: <S3SweepScreen /> },
                            { path: '/database', element: <DatabaseScreen /> },
                            { path: '/logs', element: <LogsScreen /> },
                        ],
                    },
                ],
            },
        ],
    },

    // Unknown path: through the guard, which lands on the person's first screen when
    // signed in and on /login when not.
    { path: '*', element: <Navigate to="/" replace /> },
];

export const router = createBrowserRouter(routes);
