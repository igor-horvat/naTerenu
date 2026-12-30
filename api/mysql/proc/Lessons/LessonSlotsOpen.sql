USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonSlotsOpen`;
DELIMITER $$
CREATE PROCEDURE `LessonSlotsOpen`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _CoachUserID INT UNSIGNED,       -- whose free times (the coach; the president or the secretary for any coach)
    IN _PlaceID     INT UNSIGNED,       -- the court, or 0 = without one (a hall, a lesson elsewhere)
    IN _StartLocal  DATETIME,           -- ZAGREB'S WALL CLOCK: the first day's span
    IN _EndLocal    DATETIME,
    IN _SlotMinutes SMALLINT UNSIGNED,  -- the span cut into slots of this length (15..240 by 15), 0 = one slot for the whole span
    IN _RepeatUntil DATE                -- NULL = once; else every week on that weekday up to this day (at most 14 weeks on)
)
MyProc:BEGIN
    -- A COACH'S FREE TIMES (PLAN §4.19 step 3; task 72). One slot is one lesson: a member books it with a type that fits its length.
    -- WHO: the coach for themselves, the president or the secretary for any coach -- a coach who gives private lessons
    -- (LessonCoachCheck). Times on 15 minutes, the same day, in the future, at most 180 days ahead.
    -- A SLOT ON A COURT HOLDS THE COURT (task 70's rules): it must be inside the court's hours (CourtHoursFill), and the court must be
    -- free -- no event of the club, no block (CourtBusyFill), no booking and no other holding slot (checked UNDER THE COURT'S LOCK,
    -- the same lock BookingCreate takes, so a booking and a slot never take the same court at once). From then on the slot is in
    -- CourtBusyFill (Kind 'lesson') and BookingCreate refuses its time (118083). A coach's slots never overlap (118089). ANY TAKEN
    -- WEEK REFUSES THE WHOLE CALL (118088): nothing is opened half.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 118035-118037 | 118051 no such court | 118084 not a coach who gives lessons
    --        | 118087 the times | 118088 the court is taken or closed then | 118089 the coach's own other slot.
    -- Sets: slots { Created, SeriesID, FirstSlotID }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, myok TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplace INT UNSIGNED DEFAULT NULLIF(IFNULL(_PlaceID, 0), 0);
    DECLARE mykind VARCHAR(10) DEFAULT NULL;
    DECLARE myactive TINYINT UNSIGNED DEFAULT 0;
    DECLARE myspan, mylen INT DEFAULT 0;
    DECLARE mynow DATETIME DEFAULT CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    DECLARE myfirst, myuntil, myday DATE DEFAULT NULL;
    DECLARE mystart, mypiece DATETIME DEFAULT NULL;
    DECLARE myopens, mycloses TIME DEFAULT NULL;
    DECLARE myclosed, myn INT DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE myfirstslot, mycreated INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonSlotsOpen: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 AND NOT (mycoach = 1 AND IFNULL(_CoachUserID, 0) = _UserID) THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'lessons', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `LessonCoachCheck`(_ClubID, _CoachUserID, myok);
    IF myok = 0 THEN
        SELECT 118084 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL THEN
        SELECT p.`Kind`, p.`Active` INTO mykind, myactive FROM `Places` p WHERE p.`PlaceID` = myplace AND p.`ClubID` = _ClubID LIMIT 1;
        IF IFNULL(mykind, '') <> 'court' OR myactive = 0 THEN
            SELECT 118051 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- the times
    SET myspan = IFNULL(TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal), 0);
    SET mylen = IF(IFNULL(_SlotMinutes, 0) = 0, myspan, _SlotMinutes);
    SET myfirst = DATE(_StartLocal);
    SET myuntil = IFNULL(_RepeatUntil, myfirst);
    IF _StartLocal IS NULL OR _EndLocal IS NULL OR myspan <= 0 OR DATE(_EndLocal) <> myfirst
       OR SECOND(_StartLocal) <> 0 OR SECOND(_EndLocal) <> 0 OR MOD(MINUTE(_StartLocal), 15) <> 0 OR MOD(MINUTE(_EndLocal), 15) <> 0
       OR mylen < 15 OR mylen > 240 OR MOD(mylen, 15) <> 0 OR MOD(myspan, mylen) <> 0
       OR _StartLocal <= mynow OR myfirst > DATE(mynow) + INTERVAL 180 DAY
       OR myuntil < myfirst OR myuntil > myfirst + INTERVAL 98 DAY THEN
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
    CREATE TEMPORARY TABLE `tmpNewSlots` (
        `StartLocal` datetime NOT NULL,
        `EndLocal`   datetime NOT NULL,
        PRIMARY KEY (`StartLocal`)
    ) ENGINE=MEMORY;
    SET myday = myfirst;
    WHILE myday <= myuntil DO
        SET mystart = TIMESTAMP(myday, TIME(_StartLocal));
        IF myplace IS NOT NULL THEN
            CALL `CourtHoursFill`(_ClubID, myday);
            SET myopens = NULL, mycloses = NULL;
            SELECT h.`OpensAt`, h.`ClosesAt` INTO myopens, mycloses FROM `tmpCourtHours` h WHERE h.`PlaceID` = myplace LIMIT 1;
            IF myopens IS NULL OR mycloses IS NULL OR TIME(_StartLocal) < myopens OR TIME(_EndLocal) > mycloses THEN
                SET myclosed = myclosed + 1;
            END IF;
        END IF;
        SET mypiece = mystart;
        WHILE mypiece < mystart + INTERVAL myspan MINUTE DO
            INSERT INTO `tmpNewSlots` (`StartLocal`, `EndLocal`) VALUES (mypiece, mypiece + INTERVAL mylen MINUTE);
            SET mypiece = mypiece + INTERVAL mylen MINUTE;
        END WHILE;
        SET myday = myday + INTERVAL 7 DAY;
    END WHILE;
    SELECT COUNT(*) INTO myn FROM `tmpNewSlots`;
    IF myn > 200 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
        SELECT 118087 AS exit_code; LEAVE MyProc;
    END IF;
    IF myclosed > 0 THEN
        DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
        SELECT 118088 AS exit_code; LEAVE MyProc;
    END IF;
    IF myplace IS NOT NULL THEN
        -- the club's events and the board's blocks on the court (checked before the lock, as BookingCreate does)
        CALL `CourtBusyFill`(_ClubID, myfirst, myuntil);
        SELECT COUNT(*) INTO myn FROM `tmpNewSlots` n INNER JOIN `tmpCourtBusy` b ON b.`PlaceID` = myplace AND b.`Kind` IN ('event', 'block')
            AND b.`StartLocal` < n.`EndLocal` AND b.`EndLocal` > n.`StartLocal`;
        IF myn > 0 THEN
            DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
            SELECT 118088 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    -- THE LOCKS: the court (one booking or slot of it at a time) and the coach (one opening of theirs at a time)
    IF myplace IS NOT NULL THEN
        SELECT p.`PlaceID` INTO mylock FROM `Places` p WHERE p.`PlaceID` = myplace FOR UPDATE;
    END IF;
    SELECT lc.`CoachUserID` INTO mylock FROM `LessonCoaches` lc WHERE lc.`ClubID` = _ClubID AND lc.`CoachUserID` = _CoachUserID FOR UPDATE;
    SET myn = 0;
    IF myplace IS NOT NULL THEN
        SELECT COUNT(*) INTO myn FROM `tmpNewSlots` n INNER JOIN `Bookings` b ON b.`PlaceID` = myplace AND b.`Status` = 'booked'
            AND b.`StartLocal` < n.`EndLocal` AND b.`EndLocal` > n.`StartLocal`;
        IF myn = 0 THEN
            SELECT COUNT(*) INTO myn FROM `tmpNewSlots` n INNER JOIN `LessonSlotsHolding` h ON h.`PlaceID` = myplace
                AND h.`StartLocal` < n.`EndLocal` AND h.`EndLocal` > n.`StartLocal`;
        END IF;
    END IF;
    IF myn > 0 THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
        SELECT 118088 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO myn FROM `tmpNewSlots` n INNER JOIN `LessonSlots` s ON s.`ClubID` = _ClubID AND s.`CoachUserID` = _CoachUserID
        AND s.`Status` = 'open' AND s.`StartLocal` < n.`EndLocal` AND s.`EndLocal` > n.`StartLocal`;
    IF myn > 0 THEN
        ROLLBACK;
        DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
        SELECT 118089 AS exit_code; LEAVE MyProc;
    END IF;
    INSERT INTO `LessonSlots` (`ClubID`, `CoachUserID`, `PlaceID`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `Status`, `CreatedByUserID`)
        SELECT _ClubID, _CoachUserID, myplace, n.`StartLocal`, n.`EndLocal`, CONVERT_TZ(n.`StartLocal`, 'Europe/Zagreb', 'UTC'),
               CONVERT_TZ(n.`EndLocal`, 'Europe/Zagreb', 'UTC'), 'open', _UserID
        FROM `tmpNewSlots` n ORDER BY n.`StartLocal`;
    SET mycreated = ROW_COUNT();
    SET myfirstslot = LAST_INSERT_ID();
    IF mycreated > 1 THEN
        -- (the coach's open slots never overlap: the coach and the start name each new one)
        UPDATE `LessonSlots` SET `SeriesID` = myfirstslot
            WHERE `ClubID` = _ClubID AND `CoachUserID` = _CoachUserID AND `Status` = 'open' AND `SlotID` >= myfirstslot AND `SeriesID` IS NULL
              AND `StartLocal` IN (SELECT n.`StartLocal` FROM `tmpNewSlots` n);
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpNewSlots`;
    SELECT 'slots' AS _set, mycreated AS `Created`, IF(mycreated > 1, myfirstslot, NULL) AS `SeriesID`, myfirstslot AS `FirstSlotID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
