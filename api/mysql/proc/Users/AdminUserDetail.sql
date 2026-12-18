USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminUserDetail`;
DELIMITER $$
CREATE PROCEDURE `AdminUserDetail`(
    IN _ActorUserID  INT UNSIGNED,      -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _TargetUserID INT UNSIGNED       -- the account being inspected
)
MyProc:BEGIN
    -- ADMIN ONLY. Everything about one account, in one call (busLine's AdminUserDetail,
    -- trimmed to the platform tables). The console's user screen would
    -- otherwise need a dozen round trips, most of them to endpoints scoped to "the
    -- calling user" that an admin cannot point at somebody else.
    --
    -- Never selects Password / Salt / PassUuid, nor a push token or
    -- a session jti in full -- same rule as AdminUsersList.
    --
    -- Exit codes: 0 ok | 115203 caller is not an admin | 115204 no such user.
    --
    -- Every result set NAMES ITSELF in a constant `_set` column and the API reads them
    -- by name (pickSet / pickRow), never by position: an empty set is dropped from
    -- `data`, and half of these are legitimately empty.
    --
    -- Sets: core, settings, devices, sessions, pushtokens, deletion, consents,
    --       clubs (every club role row), children (the account's guardian links), logins,
    --       counters -- then exit_code.

    DECLARE mycode INT DEFAULT 0;
    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE myexists    INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO myactorrole
        FROM Users WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- Any Activity, any Role, erased too: a disabled, unverified or erased account is
    -- exactly the kind an admin comes here to look at.
    SELECT COUNT(*) INTO myexists FROM Users WHERE `UserID` = _TargetUserID;
    IF myexists = 0
    THEN
        SET mycode = 115204;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    -- ── core ────────────────────────────────────────────────────────────────
    SELECT
        'core' AS _set,
        u.`UserID`, u.`Email`, u.`Phone`, u.`Name`, u.`Surname`,
        u.`Activity`, u.`Role`,
        u.`RetryNr`,                        -- > 10 refuses sign-in outright (100203)
        u.`LangID`, u.`ThemeID`, u.`Timezone`, u.`Perm`,
        u.`FirstDate`, u.`LastDate`, u.`ExpireDate`,
        -- Non-NULL = an anonymised tombstone (AdminUserErase), never "inactive".
        u.`DeletedAt`,
        (u.`ProfilePicture` IS NOT NULL AND u.`ProfilePicture` <> '') AS HasAvatar,
        u.`CreatedAt`
    FROM Users u
    WHERE u.`UserID` = _TargetUserID
    LIMIT 1;

    -- ── settings ────────────────────────────────────────────────────────────
    -- `SELECT *` on purpose: UserSettings grows a column per feature, and a read-only
    -- viewer that lists them by hand goes stale on every migration.
    SELECT 'settings' AS _set, s.* FROM UserSettings s WHERE s.`UserID` = _TargetUserID LIMIT 1;

    -- ── devices ─────────────────────────────────────────────────────────────
    SELECT
        'devices' AS _set,
        d.`UserDeviceID`, d.`DeviceID`, d.`Logins`, d.`DeviceInfo`, d.`AppVersion`, d.`AppName`,
        d.`DateLC` AS FirstSeen,
        d.`DateUP` AS LastSeen,
        (SELECT MAX(l.`DateLC`) FROM UserLogins l WHERE l.`UserDeviceID` = d.`UserDeviceID`) AS LastLoginAt
    FROM UserDevices d
    WHERE d.`UserID` = _TargetUserID
    ORDER BY d.`DateUP` DESC
    LIMIT 50;

    -- ── sessions (DB 21) ────────────────────────────────────────────────────
    -- Live first. The jti is a bearer-token id: only a prefix, to tell rows apart.
    SELECT
        'sessions' AS _set,
        se.`SessionID`, se.`DeviceID`, se.`AppName`, se.`AppVersion`,
        se.`IssuedAt`, se.`ExpiresAt`, se.`RevokedAt`, se.`RevokedByUserID`,
        (se.`RevokedAt` IS NULL AND se.`ExpiresAt` > NOW()) AS IsLive,
        CONCAT(LEFT(se.`Jti`, 8), '…') AS JtiPrefix
    FROM UserSessions se
    WHERE se.`UserID` = _TargetUserID
    ORDER BY (se.`RevokedAt` IS NULL AND se.`ExpiresAt` > NOW()) DESC, se.`IssuedAt` DESC
    LIMIT 30;

    -- ── push tokens ─────────────────────────────────────────────────────────
    -- Push is in the attic (2026-10-10), so normally empty. The token is a credential
    -- for sending to that device: a prefix only.
    SELECT
        'pushtokens' AS _set,
        t.`UserDeviceTokenID`, t.`Platform`, t.`DeviceID`, t.`AppVersion`, t.`LastSeenLC`, t.`DateLC`,
        CONCAT(LEFT(t.`PushToken`, 12), '…') AS PushTokenPrefix
    FROM UserDeviceTokens t
    WHERE t.`UserID` = _TargetUserID
    ORDER BY t.`LastSeenLC` DESC
    LIMIT 20;

    -- ── deletion requests ───────────────────────────────────────────────────
    SELECT
        'deletion' AS _set,
        r.`RequestID`, r.`RequestedAt`, r.`Source`, r.`Status`, r.`ExportedAt`,
        r.`ProcessedAt`, r.`ProcessedNote`, r.`ProcessedByUserID`
    FROM DataDeletionRequests r
    WHERE r.`UserID` = _TargetUserID
    ORDER BY r.`RequestID` DESC
    LIMIT 10;

    -- ── consents (DB 22, append-only) ───────────────────────────────────────
    SELECT
        'consents' AS _set,
        c.`ConsentID`, c.`DocType`, c.`DocVersion`, c.`AcceptedAt`, c.`Source`, c.`AppName`, c.`Locale`
    FROM UserConsents c
    WHERE c.`UserID` = _TargetUserID
    ORDER BY c.`AcceptedAt` DESC
    LIMIT 20;

    -- ── clubs: every club role row (a role per (user, club), several per club) ──
    SELECT
        'clubs' AS _set,
        r.`ClubRoleID`, r.`ClubID`, c.`ShortName` AS ClubName, c.`Status` AS ClubStatus,
        r.`Role`, r.`Active`, r.`FromDate`, r.`ToDate`
    FROM ClubRoles r
    INNER JOIN Clubs c ON c.`ClubID` = r.`ClubID`
    WHERE r.`UserID` = _TargetUserID
    ORDER BY c.`ShortName`, r.`ClubRoleID`;

    -- ── children: the account's guardian links (the child's name and year only: our admin
    --    sees who is tied to whom, to carry out a written request -- AdminGuardiansOfUser) ──
    SELECT
        'children' AS _set,
        g.`GuardianID`, p.`PersonID`, p.`Name`, p.`Surname`, YEAR(p.`BirthDate`) AS BirthYear,
        g.`Relation`, g.`Level`, g.`CreatedAt`, g.`EndedAt`
    FROM Guardians g
    INNER JOIN Persons p ON p.`PersonID` = g.`ChildPersonID`
    WHERE g.`AdultUserID` = _TargetUserID
    ORDER BY g.`EndedAt` IS NOT NULL, p.`Name`, g.`GuardianID`;

    -- ── logins ──────────────────────────────────────────────────────────────
    SELECT
        'logins' AS _set,
        l.`UserLoginID`, l.`AppName`, l.`AppVersion`, l.`DateLC`, d.`DeviceID`
    FROM UserLogins l
    INNER JOIN UserDevices d ON d.`UserDeviceID` = l.`UserDeviceID`
    WHERE d.`UserID` = _TargetUserID
    ORDER BY l.`UserLoginID` DESC
    LIMIT 20;

    -- ── counters ────────────────────────────────────────────────────────────
    SELECT
        'counters' AS _set,
        (SELECT COUNT(*) FROM Notifications n WHERE n.`UserID` = _TargetUserID AND n.`IsDeleted` = 0) AS Alerts,
        (SELECT COUNT(*) FROM Notifications n
            WHERE n.`UserID` = _TargetUserID AND n.`IsDeleted` = 0 AND n.`IsRead` = 0)                AS AlertsUnread,
        (SELECT COUNT(*) FROM UserSessions x
            WHERE x.`UserID` = _TargetUserID AND x.`RevokedAt` IS NULL AND x.`ExpiresAt` > NOW())     AS LiveSessions;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
