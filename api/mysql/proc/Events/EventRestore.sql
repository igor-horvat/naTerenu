USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventRestore`;
DELIMITER $$
CREATE PROCEDURE `EventRestore`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _Scope     VARCHAR(10),     -- one | all
    IN _OccurDate DATE             -- the occurrence for 'one'
)
MyProc:BEGIN
    -- A CANCELLATION TAKEN BACK (task 16: the coach tapped the wrong training): one occurrence of a series, or the whole
    -- event (a cancelled "this and the following" is its own event: 'all' on it). The group hears it at once ("Ipak se
    -- održava: …", EventNotify 'restored'); the hourly run queues the RSVP reminders again. WHO: EventWriteCheck.
    -- Codes: 117702 | 117701 | 117003 | 117004 | 117707 | 117716 not cancelled | 117717 a bad scope.
    -- Sets: event { EventID, ClubID, Scope }, alerts, mails, notice, watchers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mystart, mycancelled DATETIME DEFAULT NULL;
    DECLARE myrepeat TINYINT UNSIGNED DEFAULT 0;
    DECLARE myuntil, mytoday DATE DEFAULT NULL;
    DECLARE myscope VARCHAR(10) DEFAULT '';
    DECLARE mygroups JSON DEFAULT NULL;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('EventRestore: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT e.`ClubID`, e.`StartLocal`, e.`RepeatDays`, e.`RepeatUntil`, e.`CancelledAt` INTO myclub, mystart, myrepeat, myuntil, mycancelled
        FROM `Events` e WHERE e.`EventID` = _EventID AND e.`DeletedAt` IS NULL LIMIT 1;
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
    SET myscope = IFNULL(_Scope, '');
    IF myscope NOT IN ('one', 'all') THEN
        SELECT 117717 AS exit_code; LEAVE MyProc;
    END IF;
    IF myrepeat = 0 OR mycancelled IS NOT NULL THEN
        SET myscope = 'all';
    END IF;
    SET mytoday = DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    IF myscope = 'one' THEN
        IF _OccurDate IS NULL OR _OccurDate < DATE(mystart) OR _OccurDate > myuntil OR (myrepeat & (1 << WEEKDAY(_OccurDate))) = 0 THEN
            SELECT 117707 AS exit_code; LEAVE MyProc;
        END IF;
        IF NOT EXISTS (SELECT 1 FROM `EventExceptions` x WHERE x.`EventID` = _EventID AND x.`OccurDate` = _OccurDate AND x.`Cancelled` = 1) THEN
            SELECT 117716 AS exit_code; LEAVE MyProc;
        END IF;
    ELSEIF mycancelled IS NULL THEN
        SELECT 117716 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    IF myscope = 'one' THEN
        UPDATE `EventExceptions` SET `Cancelled` = 0, `CancelReason` = '', `ChangedByUserID` = _UserID, `ChangedAt` = NOW()
            WHERE `EventID` = _EventID AND `OccurDate` = _OccurDate;
        DELETE FROM `EventExceptions`
            WHERE `EventID` = _EventID AND `OccurDate` = _OccurDate AND `Cancelled` = 0 AND `StartLocal` IS NULL AND `PlaceSet` = 0 AND `Note` IS NULL;
        UPDATE `Events` SET `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW() WHERE `EventID` = _EventID;
        CALL `EventNotify`(_EventID, _OccurDate, _OccurDate - INTERVAL 7 DAY, _OccurDate + INTERVAL 7 DAY, _UserID, 'restored', 0, '');
    ELSE
        UPDATE `Events` SET `CancelledAt` = NULL, `CancelReason` = '', `CancelledByUserID` = NULL, `UpdatedByUserID` = _UserID, `UpdatedAt` = NOW()
            WHERE `EventID` = _EventID;
        CALL `EventNotify`(_EventID, NULL, mytoday, mytoday + INTERVAL 366 DAY, _UserID, 'restored', IF(myrepeat > 0, 1, 0), '');
    END IF;
    COMMIT;
    SELECT 'event' AS _set, _EventID AS `EventID`, myclub AS `ClubID`, myscope AS `Scope`;
    CALL `EventWatchersSelect`(_EventID);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
