USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonSlotRemove`;
DELIMITER $$
CREATE PROCEDURE `LessonSlotRemove`(
    IN _UserID INT UNSIGNED,
    IN _SlotID INT UNSIGNED,
    IN _Series TINYINT UNSIGNED         -- 1 = this one and every LATER FREE slot of its series
)
MyProc:BEGIN
    -- A FREE TIME GOES (PLAN §4.19 step 3; task 72): the coach's own, or any coach's for the president or the secretary. A slot with
    -- a booked lesson is not removed (118091: cancel the lesson first, which tells the players); with _Series the later slots of
    -- the series that are free go too (a booked one stays). The court is free again at once.
    -- Codes: 118090 no such slot for you | 117003 | 117004 | 118091 a lesson is booked in it. Sets: slots { Removed }.
    DECLARE myclub, mycoachid, myseries INT UNSIGNED DEFAULT 0;
    DECLARE myslotstatus VARCHAR(10) DEFAULT NULL;
    DECLARE mystartl DATETIME DEFAULT NULL;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myremoved INT UNSIGNED DEFAULT 0;
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonSlotRemove: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT s.`ClubID`, IFNULL(s.`CoachUserID`, 0), IFNULL(s.`SeriesID`, 0), s.`Status`, s.`StartLocal`
        INTO myclub, mycoachid, myseries, myslotstatus, mystartl
        FROM `LessonSlots` s WHERE s.`SlotID` = IFNULL(_SlotID, 0) LIMIT 1;
    IF myslotstatus IS NULL THEN
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR (mypres = 0 AND mysec = 0 AND NOT (mycoach = 1 AND mycoachid = _UserID)) OR myslotstatus <> 'open' THEN
        SELECT 118090 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = _SlotID AND l.`Live` = 1) THEN
        SELECT 118091 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    UPDATE `LessonSlots` SET `Status` = 'removed', `RemovedAt` = UTC_TIMESTAMP(), `RemovedByUserID` = _UserID
        WHERE `SlotID` = _SlotID AND `Status` = 'open';
    SET myremoved = ROW_COUNT();
    IF IFNULL(_Series, 0) = 1 AND myseries > 0 THEN
        UPDATE `LessonSlots` s SET s.`Status` = 'removed', s.`RemovedAt` = UTC_TIMESTAMP(), s.`RemovedByUserID` = _UserID
            WHERE s.`SeriesID` = myseries AND s.`ClubID` = myclub AND s.`Status` = 'open' AND s.`StartLocal` > mystartl AND s.`StartLocal` > mynow
              AND NOT EXISTS (SELECT 1 FROM `Lessons` l WHERE l.`SlotID` = s.`SlotID` AND l.`Live` = 1);
        SET myremoved = myremoved + ROW_COUNT();
    END IF;
    COMMIT;
    SELECT 'slots' AS _set, myremoved AS `Removed`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
