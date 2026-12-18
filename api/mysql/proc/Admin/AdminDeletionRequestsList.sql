USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminDeletionRequestsList`;
DELIMITER $$
CREATE PROCEDURE `AdminDeletionRequestsList`(
    IN _ActorUserID INT UNSIGNED,       -- caller; MUST be staff (Users.Role <= 1)
    IN _Status      TINYINT UNSIGNED,   -- 0 open | 1 erased | 2 refused | 3 withdrawn | 255 = any
    IN _Limit       INT UNSIGNED,
    IN _Offset      INT UNSIGNED
)
MyProc:BEGIN
    -- The account-deletion queue for the console (busLine's proc, ver13_to_ver14).
    -- Oldest OPEN request first, because the 30 days run from RequestedAt.
    --
    -- Each row carries what decides whether the erase can run at all -- ExportedAt and
    -- the target's role -- so the console can name the blocker before anybody presses
    -- Erase.
    --
    -- Exit codes: 0 ok | 115631 caller is not staff.
    -- Returns data[0] = rows, data[1] = { TotalCount }.
    DECLARE mycode      INT DEFAULT 0;
    DECLARE myactorrole TINYINT UNSIGNED DEFAULT NULL;
    DECLARE mylimit     INT UNSIGNED DEFAULT 50;
    DECLARE myoffset    INT UNSIGNED DEFAULT 0;

    SELECT `Role` INTO myactorrole
        FROM `Users` WHERE `UserID` = _ActorUserID AND `Activity` = 1
        LIMIT 1;
    IF myactorrole IS NULL OR myactorrole > 1 THEN
        SET mycode = 115631;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    SET mylimit  = IF(_Limit IS NULL OR _Limit = 0, 50, LEAST(_Limit, 200));
    SET myoffset = COALESCE(_Offset, 0);

    SELECT
        d.`RequestID`,
        d.`UserID`,
        u.`Email`,
        u.`Name`,
        u.`Surname`,
        u.`DeletedAt`,
        d.`RequestedAt`,
        d.`Reason`,
        d.`Source`,
        d.`Status`,
        d.`ExportedAt`,
        d.`ProcessedByUserID`,
        pu.`Email` AS `ProcessedByEmail`,
        d.`ProcessedAt`,
        d.`ProcessedNote`,
        DATEDIFF(NOW(), d.`RequestedAt`)           AS `AgeDays`,
        DATE_ADD(d.`RequestedAt`, INTERVAL 30 DAY) AS `DueAt`,
        u.`Role` AS `TargetRole`
    FROM `DataDeletionRequests` d
    INNER JOIN `Users` u  ON u.`UserID` = d.`UserID`
    LEFT  JOIN `Users` pu ON pu.`UserID` = d.`ProcessedByUserID`
    WHERE (_Status = 255 OR d.`Status` = _Status)
    ORDER BY (d.`Status` = 0) DESC, d.`RequestedAt` ASC
    LIMIT mylimit OFFSET myoffset;

    SELECT COUNT(*) AS TotalCount
        FROM `DataDeletionRequests` d
        WHERE (_Status = 255 OR d.`Status` = _Status);

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
