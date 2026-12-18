USE `naTerenu`;
DROP PROCEDURE IF EXISTS `PollClose`;
DELIMITER $$
CREATE PROCEDURE `PollClose`(
    IN _UserID INT UNSIGNED,
    IN _PollID INT UNSIGNED
)
MyProc:BEGIN
    -- CLOSE A POLL BEFORE ITS TIME (task 24): its author (still asking in the club), the president or the secretary (PollAccess's
    -- manager; a recipient alone 117967, anybody else 117966 -- both 403s). The status guard (ClubWriteCheck). Twice = once
    -- (`Already` 1, also when its time has passed). From then on nobody answers (117968) and every recipient sees the counts.
    -- Sets: poll { PollID, ClubID, Already, ClosedAt }, watchers [{ UserID }] (the recipients: the API tells each one's room).
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myrec, mymgr, myclosed TINYINT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    CALL `PollAccess`(_UserID, _PollID, myclub, myrec, mymgr, myclosed);
    IF myclub = 0 OR (myrec = 0 AND mymgr = 0) THEN
        SELECT 117966 AS exit_code; LEAVE MyProc;
    END IF;
    IF mymgr = 0 THEN
        SELECT 117967 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myclosed = 0 THEN
        SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
        UPDATE `Polls` p SET p.`ClosedAt` = UTC_TIMESTAMP(), p.`ClosedByUserID` = _UserID, p.`ClosedByName` = IFNULL(myname, '')
            WHERE p.`PollID` = _PollID AND p.`ClosedAt` IS NULL;
    END IF;
    SELECT 'poll' AS _set, p.`PollID`, p.`ClubID`, myclosed AS `Already`,
           DATE_FORMAT(IFNULL(p.`ClosedAt`, p.`ClosesAt`), '%Y-%m-%dT%H:%i:%sZ') AS `ClosedAt`
        FROM `Polls` p WHERE p.`PollID` = _PollID;
    SELECT 'watchers' AS _set, r.`UserID` FROM `PollRecipients` r WHERE r.`PollID` = _PollID AND r.`UserID` IS NOT NULL;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
