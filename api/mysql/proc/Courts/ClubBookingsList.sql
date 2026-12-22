USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubBookingsList`;
DELIMITER $$
CREATE PROCEDURE `ClubBookingsList`(
    IN _UserID  INT UNSIGNED,
    IN _ClubID  INT UNSIGNED,
    IN _From    DATE,               -- Zagreb's days, inclusive, at most 100 days
    IN _To      DATE,
    IN _PlaceID INT UNSIGNED        -- 0 = every court
)
MyProc:BEGIN
    -- THE CLUB'S BOOKINGS (PLAN §4.18 step 7; task 70): the console's Rezervacije -- the day and week grid, the list, the CSV.
    -- THE CLUB'S STAFF (president, treasurer, secretary, coach), with every name; cancelled ones too. The grid also gets what
    -- else takes the courts (the club's events, the board's blocks: CourtBusyFill) and the courts. No contact of anybody.
    -- Task 71: each booking's frozen price, what it owes now (BillCents), late, no-show and its charge's state.
    -- Codes: 117001 | 117002 | 118035-118037 | 117711 the days.
    -- Sets: courts, bookings, busy (events and blocks).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 AND mysec = 0 AND mycoach = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'booking', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _From IS NULL OR _To IS NULL OR _To < _From OR DATEDIFF(_To, _From) > 100 THEN
        SELECT 117711 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'courts' AS _set, p.`PlaceID`, p.`Name`, p.`Bookable`, p.`Active`
        FROM `Places` p WHERE p.`ClubID` = _ClubID AND p.`Kind` = 'court' AND p.`Active` = 1
        ORDER BY p.`Name`, p.`PlaceID`;
    SELECT 'bookings' AS _set, b.`BookingID`, b.`PlaceID`, p.`Name` AS `Court`,
            DATE_FORMAT(b.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`, DATE_FORMAT(b.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`,
            b.`ForMemberID`, b.`ForName`,
            (SELECT GROUP_CONCAT(IF(bp.`MemberID` IS NULL, bp.`GuestName`, CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`))))
                    ORDER BY bp.`Ord` SEPARATOR ', ')
                FROM `BookingPlayers` bp LEFT JOIN `ClubMembers` m ON m.`MemberID` = bp.`MemberID` WHERE bp.`BookingID` = b.`BookingID`) AS `Players`,
            b.`BookedByName`, b.`Source`, b.`Status`, b.`CancelledBy`, b.`CancelledByName`, b.`CancelReason`,
            DATE_FORMAT(b.`CreatedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `CreatedAt`,
            b.`Priced`, b.`PriceCents`, b.`PriceGuest`, b.`BillCents`, b.`CancelLate`, b.`NoShow`, IFNULL(ch.`Status`, '') AS `ChargeStatus`
        FROM `Bookings` b INNER JOIN `Places` p ON p.`PlaceID` = b.`PlaceID`
        LEFT JOIN `Charges` ch ON ch.`ChargeID` = b.`ChargeID`
        WHERE b.`ClubID` = _ClubID AND (IFNULL(_PlaceID, 0) = 0 OR b.`PlaceID` = _PlaceID)
          AND b.`StartLocal` < TIMESTAMP(_To + INTERVAL 1 DAY) AND b.`EndLocal` > TIMESTAMP(_From)
        ORDER BY b.`StartLocal`, p.`Name`, b.`BookingID`
        LIMIT 2000;
    CALL `CourtBusyFill`(_ClubID, _From, _To);
    SELECT 'busy' AS _set, t.`PlaceID`, DATE_FORMAT(t.`StartLocal`, '%Y-%m-%d %H:%i') AS `StartLocal`,
            DATE_FORMAT(t.`EndLocal`, '%Y-%m-%d %H:%i') AS `EndLocal`, t.`Kind`, t.`RefID`, t.`Title`
        FROM `tmpCourtBusy` t
        WHERE t.`Kind` <> 'booking' AND (IFNULL(_PlaceID, 0) = 0 OR t.`PlaceID` = _PlaceID)
        ORDER BY t.`StartLocal`, t.`PlaceID`
        LIMIT 2000;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
