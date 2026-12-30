USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminUserErase`;
DELIMITER $$
CREATE PROCEDURE `AdminUserErase`(
    IN _ActorUserID  INT UNSIGNED,      -- caller; MUST be staff (Users.Role 0 or 1)
    IN _TargetUserID INT UNSIGNED,      -- the account being erased
    IN _ConfirmEmail VARCHAR(100),      -- the target's CURRENT email, typed by the operator
    IN _RequestID    INT UNSIGNED,      -- the DataDeletionRequests row this closes; 0 = none named
    IN _OwnTx        TINYINT            -- 1 = this proc opens and commits its transaction (the API, always); 0 = the caller holds
                                        --     one (task 26: the rolled-back DB spec, dataRights.db.spec.ts) -- never from a route
)
MyProc:BEGIN
    -- GDPR Art. 17 erasure. Staff only, irreversible, the most destructive proc in
    -- this schema. busLine's AdminUserErase is the model, trimmed to the platform
    -- tables when the platform was ported from weAndMe.
    --
    -- ANONYMISE IN PLACE, NOT DELETE. The Users row is not deleted: the audit log and
    -- the rows that outlive the person in anonymous form (an invitation they sent, a
    -- staff role they gave) point at it. The row SURVIVES
    -- as a scrubbed tombstone (DeletedAt set): every constraint stays satisfied and
    -- nothing on it identifies anybody.
    --
    -- PERSONS AND GUARDIAN LINKS. Their links to children end (GuardianEnd, the one place):
    -- a child whose LAST GUARDIAN this was, and that nothing else points at, is erased with
    -- them (PersonEraseIfOrphan; PLAN §3.2 step 4) -- a child with another guardian stays,
    -- untouched. Their own person is deleted; when it is a child's own account that guardians
    -- are still tied to (16-17), the person stays as the guardians' record of the child and
    -- only the account is unlinked. Guardian invitations addressed to them go; the ones they
    -- sent are revoked and unattributed.
    --
    -- TASK 26: THE RULE PER TABLE IS WRITTEN DOWN in api/docs/DATA-rights.md (bin/CheckDataRights.sh fails on a table that is not
    -- on that list) -- what the export gives, what the erase does, why, and which rules are a guess for the lawyer. In short:
    --   * WHAT THEY ENTERED as a club's staff STAYS THE CLUB'S RECORD and KEEPS "Bivši korisnik" (myformer) where their name is
    --     not itself the club's record: who typed, decided, imported, corrected (the "ByName" columns), the author of an
    --     announcement or a poll, who entered a decision, the signer of a consent (the row stays: PLAN §5.12; the signer is
    --     anonymised -- the task's rule; a question for the lawyer: GDPR čl. 7(1) wants the consent provable).
    --   * A NAME THAT IS THE CLUB'S RECORD STAYS: the cashier on a numbered cash document (TreasuryEntries with a CashDocNo,
    --     Payments.TakenByName), the coach present at a session (Attendance.CoachName) or giving a lesson (Lessons / LessonTypes
    --     .CoachName, task 72), the person a coach profile, a criminal-
    --     record check or a ban is about, the payer the bank names, the partner of a booking, the safeguarding records (reports,
    --     concerns, the 90-day copies: kept to their term), the register's changes of name / address / president.
    --   * THEIR MESSAGES: THE TEXT GOES, the line stays as "Poruka je obrisana" under "Bivši korisnik"; in a conversation with
    --     minors the ciphertext is first kept 90 days for the safeguarding contact (rule 8, as their own delete for everyone):
    --     an erase is no back door around it. A reported message keeps its report's own copy.
    --   * NOTHING IS DELETED AUTOMATICALLY besides this: how long a member's record, a closed club's data and the sensitive-data
    --     log are kept is the lawyer's (PLAN §9 question 19; ORDERTODO.md).
    --
    -- CLUBS (PLAN §5.12). Their club roles go (with the groups they covered); invitations
    -- addressed to them go; where they acted for others (gave a role, invited) the row stays
    -- and the id is cleared. THE LAST PRESIDENT OF A CLUB THAT IS NOT CLOSED IS REFUSED
    -- (115647): a club always has its zastupnik -- they hand the role over first, or the club
    -- is closed. THE CLUB'S RECORDS ARE NEVER DELETED WITH AN ACCOUNT: when the later tasks
    -- point member records, charges, payments, treasury entries or decisions at a person,
    -- this proc clears that link instead (a numbered entry and a consent row stay).
    --
    -- THE FOREIGN KEY GRAPH DOES NOT DESCRIBE THIS JOB. UserDeviceTokens and
    -- Notifications (both columns) hold a UserID with no FK; UserLogins hangs off
    -- UserDevices; and UserRequests and MailLog are found by the EMAIL as well.
    -- Nothing errors when one is missed -- the data simply stays. ANY TABLE ADDED TO
    -- THIS SCHEMA THAT STORES A USERID OR AN ADDRESS HAS TO BE ADDED HERE BY HAND,
    -- and to UserDataExportGet (bin/CheckEraseCoverage.sh fails until it is).
    --
    -- ORDER MATTERS: the email is captured FIRST (the scrub destroys it and two
    -- tables can only be found by it), and UserLogins goes before UserDevices.
    --
    -- SIGN-OUT. AuthGuard verifies a JWT and reads no row, so a token issued before
    -- this keeps working until it expires. PassUuid is cleared (no renewal), Activity
    -- goes to 0 (/refresh/token refuses it), and the API adds the account to its
    -- in-memory list of refused tokens after the commit (UsersRecentlyErasedGet
    -- refills that list at boot).
    --
    -- WHAT SURVIVES ON PURPOSE: DataDeletionRequests (the evidence that the erasure was
    -- asked for and done), UserConsents, the audit log.
    --
    -- The same decisions, one line per table, for bin/CheckEraseCoverage.sh (a table
    -- with a UserID or an address that this proc does not name must be listed here):
    -- coverage-keep: UserConsents -- the evidence the account agreed to the terms it was used under (tables/99_UserConsents.sql)
    -- coverage-keep: AdminActions -- the staff audit log, written by staff only; staff accounts are refused (115646)
    -- coverage-keep: Announcements -- staff notices to everybody, written by staff only; staff accounts are refused (115646)
    -- coverage-keep: RnoLoads -- the uploads of the public RNO register, made by our admin only (LoadedByUserID); staff accounts are refused (115646)
    -- coverage-keep: ClubContracts -- our contracts with a club, written by our admin only (CreatedByUserID); staff accounts are refused (115646). SignedByName is the club's signatory on the paper, kept with the contract
    -- coverage-keep: ClubSubscriptions -- what a club agreed to pay us, kept by our admin only (UpdatedByUserID); staff accounts are refused (115646)
    -- coverage-keep: SubscriptionPrices -- our price lists, set by our admin only (SetByUserID); staff accounts are refused (115646)
    -- coverage-keep: SubscriptionPayments -- a club's payments to us, recorded and cancelled by our admin only; staff accounts are refused (115646)
    -- coverage-keep: SubscriptionNotices -- that a club was told (ByUserID is our admin; Mails is a count, no address); staff accounts are refused (115646)
    -- MemberContacts (named above: only its UserID is cleared) -- the guardians' names and contacts AS THE CLUB HAS THEM (typed by its secretary from the membership form): the club's own record, of which the club is the controller; a request to remove one goes to the club. Only the link to the account (UserID, task 10) is cleared
    --
    -- FILES are not SQL's to delete. The S3 addresses of the profile picture and of the
    -- erased persons' photos are
    -- returned as the 'files' set, captured before the scrub, and the API removes it
    -- after the commit.
    --
    -- BACKUPS are not reached by this. If a backup is ever restored, re-run this for
    -- every UserID with DeletedAt set, from the live DataDeletionRequests, before the
    -- API is let back on -- a restore silently un-erases everybody since the dump.
    --
    -- Exit codes: 0 ok | 115641 caller is not staff | 115642 no such user
    --           | 115643 confirmation email does not match | 115644 no export on file
    --           | 115645 already erased | 115646 target is staff | 115648 database error.
    --           | 115647 the last president of a club that is not closed.
    -- Returns the named sets 'summary' (counts) and 'files' (S3 addresses), then exit_code.

    DECLARE mycode        INT DEFAULT 0;
    DECLARE myactorrole   TINYINT UNSIGNED DEFAULT NULL;
    DECLARE myemail       VARCHAR(100) DEFAULT NULL;
    DECLARE mytargetrole  TINYINT UNSIGNED DEFAULT 255;
    DECLARE mydeleted     DATETIME DEFAULT NULL;
    DECLARE myexported    INT UNSIGNED DEFAULT 0;
    DECLARE mylockeduser  INT UNSIGNED DEFAULT NULL;
    DECLARE myroles       INT UNSIGNED DEFAULT 0;
    DECLARE mylinks       INT UNSIGNED DEFAULT 0;
    DECLARE mychildren    INT UNSIGNED DEFAULT 0;
    DECLARE myownperson   INT UNSIGNED DEFAULT 0;
    DECLARE myguardian    INT UNSIGNED DEFAULT 0;
    DECLARE myerased      TINYINT UNSIGNED DEFAULT 0;
    DECLARE myphoto       VARCHAR(255) DEFAULT NULL;
    DECLARE mydone        INT DEFAULT 0;

    DECLARE mynotifs      INT UNSIGNED DEFAULT 0;
    DECLARE mymessages    INT UNSIGNED DEFAULT 0;
    DECLARE mykeptnew     INT UNSIGNED DEFAULT 0;
    -- task 26: what a row they entered says instead of their name (where the name is not the club's record)
    DECLARE myformer      VARCHAR(20) DEFAULT 'Bivši korisnik';
    DECLARE mydevices     INT UNSIGNED DEFAULT 0;
    -- task 73: the ladder places of their own member records
    DECLARE myladderplayer INT UNSIGNED DEFAULT 0;
    DECLARE myladderid    INT UNSIGNED DEFAULT 0;
    DECLARE myladderlock  INT UNSIGNED DEFAULT 0;

    DECLARE mycur CURSOR FOR
        SELECT g.`GuardianID` FROM `Guardians` g
        WHERE g.`AdultUserID` = _TargetUserID AND g.`EndedAt` IS NULL ORDER BY g.`GuardianID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;

    -- Anything unexpected rolls the whole thing back. A half-erased account is
    -- worse than an un-erased one: neither compliant nor usable.
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        IF IFNULL(_OwnTx, 1) = 1 THEN
            ROLLBACK;
        END IF;
        DROP TEMPORARY TABLE IF EXISTS tmp_erase_files;
        DROP TEMPORARY TABLE IF EXISTS tmp_erase_ladder;
        DROP TEMPORARY TABLE IF EXISTS tmp_erase_tmembers;
        SELECT 115648 AS exit_code;
    END;

    -- ---- refusals, all before anything is written ---------------------------

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1 THEN
        SET mycode = 115641;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT `Email`, `Role`, `DeletedAt` INTO myemail, mytargetrole, mydeleted
        FROM `Users` WHERE `UserID` = _TargetUserID
        LIMIT 1;
    IF myemail IS NULL THEN
        SET mycode = 115642;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF mydeleted IS NOT NULL THEN
        SET mycode = 115645;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- The typed confirmation: the guard against an off-by-one id. An empty address
    -- cannot be confirmed.
    IF _ConfirmEmail IS NULL OR myemail = '' OR TRIM(_ConfirmEmail) <> myemail THEN
        SET mycode = 115643;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Staff erasing staff is a mistake or an attack; demote the account first.
    IF mytargetrole < 2 THEN
        SET mycode = 115646;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- A club always has its zastupnik (ClubRoleRemove's rule, 117015): the last president
    -- of a club that is not closed hands the role over first.
    IF EXISTS (SELECT 1 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
               WHERE r.`UserID` = _TargetUserID AND r.`Role` = 'president' AND r.`Active` = 1 AND c.`Status` <> 'closed'
                 AND NOT EXISTS (SELECT 1 FROM `ClubRoles` o WHERE o.`ClubID` = r.`ClubID` AND o.`Role` = 'president'
                                 AND o.`Active` = 1 AND o.`UserID` <> _TargetUserID)) THEN
        SET mycode = 115647;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- EXPORT-FIRST: the record has to exist before it stops existing. An erasure
    -- started by staff is not exempt -- file a request row (Source 'email' or
    -- 'console'), take the export, then erase.
    SELECT COUNT(*) INTO myexported
        FROM `DataDeletionRequests`
        WHERE `UserID` = _TargetUserID AND `ExportedAt` IS NOT NULL;
    IF myexported = 0 THEN
        SET mycode = 115644;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- ---- what is about to go, scoped before the transaction -------------------
    -- Files to remove after the commit. Captured now, because the row that names
    -- them is about to be scrubbed.
    DROP TEMPORARY TABLE IF EXISTS tmp_erase_files;
    CREATE TEMPORARY TABLE tmp_erase_files (
        Kind VARCHAR(10) NOT NULL,         -- 'url' = a public address, 'key' = an S3 object key
        Ref  VARCHAR(500) NOT NULL
    );
    INSERT INTO tmp_erase_files (Kind, Ref)
        -- A private key under avatars/; a URL from an older client; a data URI is neither and has no file.
        SELECT IF(u.`ProfilePicture` LIKE 'avatars/%', 'key', 'url'), u.`ProfilePicture` FROM `Users` u
            WHERE u.`UserID` = _TargetUserID
              AND (u.`ProfilePicture` LIKE 'avatars/%' OR u.`ProfilePicture` LIKE 'http%');

    IF IFNULL(_OwnTx, 1) = 1 THEN
        START TRANSACTION;
    END IF;

    -- Their own Users row first, so an erasure and anything else touching the same
    -- person queue up here instead of each holding what the other needs.
    SELECT `UserID` INTO mylockeduser FROM `Users` WHERE `UserID` = _TargetUserID FOR UPDATE;

    -- ---- 1. sign-ins and devices; UserLogins before UserDevices ---------------
    DELETE l FROM `UserLogins` l
        INNER JOIN `UserDevices` dv ON dv.`UserDeviceID` = l.`UserDeviceID`
        WHERE dv.`UserID` = _TargetUserID;
    DELETE FROM `UserDevices`      WHERE `UserID` = _TargetUserID;
    SET mydevices = ROW_COUNT();
    DELETE FROM `UserDeviceTokens` WHERE `UserID` = _TargetUserID;
    DELETE FROM `UserTokens`       WHERE `UserID` = _TargetUserID;
    -- Sessions (DB 21) are REVOKED, not deleted: a deleted live row would fall off the
    -- denylist. They hold no personal data beyond the device id and are pruned a week
    -- after they expire (UserSessionStart). ErasedAccountsRegistry refuses them too.
    UPDATE `UserSessions` SET `RevokedAt` = NOW(), `RevokedByUserID` = _ActorUserID
        WHERE `UserID` = _TargetUserID AND `RevokedAt` IS NULL;

    -- ---- 2. everything that is purely this person ------------------------------
    DELETE FROM `UserSettings`  WHERE `UserID` = _TargetUserID;
    -- The closed-registration table is keyed by the address alone.
    DELETE FROM `UserRequests`  WHERE `Email` = myemail;
    -- Every mail we sent them (DB 29), by account and by address. The staff notice of
    -- their deletion request names a UserID only, never the address, so nothing in a
    -- row addressed to us needs blanking. The confirmation of THIS erase is logged by
    -- the API with no address and no body ('account_erased').
    DELETE FROM `MailLog`       WHERE `UserID` = _TargetUserID OR `ToMail` = myemail;

    -- Notifications both ways, and the two directions are not symmetrical. Theirs
    -- are deleted. Ones they TRIGGERED belong to whoever received them: one in THEIR
    -- voice (the message is the person) would be deleted; one about the recipient's own
    -- role or link (club_role_added: the club's name; guardian_added / guardian_removed /
    -- guardian_changed: the child's name or the level) is kept, unattributed. Written as the list of what is KEPT, so a type added
    -- later defaults to going.
    DELETE FROM `Notifications` WHERE `UserID` = _TargetUserID;
    DELETE FROM `Notifications`
        WHERE `FromUserID` = _TargetUserID
          AND `Type` NOT IN ('club_role_added', 'guardian_added', 'guardian_removed', 'guardian_changed');
    SET mynotifs = ROW_COUNT();
    UPDATE `Notifications` SET `FromUserID` = NULL WHERE `FromUserID` = _TargetUserID;

    -- A legacy pointer other accounts may carry to this one.
    UPDATE `Users` SET `ManagedBy_UserID` = NULL WHERE `ManagedBy_UserID` = _TargetUserID;

    -- ---- 3. persons and guardian links -------------------------------------------
    -- Each active link ends through GuardianEnd: the child whose last guardian this was, and
    -- that nothing else points at, is erased there (its photo's key comes back).
    SET mydone = 0;
    OPEN mycur;
    linkLoop: LOOP
        FETCH mycur INTO myguardian;
        IF mydone = 1 THEN
            LEAVE linkLoop;
        END IF;
        CALL `GuardianEnd`(myguardian, _ActorUserID, myerased, myphoto);
        SET mylinks = mylinks + 1;
        IF myerased = 1 THEN
            SET mychildren = mychildren + 1;
            IF myphoto IS NOT NULL AND myphoto <> '' THEN
                INSERT INTO tmp_erase_files (Kind, Ref) VALUES ('key', myphoto);
            END IF;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    -- The rows that say they were once tied to a child are about them: gone. Where they
    -- acted for others (made or ended somebody's link) the id is cleared.
    DELETE FROM `Guardians` WHERE `AdultUserID` = _TargetUserID;
    UPDATE `Guardians` SET `AddedByUserID` = NULL WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `Guardians` SET `EndedByUserID` = NULL WHERE `EndedByUserID` = _TargetUserID;
    -- Guardian invitations addressed to them (by e-mail) or that they took: about them.
    -- (the children an invitation names go first: the FK would cascade them anyway)
    DELETE gc FROM `GuardianInviteChildren` gc INNER JOIN `GuardianInvites` gi ON gi.`InviteID` = gc.`InviteID`
        WHERE gi.`Email` = myemail OR gi.`AcceptedByUserID` = _TargetUserID;
    DELETE FROM `GuardianInvites` WHERE `Email` = myemail OR `AcceptedByUserID` = _TargetUserID;
    UPDATE `GuardianInvites` SET `Status` = IF(`Status` = 'pending', 'revoked', `Status`), `InvitedByUserID` = NULL
        WHERE `InvitedByUserID` = _TargetUserID;
    -- task 73: THE LADDER PLACES OF THEIR OWN MEMBER RECORDS, captured while their person still names the records (the person
    -- goes next; a child's own account whose guardians stay keeps the person, and the child stays on the ladder: the ladder part
    -- below takes these players off).
    DROP TEMPORARY TABLE IF EXISTS tmp_erase_ladder;
    CREATE TEMPORARY TABLE tmp_erase_ladder (`LadderPlayerID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO tmp_erase_ladder (`LadderPlayerID`)
        SELECT lp.`LadderPlayerID` FROM `LadderPlayers` lp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` = _TargetUserID
          AND NOT EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`EndedAt` IS NULL);
    -- task 74: THEIR OWN MEMBER RECORDS (the same rule), for their tournament entries below.
    DROP TEMPORARY TABLE IF EXISTS tmp_erase_tmembers;
    CREATE TEMPORARY TABLE tmp_erase_tmembers (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO tmp_erase_tmembers (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE p.`UserID` = _TargetUserID
          AND NOT EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`EndedAt` IS NULL);
    -- Their own person. A child's own account that guardians are still tied to keeps the
    -- person (the guardians' record of the child) and loses only the account.
    SELECT p.`PersonID`, p.`PhotoS3Key` INTO myownperson, myphoto FROM `Persons` p WHERE p.`UserID` = _TargetUserID LIMIT 1;
    SET mydone = 0;
    IF IFNULL(myownperson, 0) > 0 THEN
        IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = myownperson AND g.`EndedAt` IS NULL) THEN
            UPDATE `Persons` SET `UserID` = NULL WHERE `PersonID` = myownperson;
        ELSE
            IF myphoto IS NOT NULL AND myphoto <> '' THEN
                INSERT INTO tmp_erase_files (Kind, Ref) VALUES ('key', myphoto);
            END IF;
            DELETE FROM `Persons` WHERE `PersonID` = myownperson;
        END IF;
    END IF;
    UPDATE `Persons` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;

    -- ---- 3a. task 26: THEIR NAME ON WHAT THEY ENTERED -> "Bivši korisnik" ----------------
    -- Before the ids are cleared below (each row is found by its id). Only where the name is NOT the club's record (see the
    -- header and api/docs/DATA-rights.md): the cashier of a numbered cash document, a coach ticked present, the person a coach
    -- profile / check / ban is about, the payer the bank names and the safeguarding records keep the name.
    UPDATE `Attendance` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `AttendanceChanges` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `AttendanceChanges` SET `PrevByName` = myformer WHERE `PrevByUserID` = _TargetUserID;
    UPDATE `BankStatements` SET `ImportedByName` = myformer WHERE `ImportedByUserID` = _TargetUserID;
    UPDATE `BankTransactions` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `ChargeRuns` SET `DraftedByName` = myformer WHERE `DraftedByUserID` = _TargetUserID;
    UPDATE `ChargeRuns` SET `IssuedByName` = myformer WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `Charges` SET `StatusByName` = myformer WHERE `StatusByUserID` = _TargetUserID;
    UPDATE `Charges` SET `IssuedByName` = myformer WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `ClubAnnouncements` SET `AuthorName` = myformer WHERE `AuthorUserID` = _TargetUserID;
    UPDATE `ClubAnnouncements` SET `WithdrawnByName` = myformer WHERE `WithdrawnByUserID` = _TargetUserID;
    UPDATE `ClubAnnouncementEdits` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `ClubRegisterChanges` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `CoachProfiles` SET `UpdatedByName` = myformer WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `CoachProposals` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `CsvMappings` SET `UpdatedByName` = myformer WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `DecisionFiles` SET `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `Decisions` SET `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `DunningPauses` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `DunningPauses` SET `EndedByName` = myformer WHERE `EndedByUserID` = _TargetUserID;
    UPDATE `DunningSteps` SET `UpdatedByName` = myformer WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `EventReplies` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `Bookings` SET `BookedByName` = myformer WHERE `BookedByUserID` = _TargetUserID;
    UPDATE `Bookings` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `Bookings` SET `NoShowByName` = myformer WHERE `NoShowByUserID` = _TargetUserID;
    UPDATE `Lessons` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `BookedByName` = myformer WHERE `BookedByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `MarkedByName` = myformer WHERE `MarkedByUserID` = _TargetUserID;
    UPDATE `LessonPacks` SET `BoughtByName` = myformer WHERE `BoughtByUserID` = _TargetUserID;
    UPDATE `LessonPacks` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `LadderPlayers` SET `JoinedByName` = myformer WHERE `JoinedByUserID` = _TargetUserID;
    UPDATE `LadderPlayers` SET `LeftByName` = myformer WHERE `LeftByUserID` = _TargetUserID;
    UPDATE `LadderChallenges` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `LadderChallenges` SET `AnsweredByName` = myformer WHERE `AnsweredByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `ConfirmedByName` = myformer WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `DisputedByName` = myformer, `DisputeReason` = '' WHERE `DisputedByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `LadderMoves` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `ImportBatches` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberChanges` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberFeeRules` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberRequests` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberRequests` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `MessageKeptOpens` SET `UserName` = myformer WHERE `UserID` = _TargetUserID;
    UPDATE `MonthClosings` SET `ClosedByName` = myformer WHERE `ClosedByUserID` = _TargetUserID;
    UPDATE `Obligations` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `PaymentAllocations` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `Payments` SET `UndoneByName` = myformer WHERE `UndoneByUserID` = _TargetUserID;
    UPDATE `Payments` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `PaymentGroups` SET `UndoneByName` = myformer WHERE `UndoneByUserID` = _TargetUserID;
    UPDATE `PaymentGroups` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `FamilySlips` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `InstalmentRequests` SET `AskedByName` = myformer, `Note` = '',
           `Status` = IF(`Status` = 'open', 'withdrawn', `Status`) WHERE `AskedByUserID` = _TargetUserID;
    UPDATE `InstalmentRequests` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `CreditRefunds` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `CreditRefunds` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `CreditTransfers` SET `AgreedByName` = myformer WHERE `AgreedByUserID` = _TargetUserID;
    UPDATE `CreditTransfers` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    -- task 78: a member's cards stay the club's record (which card was made and cancelled, when); who did it says "Bivši korisnik"
    UPDATE `MemberCards` SET `IssuedByName` = myformer WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `MemberCards` SET `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `Polls` SET `AuthorName` = myformer WHERE `AuthorUserID` = _TargetUserID;
    UPDATE `Polls` SET `ClosedByName` = myformer WHERE `ClosedByUserID` = _TargetUserID;
    UPDATE `SignupRequests` SET `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `SignupRequests` SET `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `TreasuryAccounts` SET `UpdatedByName` = myformer WHERE `UpdatedByUserID` = _TargetUserID;
    -- a numbered cash document (uplatnica / isplatnica) prints its cashier: that name is the club's record and stays
    UPDATE `TreasuryEntries` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID AND `CashDocNo` IS NULL;
    UPDATE `TreasuryEntries` SET `UpdatedByName` = myformer WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `TreasuryFiles` SET `UploadedByName` = myformer WHERE `UploadedByUserID` = _TargetUserID;
    -- the club's exports and closing requests (task 26): the club's, without the person
    UPDATE `ClubExports` SET `RequestedByName` = myformer, `RequestedByUserID` = NULL WHERE `RequestedByUserID` = _TargetUserID;
    UPDATE `ClubClosures` SET `AskedByName` = myformer, `AskedByUserID` = NULL WHERE `AskedByUserID` = _TargetUserID;
    UPDATE `ClubClosures` SET `WithdrawnByUserID` = NULL WHERE `WithdrawnByUserID` = _TargetUserID;
    -- THE CONSENTS THEY SIGNED STAY (append-only, the club's evidence) WITH THE SIGNER ANONYMISED: the name and the device go,
    -- SignedByUserID keeps pointing at the anonymised account row. The only UPDATE of MemberConsents anywhere (signup.spec.ts).
    UPDATE `MemberConsents` SET `SignedByName` = myformer, `DeviceID` = '' WHERE `SignedByUserID` = _TargetUserID;

    -- ---- 3b. clubs ---------------------------------------------------------------
    -- Their club roles, with the groups a coach's role covered (first: the FK would cascade them anyway).
    DELETE gc FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
        WHERE r.`UserID` = _TargetUserID;
    DELETE FROM `ClubRoles` WHERE `UserID` = _TargetUserID;
    SET myroles = ROW_COUNT();
    UPDATE `ClubRoles` SET `GivenByUserID` = NULL WHERE `GivenByUserID` = _TargetUserID;
    UPDATE `Clubs` SET `SafeguardingUserID` = NULL WHERE `SafeguardingUserID` = _TargetUserID;
    UPDATE `Clubs` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    -- Invitations addressed to them (by e-mail) or that they accepted: about them.
    DELETE FROM `Invites` WHERE `Email` = myemail OR `AcceptedByUserID` = _TargetUserID;
    UPDATE `Invites` SET `InvitedByUserID` = NULL WHERE `InvitedByUserID` = _TargetUserID;
    -- Their club requests (task 07). An OPEN one is withdrawn and its club row -- still
    -- 'requested', with nobody in it -- goes, so the OIB may be asked for again; a decided one
    -- stays as the club's history without the person (and without the note they wrote). The
    -- president they named elsewhere is another person's address: it goes when THAT person is erased.
    DELETE c FROM `Clubs` c INNER JOIN `ClubRequests` q ON q.`ClubID` = c.`ClubID`
        WHERE q.`UserID` = _TargetUserID AND q.`Status` = 'open' AND c.`Status` = 'requested';
    UPDATE `ClubRequests` SET `Status` = IF(`Status` = 'open', 'withdrawn', `Status`), `UserID` = NULL, `Note` = ''
        WHERE `UserID` = _TargetUserID;
    UPDATE `ClubRequests` SET `PresidentEmail` = '', `PresidentName` = '' WHERE `PresidentEmail` = myemail;
    UPDATE `ClubRequests` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    -- ---- 3c. member records (task 08) -------------------------------------------
    -- THE CLUB'S RECORDS ARE NEVER DELETED WITH AN ACCOUNT (the club is their controller; the
    -- members list is a statutory record). A record that pointed at their own person lost the
    -- claim when the person went (ClubMembers.PersonID, ON DELETE SET NULL): it is "not claimed"
    -- again. Where they kept the list as a president or a secretary the row stays and the id is
    -- cleared (MemberChanges keeps ByName: the club's record of who kept its list).
    UPDATE `ClubMembers` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `MemberGroups` SET `AddedByUserID` = NULL WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `MemberChanges` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 10. The clubs' invitations to claim that were addressed to them (by e-mail) or that they
    -- took are about them and go; the ones they sent as a secretary stay without the sender (an
    -- open one is revoked: nobody answers for it). Their requests to a club (a correction, leaving)
    -- stay as the club's record with ByName; an open one is withdrawn. A contact row they owned is
    -- the club's again (MemberContacts.UserID); a member whose named payer they were is back to
    -- "every guardian".
    DELETE FROM `MemberInvites` WHERE `Email` = myemail OR `AcceptedByUserID` = _TargetUserID;
    UPDATE `MemberInvites` SET `Status` = IF(`Status` IN ('queued', 'sending', 'pending'), 'revoked', `Status`), `InvitedByUserID` = NULL
        WHERE `InvitedByUserID` = _TargetUserID;
    UPDATE `MemberRequests` SET `Status` = IF(`Status` = 'open', 'withdrawn', `Status`), `ByUserID` = NULL, `Note` = '' WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberRequests` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `MemberContacts` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `ClubMembers` SET `PayerUserID` = NULL WHERE `PayerUserID` = _TargetUserID;
    -- task 11. Their sign-up requests. One that never became a member record (open, refused,
    -- withdrawn) loses everything that was typed about the person and the other guardians: the
    -- club never took them in. An open one is withdrawn. An approved one stays as the club's
    -- record of the application (ByName, the answers, what was signed), without their phone and
    -- the other adults' contacts, which the member record holds. What they decided or edited as a
    -- secretary stays without the id. The consents they signed stay (MemberConsents, above).
    UPDATE `SignupRequests` SET `Name` = '', `Surname` = '', `BirthDate` = NULL, `Sex` = '', `OibEnc` = NULL, `OibHash` = NULL, `PersonID` = NULL,
           `Address` = '', `PostalCode` = '', `City` = '', `Answers` = NULL, `Consents` = NULL, `Note` = '', `Answer` = ''
        WHERE `ByUserID` = _TargetUserID AND `Status` <> 'approved';
    UPDATE `SignupRequests` SET `DecidedAt` = IF(`Status` = 'open', NOW(), `DecidedAt`), `Status` = IF(`Status` = 'open', 'withdrawn', `Status`),
           `Phone` = '', `Contacts` = NULL, `DeviceID` = '', `ByUserID` = NULL
        WHERE `ByUserID` = _TargetUserID;
    UPDATE `SignupRequests` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `SignupForms` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    -- task 12, fees: THE CLUB'S MONEY RECORDS STAY (what was charged, discounted, cancelled and
    -- written off is the club's bookkeeping, and a member's charges belong to the member record,
    -- which is the club's). What they did as a treasurer or president stays with the name the row
    -- already carries (ByName, IssuedByName, StatusByName); the ids are cleared.
    UPDATE `FeePlans` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `MemberFeeRules` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `MemberFeeRules` SET `EndedByUserID` = NULL WHERE `EndedByUserID` = _TargetUserID;
    UPDATE `ChargeRuns` SET `DraftedByUserID` = NULL WHERE `DraftedByUserID` = _TargetUserID;
    UPDATE `ChargeRuns` SET `IssuedByUserID` = NULL WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `ChargeRunLines` SET `EditedByUserID` = NULL WHERE `EditedByUserID` = _TargetUserID;
    UPDATE `Charges` SET `IssuedByUserID` = NULL WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `Charges` SET `StatusByUserID` = NULL WHERE `StatusByUserID` = _TargetUserID;
    -- task 13, slips: the club's record of what it sent STAYS (which charge, when, how far the mail
    -- got); the payer is cleared, their links die (the token's hash goes) and a mail still queued
    -- for them is dropped.
    UPDATE `Slips` SET `PayerUserID` = NULL, `TokenHash` = NULL,
           `MailState` = IF(`MailState` IN ('queued', 'sending'), 'dropped', `MailState`)
        WHERE `PayerUserID` = _TargetUserID;
    -- task 14, statements and payments: THE CLUB'S MONEY RECORDS STAY (what the bank said, what was
    -- paid and how it was spent, the confirmations' numbers); who imported, decided, received cash or
    -- undid keeps the name the row carries, the ids are cleared. A payer's name on a bank line and in a
    -- PayerHint is the bank's record of the club's account, not tied to an account.
    UPDATE `BankStatements` SET `ImportedByUserID` = NULL WHERE `ImportedByUserID` = _TargetUserID;
    UPDATE `BankTransactions` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `CsvMappings` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `Payments` SET `TakenByUserID` = NULL WHERE `TakenByUserID` = _TargetUserID;
    UPDATE `Payments` SET `UndoneByUserID` = NULL WHERE `UndoneByUserID` = _TargetUserID;
    UPDATE `Payments` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `PaymentAllocations` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 77, family slips, payment groups, instalments, credits: THE CLUB'S MONEY RECORDS STAY (a family slip's reference
    -- may still be on a bank line, a group is the payments' record, a refund or a transfer the club's book); the ids go,
    -- the names became "former user" above. An open instalment request of theirs is withdrawn and its note (their own
    -- words) cleared. A refund's payee name and IBAN are the club's record of where its money went, as a bank line's party.
    UPDATE `PaymentGroups` SET `TakenByUserID` = NULL WHERE `TakenByUserID` = _TargetUserID;
    UPDATE `PaymentGroups` SET `UndoneByUserID` = NULL WHERE `UndoneByUserID` = _TargetUserID;
    UPDATE `PaymentGroups` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `FamilySlips` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `InstalmentRequests` SET `AskedByUserID` = NULL WHERE `AskedByUserID` = _TargetUserID;
    UPDATE `InstalmentRequests` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `CreditRefunds` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `CreditRefunds` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `CreditTransfers` SET `AgreedByUserID` = NULL WHERE `AgreedByUserID` = _TargetUserID;
    UPDATE `CreditTransfers` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 78: the cards they made or cancelled lose the id (the name became "Bivši korisnik" above); the cards OF their own
    -- member records stay the club's with the record (the erased session signs the phone out, which wipes its copy of the card)
    UPDATE `MemberCards` SET `IssuedByUserID` = NULL WHERE `IssuedByUserID` = _TargetUserID;
    UPDATE `MemberCards` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    -- task 22, the treasury: the club's books stay with the names (who typed, corrected, attached, closed); the ids go
    UPDATE `TreasuryEntries` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `TreasuryEntries` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `TreasuryFiles` SET `UploadedByUserID` = NULL WHERE `UploadedByUserID` = _TargetUserID;
    UPDATE `MonthClosings` SET `ClosedByUserID` = NULL WHERE `ClosedByUserID` = _TargetUserID;
    UPDATE `TreasuryAccounts` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    -- task 15, reminders: THE CLUB'S RECORD OF WHAT IT SENT STAYS (which charge, which step, when, how far it
    -- got); the payer is cleared and a reminder still waiting for them is dropped. Who paused a member or set
    -- the steps keeps the name the row carries; the id is cleared.
    UPDATE `DunningSent` SET `DropReason` = IF(`State` IN ('queued', 'sending'), 'payerGone', `DropReason`),
           `State` = IF(`State` IN ('queued', 'sending'), 'dropped', `State`), `PayerUserID` = NULL
        WHERE `PayerUserID` = _TargetUserID;
    UPDATE `DunningPauses` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `DunningPauses` SET `EndedByUserID` = NULL WHERE `EndedByUserID` = _TargetUserID;
    UPDATE `DunningSteps` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    -- task 16, the calendar: THE CLUB'S EVENTS AND ITS RECORD OF WHO SAID WHO WOULD COME STAY (the answer, the reason,
    -- the name it was given under); who made, changed or cancelled an event and who answered lose the id. The RSVP
    -- reminders still owed to them are deleted (their queue rows went with ReminderQueue below).
    UPDATE `Events` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `Events` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `Events` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `EventExceptions` SET `ChangedByUserID` = NULL WHERE `ChangedByUserID` = _TargetUserID;
    UPDATE `EventReplies` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    DELETE FROM `EventRsvpReminders` WHERE `UserID` = _TargetUserID;
    -- task 70, courts and booking: THE CLUB'S BOOKINGS STAY (who had the court, for which member record -- the member record is
    -- the club's); who booked or cancelled one loses the id and the name says "Bivši korisnik" (above). A booking still to come
    -- stays booked: the club's staff can cancel it. The board's blocks stay; who set or removed one loses the id.
    -- BookingPlayers names a member record or a guest's typed name: the club's, not the account's.
    -- Task 71: a booking's price, what it owes and its charge are the club's books (they stay); who marked a no-show loses the id.
    -- CourtPriceRules and CourtPriceSettings name nobody.
    UPDATE `Bookings` SET `BookedByUserID` = NULL WHERE `BookedByUserID` = _TargetUserID;
    UPDATE `Bookings` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `Bookings` SET `NoShowByUserID` = NULL WHERE `NoShowByUserID` = _TargetUserID;
    UPDATE `CourtBlocks` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `CourtBlocks` SET `RemovedByUserID` = NULL WHERE `RemovedByUserID` = _TargetUserID;
    -- task 72, private lessons: THE CLUB'S LESSONS, PLAYERS AND PACKS STAY (who had a lesson, what it owed, which pack -- the club's
    -- books and the coach hours); whoever booked, cancelled, marked, bought or cancelled a pack loses the id and the name says
    -- "Bivši korisnik" (above). AN ERASED COACH gives no more lessons: the board's mark goes, their future free times are removed
    -- (the court is free again), their own types stop being offered (inactive, no id); a lesson already booked stays for the club to
    -- cancel. WHO GAVE A LESSON IS THE CLUB'S RECORD (the coach hours, as the coach present at a session: Lessons.CoachName and the
    -- type's LessonTypes.CoachName stay). LessonSettings and LessonPackOffers name nobody.
    DELETE FROM `LessonCoaches` WHERE `CoachUserID` = _TargetUserID;
    UPDATE `LessonCoaches` SET `SetByUserID` = NULL WHERE `SetByUserID` = _TargetUserID;
    UPDATE `LessonSlots` s SET s.`Status` = 'removed', s.`RemovedAt` = UTC_TIMESTAMP()
        WHERE s.`CoachUserID` = _TargetUserID AND s.`Status` = 'open'
          AND NOT EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1);
    UPDATE `LessonSlots` SET `CoachUserID` = NULL WHERE `CoachUserID` = _TargetUserID;
    UPDATE `LessonSlots` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `LessonSlots` SET `RemovedByUserID` = NULL WHERE `RemovedByUserID` = _TargetUserID;
    UPDATE `LessonTypes` SET `Active` = 0 WHERE `CoachUserID` = _TargetUserID;
    UPDATE `LessonTypes` SET `CoachUserID` = NULL WHERE `CoachUserID` = _TargetUserID;
    UPDATE `LessonTypes` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `LessonTypes` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `Lessons` SET `CoachUserID` = NULL WHERE `CoachUserID` = _TargetUserID;
    UPDATE `Lessons` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `BookedByUserID` = NULL WHERE `BookedByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `LessonPlayers` SET `MarkedByUserID` = NULL WHERE `MarkedByUserID` = _TargetUserID;
    UPDATE `LessonPacks` SET `BoughtByUserID` = NULL WHERE `BoughtByUserID` = _TargetUserID;
    UPDATE `LessonPacks` SET `CancelledByUserID` = NULL WHERE `CancelledByUserID` = _TargetUserID;
    -- task 73, the ladder: AN ERASED PLAYER LEAVES EVERY LADDER (the places of their own member records, captured above): a live
    -- challenge of theirs is void (no result, nobody moves; a result waiting is void too), they come off (LadderPlaceSet 'erase':
    -- everyone below up one, the move logged) and the row stays as "Bivši korisnik" without the member record, so the others'
    -- results and moves keep their match and name nobody. Whatever they entered, confirmed, disputed (the reason goes), decided,
    -- answered, made or moved as a guardian or the board keeps "Bivši korisnik" (above) and loses the id. A ladder they made stays
    -- the club's. LadderGroups names nobody.
    SET myladderplayer = IFNULL((SELECT MIN(t.`LadderPlayerID`) FROM tmp_erase_ladder t), 0);
    WHILE myladderplayer > 0 DO
        SET myladderid = IFNULL((SELECT lp.`LadderID` FROM `LadderPlayers` lp WHERE lp.`LadderPlayerID` = myladderplayer), 0);
        SELECT l.`LadderID` INTO myladderlock FROM `Ladders` l WHERE l.`LadderID` = myladderid FOR UPDATE;
        UPDATE `MatchResults` r INNER JOIN `LadderChallenges` c ON c.`ResultID` = r.`ResultID`
            SET r.`Status` = 'void'
            WHERE c.`Live` = 1 AND (c.`ChallengerID` = myladderplayer OR c.`ChallengedID` = myladderplayer) AND r.`Status` IN ('pending', 'disputed');
        UPDATE `LadderChallenges` SET `Status` = 'void', `Live` = 0, `ClosedAt` = UTC_TIMESTAMP()
            WHERE `Live` = 1 AND (`ChallengerID` = myladderplayer OR `ChallengedID` = myladderplayer);
        CALL `LadderPlaceSet`(myladderid, myladderplayer, NULL, 'erase', NULL, NULL, '', '');
        UPDATE `LadderPlayers` SET `Status` = 'left', `Position` = NULL, `MemberID` = NULL, `Name` = myformer, `LeftAt` = IFNULL(`LeftAt`, UTC_TIMESTAMP()),
                `LeftReason` = ''
            WHERE `LadderPlayerID` = myladderplayer;
        SET myladderplayer = IFNULL((SELECT MIN(t.`LadderPlayerID`) FROM tmp_erase_ladder t WHERE t.`LadderPlayerID` > myladderplayer), 0);
    END WHILE;
    SET mydone = 0;
    DROP TEMPORARY TABLE IF EXISTS tmp_erase_ladder;
    UPDATE `Ladders` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `Ladders` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `LadderPlayers` SET `JoinedByUserID` = NULL WHERE `JoinedByUserID` = _TargetUserID;
    UPDATE `LadderPlayers` SET `LeftByUserID` = NULL WHERE `LeftByUserID` = _TargetUserID;
    UPDATE `LadderChallenges` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `LadderChallenges` SET `AnsweredByUserID` = NULL WHERE `AnsweredByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `EnteredByUserID` = NULL WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `ConfirmedByUserID` = NULL WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `DisputedByUserID` = NULL WHERE `DisputedByUserID` = _TargetUserID;
    UPDATE `MatchResults` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `LadderMoves` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 74, tournaments: THE DRAW AND ITS RESULTS ARE THE CLUB'S (who played whom, who won), so an erased player's entries stay
    -- as "Bivši korisnik" without the member record (the others' matches keep their opponent and name nobody); a doubles entry waiting
    -- for them as the partner is declined. What they entered, answered, withdrew, drew or scheduled for anybody else keeps
    -- "Bivši korisnik" and loses the id; a tournament or an event they made stays the club's without its maker. The fees are charges
    -- (above). TournamentEventGroups names nobody.
    UPDATE `TournamentEntries` en INNER JOIN tmp_erase_tmembers t ON t.`MemberID` = en.`MemberID`
        SET en.`Name` = myformer, en.`MemberID` = NULL;
    UPDATE `TournamentEntries` en INNER JOIN tmp_erase_tmembers t ON t.`MemberID` = en.`PartnerMemberID`
        SET en.`PartnerName` = myformer, en.`PartnerMemberID` = NULL, en.`Status` = IF(en.`Status` = 'partner', 'declined', en.`Status`);
    DROP TEMPORARY TABLE IF EXISTS tmp_erase_tmembers;
    UPDATE `TournamentEntries` SET `EnteredByUserID` = NULL, `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `TournamentEntries` SET `PartnerAnsweredByUserID` = NULL, `PartnerAnsweredByName` = myformer WHERE `PartnerAnsweredByUserID` = _TargetUserID;
    UPDATE `TournamentEntries` SET `WithdrawnByUserID` = NULL, `WithdrawnByName` = myformer WHERE `WithdrawnByUserID` = _TargetUserID;
    UPDATE `TournamentDraws` SET `MadeByUserID` = NULL, `MadeByName` = myformer WHERE `MadeByUserID` = _TargetUserID;
    UPDATE `TournamentDraws` SET `KnockoutByUserID` = NULL, `KnockoutByName` = myformer WHERE `KnockoutByUserID` = _TargetUserID;
    UPDATE `TournamentMatches` SET `ScheduledByUserID` = NULL, `ScheduledByName` = myformer WHERE `ScheduledByUserID` = _TargetUserID;
    UPDATE `Tournaments` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `Tournaments` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    UPDATE `TournamentEvents` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `TournamentEvents` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    -- task 79, team matches: THE SQUADS, THE LINEUPS AND THE TAPS ARE THE CLUB'S (who played, who scored: the season's record), and
    -- a squad row names a member record, which stays the club's like a sheet's row (the member record goes only by the club's own
    -- rules). Whatever they did for others -- made a match, sent a squad, scored a match, called a player, made a tap -- keeps
    -- "Bivši korisnik" and loses the id.
    UPDATE `TeamMatches` SET `CreatedByUserID` = NULL, `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `TeamMatches` SET `SquadSentByUserID` = NULL, `SquadSentByName` = myformer WHERE `SquadSentByUserID` = _TargetUserID;
    UPDATE `TeamMatches` SET `ScorerUserID` = NULL, `ScorerName` = myformer WHERE `ScorerUserID` = _TargetUserID;
    UPDATE `TeamMatchPlayers` SET `CalledByUserID` = NULL, `CalledByName` = myformer WHERE `CalledByUserID` = _TargetUserID;
    UPDATE `TeamMatchEvents` SET `ByUserID` = NULL, `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    -- task 80, votes: THE STATUTE'S RULES, THE BODIES' LISTS, THE VOTES, THEIR FROZEN ROLLS AND THE ROLLS' LOG ARE THE CLUB'S (who
    -- had the right to vote, and why the board changed it: the later proof of a vote); a roll's row names a member record, which
    -- stays the club's. Whatever they did for others -- typed, confirmed or returned the rules, added or ended a body's member, called
    -- or cancelled a vote, corrected a roll, decided an objection -- keeps "Bivši korisnik" and loses the id. An objection they wrote
    -- stays with its answer (the roll's record) under "Bivši korisnik"; one still OPEN is withdrawn and its text cleared.
    UPDATE `ClubStatutes` SET `TypedByUserID` = NULL, `TypedByName` = myformer WHERE `TypedByUserID` = _TargetUserID;
    UPDATE `ClubStatutes` SET `ConfirmedByUserID` = NULL, `ConfirmedByName` = myformer WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `ClubStatutes` SET `ReturnedByUserID` = NULL, `ReturnedByName` = myformer WHERE `ReturnedByUserID` = _TargetUserID;
    UPDATE `ClubBodyMembers` SET `AddedByUserID` = NULL, `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `ClubBodyMembers` SET `EndedByUserID` = NULL, `EndedByName` = myformer WHERE `EndedByUserID` = _TargetUserID;
    UPDATE `Votes` SET `CalledByUserID` = NULL, `CalledByName` = myformer WHERE `CalledByUserID` = _TargetUserID;
    UPDATE `Votes` SET `CancelledByUserID` = NULL, `CancelledByName` = myformer WHERE `CancelledByUserID` = _TargetUserID;
    UPDATE `VoteRollChanges` SET `ByUserID` = NULL, `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `VoteObjections` SET `Status` = 'withdrawn', `Text` = '', `DecidedAt` = UTC_TIMESTAMP()
        WHERE `ByUserID` = _TargetUserID AND `Status` = 'open';
    UPDATE `VoteObjections` SET `ByUserID` = NULL, `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `VoteObjections` SET `DecidedByUserID` = NULL, `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    -- task 81: who cast a vote and who added a vote's file -- the cast stays counted (the member's record is the club's), the name
    -- goes; a secret vote's box never named anybody
    UPDATE `VoteCasts` SET `CastByUserID` = NULL, `CastByName` = myformer WHERE `CastByUserID` = _TargetUserID;
    UPDATE `VoteFiles` SET `AddedByUserID` = NULL, `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    -- task 82, sessions: THE AGENDA, WHO WAS PRESENT, THE PROXIES (with their signed papers), THE ROUNDS' VOTERS, THE PAPER ENTRIES,
    -- THE MINUTES AND THE FILINGS ARE THE CLUB'S (the minutes' proof: Zakon o udrugama cl. 19); their rows name member records, which
    -- stay the club's, and the officers' names stay (the signed minutes name them). Whatever they did for others -- ticked somebody
    -- in, added or withdrew a proxy, opened a round, typed or confirmed paper, saved, scanned or locked the minutes, marked a filing
    -- done -- keeps "Bivši korisnik" and loses the id.
    UPDATE `AssemblyAttendance` SET `ByUserID` = NULL, `ByName` = myformer WHERE `ByUserID` = _TargetUserID;
    UPDATE `AssemblyProxies` SET `AddedByUserID` = NULL, `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `AssemblyProxies` SET `WithdrawnByUserID` = NULL, `WithdrawnByName` = myformer WHERE `WithdrawnByUserID` = _TargetUserID;
    UPDATE `AssemblyRounds` SET `OpenedByUserID` = NULL, `OpenedByName` = myformer WHERE `OpenedByUserID` = _TargetUserID;
    UPDATE `AssemblyRounds` SET `PaperDoneByUserID` = NULL, `PaperDoneByName` = myformer WHERE `PaperDoneByUserID` = _TargetUserID;
    UPDATE `AssemblyPaperEntries` SET `EnteredByUserID` = NULL, `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `AssemblyPaperEntries` SET `ConfirmedByUserID` = NULL, `ConfirmedByName` = myformer WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `AssemblyMinutes` SET `SavedByUserID` = NULL, `SavedByName` = myformer WHERE `SavedByUserID` = _TargetUserID;
    UPDATE `AssemblyMinutes` SET `ScanByUserID` = NULL, `ScanByName` = myformer WHERE `ScanByUserID` = _TargetUserID;
    UPDATE `AssemblyMinutes` SET `LockedByUserID` = NULL, `LockedByName` = myformer WHERE `LockedByUserID` = _TargetUserID;
    UPDATE `AssemblyFilings` SET `DoneByUserID` = NULL, `DoneByName` = myformer WHERE `DoneByUserID` = _TargetUserID;
    -- task 83, volunteers: THE ACTIONS, THE SIGN-UPS, THE HOURS, THE COSTS AND THE CONFIRMATIONS ARE THE CLUB'S (the yearly report
    -- to the ministry and every confirmation it issued rest on them: Zakon o volonterstvu cl. 33, 34). A volunteer row of THEIR OWN
    -- ACCOUNT (Kind 'adult') stays the club's record of who volunteered -- the name, the birth date and the sex the report counts --
    -- but loses the account: it becomes a person from outside, and its sign-ups on actions not yet over are withdrawn (nobody is left
    -- to come). A row of a member record stays with the record. Whatever they did for others -- made, changed or led an action, added
    -- a volunteer, recorded a paper consent, signed somebody up, decided a sign-up, stored a contract, entered or confirmed hours, paid
    -- a cost, asked for or issued a confirmation -- keeps "Bivši korisnik" and loses the id; the signer printed on an issued
    -- confirmation stays (the paper names them).
    UPDATE `VolunteerSignups` s INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID`
        SET s.`Status` = 'withdrawn'
        WHERE v.`UserID` = _TargetUserID AND v.`Kind` = 'adult' AND s.`Status` IN ('signed', 'accepted')
          AND a.`EndsOn` >= DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    UPDATE `Volunteers` SET `Kind` = 'outside', `UserID` = NULL WHERE `UserID` = _TargetUserID AND `Kind` = 'adult';
    UPDATE `Volunteers` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `Volunteers` SET `AddedByUserID` = NULL, `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `Volunteers` SET `PaperConsentByUserID` = NULL, `PaperConsentByName` = myformer WHERE `PaperConsentByUserID` = _TargetUserID;
    UPDATE `VolunteerActions` SET `CreatedByUserID` = NULL, `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `VolunteerActions` SET `ChangedByUserID` = NULL, `ChangedByName` = myformer WHERE `ChangedByUserID` = _TargetUserID;
    UPDATE `VolunteerActions` SET `LeaderUserID` = NULL, `LeaderName` = myformer WHERE `LeaderUserID` = _TargetUserID;
    UPDATE `VolunteerSignups` SET `SignedByUserID` = NULL, `SignedByName` = myformer WHERE `SignedByUserID` = _TargetUserID;
    UPDATE `VolunteerSignups` SET `DecidedByUserID` = NULL, `DecidedByName` = myformer WHERE `DecidedByUserID` = _TargetUserID;
    UPDATE `VolunteerSignups` SET `ContractByUserID` = NULL, `ContractByName` = myformer WHERE `ContractByUserID` = _TargetUserID;
    UPDATE `VolunteerHours` SET `EnteredByUserID` = NULL, `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `VolunteerHours` SET `ConfirmedByUserID` = NULL, `ConfirmedByName` = myformer WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `VolunteerCosts` SET `AddedByUserID` = NULL, `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `VolunteerConfirmations` SET `AskedByUserID` = NULL, `AskedByName` = myformer WHERE `AskedByUserID` = _TargetUserID;
    UPDATE `VolunteerConfirmations` SET `IssuedByUserID` = NULL, `IssuedByName` = myformer WHERE `IssuedByUserID` = _TargetUserID;
    -- task 17, attendance: THE CLUB'S SHEETS AND THEIR CORRECTIONS STAY (who came: the later proof for grants); who marked
    -- a row or changed one, and a coach ticked present, lose the id -- the names the rows carry stay.
    UPDATE `Attendance` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `Attendance` SET `CoachUserID` = NULL WHERE `CoachUserID` = _TargetUserID;
    UPDATE `AttendanceChanges` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `AttendanceChanges` SET `PrevByUserID` = NULL WHERE `PrevByUserID` = _TargetUserID;
    -- task 18, the chat: THEY LEAVE EVERY CONVERSATION (the rows go; the log keeps that somebody left, without the id).
    -- TASK 26: WHAT THEY WROTE LOSES ITS TEXT AND THEIR NAME (above: "Poruka je obrisana" under "Bivši korisnik", the 90-day
    -- copy in a conversation with minors); the line stays, so the others' history shows no hole. Their own marks on others' messages
    -- go (delete-for-me rows, reactions, poll votes). A report or a concern they made, handled or are the subject of stays
    -- as THE CLUB'S SAFEGUARDING RECORD with the names; the ids are cleared. A kept copy (rule 8) runs out in its 90 days
    -- anyway; its sender id is cleared. The log of who opened a kept copy keeps the name. A child-work exclusion goes with
    -- the person. A conversation they made stays without its maker.
    -- task 26: THE TEXT OF WHAT THEY WROTE GOES, the line stays as "Poruka je obrisana" under "Bivši korisnik" (the others' history
    -- shows no hole and names nobody). RULE 8 HOLDS: in a conversation with minors the ciphertext is first copied to MessageKept for 90
    -- days, for the safeguarding contact (MessageDelete's copy) -- an erase is no back door around it; a reported message keeps its
    -- report's own copy. Without minors the pictures go (unless reported; their keys in 'files') and the polls go, as MessageDelete.
    INSERT INTO `MessageKept` (`MessageID`, `ClubID`, `ConversationID`, `Kind`, `BodyEnc`, `FromUserID`, `FromName`, `SentAt`, `DeletedAt`, `KeptUntil`)
        SELECT m.`MessageID`, m.`ClubID`, m.`ConversationID`, m.`Kind`, m.`Body`, NULL, m.`FromName`, m.`SentAt`, NOW(), NOW() + INTERVAL 90 DAY
        FROM `Messages` m INNER JOIN `Conversations` c ON c.`ConversationID` = m.`ConversationID`
        WHERE m.`FromUserID` = _TargetUserID AND m.`IsDeleted` = 0 AND m.`Kind` <> 'system' AND c.`HasMinors` = 1
          AND NOT EXISTS (SELECT 1 FROM `MessageKept` k WHERE k.`MessageID` = m.`MessageID`);
    SET mykeptnew = ROW_COUNT();
    INSERT INTO tmp_erase_files (Kind, Ref)
        SELECT 'key', mp.`S3Key` FROM `MessagePhotos` mp
            INNER JOIN `Messages` m ON m.`MessageID` = mp.`MessageID`
            INNER JOIN `Conversations` c ON c.`ConversationID` = m.`ConversationID`
        WHERE m.`FromUserID` = _TargetUserID AND c.`HasMinors` = 0
          AND NOT EXISTS (SELECT 1 FROM `MessageReports` r WHERE r.`MessageID` = m.`MessageID`);
    DELETE mp FROM `MessagePhotos` mp
        INNER JOIN `Messages` m ON m.`MessageID` = mp.`MessageID`
        INNER JOIN `Conversations` c ON c.`ConversationID` = m.`ConversationID`
        WHERE m.`FromUserID` = _TargetUserID AND c.`HasMinors` = 0
          AND NOT EXISTS (SELECT 1 FROM `MessageReports` r WHERE r.`MessageID` = m.`MessageID`);
    DELETE pl FROM `MessagePolls` pl
        INNER JOIN `Messages` m ON m.`MessageID` = pl.`MessageID`
        INNER JOIN `Conversations` c ON c.`ConversationID` = m.`ConversationID`
        WHERE m.`FromUserID` = _TargetUserID AND c.`HasMinors` = 0;
    DELETE rx FROM `MessageReactions` rx INNER JOIN `Messages` m ON m.`MessageID` = rx.`MessageID`
        WHERE m.`FromUserID` = _TargetUserID AND m.`Kind` <> 'system';
    UPDATE `Messages` SET `IsDeleted` = 1, `DeletedAt` = IFNULL(`DeletedAt`, NOW()), `Body` = '', `FromName` = myformer
        WHERE `FromUserID` = _TargetUserID AND `Kind` <> 'system';
    SET mymessages = ROW_COUNT();
    -- a system line they caused ("created the conversation") keeps its key and loses the name
    UPDATE `Messages` SET `FromName` = myformer WHERE `FromUserID` = _TargetUserID AND `Kind` = 'system';
    DELETE FROM `ConversationMembers` WHERE `UserID` = _TargetUserID;
    UPDATE `ConversationMemberLog` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `Conversations` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `Messages` SET `FromUserID` = NULL WHERE `FromUserID` = _TargetUserID;
    DELETE FROM `MessageHidden` WHERE `UserID` = _TargetUserID;
    DELETE FROM `MessageReactions` WHERE `UserID` = _TargetUserID;
    DELETE FROM `MessagePollVotes` WHERE `UserID` = _TargetUserID;
    UPDATE `MessageReports` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `MessageReports` SET `MsgFromUserID` = NULL WHERE `MsgFromUserID` = _TargetUserID;
    UPDATE `MessageReports` SET `HandledByUserID` = NULL WHERE `HandledByUserID` = _TargetUserID;
    UPDATE `MessageKept` SET `FromUserID` = NULL WHERE `FromUserID` = _TargetUserID;
    UPDATE `MessageKeptOpens` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `ConcernReports` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `ConcernReports` SET `HandledByUserID` = NULL WHERE `HandledByUserID` = _TargetUserID;
    DELETE FROM `ChatExclusions` WHERE `UserID` = _TargetUserID;
    UPDATE `ChatExclusions` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    UPDATE `ChatExclusions` SET `LiftedByUserID` = NULL WHERE `LiftedByUserID` = _TargetUserID;
    -- task 19, the club's announcements: what reached them goes (their recipient rows: the alert, the mail, the "seen"),
    -- their switches go; what they WROTE, corrected or withdrew stays the club's record with the name and no id.
    DELETE FROM `ClubAnnouncementRecipients` WHERE `UserID` = _TargetUserID;
    DELETE FROM `ClubAnnouncementPrefs` WHERE `UserID` = _TargetUserID;
    UPDATE `ClubAnnouncements` SET `AuthorUserID` = NULL WHERE `AuthorUserID` = _TargetUserID;
    UPDATE `ClubAnnouncements` SET `CorrectedByUserID` = NULL WHERE `CorrectedByUserID` = _TargetUserID;
    UPDATE `ClubAnnouncements` SET `WithdrawnByUserID` = NULL WHERE `WithdrawnByUserID` = _TargetUserID;
    UPDATE `ClubAnnouncementEdits` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 24, Glas kluba: the polls asked of them keep their place in the count (the recipient row and the tally stay, the id
    -- and the children named go); a NAMED answer keeps its option and loses the id and the name (the result does not change); what
    -- they asked, closed, entered into the register of decisions or attached stays the club's record with the name and no id. THE
    -- REGISTER IS NEVER EDITED: clearing EnteredByUserID is the only change any proc makes to a Decisions row (glas.spec.ts).
    UPDATE `PollRecipients` SET `UserID` = NULL, `Via` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `PollAnswers` SET `UserID` = NULL, `Name` = '' WHERE `UserID` = _TargetUserID;
    UPDATE `Polls` SET `AuthorUserID` = NULL WHERE `AuthorUserID` = _TargetUserID;
    UPDATE `Polls` SET `ClosedByUserID` = NULL WHERE `ClosedByUserID` = _TargetUserID;
    UPDATE `Decisions` SET `EnteredByUserID` = NULL WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `DecisionFiles` SET `AddedByUserID` = NULL WHERE `AddedByUserID` = _TargetUserID;
    -- task 25, the obligations list: a decision they took stays the club's record with the name, the id goes; an OPEN or RESOLVED
    -- DATA line ABOUT them (a coach's register, licence or criminal-record check) is deleted -- it was worked out from their role and
    -- the fill raises again whatever still holds --, a decided one stays with the name and no id; the changes of a club's data they
    -- made stay the club's record (the register's history: the names), the id goes.
    UPDATE `Obligations` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    DELETE FROM `Obligations` WHERE `UserID` = _TargetUserID AND `Source` = 'data' AND `Status` IN ('open', 'resolved');
    UPDATE `Obligations` SET `SubjectName` = myformer WHERE `UserID` = _TargetUserID;
    UPDATE `Obligations` SET `UserID` = NULL, `PersonID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `ClubRegisterChanges` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- task 20, medical certificates and the sensitive-data log: the club's records of the exams stay (EnteredByName /
    -- ConfirmedByName: who entered it), the ids go; THE LOG SURVIVES AS AN ANONYMISED ROW (PLAN §5.8: the actor's id and
    -- name cleared, the role, the club, what and when kept); the reminders they got go.
    -- sensitive-exempt: only clears the account's ids (and, task 26, the name of who entered a row) in MedicalChecks, BackgroundChecks and ChildWorkBans; nothing is read or returned
    UPDATE `MedicalChecks` SET `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `MedicalChecks` SET `ConfirmedByName` = myformer WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `MedicalChecks` SET `EnteredByUserID` = NULL WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `MedicalChecks` SET `ConfirmedByUserID` = NULL WHERE `ConfirmedByUserID` = _TargetUserID;
    UPDATE `SensitiveAccessLog` SET `ByUserID` = NULL, `ByName` = '' WHERE `ByUserID` = _TargetUserID;
    DELETE FROM `MedicalReminders` WHERE `UserID` = _TargetUserID;
    -- task 21, the coach register and criminal-record certificates: THE CLUB'S RECORDS STAY with the name as it was
    -- (CoachProfiles.CoachName, BackgroundChecks / ChildWorkBans.PersonName: a club must still show it checked a person and
    -- acted on a ban), the account's ids go; what was the account's own -- its proposals, its place on the president's list,
    -- the reminders it got -- goes.
    UPDATE `CoachProfiles` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `CoachProfiles` SET `UpdatedByUserID` = NULL WHERE `UpdatedByUserID` = _TargetUserID;
    DELETE FROM `CoachProposals` WHERE `UserID` = _TargetUserID;
    UPDATE `CoachProposals` SET `DecidedByUserID` = NULL WHERE `DecidedByUserID` = _TargetUserID;
    DELETE FROM `BackgroundAdded` WHERE `UserID` = _TargetUserID;
    UPDATE `BackgroundAdded` SET `AddedByName` = myformer WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `BackgroundAdded` SET `AddedByUserID` = NULL WHERE `AddedByUserID` = _TargetUserID;
    UPDATE `BackgroundAdded` SET `EndedByUserID` = NULL WHERE `EndedByUserID` = _TargetUserID;
    UPDATE `BackgroundChecks` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `BackgroundChecks` SET `EnteredByName` = myformer WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `BackgroundChecks` SET `ChangedByName` = myformer WHERE `ChangedByUserID` = _TargetUserID;
    UPDATE `BackgroundChecks` SET `EnteredByUserID` = NULL WHERE `EnteredByUserID` = _TargetUserID;
    UPDATE `BackgroundChecks` SET `ChangedByUserID` = NULL WHERE `ChangedByUserID` = _TargetUserID;
    UPDATE `ChildWorkBans` SET `UserID` = NULL WHERE `UserID` = _TargetUserID;
    UPDATE `ChildWorkBans` SET `CreatedByName` = myformer WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `ChildWorkBans` SET `LiftedByName` = myformer WHERE `LiftedByUserID` = _TargetUserID;
    UPDATE `ChildWorkBans` SET `CreatedByUserID` = NULL WHERE `CreatedByUserID` = _TargetUserID;
    UPDATE `ChildWorkBans` SET `LiftedByUserID` = NULL WHERE `LiftedByUserID` = _TargetUserID;
    DELETE FROM `BackgroundReminders` WHERE `UserID` = _TargetUserID;
    -- The import log is the club's too (task 09): the batch stays with ByName, the id is cleared.
    UPDATE `ImportBatches` SET `ByUserID` = NULL WHERE `ByUserID` = _TargetUserID;
    -- Pushes still owed to them.
    DELETE FROM `ReminderQueue` WHERE `UserID` = _TargetUserID;

    -- ---- 4. the tombstone ------------------------------------------------------
    UPDATE `Users` SET
        `Email`             = CONCAT('deleted-', _TargetUserID, '@invalid.local'),
        `Phone`             = NULL,
        `Name`              = 'Deleted',
        `Surname`           = 'user',
        `Password`          = '',
        `Salt`              = '',
        `PassUuid`          = '',
        `ProfilePicture`    = NULL,
        `Timezone`          = '',
        `Perm`              = '',
        `Activity`          = 0,
        `Role`              = 2,
        `RetryNr`           = 0,
        `ManagedBy_UserID`  = NULL,
        `DeletedAt`         = NOW()
    WHERE `UserID` = _TargetUserID;

    -- ---- 5. close the request(s) -----------------------------------------------
    -- Every open one, not only the one named: a leftover would keep the queue
    -- asking for work that is done.
    UPDATE `DataDeletionRequests`
        SET `Status` = 1,
            `ProcessedByUserID` = _ActorUserID,
            `ProcessedAt` = NOW(),
            `ProcessedNote` = IF(_RequestID > 0 AND `RequestID` = _RequestID,
                                 'Erased.', 'Erased with the account.')
        WHERE `UserID` = _TargetUserID AND `Status` = 0;

    IF IFNULL(_OwnTx, 1) = 1 THEN
        COMMIT;
    END IF;

    -- No address in the summary: nothing downstream needs it echoed, and the
    -- operator typed it to get here.
    SELECT 'summary' AS _set,
        _TargetUserID  AS `UserID`,
        mynotifs       AS `AlertsTheyTriggeredDeleted`,
        mydevices      AS `DevicesSignedOut`,
        myroles        AS `ClubRolesRemoved`,
        mylinks        AS `GuardianLinksEnded`,
        mychildren     AS `ChildrenErased`,
        mymessages     AS `MessagesErased`,
        mykeptnew      AS `MessagesKept90Days`,
        (SELECT COUNT(*) FROM tmp_erase_files) AS `FilesToDelete`;

    SELECT 'files' AS _set, f.`Kind`, f.`Ref` FROM tmp_erase_files f;

    DROP TEMPORARY TABLE IF EXISTS tmp_erase_files;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
