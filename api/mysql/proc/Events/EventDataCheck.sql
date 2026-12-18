USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventDataCheck`;
DELIMITER $$
CREATE PROCEDURE `EventDataCheck`(
    IN  _ClubID            INT UNSIGNED,
    IN  _EventID           INT UNSIGNED,    -- 0 = a new event; else its groups already there are not checked again
    IN  _Kind              VARCHAR(12),
    IN  _GroupIDs          JSON,
    IN  _PlaceID           INT UNSIGNED,
    IN  _StartLocal        DATETIME,
    IN  _EndLocal          DATETIME,
    IN  _MeetMinutes       SMALLINT UNSIGNED,
    IN  _RepeatDays        TINYINT UNSIGNED,
    IN  _RepeatUntil       DATE,
    IN  _RsvpDeadlineHours SMALLINT UNSIGNED,
    OUT _Code              INT
)
MyProc:BEGIN
    -- AN EVENT'S DATA, CHECKED THE SAME WAY FOR A NEW ONE AND A CHANGED ONE (task 16; the DTO and calendarRules.ts
    -- checkEventTimes say it first): the kind, at least one group and every group new to the event a CURRENT, ACTIVE
    -- group of this club (117703), the place one of the club's (117704), the times (end after start, at most 14 days:
    -- 117705), the series (weekly on 1..7 days until a day at most 366 days after the first: 117706), the deadline (at
    -- most 14 days) and the meeting time (at most 4 hours before: 117717). Internal: INTO only.
    DECLARE mybad INT DEFAULT 0;
    DECLARE mylen INT DEFAULT 0;
    SET _Code = 0;
    IF IFNULL(_Kind, '') NOT IN ('training', 'match', 'tournament', 'camp', 'meeting', 'other')
       OR IFNULL(_RsvpDeadlineHours, 0) > 336 OR IFNULL(_MeetMinutes, 0) > 240 THEN
        SET _Code = 117717; LEAVE MyProc;
    END IF;
    IF _GroupIDs IS NULL OR JSON_TYPE(_GroupIDs) <> 'ARRAY' OR JSON_LENGTH(_GroupIDs) = 0 OR JSON_LENGTH(_GroupIDs) > 20 THEN
        SET _Code = 117703; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mybad
        FROM JSON_TABLE(_GroupIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
        WHERE NOT EXISTS (SELECT 1 FROM `EventGroups` eg WHERE eg.`EventID` = _EventID AND eg.`GroupID` = j.`id`)
          AND NOT EXISTS (SELECT 1 FROM `ClubGroups` g INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID` AND s.`IsCurrent` = 1
                              WHERE g.`GroupID` = j.`id` AND g.`ClubID` = _ClubID AND g.`Active` = 1);
    IF mybad > 0 THEN
        SET _Code = 117703; LEAVE MyProc;
    END IF;
    IF IFNULL(_PlaceID, 0) > 0 AND NOT EXISTS (SELECT 1 FROM `Places` p WHERE p.`PlaceID` = _PlaceID AND p.`ClubID` = _ClubID) THEN
        SET _Code = 117704; LEAVE MyProc;
    END IF;
    SET mylen = IFNULL(TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal), 0);
    IF _StartLocal IS NULL OR _EndLocal IS NULL OR mylen <= 0 OR mylen > 20160 THEN
        SET _Code = 117705; LEAVE MyProc;
    END IF;
    IF IFNULL(_RepeatDays, 0) > 0 AND (_RepeatDays > 127 OR _RepeatUntil IS NULL OR _RepeatUntil < DATE(_StartLocal)
                                      OR DATEDIFF(_RepeatUntil, DATE(_StartLocal)) > 366) THEN
        SET _Code = 117706; LEAVE MyProc;
    END IF;
END $$

DELIMITER ;
