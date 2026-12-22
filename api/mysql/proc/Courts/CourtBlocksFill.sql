USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtBlocksFill`;
DELIMITER $$
CREATE PROCEDURE `CourtBlocksFill`(
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,               -- Zagreb's days, inclusive: a block's occurrence counts when it overlaps one of them
    IN _To     DATE
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 step 3): THE BOARD'S BLOCKS AS OCCURRENCES, into tmpCourtBlocks (BlockID, PlaceID -- NULL =
    -- every court --, OccurDate, StartLocal, EndLocal, Reason): a one-off block once, a weekly one on its days (RepeatDays: bit 0
    -- Monday, as the calendar's) until RepeatUntil, each with the first one's wall-clock length (at most a day); removed blocks never. Kept when
    -- the occurrence overlaps [_From 00:00, _To + 1 day 00:00). bookingRules.ts expandBlocks is the twin. Selects nothing.
    DECLARE myfrom DATE;
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtBlocks`;
    CREATE TEMPORARY TABLE `tmpCourtBlocks` (
        `BlockID`    int(11) UNSIGNED NOT NULL,
        `PlaceID`    int(11) UNSIGNED NULL DEFAULT NULL,
        `OccurDate`  date NOT NULL,
        `StartLocal` datetime NOT NULL,
        `EndLocal`   datetime NOT NULL,
        `Reason`     varchar(120) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        PRIMARY KEY (`BlockID`, `OccurDate`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 400 THEN
        LEAVE MyProc;
    END IF;
    -- a one-off block: once, however long (a court closed for a month)
    INSERT INTO `tmpCourtBlocks` (`BlockID`, `PlaceID`, `OccurDate`, `StartLocal`, `EndLocal`, `Reason`)
        SELECT b.`BlockID`, b.`PlaceID`, DATE(b.`StartLocal`), b.`StartLocal`, b.`EndLocal`, b.`Reason`
        FROM `CourtBlocks` b
        WHERE b.`ClubID` = _ClubID AND b.`RemovedAt` IS NULL AND b.`RepeatDays` = 0
          AND b.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND b.`EndLocal` > TIMESTAMP(_From);
    -- a weekly one (each at most a day long): its days from a day before the window
    SET myfrom = _From - INTERVAL 1 DAY;
    INSERT INTO `tmpCourtBlocks` (`BlockID`, `PlaceID`, `OccurDate`, `StartLocal`, `EndLocal`, `Reason`)
    WITH RECURSIVE `days` (`d`) AS (
        SELECT myfrom UNION ALL SELECT `d` + INTERVAL 1 DAY FROM `days` WHERE `d` < _To
    )
    SELECT o.`BlockID`, o.`PlaceID`, o.`OccurDate`, o.`S`, o.`E`, o.`Reason`
    FROM (
        SELECT b.`BlockID`, b.`PlaceID`, dd.`d` AS `OccurDate`, b.`Reason`,
               TIMESTAMP(dd.`d`, TIME(b.`StartLocal`)) AS `S`,
               TIMESTAMP(dd.`d`, TIME(b.`StartLocal`)) + INTERVAL TIMESTAMPDIFF(MINUTE, b.`StartLocal`, b.`EndLocal`) MINUTE AS `E`
        FROM `CourtBlocks` b
        INNER JOIN `days` dd
            ON dd.`d` >= DATE(b.`StartLocal`) AND dd.`d` <= b.`RepeatUntil` AND (b.`RepeatDays` & (1 << WEEKDAY(dd.`d`))) <> 0
        WHERE b.`ClubID` = _ClubID AND b.`RemovedAt` IS NULL AND b.`RepeatDays` <> 0
          AND DATE(b.`StartLocal`) <= _To AND b.`RepeatUntil` >= myfrom
    ) o
    WHERE o.`S` < TIMESTAMP(_To + INTERVAL 1 DAY) AND o.`E` > TIMESTAMP(_From);
END $$

DELIMITER ;
