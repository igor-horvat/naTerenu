USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingCreate`;
DELIMITER $$
CREATE PROCEDURE `BookingCreate`(
    IN _UserID      INT UNSIGNED,
    IN _ClubID      INT UNSIGNED,
    IN _PlaceID     INT UNSIGNED,      -- the court
    IN _StartLocal  DATETIME,          -- ZAGREB'S WALL CLOCK
    IN _EndLocal    DATETIME,
    IN _ForMemberID INT UNSIGNED,      -- for whom: my own record or my child's; staff: any current member, or 0 with _ForName
    IN _ForName     VARCHAR(100),      -- staff only, for somebody who is not a member (a typed name)
    IN _Players     JSON               -- the other players, at most 3: [{"MemberID": 12}, {"Name": "Ivo"}]
)
MyProc:BEGIN
    -- A BOOKING OF A COURT (PLAN §4.18 steps 4-5; task 70). WHO: a member with an account, for their own record; a guardian
    -- (full), for their child; a helper never (118062); the club's staff -- president, treasurer, secretary, coach -- for anyone,
    -- a member or a typed name (Source 'staff'). WHEN: only while the club is ACTIVE (ClubWriteCheck, then ClubSendCheck
    -- 'parents': setup 117009), the feature 'booking' is on (ClubFeatureCheck) and the court can be booked.
    -- THE RULES (CourtRulesRead): the slot's grid, min..max length, not in the past, the days ahead and the open bookings a
    -- member may hold (staff are held to neither, nor to the longest booking), inside the court's hours that day (CourtHoursFill).
    -- NEVER TWO BOOKINGS ON ONE COURT AT ONE TIME: the club's events and the board's blocks are checked first (CourtBusyFill),
    -- then the court's row is LOCKED (SELECT ... FOR UPDATE on Places) and the overlap with a booking is counted under the lock,
    -- so two calls for the same slot run one after the other and the second is refused (courts.db.spec.ts runs them in parallel).
    -- The member's row is locked as well, so two parallel bookings never pass the open-bookings limit together.
    -- Picking another player as a member follows the members' list switch (Clubs.MembersSeeList, adults only; staff always);
    -- otherwise a player is a typed name -- but the opponent of the booking member's accepted ladder challenge always (task 73).
    -- bookingRules.ts bookingRefusal is the twin of the checks before the lock.
    -- THE PRICE (task 71, PLAN §4.18 steps 11-12, 15), with the feature 'courtPrices' on: worked out ONCE here (CourtPriceFill: the
    -- guest's price when a guest plays or the booking is for somebody who is not a member) and FROZEN on the booking (Priced,
    -- PriceCents, PriceGuest, PriceLines, BillCents); a rule changed later changes nothing. With the billing per booking its charge
    -- is made in the same transaction (CourtBookingBill: 'Teren 1, 12.11. 19:00-20:00', due in the club's days, its slip); billed
    -- monthly the month's run sums it. THE OVERDUE STOP: a member (never staff) whose overdue charges are above the club's amount
    -- (StopOverdueCents, 0 = off) books nothing new (118080; BookingDayGet's mine set says it before).
    -- Codes: 117001 | 117003 | 117004 | 117009 | 118035-118037 | 118051 no such court | 118052 not bookable | 118053 the times
    --        | 118054 the length | 118055 the past | 118056 too far ahead | 118057 the hours | 118058 taken | 118059 an event
    --        | 118060 a block | 118061 the open bookings | 118062 not yours to book for | 118063 not a current member
    --        | 118064 a player | 118073 the members' list is closed | 118076 a name is needed | 118080 the overdue stop
    --        | 118083 a coach's private-lesson time holds the court (task 72).
    -- Sets: booking { BookingID, ClubID, Priced, PriceCents, PriceGuest, BillCents, ChargeID, Slips }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE mymemberclub INT UNSIGNED DEFAULT 0;
    DECLARE myfor INT UNSIGNED DEFAULT IFNULL(_ForMemberID, 0);
    DECLARE myforname VARCHAR(100) DEFAULT '';
    DECLARE mybyname VARCHAR(100) DEFAULT '';
    DECLARE mysource VARCHAR(10) DEFAULT 'member';
    DECLARE myslot, mymin, mymax, myahead, mymaxopen, mycancel SMALLINT UNSIGNED DEFAULT 0;
    DECLARE myseenames, mylistopen TINYINT UNSIGNED DEFAULT 0;
    DECLARE mykind VARCHAR(10) DEFAULT NULL;
    DECLARE mybookable, myactive TINYINT UNSIGNED DEFAULT 0;
    DECLARE mylen INT DEFAULT 0;
    DECLARE mynow DATETIME;
    DECLARE myopens, mycloses, myendt TIME DEFAULT NULL;
    DECLARE myn INT DEFAULT 0;
    DECLARE myplayers INT DEFAULT 0;
    DECLARE mybooking INT UNSIGNED DEFAULT 0;
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE mypricecode INT DEFAULT 0;
    DECLARE mypriced, myguest TINYINT UNSIGNED DEFAULT 0;
    DECLARE myprice, myoverdue, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mystartmin, myendmin SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mylines JSON DEFAULT NULL;
    DECLARE myline SMALLINT DEFAULT -1;
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BookingCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    IF myfor > 0 THEN
        CALL `MemberAccessCheck`(_UserID, myfor, mylevel, mymemberclub);
    END IF;
    IF mystaff = 0 AND (myfor = 0 OR mylevel NOT IN ('own', 'full') OR mymemberclub <> _ClubID) THEN
        SELECT 118062 AS exit_code; LEAVE MyProc;
    END IF;
    SET mysource = IF(mylevel IN ('own', 'full') AND mymemberclub = _ClubID, 'member', 'staff');
    CALL `ClubFeatureWriteCheck`(_ClubID, 'booking', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'booking', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    -- for whom
    IF myfor > 0 THEN
        SELECT LEFT(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`))), 100) INTO myforname
            FROM `ClubMembers` m
            WHERE m.`MemberID` = myfor AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE()) LIMIT 1;
        IF myforname = '' THEN
            SELECT 118063 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        SET myforname = LEFT(TRIM(IFNULL(_ForName, '')), 100);
        IF CHAR_LENGTH(myforname) < 2 THEN
            SELECT 118076 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    -- the prices: on or off; the overdue stop (a member only)
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mypricecode);
    SET mypriced = IF(mypricecode = 0, 1, 0);
    IF mypriced = 1 THEN
        CALL `CourtPriceSettingsRead`(_ClubID, mybilling, mydue, mylaterule, mynoshow, mystop);
        IF mystaff = 0 AND mystop > 0 AND myfor > 0 THEN
            CALL `MemberOverdueGet`(myfor, myoverdue);
            IF myoverdue > mystop THEN
                SELECT 118080 AS exit_code; LEAVE MyProc;
            END IF;
        END IF;
    END IF;
    -- the court
    SELECT p.`Kind`, p.`Bookable`, p.`Active` INTO mykind, mybookable, myactive
        FROM `Places` p WHERE p.`PlaceID` = IFNULL(_PlaceID, 0) AND p.`ClubID` = _ClubID LIMIT 1;
    IF IFNULL(mykind, '') <> 'court' OR myactive = 0 THEN
        SELECT 118051 AS exit_code; LEAVE MyProc;
    END IF;
    IF mybookable = 0 THEN
        SELECT 118052 AS exit_code; LEAVE MyProc;
    END IF;
    -- the times
    CALL `CourtRulesRead`(_ClubID, myslot, mymin, mymax, myahead, mymaxopen, mycancel, myseenames);
    SET mylen = IFNULL(TIMESTAMPDIFF(MINUTE, _StartLocal, _EndLocal), 0);
    IF _StartLocal IS NULL OR _EndLocal IS NULL OR mylen <= 0 OR SECOND(_StartLocal) <> 0 OR SECOND(_EndLocal) <> 0
       OR MOD(HOUR(_StartLocal) * 60 + MINUTE(_StartLocal), myslot) <> 0 OR MOD(mylen, myslot) <> 0
       OR NOT (DATE(_EndLocal) = DATE(_StartLocal) OR _EndLocal = TIMESTAMP(DATE(_StartLocal) + INTERVAL 1 DAY)) THEN
        SELECT 118053 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylen < mymin OR (mystaff = 0 AND mylen > mymax) THEN
        SELECT 118054 AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    IF _StartLocal <= mynow THEN
        SELECT 118055 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystaff = 0 AND DATE(_StartLocal) > DATE(mynow) + INTERVAL myahead DAY THEN
        SELECT 118056 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `CourtHoursFill`(_ClubID, DATE(_StartLocal));
    SELECT h.`OpensAt`, h.`ClosesAt` INTO myopens, mycloses FROM `tmpCourtHours` h WHERE h.`PlaceID` = _PlaceID LIMIT 1;
    SET myendt = IF(DATE(_EndLocal) > DATE(_StartLocal), TIME('24:00:00'), TIME(_EndLocal));
    IF myopens IS NULL OR mycloses IS NULL OR TIME(_StartLocal) < myopens OR myendt > mycloses THEN
        SELECT 118057 AS exit_code; LEAVE MyProc;
    END IF;
    -- the players
    IF _Players IS NOT NULL AND JSON_TYPE(_Players) <> 'ARRAY' THEN
        SELECT 118064 AS exit_code; LEAVE MyProc;
    END IF;
    SET myplayers = IF(_Players IS NULL, 0, JSON_LENGTH(_Players));
    IF myplayers > 3 THEN
        SELECT 118064 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpBookPlayers`;
    CREATE TEMPORARY TABLE `tmpBookPlayers` (
        `Ord`       tinyint UNSIGNED NOT NULL,
        `MemberID`  int(11) UNSIGNED NULL DEFAULT NULL,
        `GuestName` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
        `Opponent`  tinyint UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (`Ord`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    IF myplayers > 0 THEN
        INSERT INTO `tmpBookPlayers` (`Ord`, `MemberID`, `GuestName`)
            SELECT j.`ord`, NULLIF(IFNULL(j.`mid`, 0), 0), LEFT(TRIM(IFNULL(j.`nm`, '')), 100)
            FROM JSON_TABLE(_Players, '$[*]' COLUMNS (`ord` FOR ORDINALITY, `mid` INT UNSIGNED PATH '$.MemberID' NULL ON ERROR,
                                                      `nm` VARCHAR(200) PATH '$.Name' NULL ON ERROR)) j;
        -- (a temporary table is read once per statement: one check per statement)
        SELECT COUNT(*) INTO myn FROM `tmpBookPlayers` t WHERE t.`MemberID` IS NULL AND CHAR_LENGTH(t.`GuestName`) < 2;
        IF myn = 0 THEN
            SELECT COUNT(t.`MemberID`) - COUNT(DISTINCT t.`MemberID`) + SUM(IF(t.`MemberID` = myfor, 1, 0)) INTO myn FROM `tmpBookPlayers` t;
        END IF;
        IF myn = 0 THEN
            SELECT COUNT(*) INTO myn FROM `tmpBookPlayers` t
                LEFT JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` AND m.`ClubID` = _ClubID AND (m.`LeftDate` IS NULL OR m.`LeftDate` > CURDATE())
                WHERE t.`MemberID` IS NOT NULL AND m.`MemberID` IS NULL;
        END IF;
        IF myn > 0 THEN
            SELECT 118064 AS exit_code; LEAVE MyProc;
        END IF;
        -- task 73: THE OPPONENT OF AN ACCEPTED LADDER CHALLENGE is always a player here (Rezerviraj teren from the challenge), the
        -- members' list closed or the opponent a minor: the challenge itself made them partners (PLAN §4.20 step 3)
        UPDATE `tmpBookPlayers` t SET t.`Opponent` = 1
            WHERE t.`MemberID` IS NOT NULL AND myfor > 0 AND EXISTS (
                SELECT 1 FROM `LadderChallenges` c
                INNER JOIN `LadderPlayers` pa ON pa.`LadderPlayerID` = c.`ChallengerID`
                INNER JOIN `LadderPlayers` pb ON pb.`LadderPlayerID` = c.`ChallengedID`
                WHERE c.`ClubID` = _ClubID AND c.`Status` = 'accepted'
                  AND ((pa.`MemberID` = myfor AND pb.`MemberID` = t.`MemberID`) OR (pb.`MemberID` = myfor AND pa.`MemberID` = t.`MemberID`)));
        IF mystaff = 0 AND EXISTS (SELECT 1 FROM `tmpBookPlayers` t WHERE t.`MemberID` IS NOT NULL AND t.`Opponent` = 0) THEN
            -- a member picks another member only from the members' list as members see it (task 08): adults, the switch on
            SELECT c.`MembersSeeList` INTO mylistopen FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
            IF mylistopen = 0 THEN
                SELECT 118073 AS exit_code; LEAVE MyProc;
            END IF;
            SELECT COUNT(*) INTO myn FROM `tmpBookPlayers` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
                WHERE t.`Opponent` = 0 AND (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18);
            IF myn > 0 THEN
                SELECT 118064 AS exit_code; LEAVE MyProc;
            END IF;
        END IF;
    END IF;
    -- the club's events and the board's blocks on the court (they never change under a booking: checked before the lock)
    CALL `CourtBusyFill`(_ClubID, DATE(_StartLocal), DATE(_StartLocal));
    IF EXISTS (SELECT 1 FROM `tmpCourtBusy` b WHERE b.`PlaceID` = _PlaceID AND b.`Kind` = 'event'
               AND b.`StartLocal` < _EndLocal AND b.`EndLocal` > _StartLocal) THEN
        SELECT 118059 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `tmpCourtBusy` b WHERE b.`PlaceID` = _PlaceID AND b.`Kind` = 'block'
               AND b.`StartLocal` < _EndLocal AND b.`EndLocal` > _StartLocal) THEN
        SELECT 118060 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID;
    -- THE PRICE, worked out once (CourtPriceFill) and frozen below
    IF mypriced = 1 THEN
        SET myguest = IF(myfor = 0 OR EXISTS (SELECT 1 FROM `tmpBookPlayers` t WHERE t.`MemberID` IS NULL), 1, 0);
        SET mystartmin = HOUR(_StartLocal) * 60 + MINUTE(_StartLocal);
        SET myendmin = IF(DATE(_EndLocal) > DATE(_StartLocal), 1440, HOUR(_EndLocal) * 60 + MINUTE(_EndLocal));
        CALL `CourtPriceFill`(_ClubID, _PlaceID, DATE(_StartLocal), mystartmin, myendmin, myguest, myprice);
        SET mylines = JSON_ARRAY();
        SELECT IFNULL(MIN(l.`FromMin`), -1) INTO myline FROM `tmpCourtPriceLines` l;
        WHILE myline >= 0 DO
            SELECT JSON_ARRAY_APPEND(mylines, '$', JSON_OBJECT('From', l.`FromMin`, 'To', l.`ToMin`, 'Minutes', l.`Minutes`, 'PerHour', l.`PerHour`,
                        'LightsPerHour', l.`LightsPerHour`, 'RuleID', l.`RuleID`, 'Label', l.`Label`))
                INTO mylines FROM `tmpCourtPriceLines` l WHERE l.`FromMin` = myline;
            SELECT IFNULL(MIN(l.`FromMin`), -1) INTO myline FROM `tmpCourtPriceLines` l WHERE l.`FromMin` > myline;
        END WHILE;
        DROP TEMPORARY TABLE IF EXISTS `tmpCourtPriceLines`;
    END IF;
    START TRANSACTION;
    -- THE LOCK: one booking of this court at a time
    SELECT p.`PlaceID` INTO mylock FROM `Places` p WHERE p.`PlaceID` = _PlaceID FOR UPDATE;
    IF myfor > 0 THEN
        SELECT m.`MemberID` INTO mylock FROM `ClubMembers` m WHERE m.`MemberID` = myfor FOR UPDATE;
    END IF;
    SET myn = 0;
    SELECT COUNT(*) INTO myn FROM `Bookings` b
        WHERE b.`PlaceID` = _PlaceID AND b.`Status` = 'booked' AND b.`StartLocal` < _EndLocal AND b.`EndLocal` > _StartLocal;
    IF myn > 0 THEN
        ROLLBACK;
        SELECT 118058 AS exit_code; LEAVE MyProc;
    END IF;
    -- a coach's free time for private lessons holds the court (task 72; LessonSlotsOpen takes the same lock)
    SELECT COUNT(*) INTO myn FROM `LessonSlotsHolding` h
        WHERE h.`PlaceID` = _PlaceID AND h.`StartLocal` < _EndLocal AND h.`EndLocal` > _StartLocal;
    IF myn > 0 THEN
        ROLLBACK;
        SELECT 118083 AS exit_code; LEAVE MyProc;
    END IF;
    IF mystaff = 0 THEN
        SELECT COUNT(*) INTO myn FROM `Bookings` b
            WHERE b.`ForMemberID` = myfor AND b.`ClubID` = _ClubID AND b.`Status` = 'booked' AND b.`EndLocal` > mynow;
        IF myn >= mymaxopen THEN
            ROLLBACK;
            SELECT 118061 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    INSERT INTO `Bookings` (`ClubID`, `PlaceID`, `StartLocal`, `EndLocal`, `StartUtc`, `EndUtc`, `ForMemberID`, `ForName`,
            `BookedByUserID`, `BookedByName`, `Source`, `Status`, `Priced`, `PriceCents`, `PriceGuest`, `PriceLines`, `BillCents`)
        VALUES (_ClubID, _PlaceID, _StartLocal, _EndLocal, CONVERT_TZ(_StartLocal, 'Europe/Zagreb', 'UTC'), CONVERT_TZ(_EndLocal, 'Europe/Zagreb', 'UTC'),
            NULLIF(myfor, 0), myforname, _UserID, IFNULL(mybyname, ''), mysource, 'booked', mypriced, myprice, myguest, mylines, myprice);
    SET mybooking = LAST_INSERT_ID();
    INSERT INTO `BookingPlayers` (`BookingID`, `Ord`, `MemberID`, `GuestName`)
        SELECT mybooking, t.`Ord`, t.`MemberID`, IF(t.`MemberID` IS NULL, t.`GuestName`, '') FROM `tmpBookPlayers` t;
    IF mypriced = 1 AND myprice > 0 AND myfor > 0 THEN
        CALL `CourtBookingBill`(mybooking, _UserID, IFNULL(mybyname, ''), '', myslips);
    END IF;
    COMMIT;
    DROP TEMPORARY TABLE IF EXISTS `tmpBookPlayers`;
    SELECT 'booking' AS _set, b.`BookingID`, b.`ClubID`, b.`Priced`, b.`PriceCents`, b.`PriceGuest`, b.`BillCents`, b.`ChargeID`, myslips AS `Slips`
        FROM `Bookings` b WHERE b.`BookingID` = mybooking;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
