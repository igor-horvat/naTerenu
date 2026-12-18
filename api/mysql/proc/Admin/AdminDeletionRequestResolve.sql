USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminDeletionRequestResolve`;
DELIMITER $$
CREATE PROCEDURE `AdminDeletionRequestResolve`(
    IN _ActorUserID INT UNSIGNED,       -- caller; MUST be staff (Users.Role 0 or 1)
    IN _RequestID   INT UNSIGNED,
    IN _Status      TINYINT UNSIGNED,   -- 2 = refused | 3 = closed without erasing
    IN _Note        VARCHAR(500)        -- why; goes on the row and into the audit
)
MyProc:BEGIN
    -- Closes a deletion request WITHOUT erasing anything. Staff only (Role <= 1).
    -- busLine's proc (ver13_to_ver14).
    --
    -- Status 1 (erased) is deliberately NOT settable here, and that is the whole
    -- point of the restriction: only AdminUserErase, having actually done the
    -- work, may mark a request erased. A resolve that could write 1 would let the
    -- queue claim a compliance obligation was met when nothing was touched --
    -- which is a worse outcome than an overdue request, because it stops anybody
    -- looking.
    --
    -- Refusing is a legal position (a retention obligation, a suspected
    -- impersonation, an unresolved dispute) and needs to be defensible, which is
    -- why the note is required. The user is not notified by this.
    --
    -- Exit codes: 0 ok | 115651 caller is not staff | 115652 no open
    --             request with that id | 115653 status not settable here.
    -- Returns data[0] = { RequestID, Status }, data[1] = exit_code.

    DECLARE mymessage VARCHAR(50) DEFAULT "0 - Ok";
    DECLARE mycode INT DEFAULT 0;

    DECLARE myactorrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE myexists    INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO myactorrole
        FROM Users WHERE `UserID` = _ActorUserID AND `Activity` = 1
        LIMIT 1;
    -- Role 0 and 1 are staff, the same `> 1` boundary every admin proc uses. The
    -- check stays although the route is @Roles('admin'): the proc must not trust
    -- its caller.
    IF myactorrole IS NULL OR myactorrole > 1
    THEN
        SET mycode = 115651, mymessage = "115651=Samo administrator.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _Status IS NULL OR _Status NOT IN (2, 3)
    THEN
        SET mycode = 115653, mymessage = "115653=Nedopusteni status.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SELECT COUNT(*) INTO myexists
        FROM DataDeletionRequests WHERE `RequestID` = _RequestID AND `Status` = 0;
    IF myexists = 0
    THEN
        SET mycode = 115652, mymessage = "115652=Nema otvorenog zahtjeva.";
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE DataDeletionRequests
        SET `Status` = _Status,
            `ProcessedByUserID` = _ActorUserID,
            `ProcessedAt` = NOW(),
            `ProcessedNote` = COALESCE(_Note, '')
        WHERE `RequestID` = _RequestID;

    SELECT _RequestID AS RequestID, _Status AS Status;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
