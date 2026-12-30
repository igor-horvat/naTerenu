USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserDataExportGet`;
DELIMITER $$
CREATE PROCEDURE `UserDataExportGet`(
    IN _UserID   INT UNSIGNED,
    IN _ForStaff TINYINT UNSIGNED)   -- 1 = our admin takes the copy (user/admin/:id/export): NO HEALTH DATA (task 20)
MyProc:BEGIN
    -- Everything naTerenu holds about one person, for GDPR Art. 15 (access) and
    -- Art. 20 (portability). READ ONLY -- it changes nothing, and it is the
    -- precondition for AdminUserErase, which refuses to run until an export has
    -- been taken (UserDataExportStamp records that). busLine's design, trimmed to
    -- the platform tables, the persons and the club roles.
    --
    -- If a table that holds a UserID or an e-mail address of theirs is added to the
    -- schema, it has to be added here BY HAND, and to AdminUserErase -- nothing
    -- else will notice it is missing (bin/CheckEraseCoverage.sh fails until it is).
    -- The persons, guardian links, club roles and both kinds of invitation are here.
    --
    -- EVERY RESULT SET NAMES ITSELF ('<name>' AS _set). An export is mostly EMPTY
    -- sets, an untagged empty set is dropped, and a positional read would then hand
    -- back the wrong table under the wrong heading. Read with groupSets(). The set
    -- names are part of the file format people keep: rename none, only add.
    --
    -- WHAT IS DELIBERATELY NOT IN HERE -- credentials only:
    --   * Users.Password, Salt, PassUuid -- mailing a hash to whoever asked for "my
    --     data" is a security incident with a compliance justification stapled on.
    --   * UserTokens.Token -- the one-shot secret in a reset / verification link.
    --     The ROW is exported (emailLinks); the value would let the reader reset
    --     the password while a link is live.
    --   * UserDeviceTokens.PushToken -- MASKED (first 12 + last 6). A push token is a
    --     capability: whoever holds it can push to that phone.
    --   * Invites.TokenHash -- only a hash, but it is what an invitation is found by.
    --
    -- WHAT IS NOT THEIRS TO RECEIVE: other people's addresses. An invitation they SENT
    -- is listed without the invitee's e-mail or name. That is the other person's data.
    --
    -- Tables with a UserID or an address that are left out on purpose, one line each,
    -- for bin/CheckEraseCoverage.sh:
    -- coverage-keep: Announcements -- staff notices to everybody: the service's content, and staff work is never attributed (below)
    -- coverage-keep: RnoLoads -- the uploads of the public RNO register, made by our admin only: staff work, never attributed
    -- coverage-keep: ClubContracts -- our contracts with a club, written by our admin only; SignedByName is the club's signatory on the paper, kept with the contract
    -- coverage-keep: ClubSubscriptions -- our record with the club, kept by our admin only: staff work, never attributed
    -- coverage-keep: SubscriptionPrices -- our price lists: staff work, never attributed
    -- coverage-keep: SubscriptionPayments -- a club's payments to us, never a person's; recorded by our admin only
    -- coverage-keep: SubscriptionNotices -- that a club was told and how many mails went; no name, no address
    -- coverage-keep: ReminderQueue -- a queue of pushes still to be sent, emptied as they go; what was sent is in notificationsReceived and mailLog
    --
    -- WHICH MEMBER OF OUR STAFF ACTED IS NEVER SAID (busLine's rule). Staff act
    -- through the same procedures as everybody, so it is applied on the way out:
    -- notificationsReceived.FromUserID, profile.ManagedBy_UserID and the AddedBy /
    -- InvitedBy / GivenBy ids of the club and guardian sets are NULL with FromStaff /
    -- ManagedByStaff / ByStaff = 1 when they point at staff (Role <= 1) other than the
    -- person; staff e-mails and names in text staff wrote (deletion request notes)
    -- become '[staff]'.
    --
    -- HEALTH DATA (task 20; PLAN §5.8 "our admin's support view ... leave these tables out"). The person's own copy
    -- carries the medical dates of their own record and of the children they are a full guardian of, the sensitive-data
    -- log rows about those records ("who looked at mine") and the ones they made (no other member named). OUR ADMIN'S
    -- COPY (_ForStaff = 1) reads none of it: 'sensitiveDataWithheld' says so.
    -- sensitive-exempt: the person's own records and own children only (never logged, PLAN §5.8); entries they made for other members / persons carry no member, no person and no date; with _ForStaff the medical and criminal-record sets are not read at all
    --
    -- Exit codes: 0 ok | 115601 no such user.

    DECLARE mycode   INT DEFAULT 0;
    DECLARE myemail  VARCHAR(100) DEFAULT NULL;
    DECLARE mystaff  JSON DEFAULT NULL;
    DECLARE myidents JSON DEFAULT NULL;
    -- Collation spelled out: a routine variable otherwise takes the database
    -- default and REGEXP refuses the mix with the utf8mb4_unicode_ci columns.
    DECLARE myredact TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL;
    DECLARE myi      INT UNSIGNED DEFAULT 0;

    SELECT `Email` INTO myemail FROM `Users` WHERE `UserID` = _UserID LIMIT 1;
    IF myemail IS NULL THEN
        SET mycode = 115601;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- ---- whose identity is withheld ------------------------------------------
    SELECT JSON_ARRAYAGG(`UserID`) INTO mystaff FROM `Users` WHERE `Role` <= 1;

    -- Every staff e-mail and "Name Surname" in both orders, the person's own
    -- excluded. Built in a loop, not GROUP_CONCAT, which stops silently at
    -- group_concat_max_len and would cut a \Q literal in half.
    SELECT JSON_ARRAYAGG(t.`s`) INTO myidents
        FROM (SELECT u.`Email` AS `s` FROM `Users` u
                  WHERE u.`Role` <= 1 AND u.`UserID` <> _UserID
              UNION
              SELECT CONCAT(TRIM(u.`Name`), ' ', TRIM(u.`Surname`)) FROM `Users` u
                  WHERE u.`Role` <= 1 AND u.`UserID` <> _UserID
                    AND TRIM(u.`Name`) <> '' AND TRIM(u.`Surname`) <> ''
              UNION
              SELECT CONCAT(TRIM(u.`Surname`), ' ', TRIM(u.`Name`)) FROM `Users` u
                  WHERE u.`Role` <= 1 AND u.`UserID` <> _UserID
                    AND TRIM(u.`Name`) <> '' AND TRIM(u.`Surname`) <> '') t
        WHERE CHAR_LENGTH(t.`s`) >= 3;

    WHILE myi < IFNULL(JSON_LENGTH(myidents), 0) DO
        SET myredact = CONCAT_WS('|', myredact,
            CONCAT('\\Q', REPLACE(JSON_UNQUOTE(JSON_EXTRACT(myidents, CONCAT('$[', myi, ']'))), '\\E', ''), '\\E'));
        SET myi = myi + 1;
    END WHILE;

    -- ---- who they are --------------------------------------------------------
    SELECT 'profile' AS _set,
        u.`UserID`, u.`Email`, u.`Phone`, u.`Name`, u.`Surname`,
        u.`FirstDate`, u.`LastDate`, u.`Activity`, u.`Role`, u.`ExpireDate`,
        u.`ThemeID`, u.`LangID`, u.`Timezone`, u.`ProfilePicture`, u.`CreatedAt`,
        u.`RetryNr`, u.`Perm`, u.`DeletedAt`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(u.`ManagedBy_UserID` AS JSON)), 0) = 1
           AND u.`ManagedBy_UserID` <> _UserID, NULL, u.`ManagedBy_UserID`) AS `ManagedBy_UserID`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(u.`ManagedBy_UserID` AS JSON)), 0) = 1
           AND u.`ManagedBy_UserID` <> _UserID, 1, 0) AS `ManagedByStaff`
    FROM `Users` u WHERE u.`UserID` = _UserID;

    SELECT 'settings' AS _set, s.* FROM `UserSettings` s WHERE s.`UserID` = _UserID;

    -- ProcessedNote is what staff wrote; Reason is the person's own words from the
    -- app, or what staff typed when the request came another way.
    SELECT 'deletionRequests' AS _set,
        d.`RequestID`, d.`RequestedAt`,
        IF(myredact IS NULL OR d.`Source` = 'app', d.`Reason`,
           REGEXP_REPLACE(d.`Reason`, myredact, '[staff]', 1, 0, 'i')) AS `Reason`,
        d.`Source`, d.`Status`, d.`ExportedAt`, d.`ProcessedAt`,
        IF(myredact IS NULL, d.`ProcessedNote`,
           REGEXP_REPLACE(d.`ProcessedNote`, myredact, '[staff]', 1, 0, 'i')) AS `ProcessedNote`
    FROM `DataDeletionRequests` d WHERE d.`UserID` = _UserID ORDER BY d.`RequestID` DESC;

    SELECT 'signupRequests' AS _set, r.`RequestID`, r.`Email`, r.`DateLC`
    FROM `UserRequests` r WHERE r.`Email` = myemail;

    -- ---- devices and sign-ins ------------------------------------------------
    SELECT 'devices' AS _set,
        dv.`UserDeviceID`, dv.`DeviceID`, dv.`Logins`, dv.`DeviceInfo`, dv.`AppVersion`, dv.`AppName`,
        dv.`DateLC`, dv.`DateUP`
    FROM `UserDevices` dv WHERE dv.`UserID` = _UserID;

    -- What they agreed to (DB 22).
    SELECT 'consents' AS _set, c.`ConsentID`, c.`DocType`, c.`DocVersion`, c.`AcceptedAt`,
        c.`Source`, c.`AppName`, c.`Locale`
    FROM `UserConsents` c WHERE c.`UserID` = _UserID
    ORDER BY c.`ConsentID` DESC;

    -- Sessions (DB 21): the jti is a credential's identity, so it is not exported.
    SELECT 'sessions' AS _set, s.`SessionID`, s.`DeviceID`, s.`IssuedAt`, s.`ExpiresAt`,
        s.`RevokedAt`, s.`AppName`, s.`AppVersion`
    FROM `UserSessions` s WHERE s.`UserID` = _UserID
    ORDER BY s.`IssuedAt` DESC;

    SELECT 'logins' AS _set, l.`UserLoginID`, l.`UserDeviceID`, l.`AppVersion`, l.`AppName`, l.`DateLC`
    FROM `UserLogins` l
    INNER JOIN `UserDevices` dv ON dv.`UserDeviceID` = l.`UserDeviceID`
    WHERE dv.`UserID` = _UserID
    ORDER BY l.`UserLoginID` DESC;

    SELECT 'deviceTokens' AS _set,
        t.`UserDeviceTokenID`,
        CONCAT(LEFT(t.`PushToken`, 12), '…', RIGHT(t.`PushToken`, 6)) AS `PushTokenMasked`,
        t.`Platform`, t.`DeviceID`, t.`AppVersion`, t.`LastSeenLC`, t.`DateLC`
    FROM `UserDeviceTokens` t WHERE t.`UserID` = _UserID;

    -- The rows, never the Token (see the header).
    SELECT 'emailLinks' AS _set, ut.`UserTokenID`, ut.`Purpose`, ut.`Activity`, ut.`DateLC`
    FROM `UserTokens` ut WHERE ut.`UserID` = _UserID ORDER BY ut.`UserTokenID` DESC;

    -- ---- persons and guardian links -----------------------------------------
    -- Their own person, and the children they are tied to (the guardians' record of the
    -- child: it is theirs to receive). The child's OTHER adults are not listed: that is the
    -- other adult's data (they see each other by name and relation in the app only).
    SELECT 'person' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`, p.`Sex`,
        IF(p.`PhotoS3Key` IS NULL, 0, 1) AS `HasPhoto`, p.`CreatedAt`
    FROM `Persons` p WHERE p.`UserID` = _UserID;

    SELECT 'children' AS _set, p.`PersonID`, p.`Name`, p.`Surname`, p.`BirthDate`, p.`Sex`,
        g.`GuardianID`, g.`Relation`, g.`Level`, g.`CreatedAt`, g.`EndedAt`,
        IF(g.`AddedByUserID` = _UserID, 1, 0) AS `AddedByYou`
    FROM `Guardians` g
    INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
    WHERE g.`AdultUserID` = _UserID ORDER BY g.`GuardianID`;

    -- For a child with an own account (from 16): who is tied to THEM, by relation and level
    -- only (the adults' names are the adults' data; the child sees them in the app).
    SELECT 'guardiansOfYou' AS _set, g.`GuardianID`, g.`Relation`, g.`Level`, g.`CreatedAt`, g.`EndedAt`
    FROM `Guardians` g
    INNER JOIN `Persons` p ON p.`PersonID` = g.`ChildPersonID`
    WHERE p.`UserID` = _UserID ORDER BY g.`GuardianID`;

    -- Guardian invitations addressed to them (by e-mail) or accepted by them.
    SELECT 'guardianInvitesForYou' AS _set,
        gi.`InviteID`, gi.`Kind`, gi.`Email`, gi.`Name`, gi.`Relation`, gi.`Level`, gi.`Status`,
        gi.`CreatedAt`, gi.`ExpiresAt`, gi.`AcceptedAt`,
        (SELECT COUNT(*) FROM `GuardianInviteChildren` gc WHERE gc.`InviteID` = gi.`InviteID`) AS `Children`
    FROM `GuardianInvites` gi
    WHERE gi.`Email` = myemail OR gi.`AcceptedByUserID` = _UserID
    ORDER BY gi.`InviteID`;

    -- Guardian invitations they sent: for which of their children, as what and when --
    -- never the invitee's address or name.
    SELECT 'guardianInvitesSent' AS _set,
        gi.`InviteID`, gi.`Kind`, gi.`Relation`, gi.`Level`, gi.`Status`, gi.`CreatedAt`, gi.`ExpiresAt`,
        (SELECT GROUP_CONCAT(gc.`ChildPersonID` ORDER BY gc.`ChildPersonID` SEPARATOR ',')
            FROM `GuardianInviteChildren` gc WHERE gc.`InviteID` = gi.`InviteID`) AS `ChildPersonIDs`
    FROM `GuardianInvites` gi
    WHERE gi.`InvitedByUserID` = _UserID AND IFNULL(gi.`AcceptedByUserID`, 0) <> _UserID
    ORDER BY gi.`InviteID`;

    -- ---- clubs ---------------------------------------------------------------
    -- Every club role row: one account, many clubs, and in one club more than one row (a
    -- coach who is also the treasurer), with the groups a coach's role covers.
    SELECT 'clubRoles' AS _set,
        r.`ClubRoleID`, r.`ClubID`, c.`ShortName` AS `ClubName`, r.`Role`, r.`Active`, r.`FromDate`, r.`ToDate`,
        IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ')
                FROM `GroupCoaches` gc INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`
                WHERE gc.`ClubRoleID` = r.`ClubRoleID`), '') AS `Groups`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(r.`GivenByUserID` AS JSON)), 0) = 1
           AND r.`GivenByUserID` <> _UserID, NULL, r.`GivenByUserID`) AS `GivenByUserID`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(r.`GivenByUserID` AS JSON)), 0) = 1
           AND r.`GivenByUserID` <> _UserID, 1, 0) AS `GivenByStaff`
    FROM `ClubRoles` r
    INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE r.`UserID` = _UserID ORDER BY r.`ClubRoleID`;

    -- Invitations to a club role addressed to them (by e-mail) or accepted by them.
    SELECT 'invitesForYou' AS _set,
        i.`InviteID`, i.`ClubID`, c.`ShortName` AS `ClubName`,
        i.`Email`, i.`Name`, i.`Role`, i.`Status`, i.`CreatedAt`, i.`ExpiresAt`, i.`AcceptedAt`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(i.`InvitedByUserID` AS JSON)), 0) = 1
           AND i.`InvitedByUserID` <> _UserID, NULL, i.`InvitedByUserID`) AS `InvitedByUserID`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(i.`InvitedByUserID` AS JSON)), 0) = 1
           AND i.`InvitedByUserID` <> _UserID, 1, 0) AS `InvitedByStaff`
    FROM `Invites` i
    LEFT JOIN `Clubs` c ON c.`ClubID` = i.`ClubID`
    WHERE i.`Email` = myemail OR i.`AcceptedByUserID` = _UserID
    ORDER BY i.`InviteID`;

    -- Invitations they sent: what, where and when -- never the invitee's address or name.
    SELECT 'invitesSent' AS _set,
        i.`InviteID`, i.`ClubID`, i.`Role`, i.`Status`, i.`CreatedAt`, i.`ExpiresAt`
    FROM `Invites` i
    WHERE i.`InvitedByUserID` = _UserID AND IFNULL(i.`AcceptedByUserID`, 0) <> _UserID
    ORDER BY i.`InviteID`;

    -- Their club requests (task 07): what they typed, the status and our reason. Who decided
    -- is staff work and is not attributed. A request that names THEM as the president (by
    -- e-mail) is listed too, without who asked.
    SELECT 'clubRequests' AS _set,
        q.`RequestID`, q.`Oib`, q.`LegalName`, q.`ShortName`, q.`Address`, q.`PostalCode`, q.`City`, q.`RnoNumber`,
        q.`LegalForm`, q.`InVat`, q.`ProfitTaxPayer`, q.`Bookkeeping`, q.`FoundedYear`, q.`RoleClaimed`,
        IF(q.`UserID` = _UserID, q.`PresidentEmail`, myemail) AS `PresidentEmail`,
        IF(q.`UserID` = _UserID, q.`PresidentName`, '') AS `PresidentName`,
        IF(q.`UserID` = _UserID, q.`Note`, '') AS `Note`,
        IF(q.`UserID` = _UserID, 'asked', 'named_president') AS `YourPart`,
        q.`Status`, q.`RefuseReason`, q.`CreatedAt`, q.`DecidedAt`,
        (SELECT IFNULL(GROUP_CONCAT(IF(sp.`Kind` = 'other', rs.`Name`, sp.`NameHr`) ORDER BY sp.`SortOrder`, rs.`Name` SEPARATOR ', '), '')
            FROM `ClubRequestSports` rs INNER JOIN `Sports` sp ON sp.`SportID` = rs.`SportID`
            WHERE rs.`RequestID` = q.`RequestID`) AS `Sports`
    FROM `ClubRequests` q
    WHERE q.`UserID` = _UserID OR (myemail <> '' AND q.`PresidentEmail` = myemail)
    ORDER BY q.`RequestID`;

    -- ---- member records (task 08) ----------------------------------------------
    -- THE CLUB'S RECORD of them, and of the children they are a GUARDIAN of (level full; a
    -- helper's level does not reach the record): what the club keeps -- never the OIB itself
    -- (it is stored encrypted and shown only to the club's president and secretary; HasOib says
    -- whether the club has one). The club is the controller of this record: a correction or a
    -- copy with the OIB is asked of the club.
    SELECT 'memberRecords' AS _set, m.`MemberID`, c.`ShortName` AS `Club`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`, m.`Sex`,
        m.`Address`, m.`PostalCode`, m.`City`, m.`JoinedDate`, m.`Category`, m.`LeftDate`, IF(m.`OibHash` IS NULL, 0, 1) AS `HasOib`,
        IF(p.`UserID` = _UserID, 'yours', 'your_child') AS `Whose`
    FROM `ClubMembers` m
    INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
    INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
    WHERE p.`UserID` = _UserID
       OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                    AND g.`EndedAt` IS NULL AND g.`Level` = 'full')
    ORDER BY m.`MemberID`;

    SELECT 'memberGroups' AS _set, mg.`MemberID`, g.`Name` AS `GroupName`, sn.`Name` AS `Season`, mg.`FromDate`, mg.`ToDate`
    FROM `MemberGroups` mg
    INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
    INNER JOIN `Seasons` sn ON sn.`SeasonID` = g.`SeasonID`
    INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID`
    INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
    WHERE p.`UserID` = _UserID
       OR EXISTS (SELECT 1 FROM `Guardians` gd WHERE gd.`ChildPersonID` = p.`PersonID` AND gd.`AdultUserID` = _UserID
                    AND gd.`EndedAt` IS NULL AND gd.`Level` = 'full')
    ORDER BY mg.`MemberID`, mg.`FromDate`;

    -- Where a club wrote THEM down as a member's contact (by their e-mail): the row about them,
    -- with the club, never the member's record.
    SELECT 'memberContactsAboutYou' AS _set, k.`ContactID`, c.`ShortName` AS `Club`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`, k.`IsPayer`
    FROM `MemberContacts` k
    INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
    INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
    WHERE (myemail <> '' AND k.`Email` = myemail) OR k.`UserID` = _UserID
    ORDER BY k.`ContactID`;

    -- task 10. The clubs' invitations to claim a member that were sent to them, or that they took.
    SELECT 'memberInvitesForYou' AS _set, mi.`InviteID`, c.`ShortName` AS `Club`, mi.`Email`, mi.`Relation`, mi.`Status`, mi.`SentAt`, mi.`AcceptedAt`
    FROM `MemberInvites` mi INNER JOIN `Clubs` c ON c.`ClubID` = mi.`ClubID`
    WHERE (myemail <> '' AND mi.`Email` = myemail) OR mi.`AcceptedByUserID` = _UserID
    ORDER BY mi.`InviteID`;
    -- The ones they sent as a club's president or secretary: that they did, and when -- the
    -- address is another person's.
    SELECT 'memberInvitesSent' AS _set, mi.`InviteID`, c.`ShortName` AS `Club`, mi.`Status`, mi.`CreatedAt`
    FROM `MemberInvites` mi INNER JOIN `Clubs` c ON c.`ClubID` = mi.`ClubID`
    WHERE mi.`InvitedByUserID` = _UserID ORDER BY mi.`InviteID`;
    -- What they asked a club (a correction of a record, leaving) and what it answered; an OIB
    -- they sent is not repeated here (it is kept encrypted for the club).
    SELECT 'memberRequestsByYou' AS _set, r.`RequestID`, c.`ShortName` AS `Club`, r.`Kind`, r.`Field`,
        IF(r.`Field` = 'Oib', NULL, r.`NewValue`) AS `NewValue`, r.`Note`, r.`Status`, r.`DecideReason`, r.`CreatedAt`, r.`DecidedAt`
    FROM `MemberRequests` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE r.`ByUserID` = _UserID ORDER BY r.`RequestID`;
    -- The requests they decided as a club's president or secretary: that they did, and when.
    SELECT 'memberRequestsDecidedByYou' AS _set, r.`RequestID`, r.`Kind`, r.`Status`, r.`DecidedAt`
    FROM `MemberRequests` r WHERE r.`DecidedByUserID` = _UserID ORDER BY r.`RequestID`;
    -- The members whose named payer they are.
    SELECT 'memberPayerOf' AS _set, m.`MemberID`, c.`ShortName` AS `Club`, m.`Name`
    FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID`
    WHERE m.`PayerUserID` = _UserID ORDER BY m.`MemberID`;

    -- task 11. The sign-up requests they sent through a club's form: what they typed and signed,
    -- and what the club answered. An OIB they typed is not repeated here (kept encrypted for the club).
    SELECT 'signupRequestsByYou' AS _set, r.`RequestID`, c.`ShortName` AS `Club`, r.`Who`, r.`Relation`, r.`Name`, r.`Surname`, r.`BirthDate`, r.`Sex`,
        IF(r.`OibHash` IS NULL, 0, 1) AS `OibGiven`, r.`Address`, r.`PostalCode`, r.`City`, r.`Phone`, r.`Contacts`, r.`Answers`, r.`Consents`, r.`Note`,
        r.`Status`, r.`Question`, r.`Answer`, r.`DecideReason`, r.`CreatedAt`, r.`DecidedAt`
    FROM `SignupRequests` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE r.`ByUserID` = _UserID ORDER BY r.`RequestID`;
    -- The ones they decided as a club's president or secretary: that they did, and when.
    SELECT 'signupRequestsDecidedByYou' AS _set, r.`RequestID`, r.`Status`, r.`DecidedAt`
    FROM `SignupRequests` r WHERE r.`DecidedByUserID` = _UserID ORDER BY r.`RequestID`;
    -- The clubs whose sign-up form they saved last.
    SELECT 'signupFormsSavedByYou' AS _set, c.`ShortName` AS `Club`, f.`DateLC` AS `SavedAt`
    FROM `SignupForms` f INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID` WHERE f.`UpdatedByUserID` = _UserID ORDER BY f.`ClubID`;
    -- EVERY CONSENT THEY SIGNED, for themself or for a child (append-only: revocations are rows too).
    SELECT 'memberConsentsSignedByYou' AS _set, k.`ConsentID`, c.`ShortName` AS `Club`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`,
        k.`Purpose`, k.`Given`, k.`TextVersion`, k.`SignedAs`, k.`SignedAt`, k.`AppName`, k.`Locale`, k.`Source`
    FROM `MemberConsents` k INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID`
    WHERE k.`SignedByUserID` = _UserID ORDER BY k.`ConsentID`;

    -- What they changed in a club's members list as its president or secretary: that they did,
    -- and when -- the values are the member's data, not theirs.
    SELECT 'memberChangesByYou' AS _set, ch.`ChangeID`, ch.`Field`, ch.`At`
    FROM `MemberChanges` ch WHERE ch.`ByUserID` = _UserID ORDER BY ch.`ChangeID`;

    -- task 12, fees. WHAT THE CLUBS CHARGED THEM AS A MEMBER (the records whose person is theirs):
    -- the club's book of what is owed, as their card shows it. A child's charges: 'feeChargesOfYourChildren' (task 26).
    SELECT 'feeChargesOfYou' AS _set, ch.`ChargeID`, c.`ShortName` AS `Club`, ch.`Kind`, ch.`PlanName`, ch.`Period`, ch.`AmountCents`, ch.`PaidCents`,
        ch.`DueDate`, ch.`Model`, ch.`Reference`, ch.`Status`, ch.`IssuedAt`
    FROM `Charges` ch INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID` INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID`
    WHERE p.`UserID` = _UserID ORDER BY ch.`ChargeID`;
    -- What they did with a club's fees as its treasurer or president: that they did, and when --
    -- the amounts and the members are the club's and the members' data, not theirs.
    SELECT 'feePlansMadeByYou' AS _set, p.`FeePlanID`, c.`ShortName` AS `Club`, p.`Name`, p.`CreatedAt`
    FROM `FeePlans` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID` WHERE p.`CreatedByUserID` = _UserID ORDER BY p.`FeePlanID`;
    SELECT 'feeRulesSetByYou' AS _set, r.`RuleID`, r.`Kind`, r.`CreatedAt`, IF(r.`EndedByUserID` = _UserID, r.`EndedAt`, NULL) AS `EndedByYouAt`
    FROM `MemberFeeRules` r WHERE r.`ByUserID` = _UserID OR r.`EndedByUserID` = _UserID ORDER BY r.`RuleID`;
    SELECT 'chargeRunsByYou' AS _set, r.`RunID`, c.`ShortName` AS `Club`, r.`Period`, r.`Status`,
        IF(r.`DraftedByUserID` = _UserID, r.`DraftedAt`, NULL) AS `DraftedByYouAt`, IF(r.`IssuedByUserID` = _UserID, r.`IssuedAt`, NULL) AS `IssuedByYouAt`
    FROM `ChargeRuns` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE r.`DraftedByUserID` = _UserID OR r.`IssuedByUserID` = _UserID ORDER BY r.`RunID`;
    SELECT 'chargeRunLinesCorrectedByYou' AS _set, l.`LineID`, l.`RunID` FROM `ChargeRunLines` l WHERE l.`EditedByUserID` = _UserID ORDER BY l.`LineID`;
    -- task 13, slips: THE SLIPS THAT WERE SENT TO THEM as a payer (the club, the charge, how far the
    -- mail got, whether they opened the link) -- never the link itself (only its hash is stored).
    SELECT 'slipsSentToYou' AS _set, s.`SlipID`, c.`ShortName` AS `Club`, s.`ChargeID`, ch.`PlanName`, ch.`Period`, s.`Via`, s.`MailState`,
        s.`MailedAt`, s.`LinkOpenedAt`, s.`ReplacedAt`, s.`CreatedAt`
    FROM `Slips` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID`
    WHERE s.`PayerUserID` = _UserID ORDER BY s.`SlipID`;
    SELECT 'chargesHandledByYou' AS _set, ch.`ChargeID`, ch.`Period`, ch.`Status`,
        IF(ch.`IssuedByUserID` = _UserID, ch.`IssuedAt`, NULL) AS `IssuedByYouAt`, IF(ch.`StatusByUserID` = _UserID, ch.`StatusAt`, NULL) AS `ChangedByYouAt`
    FROM `Charges` ch WHERE ch.`IssuedByUserID` = _UserID OR ch.`StatusByUserID` = _UserID ORDER BY ch.`ChargeID`;

    -- task 26: THE CHARGES AND PAYMENTS OF THEIR CHILDREN, as the parent's card shows them ("Članarine"): the members whose person
    -- they are a GUARDIAN of (level full), and the members whose NAMED PAYER they are (a helper only that way: PLAN §2.1). The club's
    -- book of what is owed and paid for the child -- never another payer's name.
    SELECT 'feeChargesOfYourChildren' AS _set, ch.`ChargeID`, c.`ShortName` AS `Club`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, ch.`Kind`,
        ch.`PlanName`, ch.`Period`, ch.`AmountCents`, ch.`PaidCents`, ch.`DueDate`, ch.`Model`, ch.`Reference`, ch.`Status`, ch.`IssuedAt`,
        IF(m.`PayerUserID` = _UserID, 1, 0) AS `NamedPayer`
    FROM `Charges` ch INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID`
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
    WHERE NOT (p.`UserID` <=> _UserID)
      AND (m.`PayerUserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full'))
    ORDER BY ch.`ChargeID`;
    SELECT 'paymentsOfYourChildren' AS _set, pm.`PaymentID`, c.`ShortName` AS `Club`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, pm.`Method`,
        pm.`AmountCents`, pm.`PaidOn`, pm.`Status`, pm.`ConfirmationNo`, pm.`ConfirmationYear`
    FROM `Payments` pm INNER JOIN `ClubMembers` m ON m.`MemberID` = pm.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = pm.`ClubID`
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
    WHERE NOT (p.`UserID` <=> _UserID)
      AND (m.`PayerUserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = m.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full'))
    ORDER BY pm.`PaymentID`;

    -- task 14, payments. WHAT THEY PAID AS A MEMBER (the records whose person is theirs), bank and cash,
    -- and what each paid -- the club's book, as their card shows it.
    SELECT 'paymentsOfYou' AS _set, p.`PaymentID`, c.`ShortName` AS `Club`, p.`Method`, p.`AmountCents`, p.`PaidOn`, p.`Status`,
        p.`ConfirmationNo`, p.`ConfirmationYear`
    FROM `Payments` p INNER JOIN `ClubMembers` m ON m.`MemberID` = p.`MemberID` INNER JOIN `Persons` ps ON ps.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
    WHERE ps.`UserID` = _UserID ORDER BY p.`PaymentID`;
    -- What they did with a club's statements and payments as its treasurer or president: that they did,
    -- and when -- the lines, the amounts and the members are the club's and the members' data, not theirs.
    SELECT 'statementsImportedByYou' AS _set, s.`StatementID`, c.`ShortName` AS `Club`, s.`FileName`, s.`ImportedAt`
    FROM `BankStatements` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` WHERE s.`ImportedByUserID` = _UserID ORDER BY s.`StatementID`;
    SELECT 'bankLinesDecidedByYou' AS _set, t.`TransactionID`, t.`Status`, t.`DecidedAt`
    FROM `BankTransactions` t WHERE t.`DecidedByUserID` = _UserID ORDER BY t.`TransactionID`;
    SELECT 'csvMappingsSetByYou' AS _set, k.`MappingID`, k.`BankName`, k.`DateLC` AS `UpdatedAt`
    FROM `CsvMappings` k WHERE k.`UpdatedByUserID` = _UserID ORDER BY k.`MappingID`;
    SELECT 'paymentsHandledByYou' AS _set, p.`PaymentID`, p.`Method`, p.`PaidOn`,
        IF(p.`TakenByUserID` = _UserID, 1, 0) AS `CashReceivedByYou`, IF(p.`CreatedByUserID` = _UserID, p.`CreatedAt`, NULL) AS `RecordedByYouAt`,
        IF(p.`UndoneByUserID` = _UserID, p.`UndoneAt`, NULL) AS `UndoneByYouAt`
    FROM `Payments` p WHERE p.`TakenByUserID` = _UserID OR p.`CreatedByUserID` = _UserID OR p.`UndoneByUserID` = _UserID ORDER BY p.`PaymentID`;
    SELECT 'paymentAllocationsByYou' AS _set, a.`AllocationID`, a.`PaymentID`, a.`ChargeID`, a.`CreatedAt`
    FROM `PaymentAllocations` a WHERE a.`ByUserID` = _UserID ORDER BY a.`AllocationID`;
    -- task 77: the family slips they made as a payer (the reference and the amount: their own slip; the charges
    -- on it are the children's, in chargesOfYours' kind of record), the instalments they asked for (their words and
    -- the club's answer), the refunds of their own membership's credit; and what they did as the club's treasurer or
    -- president -- groups of payments, refunds, transfers -- that they did and when. A transfer they agreed to as a
    -- payer: the amount, how and when they agreed.
    SELECT 'familySlipsByYou' AS _set, f.`FamilySlipID`, c.`ShortName` AS `Club`, f.`No`, f.`Period`, f.`Model`, f.`Reference`, f.`AmountCents`,
        f.`CreatedAt`, f.`ReplacedAt`, f.`UsedAt`
    FROM `FamilySlips` f INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID` WHERE f.`ByUserID` = _UserID ORDER BY f.`FamilySlipID`;
    SELECT 'instalmentRequestsByYou' AS _set, r.`RequestID`, c.`ShortName` AS `Club`, r.`ChargeID`, r.`Parts`, r.`Note`, r.`Status`, r.`DecidedAt`,
        r.`DecisionNote`, r.`CreatedAt`
    FROM `InstalmentRequests` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID` WHERE r.`AskedByUserID` = _UserID ORDER BY r.`RequestID`;
    SELECT 'instalmentRequestsDecidedByYou' AS _set, r.`RequestID`, r.`Status`, r.`DecidedAt`
    FROM `InstalmentRequests` r WHERE r.`DecidedByUserID` = _UserID ORDER BY r.`RequestID`;
    SELECT 'creditRefundsToYou' AS _set, r.`RefundID`, c.`ShortName` AS `Club`, r.`Method`, r.`AmountCents`, r.`Status`, r.`PaidOn`, r.`CreatedAt`
    FROM `CreditRefunds` r INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID` INNER JOIN `Persons` ps ON ps.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE ps.`UserID` = _UserID ORDER BY r.`RefundID`;
    SELECT 'paymentGroupsHandledByYou' AS _set, g.`GroupID`, g.`Method`, g.`PaidOn`,
        IF(g.`TakenByUserID` = _UserID, 1, 0) AS `CashReceivedByYou`, IF(g.`CreatedByUserID` = _UserID, g.`CreatedAt`, NULL) AS `RecordedByYouAt`,
        IF(g.`UndoneByUserID` = _UserID, g.`UndoneAt`, NULL) AS `UndoneByYouAt`
    FROM `PaymentGroups` g WHERE g.`TakenByUserID` = _UserID OR g.`CreatedByUserID` = _UserID OR g.`UndoneByUserID` = _UserID ORDER BY g.`GroupID`;
    SELECT 'creditRefundsHandledByYou' AS _set, r.`RefundID`, r.`Method`, r.`Status`,
        IF(r.`CreatedByUserID` = _UserID, r.`CreatedAt`, NULL) AS `RecordedByYouAt`, IF(r.`CancelledByUserID` = _UserID, r.`CancelledAt`, NULL) AS `CancelledByYouAt`
    FROM `CreditRefunds` r WHERE r.`CreatedByUserID` = _UserID OR r.`CancelledByUserID` = _UserID ORDER BY r.`RefundID`;
    SELECT 'creditTransfersAgreedByYou' AS _set, t.`TransferID`, c.`ShortName` AS `Club`, t.`AmountCents`, t.`AgreedHow`, t.`AgreedOn`, t.`CreatedAt`
    FROM `CreditTransfers` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID` WHERE t.`AgreedByUserID` = _UserID ORDER BY t.`TransferID`;
    SELECT 'creditTransfersByYou' AS _set, t.`TransferID`, t.`CreatedAt`
    FROM `CreditTransfers` t WHERE t.`ByUserID` = _UserID ORDER BY t.`TransferID`;
    -- task 78, the membership card: the cards you made or cancelled (yours, your children's, or the club's as its board) --
    -- which card, for whom, when, why. Never a key or a code: those open a card, they are not data about you.
    SELECT 'memberCardsByYou' AS _set, k.`CardID`, c.`ShortName` AS `Club`, TRIM(CONCAT(m.`Name`, ' ', m.`Surname`)) AS `Member`, k.`Kind`, k.`PrintNo`,
        k.`Status`, IF(k.`IssuedByUserID` = _UserID, k.`IssuedAt`, NULL) AS `MadeByYouAt`,
        IF(k.`CancelledByUserID` = _UserID, k.`CancelledAt`, NULL) AS `CancelledByYouAt`, k.`CancelReason`
    FROM `MemberCards` k INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID` INNER JOIN `ClubMembers` m ON m.`MemberID` = k.`MemberID`
    WHERE k.`IssuedByUserID` = _UserID OR k.`CancelledByUserID` = _UserID ORDER BY k.`CardID`;

    -- task 15, reminders. THE REMINDERS THAT WENT TO THEM as a payer (the club, the charge, the step, when, what
    -- became of it); what they did as a treasurer or president: the pauses they set or ended and the steps they
    -- saved -- that they did, and when (a pause's member and reason are the club's record of that member).
    SELECT 'remindersSentToYou' AS _set, s.`SentID`, c.`ShortName` AS `Club`, s.`ChargeID`, ch.`PlanName`, ch.`Period`, s.`StepKey`, s.`Round`,
        s.`RunDay`, s.`State`, s.`SentAt`
    FROM `DunningSent` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` INNER JOIN `Charges` ch ON ch.`ChargeID` = s.`ChargeID`
    WHERE s.`PayerUserID` = _UserID ORDER BY s.`SentID`;
    SELECT 'reminderPausesByYou' AS _set, p.`PauseID`, c.`ShortName` AS `Club`, p.`FromDate`, p.`Until`,
        IF(p.`ByUserID` = _UserID, p.`CreatedAt`, NULL) AS `SetByYouAt`, IF(p.`EndedByUserID` = _UserID, p.`EndedAt`, NULL) AS `EndedByYouAt`
    FROM `DunningPauses` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
    WHERE p.`ByUserID` = _UserID OR p.`EndedByUserID` = _UserID ORDER BY p.`PauseID`;
    SELECT 'reminderStepsSetByYou' AS _set, c.`ShortName` AS `Club`, d.`StepKey`, d.`DateLC` AS `UpdatedAt`
    FROM `DunningSteps` d INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
    WHERE d.`UpdatedByUserID` = _UserID ORDER BY d.`ClubID`, d.`StepKey`;

    -- task 16, the calendar. The events they made, changed or cancelled as a coach or a board member (that they did,
    -- and when); the answers THEY GAVE for a member ("Dolazim / Ne dolazim", the reason); the RSVP reminders queued
    -- for them. The events themselves and the other adults' answers are the club's.
    SELECT 'eventsByYou' AS _set, e.`EventID`, c.`ShortName` AS `Club`, e.`Kind`, e.`Title`, e.`StartLocal`, e.`RepeatUntil`,
        IF(e.`CreatedByUserID` = _UserID, e.`CreatedAt`, NULL) AS `CreatedByYouAt`, IF(e.`UpdatedByUserID` = _UserID, e.`UpdatedAt`, NULL) AS `ChangedByYouAt`,
        IF(e.`CancelledByUserID` = _UserID, e.`CancelledAt`, NULL) AS `CancelledByYouAt`
    FROM `Events` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
    WHERE e.`CreatedByUserID` = _UserID OR e.`UpdatedByUserID` = _UserID OR e.`CancelledByUserID` = _UserID ORDER BY e.`EventID`;
    SELECT 'eventChangesByYou' AS _set, x.`EventID`, x.`OccurDate`, x.`Cancelled`, x.`ChangedAt`
    FROM `EventExceptions` x WHERE x.`ChangedByUserID` = _UserID ORDER BY x.`EventID`, x.`OccurDate`;
    SELECT 'eventRepliesByYou' AS _set, r.`EventID`, e.`Title`, r.`OccurDate`, m.`Name` AS `Member`, r.`Answer`, r.`Reason`, r.`ByLevel`, r.`AnsweredAt`
    FROM `EventReplies` r INNER JOIN `Events` e ON e.`EventID` = r.`EventID` INNER JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
    WHERE r.`ByUserID` = _UserID ORDER BY r.`AnsweredAt`;
    SELECT 'rsvpRemindersToYou' AS _set, rr.`ReminderID`, c.`ShortName` AS `Club`, rr.`EventID`, rr.`OccurDate`, rr.`Step`, rr.`Channel`, rr.`FireAt`
    FROM `EventRsvpReminders` rr INNER JOIN `Clubs` c ON c.`ClubID` = rr.`ClubID`
    WHERE rr.`UserID` = _UserID ORDER BY rr.`ReminderID`;

    -- task 70, courts and booking. The bookings THEY MADE (for themselves, a child, or -- as staff -- for somebody), the bookings
    -- made for their own member record or their child's by somebody else, the bookings they play in (a player of the club),
    -- those they cancelled as staff, and the board's blocks they set or removed. Who booked another family's court is the club's.
    -- Task 71: each booking's price and what it owes (BillCents, late, no-show) -- the charge itself is in the member's charges --,
    -- and the no-shows they marked as staff.
    SELECT 'bookingsByYou' AS _set, b.`BookingID`, c.`ShortName` AS `Club`, p.`Name` AS `Court`, b.`StartLocal`, b.`EndLocal`, b.`ForName`,
        b.`Source`, b.`Status`, b.`CancelledBy`, b.`CancelReason`, b.`CreatedAt`, b.`PriceCents`, b.`BillCents`, b.`CancelLate`, b.`NoShow`
    FROM `Bookings` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID` INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
    WHERE b.`BookedByUserID` = _UserID ORDER BY b.`BookingID`;
    SELECT 'bookingsForYou' AS _set, b.`BookingID`, c.`ShortName` AS `Club`, p.`Name` AS `Court`, b.`StartLocal`, b.`EndLocal`, b.`ForName`,
        b.`Source`, b.`Status`, b.`CancelReason`, b.`PriceCents`, b.`BillCents`, b.`CancelLate`, b.`NoShow`
    FROM `Bookings` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID` INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = b.`ForMemberID` INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
    WHERE NOT (b.`BookedByUserID` <=> _UserID)
      AND (pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full'))
    ORDER BY b.`BookingID`;
    SELECT 'bookingsYouPlayIn' AS _set, b.`BookingID`, c.`ShortName` AS `Club`, p.`Name` AS `Court`, b.`StartLocal`, b.`EndLocal`, b.`Status`
    FROM `BookingPlayers` bp INNER JOIN `Bookings` b ON b.`BookingID` = bp.`BookingID` INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID`
        INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = bp.`MemberID` INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
    WHERE pe.`UserID` = _UserID ORDER BY b.`BookingID`;
    SELECT 'bookingsCancelledByYou' AS _set, b.`BookingID`, b.`CancelledAt`, b.`CancelReason`
    FROM `Bookings` b WHERE b.`CancelledByUserID` = _UserID AND NOT (b.`BookedByUserID` <=> _UserID) ORDER BY b.`BookingID`;
    SELECT 'bookingsNoShowByYou' AS _set, b.`BookingID`, c.`ShortName` AS `Club`, b.`StartLocal`, b.`NoShowAt`
    FROM `Bookings` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID` WHERE b.`NoShowByUserID` = _UserID ORDER BY b.`BookingID`;
    SELECT 'courtBlocksByYou' AS _set, k.`BlockID`, c.`ShortName` AS `Club`, k.`Reason`, k.`StartLocal`, k.`EndLocal`, k.`RepeatDays`, k.`RepeatUntil`,
        IF(k.`CreatedByUserID` = _UserID, k.`CreatedAt`, NULL) AS `SetByYouAt`, IF(k.`RemovedByUserID` = _UserID, k.`RemovedAt`, NULL) AS `RemovedByYouAt`
    FROM `CourtBlocks` k INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID`
    WHERE k.`CreatedByUserID` = _UserID OR k.`RemovedByUserID` = _UserID ORDER BY k.`BlockID`;

    -- task 72, private lessons. The lessons THEY BOOKED (for themselves, a child, or -- as staff -- for somebody), the lessons of
    -- their own member record or their child's (full) booked by somebody else, with what each owed and the mark; the packs bought
    -- for them or by them; as a coach: the board's mark (Daje privatne sate), their free times, their types, the lessons they gave
    -- and the marks and cancels they made. Another family's lesson is the club's.
    SELECT 'lessonsByYou' AS _set, lp.`LessonPlayerID`, c.`ShortName` AS `Club`, l.`TypeName`, l.`CoachName`, l.`StartLocal`, l.`EndLocal`,
        lp.`ForName`, lp.`Source`, lp.`Status`, lp.`CancelReason`, lp.`PriceCents`, lp.`BillCents`, lp.`CancelLate`, lp.`Outcome`, lp.`CreatedAt`
    FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID` INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
    WHERE lp.`BookedByUserID` = _UserID ORDER BY lp.`LessonPlayerID`;
    SELECT 'lessonsForYou' AS _set, lp.`LessonPlayerID`, c.`ShortName` AS `Club`, l.`TypeName`, l.`CoachName`, l.`StartLocal`, l.`EndLocal`,
        lp.`ForName`, lp.`Source`, lp.`Status`, lp.`CancelReason`, lp.`PriceCents`, lp.`BillCents`, lp.`CancelLate`, lp.`Outcome`
    FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID` INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID` INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
    WHERE NOT (lp.`BookedByUserID` <=> _UserID)
      AND (pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full'))
    ORDER BY lp.`LessonPlayerID`;
    SELECT 'lessonsCancelledOrMarkedByYou' AS _set, lp.`LessonPlayerID`, lp.`ForName`, l.`StartLocal`,
        IF(lp.`CancelledByUserID` = _UserID, lp.`CancelledAt`, NULL) AS `CancelledByYouAt`, IF(lp.`CancelledByUserID` = _UserID, lp.`CancelReason`, NULL) AS `Reason`,
        IF(lp.`MarkedByUserID` = _UserID, lp.`Outcome`, NULL) AS `MarkedByYou`, IF(lp.`MarkedByUserID` = _UserID, lp.`MarkedAt`, NULL) AS `MarkedAt`
    FROM `LessonPlayers` lp INNER JOIN `Lessons` l ON l.`LessonID` = lp.`LessonID`
    WHERE (lp.`CancelledByUserID` = _UserID AND NOT (lp.`BookedByUserID` <=> _UserID)) OR lp.`MarkedByUserID` = _UserID
    ORDER BY lp.`LessonPlayerID`;
    SELECT 'lessonPacks' AS _set, pk.`PackID`, c.`ShortName` AS `Club`, pk.`Name`, pk.`Lessons`, pk.`Used`, pk.`PriceCents`, pk.`ValidUntil`, pk.`Status`,
        pk.`BoughtAt`, IF(pk.`BoughtByUserID` = _UserID, 1, 0) AS `BoughtByYou`, IF(pk.`CancelledByUserID` = _UserID, pk.`CancelReason`, NULL) AS `CancelledByYou`
    FROM `LessonPacks` pk INNER JOIN `Clubs` c ON c.`ClubID` = pk.`ClubID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = pk.`MemberID` LEFT JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
    WHERE pk.`BoughtByUserID` = _UserID OR pk.`CancelledByUserID` = _UserID OR pe.`UserID` = _UserID
       OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                    AND g.`EndedAt` IS NULL AND g.`Level` = 'full')
    ORDER BY pk.`PackID`;
    SELECT 'lessonCoachMarks' AS _set, c.`ShortName` AS `Club`, lc.`GivesLessons`, lc.`SetAt`, IF(lc.`CoachUserID` = _UserID, 1, 0) AS `AboutYou`,
        IF(lc.`SetByUserID` = _UserID, 1, 0) AS `SetByYou`
    FROM `LessonCoaches` lc INNER JOIN `Clubs` c ON c.`ClubID` = lc.`ClubID`
    WHERE lc.`CoachUserID` = _UserID OR lc.`SetByUserID` = _UserID ORDER BY lc.`ClubID`;
    SELECT 'lessonTypesYours' AS _set, lt.`TypeID`, c.`ShortName` AS `Club`, lt.`Name`, lt.`Minutes`, lt.`MaxPlayers`, lt.`PriceCents`, lt.`Active`,
        IF(lt.`CoachUserID` = _UserID, 1, 0) AS `YourOwn`, lt.`CreatedAt`
    FROM `LessonTypes` lt INNER JOIN `Clubs` c ON c.`ClubID` = lt.`ClubID`
    WHERE lt.`CoachUserID` = _UserID OR lt.`CreatedByUserID` = _UserID OR lt.`UpdatedByUserID` = _UserID ORDER BY lt.`TypeID`;
    SELECT 'lessonSlotsYours' AS _set, s.`SlotID`, c.`ShortName` AS `Club`, s.`StartLocal`, s.`EndLocal`, p.`Name` AS `Court`, s.`Status`,
        IF(s.`CoachUserID` = _UserID, 1, 0) AS `YourTime`, IF(s.`CreatedByUserID` = _UserID, s.`CreatedAt`, NULL) AS `OpenedByYouAt`,
        IF(s.`RemovedByUserID` = _UserID, s.`RemovedAt`, NULL) AS `RemovedByYouAt`
    FROM `LessonSlots` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` LEFT JOIN `Places` p ON p.`PlaceID` = s.`PlaceID`
    WHERE s.`CoachUserID` = _UserID OR s.`CreatedByUserID` = _UserID OR s.`RemovedByUserID` = _UserID ORDER BY s.`SlotID`;
    SELECT 'lessonsAsCoach' AS _set, l.`LessonID`, c.`ShortName` AS `Club`, l.`TypeName`, l.`StartLocal`, l.`EndLocal`, l.`Status`,
        IF(l.`CancelledByUserID` = _UserID, l.`CancelReason`, NULL) AS `CancelledByYou`
    FROM `Lessons` l INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
    WHERE l.`CoachUserID` = _UserID OR l.`CancelledByUserID` = _UserID ORDER BY l.`LessonID`;

    -- task 73, the ladder. The places of their own member record and of their children's (full) on every ladder, with the moves of
    -- those places; the challenges of those players (the times, the answer, the deadlines) and the results of those matches (the
    -- score, who entered, confirmed, disputed and why, the board's decision); what they did for anybody else as the board (a ladder
    -- made or changed, a result entered, confirmed or decided, a move by hand with its reason). The other players' places and
    -- results are the club's and theirs.
    DROP TEMPORARY TABLE IF EXISTS `tmpExportLadder`;
    CREATE TEMPORARY TABLE `tmpExportLadder` (`LadderPlayerID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportLadder` (`LadderPlayerID`)
        SELECT lp.`LadderPlayerID` FROM `LadderPlayers` lp
        INNER JOIN `ClubMembers` m ON m.`MemberID` = lp.`MemberID` INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        WHERE pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT 'ladderPlaces' AS _set, lp.`LadderPlayerID`, c.`ShortName` AS `Club`, l.`Name` AS `Ladder`, lp.`Name`, lp.`Position`, lp.`Status`,
        lp.`JoinedAt`, IF(lp.`JoinedByUserID` = _UserID, 1, 0) AS `JoinedByYou`, lp.`LastPlayedAt`, lp.`LeftAt`, lp.`LeftReason`
    FROM `LadderPlayers` lp INNER JOIN `tmpExportLadder` t ON t.`LadderPlayerID` = lp.`LadderPlayerID`
        INNER JOIN `Ladders` l ON l.`LadderID` = lp.`LadderID` INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
    ORDER BY lp.`LadderPlayerID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportLadderB`;
    CREATE TEMPORARY TABLE `tmpExportLadderB` (`LadderPlayerID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportLadderB` (`LadderPlayerID`) SELECT t.`LadderPlayerID` FROM `tmpExportLadder` t;
    SELECT 'ladderChallenges' AS _set, ch.`ChallengeID`, c.`ShortName` AS `Club`, l.`Name` AS `Ladder`, pa.`Name` AS `Challenger`, pb.`Name` AS `Challenged`,
        ch.`ChallengerPos`, ch.`ChallengedPos`, ch.`Status`, ch.`Outcome`, ch.`Moved`, ch.`AnswerBy`, ch.`PlayBy`, ch.`Time1Local`, ch.`Time2Local`,
        ch.`Time3Local`, ch.`PickedTime`, ch.`CreatedAt`, IF(ch.`CreatedByUserID` = _UserID, 1, 0) AS `MadeByYou`, ch.`AnsweredAt`,
        IF(ch.`AnsweredByUserID` = _UserID, 1, 0) AS `AnsweredByYou`, ch.`ClosedAt`
    FROM `LadderChallenges` ch INNER JOIN `Ladders` l ON l.`LadderID` = ch.`LadderID` INNER JOIN `Clubs` c ON c.`ClubID` = ch.`ClubID`
        INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = ch.`ChallengerID` INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = ch.`ChallengedID`
        LEFT JOIN `tmpExportLadder` ta ON ta.`LadderPlayerID` = ch.`ChallengerID` LEFT JOIN `tmpExportLadderB` tb ON tb.`LadderPlayerID` = ch.`ChallengedID`
    WHERE ta.`LadderPlayerID` IS NOT NULL OR tb.`LadderPlayerID` IS NOT NULL OR ch.`CreatedByUserID` = _UserID OR ch.`AnsweredByUserID` = _UserID
    ORDER BY ch.`ChallengeID`;
    SELECT 'ladderResults' AS _set, r.`ResultID`, c.`ShortName` AS `Club`, r.`RefID` AS `ChallengeID`, r.`Kind`, r.`Sets`, r.`ScoreText`, r.`WinnerSide`,
        r.`Status`, r.`EnteredAt`, IF(r.`EnteredByUserID` = _UserID, 1, 0) AS `EnteredByYou`, r.`ConfirmedAt`, r.`ConfirmedHow`,
        IF(r.`ConfirmedByUserID` = _UserID, 1, 0) AS `ConfirmedByYou`, r.`DisputedAt`, IF(r.`DisputedByUserID` = _UserID, r.`DisputeReason`, NULL) AS `YourDispute`,
        r.`Decision`, r.`DecisionNote`, IF(r.`DecidedByUserID` = _UserID, 1, 0) AS `DecidedByYou`
    FROM `MatchResults` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
        LEFT JOIN `LadderChallenges` ch ON r.`Context` = 'ladder' AND ch.`ChallengeID` = r.`RefID`
        LEFT JOIN `tmpExportLadder` ta ON ta.`LadderPlayerID` = ch.`ChallengerID` LEFT JOIN `tmpExportLadderB` tb ON tb.`LadderPlayerID` = ch.`ChallengedID`
    WHERE ta.`LadderPlayerID` IS NOT NULL OR tb.`LadderPlayerID` IS NOT NULL
       OR (r.`Context` = 'ladder' AND (r.`EnteredByUserID` = _UserID OR r.`ConfirmedByUserID` = _UserID OR r.`DisputedByUserID` = _UserID
                                     OR r.`DecidedByUserID` = _UserID))
    ORDER BY r.`ResultID`;
    SELECT 'ladderMoves' AS _set, mv.`MoveID`, l.`Name` AS `Ladder`, p.`Name`, mv.`FromPos`, mv.`ToPos`, mv.`Reason`, mv.`ChallengeID`, mv.`At`,
        IF(mv.`ByUserID` = _UserID, 1, 0) AS `ByYou`, IF(mv.`ByUserID` = _UserID OR t.`LadderPlayerID` IS NOT NULL, mv.`Note`, NULL) AS `Note`
    FROM `LadderMoves` mv INNER JOIN `Ladders` l ON l.`LadderID` = mv.`LadderID` INNER JOIN `LadderPlayers` p ON p.`LadderPlayerID` = mv.`LadderPlayerID`
        LEFT JOIN `tmpExportLadder` t ON t.`LadderPlayerID` = mv.`LadderPlayerID`
    WHERE t.`LadderPlayerID` IS NOT NULL OR mv.`ByUserID` = _UserID
    ORDER BY mv.`MoveID`;
    SELECT 'laddersYouKept' AS _set, l.`LadderID`, c.`ShortName` AS `Club`, l.`Name`, l.`CreatedAt`, IF(l.`CreatedByUserID` = _UserID, 1, 0) AS `MadeByYou`,
        IF(l.`UpdatedByUserID` = _UserID, 1, 0) AS `LastChangedByYou`
    FROM `Ladders` l INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
    WHERE l.`CreatedByUserID` = _UserID OR l.`UpdatedByUserID` = _UserID ORDER BY l.`LadderID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportLadder`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportLadderB`;

    -- task 74, tournaments. The entries of their own member record and of their children's (full) -- as the player or the doubles
    -- partner: the event, the state, the seed, the fee, who entered, the partner's answer, a withdrawal and why --, the matches of
    -- those entries (the round, the opponent's name, the court and time, the result as tennis writes it, who entered, confirmed,
    -- disputed it and why), and what they did for anybody else (a tournament or an event made, an entry entered, answered or withdrawn,
    -- a draw made, a match put on the order of play, a result entered or confirmed). The draw itself is the club's.
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTEntries`;
    CREATE TEMPORARY TABLE `tmpExportTEntries` (`EntryID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportTEntries` (`EntryID`)
        SELECT en.`EntryID` FROM `TournamentEntries` en
        INNER JOIN `ClubMembers` m ON m.`MemberID` IN (en.`MemberID`, en.`PartnerMemberID`) INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        WHERE pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT 'tournamentEntriesOfYou' AS _set, en.`EntryID`, c.`ShortName` AS `Club`, t.`Name` AS `Tournament`, e.`Name` AS `Event`, en.`Name`,
        en.`PartnerName`, en.`Status`, en.`Seed`, en.`FeeCents`, en.`EnteredAt`, IF(en.`EnteredByUserID` = _UserID, 1, 0) AS `EnteredByYou`,
        en.`PartnerAnsweredAt`, IF(en.`PartnerAnsweredByUserID` = _UserID, 1, 0) AS `AnsweredByYou`, en.`WithdrawnAt`, en.`WithdrawnReason`
    FROM `TournamentEntries` en INNER JOIN `tmpExportTEntries` x ON x.`EntryID` = en.`EntryID`
        INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = en.`TournamentEventID` INNER JOIN `Tournaments` t ON t.`TournamentID` = en.`TournamentID`
        INNER JOIN `Clubs` c ON c.`ClubID` = en.`ClubID`
    ORDER BY en.`EntryID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTEntriesB`;
    CREATE TEMPORARY TABLE `tmpExportTEntriesB` (`EntryID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportTEntriesB` (`EntryID`) SELECT x.`EntryID` FROM `tmpExportTEntries` x;
    SELECT 'tournamentMatchesOfYou' AS _set, mt.`MatchID`, c.`ShortName` AS `Club`, e.`Name` AS `Event`, mt.`Stage`, mt.`GroupNo`, mt.`Round`,
        TRIM(CONCAT(IFNULL(ea.`Name`, ''), IF(IFNULL(ea.`PartnerName`, '') <> '', CONCAT(' / ', ea.`PartnerName`), ''))) AS `Side1`,
        TRIM(CONCAT(IFNULL(eb.`Name`, ''), IF(IFNULL(eb.`PartnerName`, '') <> '', CONCAT(' / ', eb.`PartnerName`), ''))) AS `Side2`,
        mt.`StartLocal`, IFNULL(p.`Name`, '') AS `Court`, mt.`Status`, r.`Kind`, r.`ScoreText`, r.`WinnerSide`, r.`Status` AS `ResultStatus`,
        r.`EnteredAt`, IF(r.`EnteredByUserID` = _UserID, 1, 0) AS `EnteredByYou`, r.`ConfirmedAt`, r.`ConfirmedHow`,
        IF(r.`ConfirmedByUserID` = _UserID, 1, 0) AS `ConfirmedByYou`, r.`DisputedAt`, IF(r.`DisputedByUserID` = _UserID, r.`DisputeReason`, NULL) AS `YourDispute`
    FROM `TournamentMatches` mt INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = mt.`TournamentEventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = mt.`ClubID`
        LEFT JOIN `TournamentEntries` ea ON ea.`EntryID` = mt.`Entry1ID` LEFT JOIN `TournamentEntries` eb ON eb.`EntryID` = mt.`Entry2ID`
        LEFT JOIN `Places` p ON p.`PlaceID` = mt.`PlaceID` LEFT JOIN `MatchResults` r ON r.`ResultID` = mt.`ResultID`
        LEFT JOIN `tmpExportTEntries` xa ON xa.`EntryID` = mt.`Entry1ID` LEFT JOIN `tmpExportTEntriesB` xb ON xb.`EntryID` = mt.`Entry2ID`
    WHERE xa.`EntryID` IS NOT NULL OR xb.`EntryID` IS NOT NULL
    ORDER BY mt.`MatchID`;
    SELECT 'tournamentResultsByYou' AS _set, r.`ResultID`, c.`ShortName` AS `Club`, r.`RefID` AS `MatchID`, r.`Kind`, r.`ScoreText`, r.`WinnerSide`,
        r.`Status`, r.`EnteredAt`, IF(r.`EnteredByUserID` = _UserID, 1, 0) AS `EnteredByYou`, r.`ConfirmedAt`, r.`ConfirmedHow`,
        IF(r.`ConfirmedByUserID` = _UserID, 1, 0) AS `ConfirmedByYou`, IF(r.`DisputedByUserID` = _UserID, r.`DisputeReason`, NULL) AS `YourDispute`,
        r.`Decision`, IF(r.`DecidedByUserID` = _UserID, 1, 0) AS `DecidedByYou`
    FROM `MatchResults` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
    WHERE r.`Context` = 'tournament'
      AND (r.`EnteredByUserID` = _UserID OR r.`ConfirmedByUserID` = _UserID OR r.`DisputedByUserID` = _UserID OR r.`DecidedByUserID` = _UserID)
    ORDER BY r.`ResultID`;
    SELECT 'tournamentsKeptByYou' AS _set, 'tournament' AS `What`, t.`TournamentID` AS `ID`, c.`ShortName` AS `Club`, t.`Name`, t.`CreatedAt` AS `At`,
        IF(t.`CreatedByUserID` = _UserID, 1, 0) AS `MadeByYou`, IF(t.`UpdatedByUserID` = _UserID, 1, 0) AS `LastChangedByYou`
    FROM `Tournaments` t INNER JOIN `Clubs` c ON c.`ClubID` = t.`ClubID`
    WHERE t.`CreatedByUserID` = _UserID OR t.`UpdatedByUserID` = _UserID
    UNION ALL
    SELECT 'tournamentsKeptByYou', 'event', e.`TournamentEventID`, c.`ShortName`, e.`Name`, e.`CreatedAt`,
        IF(e.`CreatedByUserID` = _UserID, 1, 0), IF(e.`UpdatedByUserID` = _UserID, 1, 0)
    FROM `TournamentEvents` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
    WHERE e.`CreatedByUserID` = _UserID OR e.`UpdatedByUserID` = _UserID
    UNION ALL
    SELECT 'tournamentsKeptByYou', 'entry', en.`EntryID`, c.`ShortName`, TRIM(CONCAT(en.`Name`, IF(en.`PartnerName` <> '', CONCAT(' / ', en.`PartnerName`), ''))),
        en.`EnteredAt`, IF(en.`EnteredByUserID` = _UserID, 1, 0), IF(en.`PartnerAnsweredByUserID` = _UserID OR en.`WithdrawnByUserID` = _UserID, 1, 0)
    FROM `TournamentEntries` en INNER JOIN `Clubs` c ON c.`ClubID` = en.`ClubID`
    WHERE en.`EnteredByUserID` = _UserID OR en.`PartnerAnsweredByUserID` = _UserID OR en.`WithdrawnByUserID` = _UserID
    UNION ALL
    SELECT 'tournamentsKeptByYou', 'draw', d.`DrawID`, c.`ShortName`, CONCAT(e.`Name`, ' #', d.`Version`), d.`MadeAt`,
        IF(d.`MadeByUserID` = _UserID, 1, 0), IF(d.`KnockoutByUserID` = _UserID, 1, 0)
    FROM `TournamentDraws` d INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = d.`TournamentEventID` INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
    WHERE d.`MadeByUserID` = _UserID OR d.`KnockoutByUserID` = _UserID
    UNION ALL
    SELECT 'tournamentsKeptByYou', 'schedule', mt.`MatchID`, c.`ShortName`, e.`Name`, mt.`ScheduledAt`, 1, 0
    FROM `TournamentMatches` mt INNER JOIN `TournamentEvents` e ON e.`TournamentEventID` = mt.`TournamentEventID` INNER JOIN `Clubs` c ON c.`ClubID` = mt.`ClubID`
    WHERE mt.`ScheduledByUserID` = _UserID;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTEntries`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTEntriesB`;

    -- task 79, team matches. The squads of their own member record and of their children's (full): the match (the team, the day,
    -- the opponent, home or away, the result), called or taken off, in the lineup or on the bench, the position, the shirt number,
    -- the captain, when they were told; the taps naming those records (a goal, a card, a substitution: the minute, the period);
    -- and what they did for anybody else (a match made, a squad sent, a match scored, a player called, a tap made). The matches
    -- and the other players' rows are the club's.
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTmMembers`;
    CREATE TEMPORARY TABLE `tmpExportTmMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportTmMembers` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        WHERE pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT 'teamMatchSquadsOfYou' AS _set, tp.`TeamMatchPlayerID`, c.`ShortName` AS `Club`, m.`Name`, m.`Surname`, e.`Title`, tm.`OccurDate`,
        e.`Opponent`, tm.`Venue`, tm.`Competition`, tm.`Status` AS `MatchStatus`, tm.`OurScore`, tm.`TheirScore`, tm.`ScoreText`,
        tp.`Status`, tp.`Starter`, tp.`Position`, tp.`ShirtNo`, tp.`Captain`, tp.`CalledAt`, tp.`ToldAt`, tp.`RemovedAt`, tp.`RemovedToldAt`
    FROM `TeamMatchPlayers` tp INNER JOIN `tmpExportTmMembers` x ON x.`MemberID` = tp.`MemberID`
        INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = tp.`TeamMatchID` INNER JOIN `Events` e ON e.`EventID` = tm.`EventID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = tp.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
    ORDER BY tm.`OccurDate`, tp.`TeamMatchPlayerID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTmMembersB`;
    CREATE TEMPORARY TABLE `tmpExportTmMembersB` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportTmMembersB` (`MemberID`) SELECT x.`MemberID` FROM `tmpExportTmMembers` x;
    SELECT 'teamMatchTapsOfYou' AS _set, te.`TeamMatchEventID`, c.`ShortName` AS `Club`, e.`Title`, tm.`OccurDate`, te.`Kind`, te.`Period`,
        te.`Minute`, te.`Points`, te.`OwnGoal`, te.`Undone`, IF(xa.`MemberID` IS NOT NULL, 'player', 'came_on') AS `As`, te.`TappedAt`
    FROM `TeamMatchEvents` te INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = te.`TeamMatchID` INNER JOIN `Events` e ON e.`EventID` = tm.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
        LEFT JOIN `tmpExportTmMembers` xa ON xa.`MemberID` = te.`MemberID` LEFT JOIN `tmpExportTmMembersB` xb ON xb.`MemberID` = te.`InMemberID`
    WHERE xa.`MemberID` IS NOT NULL OR xb.`MemberID` IS NOT NULL
    ORDER BY te.`TeamMatchEventID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTmMembers`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportTmMembersB`;
    SELECT 'teamMatchesKeptByYou' AS _set, 'match' AS `What`, tm.`TeamMatchID` AS `ID`, c.`ShortName` AS `Club`, e.`Title`, tm.`OccurDate`,
        IF(tm.`CreatedByUserID` = _UserID, 1, 0) AS `MadeByYou`, IF(tm.`SquadSentByUserID` = _UserID, 1, 0) AS `SquadSentByYou`,
        IF(tm.`ScorerUserID` = _UserID, 1, 0) AS `ScoredByYou`, 0 AS `Count`
    FROM `TeamMatches` tm INNER JOIN `Events` e ON e.`EventID` = tm.`EventID` INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
    WHERE tm.`CreatedByUserID` = _UserID OR tm.`SquadSentByUserID` = _UserID OR tm.`ScorerUserID` = _UserID
    UNION ALL
    SELECT 'teamMatchesKeptByYou', 'called', tm.`TeamMatchID`, c.`ShortName`, e.`Title`, tm.`OccurDate`, 0, 0, 0, COUNT(*)
    FROM `TeamMatchPlayers` tp INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = tp.`TeamMatchID` INNER JOIN `Events` e ON e.`EventID` = tm.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
    WHERE tp.`CalledByUserID` = _UserID
    GROUP BY tm.`TeamMatchID`, c.`ShortName`, e.`Title`, tm.`OccurDate`
    UNION ALL
    SELECT 'teamMatchesKeptByYou', 'taps', tm.`TeamMatchID`, c.`ShortName`, e.`Title`, tm.`OccurDate`, 0, 0, 0, COUNT(*)
    FROM `TeamMatchEvents` te INNER JOIN `TeamMatches` tm ON tm.`TeamMatchID` = te.`TeamMatchID` INNER JOIN `Events` e ON e.`EventID` = tm.`EventID`
        INNER JOIN `Clubs` c ON c.`ClubID` = tm.`ClubID`
    WHERE te.`ByUserID` = _UserID
    GROUP BY tm.`TeamMatchID`, c.`ShortName`, e.`Title`, tm.`OccurDate`;

    -- task 80, votes: the voter rolls naming their own member record and their children's (full): the vote (the number, the title,
    -- the kind, the body, binding or a consultation, the roll's day), the record as frozen (the category, the age), the right to vote
    -- or why not, as frozen and as now; the board's corrections of those rows (the reason, when; the role, not the name); the
    -- objections they wrote (the text, the answer); the board or the supervisory board they sit on; and what they did for anybody else
    -- (rules typed, confirmed or sent back, a body's member added or ended, a vote called or cancelled, a roll corrected, an
    -- objection decided). The other members' rows are the club's.
    DROP TEMPORARY TABLE IF EXISTS `tmpExportVoteMembers`;
    CREATE TEMPORARY TABLE `tmpExportVoteMembers` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportVoteMembers` (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        WHERE pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT 'voteRollsOfYou' AS _set, r.`VoteRollID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, v.`TypeCode`, v.`Body`,
        v.`Binding`, v.`Status` AS `VoteStatus`, v.`RollDate`, v.`StartsAt`, r.`Name`, r.`Surname`, r.`Category`, r.`Age`, r.`Eligible`,
        r.`Reason`, r.`Casts`, r.`FrozenEligible`, r.`FrozenReason`, r.`AddedLater`, r.`CorrectedAt`
    FROM `VoteRoll` r INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = r.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    ORDER BY v.`CalledAt`, r.`VoteRollID`;
    SELECT 'voteRollChangesOfYou' AS _set, h.`ChangeID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, h.`FromEligible`, h.`FromReason`,
        h.`ToEligible`, h.`ToReason`, h.`Note`, h.`ByRole`, h.`At`
    FROM `VoteRollChanges` h INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = h.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = h.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    ORDER BY h.`ChangeID`;
    SELECT 'bodyMembershipsOfYou' AS _set, b.`BodyMemberID`, c.`ShortName` AS `Club`, b.`Body`, m.`Name`, m.`Surname`, b.`FromDate`, b.`ToDate`
    FROM `ClubBodyMembers` b INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = b.`MemberID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = b.`MemberID` INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID`
    ORDER BY b.`BodyMemberID`;
    -- task 81: the votes cast for those records (whoever cast them: the member, a parent) with their receipts, and a PUBLIC vote's
    -- choices; A SECRET VOTE'S CHOICE IS IN NO EXPORT -- the box has no link to anybody (PLAN §4.26)
    SELECT 'votesCastForYours' AS _set, k.`CastID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, v.`Secret`, r.`Name`, r.`Surname`,
        k.`CastAs`, k.`CastByName`, k.`CastAt`, k.`Receipt`
    FROM `VoteCasts` k INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = k.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = k.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        LEFT JOIN `VoteRoll` r ON r.`VoteID` = k.`VoteID` AND r.`MemberID` = k.`MemberID`
    ORDER BY k.`CastID`;
    SELECT 'voteBallotsOfYours' AS _set, c.`ShortName` AS `Club`, v.`No`, v.`Year`, r.`Name`, r.`Surname`, p.`Seq` AS `Proposal`, p.`Title`,
        b.`Answer`, (SELECT GROUP_CONCAT(o.`Label` ORDER BY o.`Seq` SEPARATOR '; ') FROM `VoteOptions` o
                     WHERE o.`ProposalID` = b.`ProposalID` AND JSON_CONTAINS(IFNULL(b.`Picks`, JSON_ARRAY()), CAST(o.`OptionID` AS JSON))) AS `Picked`
    FROM `VoteBallots` b INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = b.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = b.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `VoteProposals` p ON p.`ProposalID` = b.`ProposalID`
        LEFT JOIN `VoteRoll` r ON r.`VoteID` = b.`VoteID` AND r.`MemberID` = b.`MemberID`
    ORDER BY v.`VoteID`, b.`MemberID`, p.`Seq`;
    -- task 82: the sessions those records were present at (in the room or online, how it was taken), the proxies they gave or held
    -- (who for whom, the paper's name and fingerprint, withdrawn or not), the rounds they could vote in (how), a public paper
    -- ballot typed at the desk for them, and an office they held at a session (chair, recorder, verifier)
    SELECT 'sessionAttendanceOfYours' AS _set, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, m.`Name`, m.`Surname`, t.`Via`, t.`Paper`,
        t.`Method`, t.`InAt`, t.`OutAt`
    FROM `AssemblyAttendance` t INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = t.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = t.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
    ORDER BY v.`VoteID`, t.`MemberID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSessProxies`;
    CREATE TEMPORARY TABLE `tmpExportSessProxies` (`ProxyID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportSessProxies` (`ProxyID`)
        SELECT a.`ProxyID` FROM `AssemblyProxies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`PrincipalMemberID`;
    INSERT IGNORE INTO `tmpExportSessProxies` (`ProxyID`)
        SELECT a.`ProxyID` FROM `AssemblyProxies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`HolderMemberID`;
    SELECT 'sessionProxiesOfYours' AS _set, a.`ProxyID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, pm.`Name` AS `PrincipalName`,
        pm.`Surname` AS `PrincipalSurname`, hm.`Name` AS `HolderName`, hm.`Surname` AS `HolderSurname`, a.`FileName`, a.`Sha256`, a.`Status`,
        a.`AddedAt`, a.`WithdrawnAt`, a.`WithdrawnHow`
    FROM `AssemblyProxies` a INNER JOIN `tmpExportSessProxies` z ON z.`ProxyID` = a.`ProxyID`
        INNER JOIN `Votes` v ON v.`VoteID` = a.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubMembers` pm ON pm.`MemberID` = a.`PrincipalMemberID` INNER JOIN `ClubMembers` hm ON hm.`MemberID` = a.`HolderMemberID`
    ORDER BY a.`ProxyID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSessProxies`;
    SELECT 'sessionRoundsOfYours' AS _set, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`ItemSeq`, v.`RoundNo`, v.`Title`, m.`Name`, m.`Surname`,
        rv.`Via`, rv.`Paper`, rv.`HolderMemberID`
    FROM `AssemblyRoundVoters` rv INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = rv.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = rv.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = rv.`MemberID`
    ORDER BY v.`VoteID`, rv.`MemberID`;
    SELECT 'sessionPaperOfYours' AS _set, e.`EntryID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`ItemSeq`, v.`RoundNo`, m.`Name`, m.`Surname`,
        e.`ChoicesKey`, e.`Status`, e.`EnteredByName`, e.`EnteredAt`, e.`ConfirmedByName`, e.`ConfirmedAt`
    FROM `AssemblyPaperEntries` e INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = e.`MemberID`
        INNER JOIN `Votes` v ON v.`VoteID` = e.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = e.`MemberID`
    WHERE e.`Kind` = 'ballot'
    ORDER BY e.`EntryID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSessOffices`;
    CREATE TEMPORARY TABLE `tmpExportSessOffices` (
        `VoteID` INT UNSIGNED NOT NULL,
        `Office` VARCHAR(10) NOT NULL,
        PRIMARY KEY (`VoteID`, `Office`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportSessOffices` SELECT a.`VoteID`, 'chair' FROM `Assemblies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`ChairMemberID`;
    INSERT IGNORE INTO `tmpExportSessOffices` SELECT a.`VoteID`, 'recorder' FROM `Assemblies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`RecorderMemberID`;
    INSERT IGNORE INTO `tmpExportSessOffices` SELECT a.`VoteID`, 'verifier' FROM `Assemblies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`Verifier1MemberID`;
    INSERT IGNORE INTO `tmpExportSessOffices` SELECT a.`VoteID`, 'verifier' FROM `Assemblies` a INNER JOIN `tmpExportVoteMembers` x ON x.`MemberID` = a.`Verifier2MemberID`;
    SELECT 'sessionOfficesOfYours' AS _set, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, o.`Office`, a.`OfficersAt`
    FROM `tmpExportSessOffices` o INNER JOIN `Assemblies` a ON a.`VoteID` = o.`VoteID`
        INNER JOIN `Votes` v ON v.`VoteID` = a.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    ORDER BY o.`VoteID`, o.`Office`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportSessOffices`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportVoteMembers`;
    SELECT 'voteObjectionsByYou' AS _set, o.`ObjectionID`, c.`ShortName` AS `Club`, v.`No`, v.`Year`, v.`Title`, m.`Name`, m.`Surname`,
        o.`Text`, o.`Status`, o.`CreatedAt`, o.`DecidedAt`, o.`Note`
    FROM `VoteObjections` o INNER JOIN `Votes` v ON v.`VoteID` = o.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = o.`MemberID`
    WHERE o.`ByUserID` = _UserID
    ORDER BY o.`ObjectionID`;
    SELECT 'votesKeptByYou' AS _set, 'statute_typed' AS `What`, s.`StatuteID` AS `ID`, c.`ShortName` AS `Club`, s.`Version` AS `Ref`, s.`TypedAt` AS `At`
    FROM `ClubStatutes` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` WHERE s.`TypedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'statute_confirmed', s.`StatuteID`, c.`ShortName`, s.`Version`, s.`ConfirmedAt`
    FROM `ClubStatutes` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` WHERE s.`ConfirmedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'statute_returned', s.`StatuteID`, c.`ShortName`, s.`Version`, s.`ReturnedAt`
    FROM `ClubStatutes` s INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID` WHERE s.`ReturnedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'body_member_added', b.`BodyMemberID`, c.`ShortName`, 0, b.`AddedAt`
    FROM `ClubBodyMembers` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID` WHERE b.`AddedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'body_member_ended', b.`BodyMemberID`, c.`ShortName`, 0, b.`EndedAt`
    FROM `ClubBodyMembers` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID` WHERE b.`EndedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'vote_called', v.`VoteID`, c.`ShortName`, v.`No`, v.`CalledAt`
    FROM `Votes` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` WHERE v.`CalledByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'vote_cancelled', v.`VoteID`, c.`ShortName`, v.`No`, v.`CancelledAt`
    FROM `Votes` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` WHERE v.`CancelledByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'roll_corrected', h.`ChangeID`, c.`ShortName`, v.`No`, h.`At`
    FROM `VoteRollChanges` h INNER JOIN `Votes` v ON v.`VoteID` = h.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE h.`ByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'vote_cast', k.`CastID`, c.`ShortName`, v.`No`, k.`CastAt`
    FROM `VoteCasts` k INNER JOIN `Votes` v ON v.`VoteID` = k.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE k.`CastByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'vote_file_added', f.`FileID`, c.`ShortName`, v.`No`, f.`AddedAt`
    FROM `VoteFiles` f INNER JOIN `Votes` v ON v.`VoteID` = f.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE f.`AddedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'objection_decided', o.`ObjectionID`, c.`ShortName`, v.`No`, o.`DecidedAt`
    FROM `VoteObjections` o INNER JOIN `Votes` v ON v.`VoteID` = o.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE o.`DecidedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'session_attendance', t.`MemberID`, c.`ShortName`, v.`No`, t.`InAt`
    FROM `AssemblyAttendance` t INNER JOIN `Votes` v ON v.`VoteID` = t.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE t.`ByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'proxy_added', a.`ProxyID`, c.`ShortName`, v.`No`, a.`AddedAt`
    FROM `AssemblyProxies` a INNER JOIN `Votes` v ON v.`VoteID` = a.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE a.`AddedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'proxy_withdrawn', a.`ProxyID`, c.`ShortName`, v.`No`, a.`WithdrawnAt`
    FROM `AssemblyProxies` a INNER JOIN `Votes` v ON v.`VoteID` = a.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE a.`WithdrawnByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'round_opened', r.`VoteID`, c.`ShortName`, v.`No`, v.`StartsAt`
    FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE r.`OpenedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'paper_done', r.`VoteID`, c.`ShortName`, v.`No`, r.`PaperDoneAt`
    FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE r.`PaperDoneByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'paper_entered', e.`EntryID`, c.`ShortName`, v.`No`, e.`EnteredAt`
    FROM `AssemblyPaperEntries` e INNER JOIN `Votes` v ON v.`VoteID` = e.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE e.`EnteredByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'paper_confirmed', e.`EntryID`, c.`ShortName`, v.`No`, e.`ConfirmedAt`
    FROM `AssemblyPaperEntries` e INNER JOIN `Votes` v ON v.`VoteID` = e.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE e.`ConfirmedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'minutes_saved', m.`VoteID`, c.`ShortName`, v.`No`, m.`SavedAt`
    FROM `AssemblyMinutes` m INNER JOIN `Votes` v ON v.`VoteID` = m.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE m.`SavedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'minutes_scanned', m.`VoteID`, c.`ShortName`, v.`No`, m.`ScanAt`
    FROM `AssemblyMinutes` m INNER JOIN `Votes` v ON v.`VoteID` = m.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE m.`ScanByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'minutes_locked', m.`VoteID`, c.`ShortName`, v.`No`, m.`LockedAt`
    FROM `AssemblyMinutes` m INNER JOIN `Votes` v ON v.`VoteID` = m.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE m.`LockedByUserID` = _UserID
    UNION ALL
    SELECT 'votesKeptByYou', 'filing_done', f.`FilingID`, c.`ShortName`, v.`No`, f.`DoneOn`
    FROM `AssemblyFilings` f INNER JOIN `Votes` v ON v.`VoteID` = f.`VoteID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    WHERE f.`DoneByUserID` = _UserID;

    -- task 83, volunteers: the volunteer rows that are theirs (their own account, their own member record) or their children's (full
    -- guardian: the same records as memberRecords), with the sign-ups (the action's title and days, the state, the board's note, the
    -- contract's name and day -- the scan itself is the club's record and comes from the club), the hours (the day, the times, the state,
    -- a dispute's reason), the costs paid back (the kind, the amount, the day of the Blagajna entry), the confirmations (the period, the
    -- hours, the actions' lines as issued); and what they did for anybody else (an action made or changed or led, a volunteer added, a
    -- paper consent recorded, a sign-up decided, a contract stored, hours entered or confirmed, a cost paid, a confirmation asked or issued).
    DROP TEMPORARY TABLE IF EXISTS `tmpExportVolunteers`;
    CREATE TEMPORARY TABLE `tmpExportVolunteers` (`VolunteerID` INT UNSIGNED NOT NULL PRIMARY KEY, `Whose` VARCHAR(12) NOT NULL) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpExportVolunteers` (`VolunteerID`, `Whose`)
        SELECT v.`VolunteerID`, 'yours' FROM `Volunteers` v WHERE v.`UserID` = _UserID;
    INSERT IGNORE INTO `tmpExportVolunteers` (`VolunteerID`, `Whose`)
        SELECT v.`VolunteerID`, IF(pe.`UserID` = _UserID, 'yours', 'your_child')
        FROM `Volunteers` v INNER JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` INNER JOIN `Persons` pe ON pe.`PersonID` = m.`PersonID`
        WHERE pe.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = pe.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full');
    SELECT 'volunteerRowsOfYou' AS _set, v.`VolunteerID`, c.`ShortName` AS `Club`, v.`Kind`, v.`Name`, v.`Surname`, v.`BirthDate`, v.`Sex`,
        v.`ForeignCitizen`, v.`PaperConsentOn`, v.`AddedAt`, x.`Whose`
    FROM `Volunteers` v INNER JOIN `tmpExportVolunteers` x ON x.`VolunteerID` = v.`VolunteerID` INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID`
    ORDER BY v.`VolunteerID`;
    SELECT 'volunteerSignupsOfYou' AS _set, s.`SignupID`, s.`VolunteerID`, c.`ShortName` AS `Club`, a.`Title`, a.`StartsOn`, a.`EndsOn`, a.`Place`,
        s.`Status`, s.`WantsContract`, s.`SignedAt`, s.`DecidedAt`, s.`DecideNote`, s.`ContractName`, s.`ContractSignedOn`
    FROM `VolunteerSignups` s INNER JOIN `tmpExportVolunteers` x ON x.`VolunteerID` = s.`VolunteerID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
    ORDER BY s.`SignupID`;
    SELECT 'volunteerHoursOfYou' AS _set, h.`HoursID`, h.`VolunteerID`, c.`ShortName` AS `Club`, a.`Title`, h.`Day`, h.`FromTime`, h.`ToTime`,
        h.`Minutes`, h.`Status`, h.`ConfirmedHow`, h.`DisputeReason`, h.`EnteredAt`, h.`ConfirmedAt`
    FROM `VolunteerHours` h INNER JOIN `tmpExportVolunteers` x ON x.`VolunteerID` = h.`VolunteerID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = h.`ClubID`
    ORDER BY h.`Day`, h.`HoursID`;
    SELECT 'volunteerCostsOfYou' AS _set, k.`CostID`, k.`VolunteerID`, c.`ShortName` AS `Club`, k.`Kind`, e.`AmountCents` AS `Cents`, e.`EntryDate`,
        e.`DocumentNo`, k.`AddedAt`
    FROM `VolunteerCosts` k INNER JOIN `tmpExportVolunteers` x ON x.`VolunteerID` = k.`VolunteerID`
        INNER JOIN `TreasuryEntries` e ON e.`EntryID` = k.`EntryID` INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID`
    ORDER BY k.`CostID`;
    SELECT 'volunteerConfirmationsOfYou' AS _set, f.`ConfirmationID`, f.`VolunteerID`, c.`ShortName` AS `Club`, f.`Status`, f.`FromDay`, f.`ToDay`,
        f.`Minutes`, f.`Actions`, f.`Training`, f.`SignerName`, f.`SignerRole`, f.`AskedAt`, f.`IssuedAt`
    FROM `VolunteerConfirmations` f INNER JOIN `tmpExportVolunteers` x ON x.`VolunteerID` = f.`VolunteerID` INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID`
    ORDER BY f.`ConfirmationID`;
    DROP TEMPORARY TABLE IF EXISTS `tmpExportVolunteers`;
    SELECT 'volunteersKeptByYou' AS _set, 'action_created' AS `What`, a.`ActionID` AS `ID`, c.`ShortName` AS `Club`, a.`Title` AS `Ref`, a.`CreatedAt` AS `At`
    FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`CreatedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'action_changed', a.`ActionID`, c.`ShortName`, a.`Title`, a.`ChangedAt`
    FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`ChangedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'action_led', a.`ActionID`, c.`ShortName`, a.`Title`, a.`StartsOn`
    FROM `VolunteerActions` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`LeaderUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'volunteer_added', v.`VolunteerID`, c.`ShortName`, '', v.`AddedAt`
    FROM `Volunteers` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` WHERE v.`AddedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'paper_consent', v.`VolunteerID`, c.`ShortName`, '', v.`PaperConsentOn`
    FROM `Volunteers` v INNER JOIN `Clubs` c ON c.`ClubID` = v.`ClubID` WHERE v.`PaperConsentByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'signup_made', s.`SignupID`, c.`ShortName`, a.`Title`, s.`SignedAt`
    FROM `VolunteerSignups` s INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
    WHERE s.`SignedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'signup_decided', s.`SignupID`, c.`ShortName`, a.`Title`, s.`DecidedAt`
    FROM `VolunteerSignups` s INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
    WHERE s.`DecidedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'contract_stored', s.`SignupID`, c.`ShortName`, a.`Title`, s.`ContractAt`
    FROM `VolunteerSignups` s INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = s.`ClubID`
    WHERE s.`ContractByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'hours_entered', h.`HoursID`, c.`ShortName`, a.`Title`, h.`EnteredAt`
    FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = h.`ClubID`
    WHERE h.`EnteredByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'hours_confirmed', h.`HoursID`, c.`ShortName`, a.`Title`, h.`ConfirmedAt`
    FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID` INNER JOIN `Clubs` c ON c.`ClubID` = h.`ClubID`
    WHERE h.`ConfirmedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'cost_paid', k.`CostID`, c.`ShortName`, k.`Kind`, k.`AddedAt`
    FROM `VolunteerCosts` k INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID` WHERE k.`AddedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'confirmation_asked', f.`ConfirmationID`, c.`ShortName`, '', f.`AskedAt`
    FROM `VolunteerConfirmations` f INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID` WHERE f.`AskedByUserID` = _UserID
    UNION ALL
    SELECT 'volunteersKeptByYou', 'confirmation_issued', f.`ConfirmationID`, c.`ShortName`, '', f.`IssuedAt`
    FROM `VolunteerConfirmations` f INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID` WHERE f.`IssuedByUserID` = _UserID;

    -- task 17, attendance. The marks they made on a sheet as a coach or a board member and the corrections (that they did,
    -- and when); the sessions they were ticked on as a coach; the attendance of their own member record and of their
    -- children's (as a guardian: the same records as memberRecords). The sheets themselves are the club's.
    SELECT 'attendanceMarkedByYou' AS _set, a.`AttendanceID`, c.`ShortName` AS `Club`, a.`EventID`, a.`OccurDate`, a.`Kind`, a.`Status`, a.`MarkedAt`
    FROM `Attendance` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
    WHERE a.`ByUserID` = _UserID ORDER BY a.`AttendanceID`;
    SELECT 'attendanceChangesByYou' AS _set, ch.`ChangeID`, ch.`AttendanceID`, ch.`OldStatus`, ch.`NewStatus`, ch.`ChangedAt`
    FROM `AttendanceChanges` ch WHERE ch.`ByUserID` = _UserID ORDER BY ch.`ChangeID`;
    SELECT 'attendanceAsCoach' AS _set, a.`AttendanceID`, c.`ShortName` AS `Club`, e.`Title`, a.`OccurDate`, a.`Status`
    FROM `Attendance` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` INNER JOIN `Events` e ON e.`EventID` = a.`EventID`
    WHERE a.`CoachUserID` = _UserID ORDER BY a.`AttendanceID`;
    SELECT 'attendanceOfYou' AS _set, a.`AttendanceID`, c.`ShortName` AS `Club`, m.`Name` AS `Member`, e.`Title`, a.`OccurDate`, a.`Status`, a.`Reason`, a.`Guest`,
        IF(p.`UserID` = _UserID, 'yours', 'your_child') AS `Whose`
    FROM `Attendance` a
    INNER JOIN `ClubMembers` m ON m.`MemberID` = a.`MemberID`
    INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
    INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
    INNER JOIN `Events` e ON e.`EventID` = a.`EventID`
    WHERE p.`UserID` = _UserID
       OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                    AND g.`EndedAt` IS NULL AND g.`Level` = 'full')
    ORDER BY a.`AttendanceID`;

    -- task 18, the chat. The conversations they are or were in (no other member's details), EVERY MESSAGE THEY WROTE --
    -- 'messagesYouSent': Body is the CIPHERTEXT here, and the API's export route decrypts it for this file only
    -- (chat/chatExport.ts; a message they deleted for everyone has none) --, their reactions, poll votes and delete-for-me
    -- marks; the reports and concerns they made (the reason and the dates: the text they wrote is the club's safeguarding
    -- record); the kept copies they opened as a safeguarding contact (when and why); an exclusion that concerns them.
    -- What others wrote is not theirs to take (it is in the others' exports).
    SELECT 'conversationsOfYou' AS _set, cm.`ConversationID`, c.`ClubID`, cl.`ShortName` AS `Club`, c.`Kind`, c.`Title`,
        cm.`Standing`, cm.`Source`, cm.`IsMuted`, cm.`JoinedAt`, cm.`LeftAt`, cm.`LeftReason`
    FROM `ConversationMembers` cm
    INNER JOIN `Conversations` c ON c.`ConversationID` = cm.`ConversationID`
    INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
    WHERE cm.`UserID` = _UserID
    ORDER BY cm.`ConversationID`;
    SELECT 'conversationChangesOfYou' AS _set, l.`LogID`, l.`ConversationID`, l.`Change`, l.`Reason`, l.`At`
        FROM `ConversationMemberLog` l WHERE l.`UserID` = _UserID ORDER BY l.`LogID`;
    SELECT 'conversationsMadeByYou' AS _set, c.`ConversationID`, c.`ClubID`, c.`Kind`, c.`Title`, c.`CreatedAt`
        FROM `Conversations` c WHERE c.`CreatedByUserID` = _UserID ORDER BY c.`ConversationID`;
    SELECT 'messagesYouSent' AS _set, m.`MessageID`, m.`ConversationID`, m.`Kind`, m.`Body`, m.`SentAt`, m.`IsDeleted`, m.`DeletedAt`,
        (SELECT COUNT(*) FROM `MessagePhotos` mp WHERE mp.`MessageID` = m.`MessageID`) AS `Photos`
    FROM `Messages` m WHERE m.`FromUserID` = _UserID AND m.`Kind` <> 'system' ORDER BY m.`MessageID`;
    SELECT 'messagesHiddenByYou' AS _set, h.`MessageID`, h.`HiddenAt` FROM `MessageHidden` h WHERE h.`UserID` = _UserID ORDER BY h.`MessageID`;
    SELECT 'messageReactionsByYou' AS _set, r.`MessageID`, r.`Emoji`, r.`ReactedAt` FROM `MessageReactions` r WHERE r.`UserID` = _UserID ORDER BY r.`MessageID`;
    SELECT 'messagePollVotesByYou' AS _set, v.`PollID`, v.`OptionID`, v.`VotedAt` FROM `MessagePollVotes` v WHERE v.`UserID` = _UserID ORDER BY v.`PollID`;
    SELECT 'messageReportsByYou' AS _set, r.`ReportID`, r.`ClubID`, r.`MessageID`, r.`Reason`, r.`Status`, r.`CreatedAt`
        FROM `MessageReports` r WHERE r.`ByUserID` = _UserID ORDER BY r.`ReportID`;
    SELECT 'messageReportsOfYourMessages' AS _set, r.`ReportID`, r.`ClubID`, r.`MessageID`, r.`Status`, r.`CreatedAt`
        FROM `MessageReports` r WHERE r.`MsgFromUserID` = _UserID ORDER BY r.`ReportID`;
    SELECT 'messageReportsHandledByYou' AS _set, r.`ReportID`, r.`ClubID`, r.`HandledAt`
        FROM `MessageReports` r WHERE r.`HandledByUserID` = _UserID ORDER BY r.`ReportID`;
    SELECT 'messagesKeptOfYou' AS _set, k.`KeptID`, k.`ClubID`, k.`MessageID`, k.`DeletedAt`, k.`KeptUntil`
        FROM `MessageKept` k WHERE k.`FromUserID` = _UserID ORDER BY k.`KeptID`;
    SELECT 'keptCopiesOpenedByYou' AS _set, o.`OpenID`, o.`ClubID`, o.`KeptID`, o.`Reason`, o.`OpenedAt`
        FROM `MessageKeptOpens` o WHERE o.`UserID` = _UserID ORDER BY o.`OpenID`;
    SELECT 'concernsByYou' AS _set, k.`ConcernID`, k.`ClubID`, k.`Status`, k.`CreatedAt`
        FROM `ConcernReports` k WHERE k.`ByUserID` = _UserID ORDER BY k.`ConcernID`;
    SELECT 'concernsHandledByYou' AS _set, k.`ConcernID`, k.`ClubID`, k.`HandledAt`
        FROM `ConcernReports` k WHERE k.`HandledByUserID` = _UserID ORDER BY k.`ConcernID`;
    SELECT 'chatExclusionsOfYou' AS _set, x.`ExclusionID`, x.`ClubID`, x.`CreatedAt`, x.`LiftedAt`
        FROM `ChatExclusions` x WHERE x.`UserID` = _UserID OR x.`ByUserID` = _UserID OR x.`LiftedByUserID` = _UserID ORDER BY x.`ExclusionID`;

    -- task 19, the club's announcements: those that reached them (the club, the title, when, how it reached them -- the push,
    -- the mail -- and when they opened it), those they wrote / corrected / withdrew (with the text as sent), the texts they
    -- replaced by a correction, and their push / mail switches per club. Never another recipient.
    SELECT 'announcementsToYou' AS _set, r.`AnnouncementID`, a.`ClubID`, c.`ShortName` AS `Club`, a.`Title`, a.`SentAt`, r.`Kinds`, r.`Via`,
           r.`Push`, r.`MailState`, r.`MailedAt`, r.`SeenAt`
        FROM `ClubAnnouncementRecipients` r
        INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID`
        WHERE r.`UserID` = _UserID ORDER BY r.`AnnouncementID`;
    SELECT 'announcementsByYou' AS _set, a.`AnnouncementID`, a.`ClubID`, a.`Title`, a.`Body`, a.`Scope`, a.`IsImportant`, a.`SentAt`,
           a.`RecipientCount`, a.`CorrectedAt`, a.`WithdrawnAt`,
           IF(a.`AuthorUserID` = _UserID, 1, 0) AS `Wrote`, IF(a.`CorrectedByUserID` = _UserID, 1, 0) AS `Corrected`,
           IF(a.`WithdrawnByUserID` = _UserID, 1, 0) AS `Withdrew`
        FROM `ClubAnnouncements` a
        WHERE a.`AuthorUserID` = _UserID OR a.`CorrectedByUserID` = _UserID OR a.`WithdrawnByUserID` = _UserID ORDER BY a.`AnnouncementID`;
    SELECT 'announcementEditsByYou' AS _set, e.`EditID`, e.`AnnouncementID`, e.`OldTitle`, e.`OldBody`, e.`EditedAt`
        FROM `ClubAnnouncementEdits` e WHERE e.`ByUserID` = _UserID ORDER BY e.`EditID`;
    SELECT 'announcementSettings' AS _set, p.`ClubID`, p.`PushOn`, p.`EmailOn`, p.`UpdatedAt`
        FROM `ClubAnnouncementPrefs` p WHERE p.`UserID` = _UserID ORDER BY p.`ClubID`;

    -- task 20, medical certificates and the sensitive-data log. THE PERSON'S OWN COPY ONLY (our admin's has none of it):
    -- the exams of their own record and of their children (dates, the consent tick, who entered and confirmed it); the
    -- exams they entered or confirmed for OTHER members as the club's staff -- that they did, when, as what: no member, no
    -- date (that is the other member's health data); the reminders they got; the log rows they made (the role, what,
    -- how many people -- never who) and the rows about their own records and children (who looked, as what, when).
    IF IFNULL(_ForStaff, 0) = 1 THEN
        SELECT 'sensitiveDataWithheld' AS _set, 'Health and criminal-record data and the sensitive-data log are only in the copy the person takes from the app (PLAN 5.8).' AS `Note`;
    ELSE
        SELECT 'medicalChecksOfYours' AS _set, c.`MedicalCheckID`, cl.`ShortName` AS `Club`, m.`Name` AS `Member`, c.`ExamDate`, c.`FitUntil`,
            c.`IntervalMonths`, c.`GuardianConsent`, c.`EnteredBy`, c.`EnteredByName`, c.`EnteredAt`, c.`ConfirmedByName`, c.`ConfirmedAt`,
            IF(p.`UserID` = _UserID, 'yours', 'your_child') AS `Whose`
        FROM `MedicalChecks` c
        INNER JOIN `ClubMembers` m ON m.`MemberID` = c.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
        WHERE p.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full')
        ORDER BY c.`MedicalCheckID`;
        SELECT 'medicalChecksEnteredByYou' AS _set, c.`MedicalCheckID`, cl.`ShortName` AS `Club`, c.`EnteredRole`, c.`EnteredAt`,
            IF(c.`EnteredByUserID` = _UserID, 1, 0) AS `Entered`, IF(c.`ConfirmedByUserID` = _UserID, 1, 0) AS `Confirmed`, c.`ConfirmedAt`
        FROM `MedicalChecks` c INNER JOIN `Clubs` cl ON cl.`ClubID` = c.`ClubID`
        WHERE c.`EnteredByUserID` = _UserID OR c.`ConfirmedByUserID` = _UserID
        ORDER BY c.`MedicalCheckID`;
        SELECT 'medicalRemindersToYou' AS _set, r.`ReminderID`, cl.`ShortName` AS `Club`, r.`Kind`, r.`ForDate`, r.`SentAt`, m.`Name` AS `Member`
        FROM `MedicalReminders` r INNER JOIN `Clubs` cl ON cl.`ClubID` = r.`ClubID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = r.`MemberID`
        WHERE r.`UserID` = _UserID ORDER BY r.`ReminderID`;
        SELECT 'sensitiveAccessByYou' AS _set, l.`LogID`, cl.`ShortName` AS `Club`, l.`At`, l.`ByRole`, l.`Kind`, l.`Action`, l.`Context`, l.`Subjects`, l.`App`
        FROM `SensitiveAccessLog` l INNER JOIN `Clubs` cl ON cl.`ClubID` = l.`ClubID`
        WHERE l.`ByUserID` = _UserID ORDER BY l.`LogID`;
        SELECT 'sensitiveAccessToYours' AS _set, l.`LogID`, cl.`ShortName` AS `Club`, m.`Name` AS `Member`, l.`At`, l.`ByName`, l.`ByRole`, l.`Kind`,
            l.`Action`, l.`Context`, l.`App`, IF(p.`UserID` = _UserID, 'yours', 'your_child') AS `Whose`
        FROM `SensitiveAccessSubjects` s
        INNER JOIN `SensitiveAccessLog` l ON l.`LogID` = s.`LogID`
        INNER JOIN `ClubMembers` m ON m.`MemberID` = s.`MemberID`
        INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        INNER JOIN `Clubs` cl ON cl.`ClubID` = l.`ClubID`
        WHERE p.`UserID` = _UserID
           OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID` AND g.`AdultUserID` = _UserID
                        AND g.`EndedAt` IS NULL AND g.`Level` = 'full')
        ORDER BY l.`LogID`;
        -- task 21, criminal-record certificates: the checks and bans the clubs recorded about them (dates, "clear", the steps --
        -- there is nothing else), the checks / bans they recorded about OTHERS as a president or secretary (that they did,
        -- when: no person, no date), the reminders they got, their place on a club's list, and who looked at their record
        SELECT 'backgroundChecksOfYours' AS _set, b.`BackgroundCheckID`, cl.`ShortName` AS `Club`, b.`ConsentOn`, b.`RequestedOn`, b.`IssuedOn`,
            b.`Clear`, b.`NextCheckOn`, b.`EnteredByName`, b.`EnteredAt`
        FROM `BackgroundChecks` b INNER JOIN `Clubs` cl ON cl.`ClubID` = b.`ClubID`
        WHERE b.`UserID` = _UserID ORDER BY b.`BackgroundCheckID`;
        SELECT 'childWorkBansOfYours' AS _set, w.`BanID`, cl.`ShortName` AS `Club`, w.`Kind`, w.`FromDate`, w.`RemovedOn`, w.`ConvictionOn`,
            w.`ContractBy`, w.`ContractStep`, w.`ContractDoneOn`, w.`OfficeBy`, w.`OfficeStep`, w.`OfficeDoneOn`, w.`LiftedAt`, w.`LiftReason`
        FROM `ChildWorkBans` w INNER JOIN `Clubs` cl ON cl.`ClubID` = w.`ClubID`
        WHERE w.`UserID` = _UserID ORDER BY w.`BanID`;
        SELECT 'backgroundChecksEnteredByYou' AS _set, b.`BackgroundCheckID`, cl.`ShortName` AS `Club`, b.`EnteredRole`, b.`EnteredAt`,
            IF(b.`EnteredByUserID` = _UserID, 1, 0) AS `Entered`, IF(b.`ChangedByUserID` = _UserID, 1, 0) AS `Changed`, b.`ChangedAt`
        FROM `BackgroundChecks` b INNER JOIN `Clubs` cl ON cl.`ClubID` = b.`ClubID`
        WHERE (b.`EnteredByUserID` = _UserID OR b.`ChangedByUserID` = _UserID) AND NOT (b.`UserID` <=> _UserID)
        ORDER BY b.`BackgroundCheckID`;
        SELECT 'childWorkBansByYou' AS _set, w.`BanID`, cl.`ShortName` AS `Club`, w.`CreatedAt`,
            IF(w.`CreatedByUserID` = _UserID, 1, 0) AS `Recorded`, IF(w.`LiftedByUserID` = _UserID, 1, 0) AS `Lifted`
        FROM `ChildWorkBans` w INNER JOIN `Clubs` cl ON cl.`ClubID` = w.`ClubID`
        WHERE (w.`CreatedByUserID` = _UserID OR w.`LiftedByUserID` = _UserID) AND NOT (w.`UserID` <=> _UserID)
        ORDER BY w.`BanID`;
        SELECT 'backgroundRemindersToYou' AS _set, r.`ReminderID`, cl.`ShortName` AS `Club`, r.`Kind`, r.`ForDate`, r.`SentAt`
        FROM `BackgroundReminders` r INNER JOIN `Clubs` cl ON cl.`ClubID` = r.`ClubID`
        WHERE r.`UserID` = _UserID ORDER BY r.`ReminderID`;
        SELECT 'backgroundListsOfYours' AS _set, b.`BgPersonID`, cl.`ShortName` AS `Club`, b.`Kind`, b.`AddedByName`, b.`AddedAt`, b.`EndedAt`
        FROM `BackgroundAdded` b INNER JOIN `Clubs` cl ON cl.`ClubID` = b.`ClubID`
        WHERE b.`UserID` = _UserID ORDER BY b.`BgPersonID`;
        SELECT 'backgroundPeopleAddedByYou' AS _set, b.`BgPersonID`, cl.`ShortName` AS `Club`, b.`AddedAt`,
            IF(b.`EndedByUserID` = _UserID, 1, 0) AS `Ended`
        FROM `BackgroundAdded` b INNER JOIN `Clubs` cl ON cl.`ClubID` = b.`ClubID`
        WHERE (b.`AddedByUserID` = _UserID OR b.`EndedByUserID` = _UserID) AND b.`UserID` <> _UserID ORDER BY b.`BgPersonID`;
        SELECT 'sensitiveAccessToYourRecord' AS _set, l.`LogID`, cl.`ShortName` AS `Club`, l.`At`, l.`ByName`, l.`ByRole`, l.`Kind`,
            l.`Action`, l.`Context`, l.`App`
        FROM `SensitiveAccessSubjects` s
        INNER JOIN `SensitiveAccessLog` l ON l.`LogID` = s.`LogID`
        INNER JOIN `Persons` p ON p.`PersonID` = s.`PersonID` AND p.`UserID` = _UserID
        INNER JOIN `Clubs` cl ON cl.`ClubID` = l.`ClubID`
        WHERE s.`MemberID` IS NULL
        ORDER BY l.`LogID`;
    END IF;

    -- task 21, the coach register (not criminal-record data: in both copies): their own profile in each club and their
    -- proposals; the profiles they wrote for OTHER coaches and the proposals they decided (that they did, when)
    SELECT 'coachProfilesOfYours' AS _set, cp.`CoachProfileID`, cl.`ShortName` AS `Club`, cp.`Level`, cp.`InRegister`, cp.`RegisterNumber`,
        cp.`Pedagogical`, cp.`MentorName`, cp.`MentorLevel`, cp.`LicenceNumber`, cp.`LicenceValidUntil`, cp.`TrainingHours`, cp.`TrainingFrom`,
        cp.`HasContract`, cp.`ContractFrom`, cp.`BirthDate`, cp.`UpdatedAt`, cp.`UpdatedByName`
    FROM `CoachProfiles` cp INNER JOIN `Clubs` cl ON cl.`ClubID` = cp.`ClubID`
    WHERE cp.`UserID` = _UserID ORDER BY cp.`CoachProfileID`;
    SELECT 'coachProfilesUpdatedByYou' AS _set, cp.`CoachProfileID`, cl.`ShortName` AS `Club`, cp.`UpdatedAt`
    FROM `CoachProfiles` cp INNER JOIN `Clubs` cl ON cl.`ClubID` = cp.`ClubID`
    WHERE cp.`UpdatedByUserID` = _UserID AND NOT (cp.`UserID` <=> _UserID) ORDER BY cp.`CoachProfileID`;
    SELECT 'coachProposalsOfYours' AS _set, x.`ProposalID`, cl.`ShortName` AS `Club`, x.`Changes`, x.`Status`, x.`CreatedAt`, x.`DecidedAt`,
        x.`DecidedByName`, x.`Reason`
    FROM `CoachProposals` x INNER JOIN `Clubs` cl ON cl.`ClubID` = x.`ClubID`
    WHERE x.`UserID` = _UserID ORDER BY x.`ProposalID`;
    SELECT 'coachProposalsDecidedByYou' AS _set, x.`ProposalID`, cl.`ShortName` AS `Club`, x.`Status`, x.`DecidedAt`
    FROM `CoachProposals` x INNER JOIN `Clubs` cl ON cl.`ClubID` = x.`ClubID`
    WHERE x.`DecidedByUserID` = _UserID AND x.`UserID` <> _UserID ORDER BY x.`ProposalID`;

    -- task 22, the treasury: what they did as a club's treasurer or president -- the entries they typed or corrected, the
    -- attachments they added, the months they closed, the opening balances they set: that they did, and when (the amounts,
    -- partners and members are the club's books, not theirs). A treasury entry names a MEMBER only for a fee: the person's own
    -- payments are `paymentsOfYou` above.
    SELECT 'treasuryEntriesByYou' AS _set, e.`EntryID`, c.`ShortName` AS `Club`, e.`Kind`, e.`Source`,
        IF(e.`CreatedByUserID` = _UserID, e.`CreatedAt`, NULL) AS `MadeByYouAt`, IF(e.`UpdatedByUserID` = _UserID, e.`UpdatedAt`, NULL) AS `CorrectedByYouAt`
    FROM `TreasuryEntries` e INNER JOIN `Clubs` c ON c.`ClubID` = e.`ClubID`
    WHERE e.`CreatedByUserID` = _UserID OR e.`UpdatedByUserID` = _UserID ORDER BY e.`EntryID`;
    SELECT 'treasuryFilesByYou' AS _set, f.`FileID`, c.`ShortName` AS `Club`, f.`EntryID`, f.`FileName`, f.`CreatedAt`
    FROM `TreasuryFiles` f INNER JOIN `Clubs` c ON c.`ClubID` = f.`ClubID` WHERE f.`UploadedByUserID` = _UserID ORDER BY f.`FileID`;
    SELECT 'monthsClosedByYou' AS _set, c.`ShortName` AS `Club`, mc.`AccountID`, mc.`Month`, mc.`ClosedAt`
    FROM `MonthClosings` mc INNER JOIN `Clubs` c ON c.`ClubID` = mc.`ClubID` WHERE mc.`ClosedByUserID` = _UserID ORDER BY mc.`ClosedAt`, mc.`AccountID`;
    SELECT 'treasuryOpeningsByYou' AS _set, c.`ShortName` AS `Club`, a.`AccountID`, a.`Kind`, a.`UpdatedAt`
    FROM `TreasuryAccounts` a INNER JOIN `Clubs` c ON c.`ClubID` = a.`ClubID` WHERE a.`UpdatedByUserID` = _UserID ORDER BY a.`AccountID`;

    -- task 24, Glas kluba: the polls asked of them (one row per poll -- one answer per account) with, FOR A NAMED POLL, the options
    -- they chose; AN ANONYMOUS POLL'S CHOICE IS NOT STORED ANYWHERE, so there is nothing to give ('Anonymous' 1, `YourChoice` NULL).
    -- Our admin's copy (_ForStaff 1) does not carry the choices (an opinion on a club matter is the person's). The polls they asked
    -- or closed, and the decisions / scans they entered as a club's president or secretary: that they did, and when (the
    -- decisions' texts are the club's register, not theirs).
    SELECT 'pollsAskedOfYou' AS _set, p.`PollID`, c.`ShortName` AS `Club`, p.`Question`, p.`Anonymous`, p.`CreatedAt`, r.`AnsweredAt`,
        IF(p.`Anonymous` = 1 OR IFNULL(_ForStaff, 0) = 1, NULL,
           (SELECT GROUP_CONCAT(o.`Label` ORDER BY o.`Sort` SEPARATOR ' | ') FROM `PollAnswers` a INNER JOIN `PollOptions` o ON o.`OptionID` = a.`OptionID`
            WHERE a.`PollID` = p.`PollID` AND a.`UserID` = _UserID)) AS `YourChoice`
    FROM `PollRecipients` r INNER JOIN `Polls` p ON p.`PollID` = r.`PollID` INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
    WHERE r.`UserID` = _UserID ORDER BY p.`PollID`;
    SELECT 'pollsAskedByYou' AS _set, p.`PollID`, c.`ShortName` AS `Club`, p.`Question`, p.`CreatedAt`, p.`RecipientCount`,
        IF(p.`ClosedByUserID` = _UserID, p.`ClosedAt`, NULL) AS `ClosedByYouAt`
    FROM `Polls` p INNER JOIN `Clubs` c ON c.`ClubID` = p.`ClubID`
    WHERE p.`AuthorUserID` = _UserID OR p.`ClosedByUserID` = _UserID ORDER BY p.`PollID`;
    SELECT 'decisionsEnteredByYou' AS _set, d.`DecisionID`, c.`ShortName` AS `Club`, CONCAT(d.`Number`, '/', d.`Year`) AS `Number`, d.`Title`, d.`EnteredAt`
    FROM `Decisions` d INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID` WHERE d.`EnteredByUserID` = _UserID ORDER BY d.`DecisionID`;
    SELECT 'decisionFilesAddedByYou' AS _set, f.`FileID`, c.`ShortName` AS `Club`, f.`DecisionID`, f.`FileName`, f.`AddedAt`
    FROM `DecisionFiles` f INNER JOIN `Decisions` d ON d.`DecisionID` = f.`DecisionID` INNER JOIN `Clubs` c ON c.`ClubID` = d.`ClubID`
    WHERE f.`AddedByUserID` = _UserID ORDER BY f.`FileID`;
    -- task 25, the obligations list: the board's decisions they took (which kind, the status, when -- the line's subject is the
    -- club's record and is not named here); the lines ABOUT them as a coach or a person needing a check (the kind, the club, the
    -- status, the due day -- a criminal-record line only in their own copy); the changes of a club's name / address / president
    -- they made (that the registers must be told).
    SELECT 'obligationsDecidedByYou' AS _set, o.`ObligationID`, c.`ShortName` AS `Club`, o.`Kind`, o.`Status`, o.`DecidedAt`
    FROM `Obligations` o INNER JOIN `Clubs` c ON c.`ClubID` = o.`ClubID` WHERE o.`DecidedByUserID` = _UserID ORDER BY o.`ObligationID`;
    SELECT 'obligationsAboutYou' AS _set, o.`ObligationID`, c.`ShortName` AS `Club`, o.`Kind`, o.`Status`, o.`DueDate`, o.`FirstSeenOn`
    FROM `Obligations` o INNER JOIN `Clubs` c ON c.`ClubID` = o.`ClubID` INNER JOIN `ObligationKinds` k ON k.`Code` = o.`Kind`
    WHERE o.`UserID` = _UserID AND (IFNULL(_ForStaff, 0) = 0 OR k.`Sensitive` = '') ORDER BY o.`ObligationID`;
    SELECT 'clubRegisterChangesByYou' AS _set, x.`ChangeID`, c.`ShortName` AS `Club`, x.`Field`, x.`ChangedOn`
    FROM `ClubRegisterChanges` x INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID` WHERE x.`ByUserID` = _UserID ORDER BY x.`ChangeID`;

    -- task 26: the club exports they asked for as a president (what, when, how far it got -- never the file) and the requests to
    -- close a club they made or took back.
    SELECT 'clubExportsByYou' AS _set, x.`ExportID`, c.`ShortName` AS `Club`, x.`Kind`, x.`WithSensitive`, x.`Status`, x.`RequestedAt`, x.`ReadyAt`,
        x.`Downloads`
    FROM `ClubExports` x INNER JOIN `Clubs` c ON c.`ClubID` = x.`ClubID` WHERE x.`RequestedByUserID` = _UserID ORDER BY x.`ExportID`;
    SELECT 'clubClosuresByYou' AS _set, k.`ClosureID`, c.`ShortName` AS `Club`, k.`Status`, k.`Reason`, k.`AskedAt`,
        IF(k.`WithdrawnByUserID` = _UserID, k.`WithdrawnAt`, NULL) AS `WithdrawnByYouAt`, k.`ClosedAt`
    FROM `ClubClosures` k INNER JOIN `Clubs` c ON c.`ClubID` = k.`ClubID`
    WHERE k.`AskedByUserID` = _UserID OR k.`WithdrawnByUserID` = _UserID ORDER BY k.`ClosureID`;

    -- The members files they imported into a club as its president or secretary (task 09): that
    -- they did, and when -- the file's rows are the members' data, not theirs.
    SELECT 'memberImportsByYou' AS _set, ib.`BatchID`, c.`ShortName` AS `Club`, ib.`FileName`, ib.`Status`, ib.`CreatedAt`, ib.`AppliedAt`
    FROM `ImportBatches` ib INNER JOIN `Clubs` c ON c.`ClubID` = ib.`ClubID`
    WHERE ib.`ByUserID` = _UserID ORDER BY ib.`BatchID`;

    -- ---- alerts ----------------------------------------------------------------
    SELECT 'notificationsReceived' AS _set,
        n.`NotificationID`, n.`Type`, n.`RefID`, n.`Message`, n.`IsRead`, n.`IsDeleted`, n.`DateLC`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(n.`FromUserID` AS JSON)), 0) = 1
           AND n.`FromUserID` <> _UserID, NULL, n.`FromUserID`) AS `FromUserID`,
        IF(IFNULL(JSON_CONTAINS(mystaff, CAST(n.`FromUserID` AS JSON)), 0) = 1
           AND n.`FromUserID` <> _UserID, 1, 0) AS `FromStaff`
    FROM `Notifications` n WHERE n.`UserID` = _UserID ORDER BY n.`NotificationID`;

    -- Alerts they caused in other people's lists: the type and when, not the
    -- recipient's text, which is the recipient's.
    SELECT 'notificationsTriggered' AS _set, n.`NotificationID`, n.`Type`, n.`DateLC`
    FROM `Notifications` n WHERE n.`FromUserID` = _UserID AND n.`UserID` <> _UserID;

    -- Where their picture is. The image file itself is not attached.
    SELECT 'photos' AS _set, 'profilePicture' AS `Source`, u.`UserID` AS `RefID`, u.`ProfilePicture` AS `Url`
        FROM `Users` u WHERE u.`UserID` = _UserID AND IFNULL(u.`ProfilePicture`, '') <> ''
    UNION ALL
    SELECT 'photos', 'personPhoto', p.`PersonID`, p.`PhotoS3Key`
        FROM `Persons` p
        WHERE p.`PhotoS3Key` IS NOT NULL
          AND (p.`UserID` = _UserID OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = p.`PersonID`
                                               AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL AND g.`Level` = 'full'));

    -- What our staff did about this account (ver22_to_ver23 audit, busLine's
    -- adminActionsAboutYou). The action, its outcome and when -- never which member
    -- of staff (ActorUserID, ActorRole and RequestID are not exported). The rows are
    -- written with account ids only, never an address, so nothing needs blanking.
    -- The mails we sent this address (DB 29). The body as logged: one-shot links were
    -- stripped when the row was written, and the export file itself was never kept.
    SELECT 'mailLog' AS _set, ml.`MailLogID`, ml.`Kind`, ml.`ToMail`, ml.`Subject`, ml.`Sent`,
           ml.`BodyText`, ml.`Attachment`, ml.`DateLC`
    FROM `MailLog` ml WHERE ml.`UserID` = _UserID OR ml.`ToMail` = myemail
    ORDER BY ml.`MailLogID`;

    SELECT 'adminActionsAboutYou' AS _set, a.`AdminActionID`, a.`Action`, a.`Summary`, a.`Result`, a.`DateLC`
    FROM `AdminActions` a
    WHERE a.`TargetType` = 'user' AND a.`TargetID` = _UserID
    ORDER BY a.`AdminActionID`;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
