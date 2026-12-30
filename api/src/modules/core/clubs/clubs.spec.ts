import 'reflect-metadata';
import { describe, expect, it } from '@jest/globals';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { HttpStatus } from '@nestjs/common';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';

import { FORBIDDEN_EXIT_CODES, exitCodeStatus } from '../../../common/database/exitStatus';
import { isValidOib } from '../../../common/validation/oib';
import {
    BOARD_ROLES, CLUB_ROLES, CLUB_STATUSES, GROUP_ROLES, SLUG_RE, STATUS_STEPS, canBeActiveClub, canGiveRole, canSwitchStatus,
    isPlainCase, needsFiscalNotice, needsGroups, offersBooks, roleLabel, sendRefusal, slugOf, writeRefusal,
    type ClubAccess, type ClubStatus,
} from './clubRules';
import { AdminCreateClubDto, BankAccountDto, InviteSignUpDto, InviteTokenParam, RoleInviteDto, UpdateClubDto } from './dto';
import { INVITE_EXPIRES_DAYS, inviteTokenHash, newInviteToken } from './inviteToken';
import { PRESIDENT_ACTION, ROLE_GRANT_ACTION, givesPresident, givesStepUpRole } from './presidentStepUp';

const API = join(__dirname, '../../../..');
const proc = (dir: string, name: string): string => readFileSync(join(API, 'mysql/proc', dir, `${name}.sql`), 'utf8');
const table = (name: string): string => readFileSync(join(API, 'mysql/tables', name), 'utf8');
/** The SQL without its comments: what actually runs. */
const strip = (sql: string): string => sql.split('\n').map((l) => l.replace(/--.*$/, '')).join('\n');
const codes = (o: object): string[] => validateSync(o).flatMap((e) => Object.values(e.constraints ?? {}));
const procFiles = (): Array<{ dir: string; name: string; sql: string }> =>
    readdirSync(join(API, 'mysql/proc')).flatMap((dir) => readdirSync(join(API, 'mysql/proc', dir)).filter((f) => f.endsWith('.sql'))
        .map((f) => ({ dir, name: f.replace(/\.sql$/, ''), sql: strip(readFileSync(join(API, 'mysql/proc', dir, f), 'utf8')) })));

const nobody: ClubAccess = { isPresident: false, isTreasurer: false, isSecretary: false, isCoach: false, isTeamManager: false };
const as = (o: Partial<ClubAccess>): ClubAccess => ({ ...nobody, ...o });

