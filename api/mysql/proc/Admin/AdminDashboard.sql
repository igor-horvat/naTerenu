USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminDashboard`;
DELIMITER $$
CREATE PROCEDURE `AdminDashboard`(
    IN _ActorUserID INT UNSIGNED
)
MyProc:BEGIN
    -- ADMIN ONLY. The console's Home in one call (busLine's AdminDashboard): one row of
    -- platform counters, and the queue of things waiting for a person, most urgent
    -- first, with the club counters (clubs by status, people with a club role, persons,
    -- guardian links, invitations, contracts).
    --
    -- Sign-ups are counted from Users.CreatedAt (set on every Users row, whoever made it:
    -- a sign-up, an invitation accepted without a session, the seed). Erased accounts
    -- count too: they did sign up.
    --
    -- Sets: kpi (one row), attention (0..n) -- then exit_code. Exit 115203 not an admin.

    DECLARE mycode INT DEFAULT 0;
    DECLARE myrole TINYINT UNSIGNED DEFAULT NULL;
    SELECT `Role` INTO myrole FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1 AND `DeletedAt` IS NULL LIMIT 1;
    IF myrole IS NULL OR myrole > 1 THEN
        SET mycode = 115203;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT
        'kpi' AS _set,
        (SELECT COUNT(*) FROM Users WHERE `DeletedAt` IS NULL)                          AS UsersTotal,
        (SELECT COUNT(*) FROM Users WHERE `DeletedAt` IS NULL AND `Activity` = 1)        AS UsersActive,
        (SELECT COUNT(*) FROM Users WHERE `DeletedAt` IS NULL AND `Activity` <> 1)       AS UsersUnverified,
        (SELECT COUNT(*) FROM Users WHERE `DeletedAt` IS NOT NULL)                       AS UsersErased,
        (SELECT COUNT(*) FROM Users WHERE `DeletedAt` IS NULL AND `Role` <= 1)           AS Staff,
        (SELECT COUNT(*) FROM Users WHERE `CreatedAt` >= NOW() - INTERVAL 7 DAY)         AS Signups7d,
        (SELECT COUNT(*) FROM Users WHERE `CreatedAt` >= NOW() - INTERVAL 30 DAY)        AS Signups30d,
        (SELECT COUNT(DISTINCT d.`UserID`) FROM UserLogins l
            INNER JOIN UserDevices d ON d.`UserDeviceID` = l.`UserDeviceID`
            WHERE l.`DateLC` >= NOW() - INTERVAL 7 DAY)                                  AS SignedIn7d,
        (SELECT COUNT(*) FROM UserSessions
            WHERE `RevokedAt` IS NULL AND `ExpiresAt` > NOW())                           AS LiveSessions,
        (SELECT COUNT(*) FROM Clubs WHERE `Status` = 'requested')                        AS ClubsRequested,
        (SELECT COUNT(*) FROM Clubs WHERE `Status` = 'setup')                            AS ClubsSetup,
        (SELECT COUNT(*) FROM Clubs WHERE `Status` = 'active')                           AS ClubsActive,
        (SELECT COUNT(*) FROM Clubs WHERE `Status` = 'paused')                           AS ClubsPaused,
        (SELECT COUNT(*) FROM Clubs WHERE `Status` = 'closed')                           AS ClubsClosed,
        (SELECT COUNT(DISTINCT `UserID`) FROM ClubRoles WHERE `Active` = 1)              AS ClubStaffPeople,
        (SELECT COUNT(*) FROM Persons WHERE `UserID` IS NULL)                            AS Children,
        (SELECT COUNT(*) FROM Guardians WHERE `EndedAt` IS NULL)                         AS GuardianLinks,
        (SELECT COUNT(*) FROM Invites WHERE `Status` = 'pending' AND `ExpiresAt` > NOW()) AS InvitesPending,
        (SELECT COUNT(*) FROM GuardianInvites WHERE `Status` = 'pending' AND `ExpiresAt` > NOW()) AS GuardianInvitesPending,
        (SELECT COUNT(*) FROM ClubContracts WHERE `Status` = 'signed')                   AS ContractsSigned,
        (SELECT COUNT(*) FROM DataDeletionRequests WHERE `Status` = 0)                   AS DeletionOpen,
        (SELECT COUNT(*) FROM Notifications WHERE `DateLC` >= NOW() - INTERVAL 1 DAY)    AS Alerts24h,
        (SELECT COUNT(*) FROM UserDeviceTokens)                                          AS PushTokens,
        (SELECT `ConfigValue` FROM AppConfig WHERE `ConfigKey` = 'maintenance_enabled' LIMIT 1) AS MaintenanceEnabled;

    -- ── attention: Severity 1 = act now, 2 = soon, 3 = look ─────────────────
    -- Title and Detail are English, for a reader of the raw answer. The console words each
    -- Kind itself (hr + en) from RefID (the row's id), N (a count), Subject (a name or an
    -- address) and Note (a code or a date), and shows Title / Detail only for a Kind it
    -- does not know.
    SELECT * FROM (
        -- The privacy policy promises deletion within 30 days.
        SELECT 'attention' AS _set,
               IF(DATEDIFF(NOW(), r.`RequestedAt`) >= 30, 1, 2) AS Severity,
               'deletion' AS Kind,
               CONCAT('Deletion request #', r.`RequestID`, ' is ', DATEDIFF(NOW(), r.`RequestedAt`), ' days old') AS Title,
               COALESCE(u.`Email`, CONCAT('#', r.`UserID`)) AS Detail,
               '/deletion-requests' AS Link,
               r.`RequestedAt` AS Since,
               r.`RequestID` AS RefID,
               DATEDIFF(NOW(), r.`RequestedAt`) AS N,
               COALESCE(u.`Email`, '') AS Subject,
               '' AS Note
        FROM DataDeletionRequests r
        LEFT JOIN Users u ON u.`UserID` = r.`UserID`
        WHERE r.`Status` = 0 AND r.`RequestedAt` <= NOW() - INTERVAL 23 DAY
        UNION ALL
        -- Over 10 wrong passwords: refused at sign-in until somebody clears it.
        SELECT 'attention', 2, 'locked',
               CONCAT('Sign-in locked: ', u.`Email`),
               CONCAT(u.`RetryNr`, ' failed sign-ins — clear it on their screen once it is really them'),
               CONCAT('/users/', u.`UserID`), u.`LastDate`,
               u.`UserID`, u.`RetryNr`, u.`Email`, ''
        FROM Users u
        WHERE u.`DeletedAt` IS NULL AND u.`RetryNr` > 10
        UNION ALL
        -- A paused club is read-only for its board (PLAN §1.4): somebody has to look.
        SELECT 'attention', 1, 'club',
               CONCAT('Club paused: ', c.`ShortName`),
               c.`LegalName`,
               CONCAT('/admin/clubs/', c.`ClubID`), c.`StatusAt`,
               c.`ClubID`, 0, c.`ShortName`, ''
        FROM Clubs c
        WHERE c.`Status` = 'paused'
        UNION ALL
        -- A club that sends to parents without a signed data processing agreement (PLAN §3.1 step 3).
        SELECT 'attention', 2, 'contract',
               CONCAT('No signed DPA: ', c.`ShortName`),
               c.`LegalName`,
               CONCAT('/admin/clubs/', c.`ClubID`), c.`StatusAt`,
               c.`ClubID`, 0, c.`ShortName`, ''
        FROM Clubs c
        WHERE c.`Status` = 'active'
          AND NOT EXISTS (SELECT 1 FROM ClubContracts k WHERE k.`ClubID` = c.`ClubID` AND k.`Kind` = 'dpa' AND k.`Status` = 'signed')
    ) a
    ORDER BY a.Severity, a.Since
    LIMIT 100;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
