USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminUsersList`;
DELIMITER $$
CREATE PROCEDURE `AdminUsersList`(
    IN _ActorUserID INT UNSIGNED,       -- caller; MUST be a platform admin (Users.Role <= 1)
    IN _Query       VARCHAR(100),       -- '' = no filter. Matches Email / Name / Surname.
    IN _Limit       INT UNSIGNED,       -- page size; clamped to 1..200
    IN _Offset      INT UNSIGNED        -- rows to skip
)
MyProc:BEGIN
    -- ADMIN ONLY. Platform-wide user list for the naTerenuSrv admin console.
    --
    -- Returns every user (any Activity, any Role); an empty _Query means "all",
    -- and it is paged.
    --
    -- Never selects Password / Salt / PassUuid.
    --
    -- Exit codes: 0 ok | 115202 caller is not an admin.
    -- Returns data[0] = page rows, data[1] = { TotalCount }, data[2] = exit_code.

    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE mylimit  INT UNSIGNED DEFAULT 50;
    DECLARE myoffset INT UNSIGNED DEFAULT 0;
    DECLARE mylike   VARCHAR(102) DEFAULT '%';

    -- Role 0 = admin, 1 = admin-area login, 2 = regular user (docs/ROLEGUIDE.md).
    SELECT `Role` INTO myactorrole
        FROM Users WHERE `UserID` = _ActorUserID AND `Activity` = 1
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        -- mymessage is VARCHAR(50) — keep it short; the user-facing Croatian text
        -- lives in ErrorCodeService, keyed by this code.
        SET mycode = 115202, mymessage = "115202=Nije administrator.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mylimit  = LEAST(GREATEST(COALESCE(_Limit, 50), 1), 200);
    SET myoffset = COALESCE(_Offset, 0);
    SET mylike   = CONCAT('%', COALESCE(_Query, ''), '%');

    SELECT
        u.`UserID`,
        u.`Email`,
        u.`Name`,
        u.`Surname`,
        u.`Activity`,
        u.`Role`,
        u.`LangID`,
        u.`ThemeID`,
        u.`FirstDate`,
        u.`LastDate`,
        -- Set = an erased account (AdminUserErase): an anonymised tombstone, never
        -- an "inactive" one to reactivate.
        u.`DeletedAt`,
        u.`CreatedAt`,
        -- In how many clubs the account has a club role, and to how many children it is tied.
        (SELECT COUNT(DISTINCT r.`ClubID`) FROM ClubRoles r WHERE r.`UserID` = u.`UserID` AND r.`Active` = 1) AS ClubCount,
        (SELECT COUNT(*) FROM Guardians g WHERE g.`AdultUserID` = u.`UserID` AND g.`EndedAt` IS NULL) AS ChildCount
    FROM Users u
    WHERE
        COALESCE(_Query, '') = ''
        OR u.`Email`   LIKE mylike
        OR u.`Name`    LIKE mylike
        OR u.`Surname` LIKE mylike
    ORDER BY u.`UserID` DESC
    LIMIT mylimit OFFSET myoffset;

    SELECT COUNT(*) AS TotalCount
    FROM Users u
    WHERE
        COALESCE(_Query, '') = ''
        OR u.`Email`   LIKE mylike
        OR u.`Name`    LIKE mylike
        OR u.`Surname` LIKE mylike;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