describe('club roles: a role per (user, club) (PLAN §2.1)', () => {
    it('the five roles; the board covers the club, a coach and a team manager name their groups', () => {
        expect(CLUB_ROLES).toEqual(['president', 'treasurer', 'secretary', 'coach', 'team_manager']);
        expect(BOARD_ROLES).toEqual(['president', 'treasurer', 'secretary']);
        expect(GROUP_ROLES).toEqual(['coach', 'team_manager']);
        expect(CLUB_ROLES.filter(needsGroups)).toEqual(['coach', 'team_manager']);
        expect(roleLabel('team_manager', 'hr')).toBe('voditelj ekipe');
        const t = table('207_ClubRoles.sql');
        expect(t).toMatch(/enum\('president','treasurer','secretary','coach','team_manager'\)/);
        // several rows per user in one club: one per role
        expect(t).toMatch(/UNIQUE KEY `UK_ClubRoles_One` \(`ClubID`, `UserID`, `Role`\)/);
    });

    it('who may give which role: the president all; the secretary a coach and a team manager; nobody else any', () => {
        for (const r of CLUB_ROLES) expect(canGiveRole(as({ isPresident: true }), r)).toBe(true);
        expect(CLUB_ROLES.filter((r) => canGiveRole(as({ isSecretary: true }), r))).toEqual(['coach', 'team_manager']);
        for (const who of [as({ isTreasurer: true }), as({ isCoach: true }), as({ isTeamManager: true }), nobody]) {
            for (const r of CLUB_ROLES) expect(canGiveRole(who, r)).toBe(false);
        }
        expect(canGiveRole(as({ isPresident: true }), 'owner')).toBe(false);
    });

    it('ClubRoleInvite applies the same table, and our admin only through the console flag with Role 0', () => {
        const c = strip(proc('Clubs', 'ClubRoleInvite'));
        expect(c).toMatch(/WHEN mypres = 1 THEN 1\s+WHEN mysec = 1 AND _Role IN \('coach', 'team_manager'\) THEN 1\s+ELSE 0 END/);
        expect(c).toMatch(/IF IFNULL\(_ViaConsole, 0\) = 1 THEN[\s\S]*?mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203 AS exit_code/);
        expect(c).toMatch(/IF myallowed = 0 THEN\s+SELECT 117002 AS exit_code/);
        // a club where the caller has no role is "not found", the same answer as a club that does not exist
        expect(c).toMatch(/IF myrole = 0 THEN\s+SELECT 117001 AS exit_code/);
    });

    it('a coach\'s and a team manager\'s role names groups OF THAT CLUB: another club\'s group is refused, never trusted', () => {
        const c = strip(proc('Clubs', 'ClubRoleInvite'));
        expect(c).toMatch(/LEFT JOIN `ClubGroups` g ON g\.`GroupID` = j\.`id` AND g\.`ClubID` = _ClubID AND g\.`Active` = 1/);
        expect(c).toMatch(/IF mycount = 0 OR myvalid <> mycount THEN\s+SELECT 117007 AS exit_code/);
        expect(strip(proc('Clubs', 'ClubRoleAdd'))).toMatch(/INNER JOIN `ClubGroups` g ON g\.`GroupID` = j\.`id` AND g\.`ClubID` = _ClubID/);
        expect(strip(proc('Clubs', 'ClubRoleGroupsSet'))).toMatch(/g\.`ClubID` = myclub/);
        // the DTO: groups are ids, at most 40
        expect(codes(plainToInstance(RoleInviteDto, { Email: 'a@b.hr', Role: 'coach', GroupIDs: [1, 2] }))).toEqual([]);
        expect(codes(plainToInstance(RoleInviteDto, { Email: 'a@b.hr', Role: 'coach', GroupIDs: ['x'] }))).toContain('42009');
        expect(codes(plainToInstance(RoleInviteDto, { Email: 'a@b.hr', Role: 'owner' }))).toContain('42008');
    });

    it('a club always has a president: the last one cannot be removed (or erased, or ask to be deleted)', () => {
        expect(strip(proc('Clubs', 'ClubRoleRemove'))).toMatch(/myrolename = 'president' AND mystatus <> 'closed'[\s\S]*?<= 1 THEN\s+SELECT 117015 AS exit_code/);
        expect(strip(proc('Users', 'AdminUserErase'))).toMatch(/SET mycode = 115647/);
        expect(strip(proc('Users', 'UserDeletionRequestCreate'))).toMatch(/SET mycode = 115614/);
        expect(strip(proc('Users', 'UserDeletionRequestGet'))).toMatch(/THEN 115614/);
    });

    it('changing the president needs the password step-up (PLAN §2.5, task 03)', () => {
        // Giving: @RequireReauth on both invite routes, only when the body's role is the president's.
        expect(givesPresident({ Role: 'president' })).toBe(true);
        expect(givesPresident({ Role: ' President ' })).toBe(true);
        for (const role of ['treasurer', 'secretary', 'coach', 'team_manager']) expect(givesPresident({ Role: role })).toBe(false);
        // Anything odd counts as "yes": a false positive is a password prompt, a false negative is the hole.
        expect(givesPresident({})).toBe(true);
        expect(givesPresident({ Role: ['president'] })).toBe(true);
        expect(PRESIDENT_ACTION).toBe('club.president');
        // Task 32: the invite routes ask for every role that opens money or sensitive data, the president's included
        // (givesStepUpRole; the whole list is grantsStepUp.spec.ts).
        for (const role of ['president', ' President ', 'treasurer', 'secretary']) expect(givesStepUpRole({ Role: role })).toBe(true);
        for (const role of ['coach', 'team_manager']) expect(givesStepUpRole({ Role: role })).toBe(false);
        expect(givesStepUpRole({})).toBe(true);
        expect(ROLE_GRANT_ACTION).toBe('club.role-invite');
        for (const file of ['clubs.controller.ts', 'clubsAdmin.controller.ts']) {
            const src = readFileSync(join(__dirname, file), 'utf8');
            expect(src).toMatch(/@Post\('\/:ClubID\/roles\/invite'\)\s+@Roles\('(user|admin)'\)\s+@RequireReauth\(\{ action: ROLE_GRANT_ACTION, targetType: 'club', targetParam: 'ClubID', when: givesStepUpRole \}\)/);
            // Taking it away: the route says whether a step-up was done, the proc decides.
            expect(src).toMatch(/const stepUp = await stepUpIfSent\(this\.reauth, this\.audit, requestID, req, res, param\.ClubRoleID\);/);
        }
        // The proc refuses a president's row without it -- after the access checks and the last-president rule, before any write.
        const c = strip(proc('Clubs', 'ClubRoleRemove'));
        expect(c).toMatch(/IN _StepUp\s+TINYINT UNSIGNED/);
        expect(c).toMatch(/SELECT 117015 AS exit_code; LEAVE MyProc;\s+END IF;\s+IF myrolename = 'president' AND IFNULL\(_StepUp, 0\) <> 1 THEN\s+SELECT 46901 AS exit_code; LEAVE MyProc;\s+END IF;\s+START TRANSACTION;/);
    });

    it('a role row\'s club comes from the row, never from the request', () => {
        for (const name of ['ClubRoleRemove', 'ClubRoleGroupsSet']) {
            const c = strip(proc('Clubs', name));
            expect(c).toMatch(/SELECT r\.`ClubID`, r\.`UserID`, r\.`Role` INTO myclub, mytarget, myrolename FROM `ClubRoles` r\s+WHERE r\.`ClubRoleID` = _ClubRoleID AND r\.`Active` = 1/);
            expect(c).toMatch(/CALL `ClubAccessGet`\(myclub, _ActorUserID/);
        }
    });
});

describe('every club procedure checks the caller\'s role in that club; nothing is in the JWT', () => {
    it('every proc that takes a _ClubID from a caller asks ClubAccessGet (a club role) or MemberAccessCheck (a member, a parent), or is our admin\'s (Role 0 / 1), or is internal', () => {
        const internal = new Set(['ClubAccessGet', 'ClubWriteCheck', 'ClubSendCheck', 'ClubEffectivePlanGet', 'ClubPlanCheck', 'ClubFeatureWriteCheck',
            // task 84: our admin's page and the daily step's halves: their callers checked (SubscriptionStaffCheck, ClubSubscriptionGet)
            'AdminSubscriptionOut', 'SubscriptionFill', 'SubscriptionCountsKeep', 'SubscriptionStart', 'SubscriptionRemindClaim', 'ClubRoleAdd', 'ReminderQueueAdd',
            'ClubTaxSwitchesGet', 'ClubChecklistState', 'MemberNumberNext',
            // task 70: the courts' rules, hours, blocks and what takes a court; the members a user acts for; the bookings under an event
            // or a block -- called by procs that checked their caller (BookingCreate, BookingDayGet, ClubCourtBlockAdd, EventClashesSelect ...)
            'CourtRulesRead', 'CourtHoursFill', 'CourtBlocksFill', 'CourtBusyFill', 'BookingMyMembersFill', 'CourtBookingClashesSelect',
            // task 71: a booking's price, the club's billing settings, the month's charges -- called by procs that checked their caller
            // (BookingCreate, BookingCancel, BookingNoShowSet, ClubCourtChargesRun) and by the daily step's CourtChargesDaily
            'CourtPriceFill', 'CourtPriceSettingsRead', 'CourtChargesRun',
            // task 72: does a coach give lessons, may they take a minor that day, the club's lesson billing -- called by procs that
            // checked their caller (LessonSlotsOpen, LessonBook, LessonFreeGet, LessonsCoachGet, ClubLessonsGet ...)
            'LessonCoachCheck', 'LessonCoachMinorsOk', 'LessonSettingsRead',
            // task 12: called by ClubChargeRunDraft (which asked ClubAccessGet) and by the daily job's ChargeRunsDaily
            'ChargeRunDraftDo', 'FeeRunCandidates',
            // task 13: "has the club a default account" -- asked by procs that checked their caller, and by the worker's
            'ClubSlipAccountCheck',
            // task 14: the one place a payment is made and the cash documents' counter -- called by procs that checked their caller
            'PaymentMake', 'CashNumberNext',
            // task 15: the reminders' rule and the club's steps -- called by procs that checked their caller (ClubDunningGet,
            // ClubDunningStepsSave) and by the daily job's DunningRun (no caller: it sends only for clubs ClubSendCheck lets)
            'DunningStepsFill', 'DunningCandidatesFill', 'DunningRun',
            // task 16: the one recurrence expansion (no caller: its callers checked theirs) and the event's data check
            'EventOccurrencesFill', 'EventDataCheck',
            // task 17: the one attendance writer (AttendanceSave asked AttendanceAccessCheck first) and what the numbers count
            // (called by procs that asked ClubAccessGet / MemberAccessCheck)
            'AttendanceMarkApply', 'AttendanceRowsFill',
            // task 26: the one place an export is queued and the one place a club closes -- called by procs that checked their caller
            // (ClubExportRequest, ClubCloseAsk: ClubAccessGet; AdminClubStatusSet, AdminClubCloseConfirm: our admin)
            'ClubExportQueue', 'ClubCloseApply',
            // task 18: the chat's roster rule (called in the same call by the procs that move people, which checked their callers),
            // the one insert of a message, the direct-chat and pick rules (asked by procs that checked their callers), and the
            // child-work ban's procs for task 21 (its proc asks who may)
            'ChatRosterSync', 'MessageInsert', 'ChatDirectCheck', 'ChatPickCheck', 'ChatRemoveFromMinors', 'ChatExclusionLift',
            // task 19: the one audience rule (called by ClubAnnouncementCreate after ClubAnnouncementWriteCheck); MY announcements and
            // MY switches: _ClubID only filters the caller's own rows, and a switch is saved only for a club the caller is tied to
            // (a role, an own record, a guardian link -- the proc's own check, 117861)
            'ClubAnnouncementAudienceFill', 'ClubAnnouncementsMine', 'ClubAnnouncementPrefsSave',
            // task 20: the status rule and the visible-members fill (called by procs that asked MedicalStaffAccess / MedicalMemberAccess)
            // and THE ONE WRITER of the sensitive-data log (called in the same call by the procs that read or change health data)
            // and the daily step `medical` (no caller: it sends only for ACTIVE clubs; a club id only narrows a test's run)
            'MedicalStatusFill', 'MedicalVisibleFill', 'SensitiveAccessLogAdd', 'MedicalRemindersRun',
            // task 21: the groups with minors, the four warnings, the one writer of a coach's profile and its sets, the club's
            // accounts, who needs a check and its sets (called by procs that asked ClubAccessGet / BackgroundAccess), the ban's
            // assignment check and the roster's net (called by ClubRoleGroupsSet / ClubGroupCoachesSet / ChatRosterSync), and
            // the daily step `background` (no caller: ACTIVE clubs only; a club id only narrows a test's run)
            'ClubMinorGroupsFill', 'CoachWarningsFill', 'CoachProfileApply', 'CoachProfileSets', 'ClubPeopleFill', 'BackgroundStatusFill',
            'BackgroundPersonSets', 'ChildWorkBanAssignCheck', 'ChildWorkBanGroupsEnforce', 'BackgroundRemindersRun',
            // task 22: the club's treasury accounts (made by every treasury proc after TreasuryAccess, and by the payment hook), THE
            // ONE WRITER of an entry (called by procs that checked their caller, by the payment hook and the statement's lines), and
            // the one-off backfill over task 14's records (an operator's step: no caller)
            'TreasuryAccountsEnsure', 'TreasuryEntryInsert', 'TreasuryBackfill',
            // task 24: the polls' audience (called by ClubPollCreate after PollWriteCheck), the register's counter (called inside
            // ClubDecisionCreate's transaction after DecisionAccess), and the caller's own polls (_ClubID only narrows the rows asked
            // of them or asked by them while they hold a role there: PollsMine reads nothing else)
            'PollAudienceFill', 'DecisionNumberNext', 'PollsMine',
            // task 25: the obligations' fill (called by ClubObligationsRefresh after ClubAccessGet, and by the daily step), the daily
            // step `obligations` itself (no caller: ACTIVE clubs only; a club id only narrows a test's run), and the one writer of a
            // register change (called by ClubUpdate / ClubRoleAdd / ClubRoleRemove after their own checks)
            'ObligationsFill', 'ObligationsRun', 'ClubRegisterChangeNote',
            // task 69: what a club's sports switch on -- the list worked out for a club (called by ClubGet / ClubsMine /
            // AdminClubDetail after their own checks, and by the later tasks' procs before they act) and the check a feature's
            // proc asks (is it on for that club?); neither returns anything but the club's features
            'ClubFeaturesGet', 'ClubFeatureCheck',
            // task 77: a family slip's row (called by FamilySlipMake / FamilySlipRemake after FamilyPickCheck: the caller's fee
            // access to every member, the club worked out from the charges, never taken from the caller) and THE ONE MAKER of a
            // group of payments (called by the bank line's family payment and ClubCashFamilyPaymentAdd after their own checks)
            'FamilySlipCreate', 'PaymentGroupMake',
            // task 79: a team match's row, made on its first write (called by the match's writers after TeamMatchWriteCheck: the club
            // is worked out from the event, never taken from the caller)
            'TeamMatchEnsure',
            // task 80: a vote's number (called inside ClubVoteCreate's transaction after VoteBoardAccess) and THE ROLL RULE (called by
            // ClubVoteCreate after VoteBoardAccess: the statute is the club's confirmed one, the club the caller's board's)
            'VoteNumberNext', 'VoteRollFill',
            // task 83: the volunteers' helpers -- the acceptance's check (the age rule, the criminal-record check; called by
            // ClubVolunteerDecide / ClubVolunteerActionSave after VolunteerBoardAccess), a ban's removal (called by ChildWorkBanCreate
            // after BackgroundAccess), the clear-check question (called by those and by the board's pages), the one maker of a volunteer
            // row (called by ClubVolunteerAdd / VolunteerSignUp after their own checks) and the daily step `volunteers` (no caller:
            // a club id only narrows a test's run)
            'VolunteerAcceptCheck', 'VolunteerBanEnforce', 'VolunteerChildWorkOk', 'VolunteerEnsure', 'VolunteerRemindersRun']);
        const offenders = procFiles()
            .filter((p) => /IN\s+_ClubID\s+INT/i.test(p.sql) && !internal.has(p.name))
            // task 16: EventWriteCheck is the calendar's writer rule and asks ClubAccessGet itself
            // task 18: the chat's standing rules ask ClubAccessGet themselves (ChatStandingGet: a role, an own record, a guardian
            // link; ChatSafeguardingWho: the safeguarding contact or a president; ChatDirectCheck: both people's standing)
            // task 19: ClubAnnouncementWriteCheck is the announcements' writer rule and asks ClubAccessGet itself
            // task 20: MedicalStaffAccess is the medical data's staff rule and asks ClubAccessGet itself
            .filter((p) => !/CALL `ClubAccessGet`\(/.test(p.sql) && !/CALL `MemberAccessCheck`\(/.test(p.sql) && !/CALL `EventWriteCheck`\(/.test(p.sql)
                && !/CALL `MedicalStaffAccess`\(/.test(p.sql)
                // task 21: BackgroundAccess is the criminal-record data's rule and asks ClubAccessGet itself
                && !/CALL `BackgroundAccess`\(/.test(p.sql)
                // task 22: TreasuryAccess is the treasury's rule (the president or the treasurer) and asks ClubAccessGet itself
                && !/CALL `TreasuryAccess`\(/.test(p.sql)
                && !/CALL `ClubAnnouncementWriteCheck`\(/.test(p.sql)
                // task 24: PollWriteCheck is the polls' asker rule (the announcements' writer rule) and DecisionAccess the register's
                // reader / enterer rule; each asks ClubAccessGet (through ClubAnnouncementWriteCheck) itself
                && !/CALL `(PollWriteCheck|DecisionAccess)`\(/.test(p.sql)
                && !/CALL `Chat(StandingGet|SafeguardingWho|DirectCheck)`\(/.test(p.sql)
                // task 80: VoteBoardAccess is the votes' board rule (a role, then president / secretary / treasurer) and asks ClubAccessGet itself
                && !/CALL `VoteBoardAccess`\(/.test(p.sql)
                // task 83: VolunteerBoardAccess is the volunteers' board rule (a role, then president / secretary; the treasurer reads) and asks ClubAccessGet itself
                && !/CALL `VolunteerBoardAccess`\(/.test(p.sql)
                // task 84: SubscriptionStaffCheck is "our admin" (Users.Role = 0, 115203) for the clubs' subscriptions
                && !/CALL `SubscriptionStaffCheck`\(/.test(p.sql)
                && !/mysysrole IS NULL OR mysysrole (<> 0|> 1)/.test(p.sql))
            .map((p) => p.name);
        expect(offenders).toEqual([]);
    });

    it('ClubAccessGet reads the active role rows of that user in that club, and nothing else decides a role', () => {
        const c = strip(proc('Clubs', 'ClubAccessGet'));
        expect(c).toMatch(/FROM `ClubRoles` r\s+WHERE r\.`ClubID` = _ClubID AND r\.`UserID` = _UserID AND r\.`Active` = 1/);
    });

    it('the token carries no club and no role in a club', () => {
        const login = readFileSync(join(API, 'src/modules/core/login/login.controller.ts'), 'utf8');
        expect(login).not.toMatch(/clubID|ClubID|clubRole/);
        const guard = readFileSync(join(API, 'src/common/auth/auth.guard.ts'), 'utf8');
        expect(guard).not.toMatch(/clubID|ClubID/);
    });

    it('the access refusals are 403s; every other refusal stays 406', () => {
        for (const code of [117001, 117002, 117005, 117012, 117106]) {
            expect(FORBIDDEN_EXIT_CODES.has(code)).toBe(true);
            expect(exitCodeStatus(code)).toBe(HttpStatus.FORBIDDEN);
        }
        for (const code of [117003, 117004, 117009, 117015, 117101]) expect(exitCodeStatus(code)).toBe(HttpStatus.NOT_ACCEPTABLE);
    });

    it('the API does not send what the screen does not show: a coach gets no tax profile, only the president and the treasurer the IBANs', () => {
        const c = strip(proc('Clubs', 'ClubGet'));
        expect(c).toMatch(/IF\(myboard = 1, c\.`Oib`, NULL\) AS `Oib`/);
        expect(c).toMatch(/WHERE \(mypres = 1 OR mytreas = 1\) AND b\.`ClubID` = _ClubID/);
        expect(strip(proc('Clubs', 'ClubRolesGet'))).toMatch(/IF mypres = 0 AND mytreas = 0 AND mysec = 0 THEN\s+SELECT 117002 AS exit_code/);
    });
});

describe('the active club ("Klub" mode): kept on the server, only where the user has a club role', () => {
    it('any club role, and not a closed club', () => {
        for (const who of [as({ isPresident: true }), as({ isTreasurer: true }), as({ isSecretary: true }), as({ isCoach: true }), as({ isTeamManager: true })]) {
            expect(canBeActiveClub(who, 'active')).toBe(true);
            expect(canBeActiveClub(who, 'setup')).toBe(true);
            expect(canBeActiveClub(who, 'paused')).toBe(true);
            expect(canBeActiveClub(who, 'closed')).toBe(false);
        }
        expect(canBeActiveClub(nobody, 'active')).toBe(false);
    });

    it('ClubSetActive: 117005 without a role, 117003 closed; 0 clears it', () => {
        const c = strip(proc('Clubs', 'ClubSetActive'));
        expect(c).toMatch(/IF myrole = 0 THEN\s+SELECT 117005 AS exit_code/);
        expect(c).toMatch(/IF mystatus = 'closed' THEN\s+SELECT 117003 AS exit_code/);
        expect(c).toMatch(/UPDATE `UserSettings` SET `ActiveClubID` = NULLIF\(IFNULL\(_ClubID, 0\), 0\) WHERE `UserID` = _UserID/);
        expect(table('33_UserSettings.sql')).toMatch(/`ActiveClubID`\s+int\(11\) UNSIGNED NULL DEFAULT NULL/);
    });

    it('a stale active club reads as none, and losing the last role there clears it', () => {
        expect(strip(proc('Clubs', 'ClubsMine'))).toMatch(/r\.`ClubID` = myactive AND r\.`Active` = 1 AND c\.`Status` <> 'closed'\) THEN\s+SET myactive = NULL/);
        expect(strip(proc('Clubs', 'ClubRoleRemove'))).toMatch(/UPDATE `UserSettings` SET `ActiveClubID` = NULL WHERE `UserID` = mytarget AND `ActiveClubID` = myclub/);
        // task 26: closing is ClubCloseApply, the one place (our admin's switch and the confirmed closing both call it)
        expect(strip(proc('Clubs', 'AdminClubStatusSet'))).toMatch(/IF _Status = 'closed' THEN[\s\S]*?CALL `ClubCloseApply`\(_ClubID\);/);
        expect(strip(proc('ClubExit', 'AdminClubCloseConfirm'))).toMatch(/CALL `ClubCloseApply`\(_ClubID\);/);
        expect(strip(proc('ClubExit', 'ClubCloseApply'))).toMatch(/UPDATE `UserSettings` SET `ActiveClubID` = NULL WHERE `ActiveClubID` = _ClubID/);
    });
});

describe('the club-status guard: closed takes no writes, paused is read-only, setup sends nothing to parents', () => {
    it('the statuses and the steps our admin may take; closed is final', () => {
        expect(CLUB_STATUSES).toEqual(['requested', 'setup', 'active', 'paused', 'closed']);
        expect(STATUS_STEPS.closed).toEqual([]);
        expect(canSwitchStatus('setup', 'active')).toBe(true);
        expect(canSwitchStatus('active', 'paused')).toBe(true);
        expect(canSwitchStatus('paused', 'active')).toBe(true);
        expect(canSwitchStatus('active', 'setup')).toBe(false);
        expect(canSwitchStatus('requested', 'active')).toBe(false);
        for (const s of CLUB_STATUSES) {
            expect(canSwitchStatus('closed', s)).toBe(false);
            // a requested club is approved or refused through its request, never switched (task 07)
            if (s !== 'closed' && s !== 'requested') expect(canSwitchStatus(s, 'closed')).toBe(true);
        }
        expect(table('201_Clubs.sql')).toMatch(/enum\('requested','setup','active','paused','closed'\)/);
    });

    it('AdminClubStatusSet allows exactly those steps', () => {
        const c = strip(proc('Clubs', 'AdminClubStatusSet'));
        const allowed = (from: ClubStatus, to: ClubStatus): boolean => {
            if (from === 'closed' || from === to) return false;
            if (from === 'requested') return false;
            if (to === 'closed') return true;
            if (from === 'setup') return to === 'active' || to === 'paused';
            if (from === 'active') return to === 'paused';
            return to === 'setup' || to === 'active';   // paused
        };
        for (const from of CLUB_STATUSES) for (const to of CLUB_STATUSES) expect(canSwitchStatus(from, to)).toBe(allowed(from, to));
        expect(c).toMatch(/WHEN myold = 'closed' OR IFNULL\(_Status, ''\) = myold THEN 0\s+WHEN myold = 'requested' THEN 0\s+WHEN _Status = 'closed' THEN 1\s+WHEN myold = 'setup' AND _Status IN \('active', 'paused'\) THEN 1\s+WHEN myold = 'active' AND _Status = 'paused' THEN 1\s+WHEN myold = 'paused' AND _Status IN \('setup', 'active'\) THEN 1\s+ELSE 0 END/);
        expect(c).toMatch(/mysysrole IS NULL OR mysysrole <> 0 THEN\s+SELECT 115203/);
    });

    it('writes: closed 117003, paused 117004, the rest 0', () => {
        expect(writeRefusal('closed')).toBe(117003);
        expect(writeRefusal('paused')).toBe(117004);
        for (const s of ['requested', 'setup', 'active'] as const) expect(writeRefusal(s)).toBe(0);
        const c = strip(proc('Clubs', 'ClubWriteCheck'));
        expect(c).toMatch(/ELSEIF mystatus = 'closed' THEN\s+SET _Code = 117003;\s+ELSEIF mystatus = 'paused' THEN\s+SET _Code = 117004;/);
    });

    it('ONE function every writing procedure calls: each club proc that writes for a caller calls ClubWriteCheck', () => {
        const writers = procFiles().filter((p) => ['Clubs', 'Invites'].includes(p.dir)
            && /CALL `ClubAccessGet`\(/.test(p.sql) && /\b(INSERT INTO|UPDATE|DELETE FROM)\b/.test(p.sql)
            // the user's own setting, and taking an invitation back, are not the club's data
            && !['ClubSetActive', 'InviteRevoke'].includes(p.name));
        expect(writers.map((p) => p.name).sort()).toEqual(['ClubBankAccountSave', 'ClubFeatureSet', 'ClubGoActive', 'ClubLogoSet', 'ClubPlaceSave', 'ClubRoleGroupsSet',
            'ClubRoleInvite', 'ClubRoleRemove', 'ClubSafeguardingSet', 'ClubSectionSave', 'ClubUpdate']);
        for (const p of writers) expect(p.sql).toMatch(/CALL `ClubWriteCheck`\(/);
        // and the invitation paths that give a role without a caller's role check
        for (const name of ['InviteAccept', 'InviteSignUp', 'InvitesAttachForUser']) expect(strip(proc('Invites', name))).toMatch(/CALL `ClubWriteCheck`\(/);
        // nobody but the guard compares a status to decide a write
        // (task 15: ClubDunningGet and DunningRun count the reminder candidates whose MEMBER is paused -- t.`Status` = 'paused' of
        // the temporary tmpDunning -- not a club's status)
        const own = procFiles().filter((p) => /mystatus = 'paused'|`Status` = 'paused'/.test(p.sql.replace(/t\.`Status` = 'paused'/g, ''))).map((p) => p.name).sort();
        expect(own).toEqual(['AdminDashboard', 'ClubSendCheck', 'ClubWriteCheck']);
    });

    it('"may this club send?" lives in one place: staff in setup and active, parents only in active', () => {
        expect(sendRefusal('setup', 'staff')).toBe(0);
        expect(sendRefusal('active', 'staff')).toBe(0);
        expect(sendRefusal('active', 'parents')).toBe(0);
        expect(sendRefusal('setup', 'parents')).toBe(117009);
        expect(sendRefusal('requested', 'staff')).toBe(117009);
        expect(sendRefusal('paused', 'parents')).toBe(117004);
        expect(sendRefusal('closed', 'staff')).toBe(117003);
        const c = strip(proc('Clubs', 'ClubSendCheck'));
        expect(c).toMatch(/ELSEIF mystatus = 'active' THEN\s+SET _Code = 0;\s+ELSEIF mystatus = 'setup' AND IFNULL\(_Audience, ''\) = 'staff' THEN\s+SET _Code = 0;\s+ELSE\s+SET _Code = 117009;/);
        // invitations to a club role still go out in setup (PLAN §3.1 step 5)
        expect(strip(proc('Clubs', 'ClubRoleInvite'))).toMatch(/CALL `ClubSendCheck`\(_ClubID, 'staff', mycode\)/);
        // a queued reminder of a club that is not active is withdrawn at fire time
        expect(strip(proc('Reminders', 'ReminderQueueClaim'))).toMatch(/q\.`ClubID` > 0 AND \(c\.`ClubID` IS NULL OR c\.`Status` <> 'active'\)/);
    });

    it('a new club starts in setup', () => {
        expect(strip(proc('Clubs', 'AdminClubCreate'))).toMatch(/_Bookkeeping, 'setup', _AdminUserID\)/);
    });
});

describe('invitations to a role by e-mail (iZgrada\'s rules)', () => {
    it('a token is a UUID the API makes; only its SHA-256 is stored; 14 days', () => {
        const { token, hash } = newInviteToken();
        expect(token).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
        expect(hash).toMatch(/^[0-9a-f]{64}$/);
        expect(inviteTokenHash(token.toUpperCase())).toBe(hash);
        expect(inviteTokenHash(` ${token} `)).toBe(hash);
        expect(hash).not.toContain(token.slice(0, 8));
        expect(INVITE_EXPIRES_DAYS).toBe(14);
        for (const t of ['209_Invites.sql', '122_GuardianInvites.sql']) {
            expect(table(t)).toMatch(/`TokenHash`\s+char\(64\)/);
            expect(strip(table(t))).not.toMatch(/`Token`\s/);
        }
        expect(codes(plainToInstance(InviteTokenParam, { Token: token }))).toEqual([]);
        expect(codes(plainToInstance(InviteTokenParam, { Token: 'abc' }))).toContain('42029');
    });

    it('an existing VERIFIED account gets the role at once with an alert; anybody else an invitation', () => {
        const c = strip(proc('Clubs', 'ClubRoleInvite'));
        expect(c).toMatch(/WHERE `Email` = myemail AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1/);
        expect(c).toMatch(/IF mytarget > 0 THEN\s+CALL `ClubRoleAdd`\([\s\S]*?'club_role_added', _ClubID[\s\S]*?ELSE\s+INSERT INTO `Invites`/);
    });

    it('a new invitation revokes the old one for the same address, club and role', () => {
        expect(strip(proc('Clubs', 'ClubRoleInvite')))
            .toMatch(/UPDATE `Invites` SET `Status` = 'revoked'\s+WHERE `ClubID` = _ClubID AND `Email` = myemail AND `Role` = _Role AND `Status` = 'pending'/);
    });

    it('the role attaches only on a verified e-mail, never by phone', () => {
        // sign-up does not attach; verifying the address does
        expect(strip(proc('Users', 'UserSignUp'))).not.toMatch(/InvitesAttachForUser/);
        expect(strip(proc('Users', 'UserVerifyEmailToken'))).toMatch(/CALL `InvitesAttachForUser`\(myuserid, myattached\)/);
        const attach = strip(proc('Invites', 'InvitesAttachForUser'));
        expect(attach).toMatch(/WHERE `UserID` = _UserID AND `Activity` = 1 AND `DeletedAt` IS NULL/);
        expect(attach).toMatch(/WHERE i\.`Email` = myemail AND i\.`Status` = 'pending' AND i\.`ExpiresAt` > NOW\(\)/);
        // signed in: only the account whose verified e-mail is the invitation's
        const accept = strip(proc('Invites', 'InviteAccept'));
        expect(accept).toMatch(/IF myemail IS NULL OR IFNULL\(myactivity, 0\) <> 1 THEN\s+ROLLBACK;\s+SELECT 117104 AS exit_code/);
        expect(accept).toMatch(/IF LOWER\(myemail\) <> LOWER\(myinvemail\) THEN\s+ROLLBACK;\s+SELECT 117103 AS exit_code/);
        // no proc matches an invitation or a person by phone
        for (const p of procFiles().filter((x) => ['Invites', 'Clubs', 'Guardians', 'Persons'].includes(x.dir))) {
            expect(p.sql).not.toMatch(/`Phone` = |Phone` LIKE/);
        }
    });

    it('the no-session sign-up proves the address: verified at once, refused when the address has an account', () => {
        const c = strip(proc('Invites', 'InviteSignUp'));
        expect(c).toMatch(/IF EXISTS \(SELECT 1 FROM `Users` WHERE `Email` = myemail\) THEN\s+SELECT 117102 AS exit_code/);
        expect(c).toMatch(/TRIM\(IFNULL\(_Surname, ''\)\), 1, 2,/);
        expect(c).toMatch(/CALL `InvitesAttachForUser`\(mynewuser, myattached\)/);
        const ok = { Name: 'Ana', Password: 'Lozinka123!', AcceptPrivacy: true, AcceptTerms: true };
        expect(codes(plainToInstance(InviteSignUpDto, ok))).toEqual([]);
        expect(codes(plainToInstance(InviteSignUpDto, { ...ok, AcceptTerms: false }))).toContain('115663');
    });

    it('what the public page shows: no ids, children by first name only', () => {
        const c = strip(proc('Invites', 'InviteGetByToken'));
        expect(c).not.toMatch(/AS `(UserID|InviteID|ClubID|PersonID)`/);
        expect(c).not.toMatch(/SELECT 'invite' AS _set,[^;]*`(InviteID|ClubID|UserID|InvitedByUserID)`,/);
        expect(c).toMatch(/GROUP_CONCAT\(p\.`Name` ORDER BY/);
        expect(c).not.toMatch(/p\.`Surname`/);
    });

    it('the token never reaches a log: the access log and the mail log strip it', () => {
        expect(readFileSync(join(API, 'src/common/middlewares/startEnd.middleware.ts'), 'utf8')).toMatch(/\(verifyemail\|invites\|public\\\/slips\)/);  // task 13: the slip link too
        expect(readFileSync(join(API, 'src/common/mails/mailLog.ts'), 'utf8')).toMatch(/verifyemail\|newpassword\|invite/);
    });
});

describe('the tax profile, the plan gate, the slug', () => {
    it('the plain case: an udruga outside VAT with no profit tax; books only with single-entry bookkeeping', () => {
        expect(isPlainCase({ legalForm: 'udruga', inVat: false, profitTaxPayer: false })).toBe(true);
        expect(isPlainCase({ legalForm: 'udruga', inVat: true, profitTaxPayer: false })).toBe(false);
        expect(isPlainCase({ legalForm: 'doo', inVat: false, profitTaxPayer: false })).toBe(false);
        expect(needsFiscalNotice({ legalForm: 'udruga', inVat: false, profitTaxPayer: true })).toBe(true);
        expect(offersBooks({ bookkeeping: 'single' })).toBe(true);
        expect(offersBooks({ bookkeeping: 'double' })).toBe(false);
        const t = table('201_Clubs.sql');
        for (const col of ['LegalForm', 'InVat', 'ProfitTaxPayer', 'Bookkeeping', 'Country', 'Slug', 'ChargeRunDay', 'AutoIssueCharges', 'PhotosInMinorsChats',
            'ParentChats', 'SecretarySeesBackground', 'MembersSeeList', 'ManagersTakeAttendance', 'ManagersEditEvents', 'PublicPage', 'SafeguardingUserID']) {
            expect(t).toContain(`\`${col}\``);
        }
        expect(t).toMatch(/`Country`\s+char\(2\) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'HR'/);
    });

    it('the view ClubCover is the one rule of the plan, and beta_all_free is on (task 84; the rule itself: subscriptions.spec.ts)', () => {
        expect(strip(table('35_AppConfig.sql'))).toMatch(/\('beta_all_free',\s+'1'\)/);
        expect(strip(table('200_ClubPlans.sql'))).toMatch(/\(1, 'free',[\s\S]*?\(2, 'uprava',/);
        expect(strip(table('394_ClubCover.sql'))).toMatch(/WHERE g\.`ConfigKey` = 'beta_all_free'/);
        // no proc reads the flag to DECIDE: our admin's pages show it, AdminFlagsSet writes it
        const readers = procFiles().filter((p) => /'beta_all_free'/.test(strip(p.sql))).map((p) => p.name).sort();
        expect(readers).toEqual(['AdminFlagsSet', 'AdminPlanLossGet', 'AdminSubscriptionsList', 'AppConfigFlagsGet']);
        expect(strip(proc('Clubs', 'ClubPlanCheck'))).toMatch(/CALL `ClubEffectivePlanGet`\(_ClubID, myplan, mycourts\);/);
    });

    it('the flag can be switched from the console', () => {
        expect(readFileSync(join(API, 'src/common/runtime/runtimeFlags.service.ts'), 'utf8')).toMatch(/beta_all_free/);
    });

    it('a slug: lower case, digits, single dashes; made from the name', () => {
        for (const ok of ['nk-primjer', 'kk-primjer-2', 'abc']) expect(SLUG_RE.test(ok)).toBe(true);
        for (const bad of ['NK-Primjer', 'a', '-nk', 'nk--primjer', 'nk primjer', 'nk-']) expect(SLUG_RE.test(bad)).toBe(false);
        expect(slugOf('NK Primjer Šibenik')).toBe('nk-primjer-sibenik');
        expect(slugOf('ŽRK Đakovo "Čigra"')).toBe('zrk-dakovo-cigra');
        expect(SLUG_RE.test(slugOf('NK Primjer Šibenik'))).toBe(true);
    });

    it('the DTOs: the OIB\'s checksum, an HR IBAN, only known fields', () => {
        const club = { Oib: '58204193762', LegalName: 'Nogometni klub Primjer', ShortName: 'NK Primjer', PresidentEmail: 'P@Example.com' };
        const dto = plainToInstance(AdminCreateClubDto, club);
        expect(codes(dto)).toEqual([]);
        expect(dto.PresidentEmail).toBe('p@example.com');
        expect(codes(plainToInstance(AdminCreateClubDto, { ...club, Oib: '58204193761' }))).toContain('42034');
        expect(codes(plainToInstance(AdminCreateClubDto, { ...club, LegalForm: 'gmbh' }))).toContain('42014');
        expect(codes(plainToInstance(BankAccountDto, { Iban: 'HR29 2360 0001 1023 4567 8' }))).toEqual([]);
        expect(codes(plainToInstance(BankAccountDto, { Iban: 'HR2923600001102345679' }))).toContain('42022');
        expect(codes(plainToInstance(UpdateClubDto, { ChargeRunDay: 31 }))).toContain('42021');
        expect(codes(plainToInstance(UpdateClubDto, { InVat: true, Bookkeeping: 'double' }))).toEqual([]);
    });
});

describe('the OIB checksum (ISO 7064, MOD 11,10): TypeScript and the proc are the same algorithm', () => {
    /** OibCheck.sql, line for line. */
    const sqlOib = (oib: string): boolean => {
        if (!/^[0-9]{11}$/.test(oib)) return false;
        let carry = 10;
        for (let i = 1; i <= 10; i++) {
            carry = (carry + Number(oib.substring(i - 1, i))) % 10;
            if (carry === 0) carry = 10;
            carry = (carry * 2) % 11;
        }
        return (11 - carry) % 10 === Number(oib.substring(10, 11));
    };

    it('the proc is written as that loop', () => {
        const c = strip(proc('Clubs', 'OibCheck'));
        expect(c).toMatch(/IF IFNULL\(_Oib, ''\) NOT REGEXP '\^\[0-9\]\{11\}\$' THEN/);
        expect(c).toMatch(/DECLARE mycarry INT DEFAULT 10;/);
        expect(c).toMatch(/SET mycarry = \(mycarry \+ CAST\(SUBSTRING\(_Oib, myi, 1\) AS UNSIGNED\)\) MOD 10;\s+IF mycarry = 0 THEN\s+SET mycarry = 10;\s+END IF;\s+SET mycarry = \(mycarry \* 2\) MOD 11;/);
        expect(c).toMatch(/IF \(11 - mycarry\) MOD 10 = CAST\(SUBSTRING\(_Oib, 11, 1\) AS UNSIGNED\) THEN\s+SET _Valid = 1;/);
    });

    it('both sides agree on valid and invalid OIBs, and on every check digit of a thousand numbers', () => {
        for (const oib of ['69435151530', '12345678903', '00000000001', '94577403194', '58204193762', '31975028646']) {
            expect(isValidOib(oib)).toBe(true);
            expect(sqlOib(oib)).toBe(true);
        }
        for (const oib of ['69435151531', '1234567890', '123456789012', '6943515153a', '']) {
            expect(isValidOib(oib)).toBe(false);
            expect(sqlOib(oib)).toBe(false);
        }
        let n = 1234567;
        for (let k = 0; k < 1000; k++) {
            n = (n * 1103515245 + 12345) % 2147483648;
            const first10 = String(n).padStart(10, '0').slice(0, 10);
            const valid = Array.from({ length: 10 }, (_, d) => `${first10}${String(d)}`).filter((o) => isValidOib(o));
            expect(valid).toHaveLength(1);
            expect(valid.map(sqlOib)).toEqual([true]);
            expect(Array.from({ length: 10 }, (_, d) => `${first10}${String(d)}`).filter(sqlOib)).toEqual(valid);
        }
    });

    it('AdminClubCreate checks it, and refuses a second club with the same OIB', () => {
        const c = strip(proc('Clubs', 'AdminClubCreate'));
        expect(c).toMatch(/CALL `OibCheck`\(_Oib, myvalid\);\s+IF myvalid = 0 THEN\s+SELECT 117011 AS exit_code/);
        expect(c).toMatch(/IF EXISTS \(SELECT 1 FROM `Clubs` c WHERE c\.`Oib` = _Oib\) THEN\s+SELECT 117013 AS exit_code/);
    });
});
