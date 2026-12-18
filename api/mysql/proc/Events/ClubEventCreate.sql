USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubEventCreate`;
DELIMITER $$
CREATE PROCEDURE `ClubEventCreate`(
    IN _UserID            INT UNSIGNED,
    IN _ClubID            INT UNSIGNED,
    IN _Kind              VARCHAR(12),        -- training | match | tournament | camp | meeting | other
    IN _Title             VARCHAR(120),       -- '' = the kind's word and the groups ("Trening U11")
    IN _GroupIDs          JSON,               -- [3, 7]: one or more current groups of the club
    IN _PlaceID           INT UNSIGNED,       -- a place of the club's list, or NULL
    IN _PlaceText         VARCHAR(120),       -- or typed ('' = none)
    IN _StartLocal        DATETIME,           -- ZAGREB'S WALL CLOCK of the first occurrence
    IN _EndLocal          DATETIME,
    IN _MeetMinutes       SMALLINT UNSIGNED,  -- okupljanje: minutes before the start, NULL = none
    IN _RepeatDays        TINYINT UNSIGNED,   -- 0 = once; else weekly on these days (bit 0 Monday)
    IN _RepeatUntil       DATE,
    IN _RsvpOn            TINYINT UNSIGNED,
    IN _RsvpDeadlineHours SMALLINT UNSIGNED,  -- 0 = until the start
    IN _RsvpReasonNeeded  TINYINT UNSIGNED,
    IN _Note              VARCHAR(1000),
    IN _Opponent          VARCHAR(120)        -- a match's opponent (kept only for a match)
)
MyProc:BEGIN
    -- A NEW EVENT OR SERIES (PLAN §4.7 step 1; task 16): a coach (a team manager while the club allows it) for own groups,
    -- the secretary and the president for any (EventWriteCheck); in setup too (the board prepares the season). The clash
    -- warning comes back with it and never stops it. Nobody is notified of a new event: it appears in "Raspored" (the
    -- 'watchers' get `events:changed`).
    -- Codes: 117001 no role in that club | 117701 not your groups | 117003 | 117004 | 117703 | 117704 | 117705 | 117706 | 117717.
    -- Sets: event { EventID, ClubID }, clashes, watchers.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myevent INT UNSIGNED DEFAULT 0;
    DECLARE mytitle VARCHAR(120) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubEventCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `EventWriteCheck`(_UserID, _ClubID, _GroupIDs, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventDataCheck`(_ClubID, 0, _Kind, _GroupIDs, _PlaceID, _StartLocal, _EndLocal, _MeetMinutes, _RepeatDays, _RepeatUntil, _RsvpDeadlineHours, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mytitle = LEFT(TRIM(IFNULL(_Title, '')), 120);
    IF mytitle = '' THEN
        SET mytitle = LEFT(CONCAT(ELT(FIELD(_Kind, 'training', 'match', 'tournament', 'camp', 'meeting', 'other'), 'Trening', 'Utakmica', 'Turnir', 'Kamp', 'Sastanak', 'Događaj'),
            ' ', IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ' + ')
                         FROM `ClubGroups` g INNER JOIN JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j ON j.`id` = g.`GroupID`), ''),
            IF(_Kind = 'match' AND TRIM(IFNULL(_Opponent, '')) <> '', CONCAT(' – ', TRIM(_Opponent)), '')), 120);
    END IF;
    START TRANSACTION;
    INSERT INTO `Events` (`ClubID`, `Kind`, `Title`, `PlaceID`, `PlaceText`, `StartLocal`, `EndLocal`, `MeetMinutes`, `RepeatDays`, `RepeatUntil`,
            `RsvpOn`, `RsvpDeadlineHours`, `RsvpReasonNeeded`, `Note`, `Opponent`, `CreatedByUserID`)
        VALUES (_ClubID, _Kind, mytitle, NULLIF(_PlaceID, 0), IF(IFNULL(_PlaceID, 0) > 0, '', LEFT(TRIM(IFNULL(_PlaceText, '')), 120)),
            _StartLocal, _EndLocal, NULLIF(_MeetMinutes, 0), IFNULL(_RepeatDays, 0), IF(IFNULL(_RepeatDays, 0) = 0, NULL, _RepeatUntil),
            IF(IFNULL(_RsvpOn, 0) = 1, 1, 0), IFNULL(_RsvpDeadlineHours, 0), IF(IFNULL(_RsvpReasonNeeded, 0) = 1, 1, 0),
            LEFT(TRIM(IFNULL(_Note, '')), 1000), IF(_Kind = 'match', LEFT(TRIM(IFNULL(_Opponent, '')), 120), ''), _UserID);
    SET myevent = LAST_INSERT_ID();
    INSERT IGNORE INTO `EventGroups` (`EventID`, `GroupID`)
        SELECT myevent, j.`id` FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    COMMIT;
    SELECT 'event' AS _set, myevent AS `EventID`, _ClubID AS `ClubID`;
    CALL `EventClashesSelect`(myevent);
    CALL `EventWatchersSelect`(myevent);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
