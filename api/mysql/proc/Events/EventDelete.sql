USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventDelete`;
DELIMITER $$
CREATE PROCEDURE `EventDelete`(
    IN _UserID  INT UNSIGNED,
    IN _EventID INT UNSIGNED
)
MyProc:BEGIN
    -- AN EVENT MADE BY MISTAKE, GONE (task 16): only while NOBODY HAS ANSWERED any of its occurrences (117714: cancel it
    -- instead, so the parents see why). Marked DeletedAt (never deleted: an erase and the audit trail keep their ids);
    -- every view leaves it out; its RSVP reminders are withdrawn. Nobody is notified. WHO: EventWriteCheck.
    -- Codes: 117702 | 117701 | 117003 | 117004 | 117714 | 117730 (an attendance sheet: task 17).
    -- Sets: event { EventID, ClubID }, watchers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('EventDelete: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT e.`ClubID` FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL), 0);
    IF myclub = 0 THEN
        SELECT 117702 AS exit_code; LEAVE MyProc;
    END IF;
    SET mygroups = IFNULL((SELECT JSON_ARRAYAGG(eg.`GroupID`) FROM `EventGroups` eg WHERE eg.`EventID` = _EventID), JSON_ARRAY());
    CALL `EventWriteCheck`(_UserID, myclub, mygroups, mycode);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 117702, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `EventReplies` r WHERE r.`EventID` = _EventID) THEN
        SELECT 117714 AS exit_code; LEAVE MyProc;
    END IF;
    -- task 17: a sheet is never deleted, so neither is an event that has one (117730: cancel it)
    IF EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`EventID` = _EventID) THEN
        SELECT 117730 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `Events` SET `DeletedAt` = NOW(), `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
    CALL `EventRemindersDrop`(_EventID, '1000-01-01', '9999-12-31');
    COMMIT;
    SELECT 'event' AS _set, _EventID AS `EventID`, myclub AS `ClubID`;
    CALL `EventWatchersSelect`(_EventID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
