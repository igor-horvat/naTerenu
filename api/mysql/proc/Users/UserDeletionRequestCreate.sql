USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserDeletionRequestCreate`;
DELIMITER $$
CREATE PROCEDURE `UserDeletionRequestCreate`(
    IN _UserID INT UNSIGNED,
    IN _Reason VARCHAR(500),    -- optional free text; a reason is never a condition
    IN _Source VARCHAR(20)      -- 'app' | 'email' | 'console'
)
MyProc:BEGIN
    -- Files a "delete my account" request. DELETES NOTHING.
    --
    -- busLine's proc, with the "hand it over first" rule ported from weAndMe and moved from the family's owner
    -- to a club's president. A coach, a treasurer, a parent may ask: the club keeps going
    -- (AdminUserErase), and the club's records are never deleted with an account (PLAN §5.12).
    -- The erasure itself is done by staff inside the 30 days the
    -- request promises; Apple 5.1.1(v) requires the request to start in the app,
    -- not to complete there.
    --
    -- A SECOND REQUEST WHILE ONE IS OPEN IS NOT AN ERROR. It returns the request
    -- already open with AlreadyOpen = 1, so the 30 days keep running from the
    -- FIRST time they asked. That is why the table has no UNIQUE key on
    -- (UserID, Status): request, withdraw and request again are all legitimate.
    --
    -- WHO CANNOT ASK -- the accounts AdminUserErase would refuse, because a request
    -- nobody can carry out is a 30-day promise we would break:
    --   * staff (Role 0 / 1), 115613: demoted first.
    --   * THE LAST PRESIDENT OF A CLUB THAT IS NOT CLOSED, 115614: a club always has its
    --     zastupnik -- they give the role to the next president first (or the club closes).
    -- The app hides the button for them -- UserDeletionRequestGet's BlockedCode is
    -- the same tests, and AdminUserErase makes them again.
    --
    -- Exit codes: 0 ok | 115611 no such user | 115612 already erased
    --           | 115613 staff account | 115614 the last president of a club.
    -- Returns data[0] = { RequestID, RequestedAt, Status, DueAt, Email, AlreadyOpen }.

    DECLARE mycode    INT DEFAULT 0;
    DECLARE myexists  INT UNSIGNED DEFAULT 0;
    DECLARE myemail   VARCHAR(100) DEFAULT NULL;
    DECLARE myrole    TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mydeleted DATETIME DEFAULT NULL;
    DECLARE myopenid  INT UNSIGNED DEFAULT NULL;
    DECLARE mynewid   INT UNSIGNED DEFAULT 0;

    SELECT COUNT(*), MAX(`Email`), MAX(`Role`), MAX(`DeletedAt`) INTO myexists, myemail, myrole, mydeleted
        FROM `Users` WHERE `UserID` = _UserID;
    IF myexists = 0 THEN
        SET mycode = 115611;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF mydeleted IS NOT NULL THEN
        SET mycode = 115612;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF myrole < 2 THEN
        SET mycode = 115613;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF EXISTS (SELECT 1 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
               WHERE r.`UserID` = _UserID AND r.`Role` = 'president' AND r.`Active` = 1 AND c.`Status` <> 'closed'
                 AND NOT EXISTS (SELECT 1 FROM `ClubRoles` o WHERE o.`ClubID` = r.`ClubID` AND o.`Role` = 'president'
                                 AND o.`Active` = 1 AND o.`UserID` <> _UserID)) THEN
        SET mycode = 115614;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT `RequestID` INTO myopenid
        FROM `DataDeletionRequests`
        WHERE `UserID` = _UserID AND `Status` = 0
        ORDER BY `RequestID` ASC
        LIMIT 1;

    IF myopenid IS NOT NULL THEN
        SELECT
            d.`RequestID`, d.`RequestedAt`, d.`Status`,
            DATE_ADD(d.`RequestedAt`, INTERVAL 30 DAY) AS `DueAt`,
            myemail AS `Email`,
            1 AS `AlreadyOpen`
        FROM `DataDeletionRequests` d WHERE d.`RequestID` = myopenid;

        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    INSERT INTO `DataDeletionRequests` (`UserID`, `RequestedAt`, `Reason`, `Source`, `Status`)
    VALUES (_UserID, NOW(), COALESCE(_Reason, ''),
            IF(_Source IN ('app', 'email', 'console'), _Source, 'app'), 0);

    SET mynewid = LAST_INSERT_ID();

    SELECT
        d.`RequestID`, d.`RequestedAt`, d.`Status`,
        DATE_ADD(d.`RequestedAt`, INTERVAL 30 DAY) AS `DueAt`,
        myemail AS `Email`,
        0 AS `AlreadyOpen`
    FROM `DataDeletionRequests` d WHERE d.`RequestID` = mynewid;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
