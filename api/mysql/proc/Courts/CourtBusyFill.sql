USE `naTerenu`;
DROP PROCEDURE IF EXISTS `CourtBusyFill`;
DELIMITER $$
CREATE PROCEDURE `CourtBusyFill`(
    IN _ClubID INT UNSIGNED,
    IN _From   DATE,               -- Zagreb's days, inclusive
    IN _To     DATE
)
MyProc:BEGIN
    -- INTERNAL (task 70, PLAN §4.18 steps 3 and 4): WHAT TAKES THE CLUB'S COURTS on these days, into tmpCourtBusy (PlaceID,
    -- StartLocal, EndLocal, Kind, RefID, OccurDate, Title), one row per court and span, in Zagreb's wall clock:
    --   booking   a booking still 'booked' (RefID = BookingID; Title = '' -- who sees the name is the reader's proc's rule)
    --   event     an occurrence of a CLUB'S EVENT at that court, not cancelled: a training series blocks its slots BY ITSELF
    --             (EventOccurrencesFill, the calendar's one expansion; RefID = EventID, OccurDate its day, Title the event's)
    --   block     the board's block (CourtBlocksFill; a block of every court is a row for each court; RefID = BlockID)
    --   lesson    a coach's free time for private lessons on the court, or its booked lesson (task 72, the view LessonSlotsHolding:
    --             an open slot of a coach who still gives lessons, or one with a lesson booked in it; RefID = SlotID, Title = the
    --             coach's name -- who sees it is the reader's rule)
    -- A span overlaps the days when it starts before the last day's end and ends after the first day's start. THE ONE PLACE
    -- "is this court free" is read: BookingCreate refuses on it, the day's sheet draws it. Selects nothing.
    DROP TEMPORARY TABLE IF EXISTS `tmpCourtBusy`;
    CREATE TEMPORARY TABLE `tmpCourtBusy` (
        `PlaceID`    int(11) UNSIGNED NOT NULL,
        `StartLocal` datetime NOT NULL,
        `EndLocal`   datetime NOT NULL,
        `Kind`       varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
        `RefID`      int(11) UNSIGNED NOT NULL,
        `OccurDate`  date NULL DEFAULT NULL,
        `Title`      varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        KEY `IX_tmpCourtBusy` (`PlaceID`, `StartLocal`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 100 THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `tmpCourtBusy` (`PlaceID`, `StartLocal`, `EndLocal`, `Kind`, `RefID`, `OccurDate`, `Title`)
        SELECT b.`PlaceID`, b.`StartLocal`, b.`EndLocal`, 'booking', b.`BookingID`, DATE(b.`StartLocal`), ''
        FROM `Bookings` b
        WHERE b.`ClubID` = _ClubID AND b.`Status` = 'booked'
          AND b.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND b.`EndLocal` > TIMESTAMP(_From);
    -- the club's events: an occurrence starting up to 14 days before the window may still run into it (a camp, a tournament)
    CALL `EventOccurrencesFill`(_ClubID, 0, _From - INTERVAL 14 DAY, _To);
    INSERT INTO `tmpCourtBusy` (`PlaceID`, `StartLocal`, `EndLocal`, `Kind`, `RefID`, `OccurDate`, `Title`)
        SELECT o.`PlaceID`, o.`StartLocal`, o.`EndLocal`, 'event', o.`EventID`, o.`OccurDate`, LEFT(e.`Title`, 200)
        FROM `tmpEventOcc` o
        INNER JOIN `Events` e ON e.`EventID` = o.`EventID`
        INNER JOIN `Places` p ON p.`PlaceID` = o.`PlaceID` AND p.`ClubID` = _ClubID AND p.`Kind` = 'court'
        WHERE o.`Cancelled` = 0
          AND o.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND o.`EndLocal` > TIMESTAMP(_From);
    INSERT INTO `tmpCourtBusy` (`PlaceID`, `StartLocal`, `EndLocal`, `Kind`, `RefID`, `OccurDate`, `Title`)
        SELECT h.`PlaceID`, h.`StartLocal`, h.`EndLocal`, 'lesson', h.`SlotID`, DATE(h.`StartLocal`),
               LEFT(IFNULL(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), ''), 200)
        FROM `LessonSlotsHolding` h LEFT JOIN `Users` u ON u.`UserID` = h.`CoachUserID`
        WHERE h.`ClubID` = _ClubID AND h.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND h.`EndLocal` > TIMESTAMP(_From);
    CALL `CourtBlocksFill`(_ClubID, _From, _To);
    INSERT INTO `tmpCourtBusy` (`PlaceID`, `StartLocal`, `EndLocal`, `Kind`, `RefID`, `OccurDate`, `Title`)
        SELECT p.`PlaceID`, k.`StartLocal`, k.`EndLocal`, 'block', k.`BlockID`, k.`OccurDate`, k.`Reason`
        FROM `tmpCourtBlocks` k
        INNER JOIN `Places` p ON p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND (k.`PlaceID` IS NULL OR k.`PlaceID` = p.`PlaceID`);
END $$

DELIMITER ;
