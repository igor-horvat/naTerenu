USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BookingNoShowSet`;
DELIMITER $$
CREATE PROCEDURE `BookingNoShowSet`(
    IN _UserID    INT UNSIGNED,
    IN _BookingID INT UNSIGNED,
    IN _On        TINYINT UNSIGNED     -- 1 = nobody came, 0 = taken back (marked by mistake)
)
MyProc:BEGIN
    -- A NO-SHOW (PLAN §4.18 step 14; task 71): THE CLUB'S STAFF (president, treasurer, secretary, coach) mark that nobody came to a
    -- booking, once it has started (118082 before, or on a cancelled one). It KEEPS ITS PRICE (BillCents stays: the court was held);
    -- with the feature 'courtPrices' on and the club's no-show fee (CourtPriceSettings.NoShowCents > 0), a booking of a member gets
    -- ONE more charge, its own -- 'Nedolazak: Teren 1, 12.11. 19:00' (CourtChargeMake, P3 9001..9999; Bookings.FeeChargeID) --
    -- whatever the billing. Taken back, the fee's charge goes (CourtChargeDrop, with the reason; what was paid becomes the member's
    -- credit). Marking again changes nothing. The mark keeps who and when (NoShowByUserID / NoShowByName, NoShowAt).
    -- Codes: 118065 no such booking for you | 117002 not staff | 117003 | 117004 | 118082 not started, or cancelled.
    -- Sets: booking { BookingID, ClubID, NoShow, FeeChargeID, Slips }.
    DECLARE myclub, myplace, myfor, myfee, mynew, myslips INT UNSIGNED DEFAULT 0;
    DECLARE mystat VARCHAR(10) DEFAULT NULL;
    DECLARE mystart, mynow DATETIME;
    DECLARE mynoshowwas TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole, mystaff TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myon TINYINT UNSIGNED DEFAULT IF(IFNULL(_On, 0) = 1, 1, 0);
    DECLARE myname VARCHAR(100) DEFAULT '';
    DECLARE mycourt VARCHAR(100) DEFAULT '';
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshowcents, mystop INT UNSIGNED DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('BookingNoShowSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT b.`ClubID`, b.`PlaceID`, IFNULL(b.`ForMemberID`, 0), b.`Status`, b.`StartLocal`, b.`NoShow`, IFNULL(b.`FeeChargeID`, 0)
        INTO myclub, myplace, myfor, mystat, mystart, mynoshowwas, myfee
        FROM `Bookings` b WHERE b.`BookingID` = IFNULL(_BookingID, 0) LIMIT 1;
    IF mystat IS NULL THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 118065 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystaff = IF(mypres = 1 OR mytreas = 1 OR mysec = 1 OR mycoach = 1, 1, 0);
    IF mystaff = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mynow = CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb');
    IF mystat <> 'booked' OR mystart > mynow THEN
        SELECT 118082 AS exit_code; LEAVE MyProc;
    END IF;
    IF mynoshowwas = myon THEN
        SELECT 'booking' AS _set, _BookingID AS `BookingID`, myclub AS `ClubID`, myon AS `NoShow`, NULLIF(myfee, 0) AS `FeeChargeID`, 0 AS `Slips`;
        SELECT 0 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID;
    SELECT p.`Name` INTO mycourt FROM `Places` p WHERE p.`PlaceID` = myplace;
    CALL `CourtPriceSettingsRead`(myclub, mybilling, mydue, mylaterule, mynoshowcents, mystop);
    CALL `ClubFeatureCheck`(myclub, 'courtPrices', mycode);
    START TRANSACTION;
    IF myon = 1 THEN
        UPDATE `Bookings` SET `NoShow` = 1, `NoShowAt` = UTC_TIMESTAMP(), `NoShowByUserID` = _UserID, `NoShowByName` = IFNULL(myname, '')
            WHERE `BookingID` = _BookingID;
        IF mycode = 0 AND mynoshowcents > 0 AND myfor > 0 AND myfee = 0 THEN
            -- the name: courtPriceRules.ts noShowChargeName
            CALL `CourtChargeMake`(myfor, DATE_FORMAT(mystart, '%Y%m'), 0,
                LEFT(CONCAT('Nedolazak: ', mycourt, ', ', DAY(mystart), '.', MONTH(mystart), '. ', DATE_FORMAT(mystart, '%H:%i')), 80),
                mynoshowcents, mydue, _UserID, IFNULL(myname, ''), mynew, myslips);
            IF mynew > 0 THEN
                UPDATE `Bookings` SET `FeeChargeID` = mynew WHERE `BookingID` = _BookingID;
            END IF;
        END IF;
    ELSE
        UPDATE `Bookings` SET `NoShow` = 0, `NoShowAt` = NULL, `NoShowByUserID` = NULL, `NoShowByName` = '' WHERE `BookingID` = _BookingID;
        IF myfee > 0 THEN
            CALL `CourtChargeDrop`(myfee, 'Nedolazak povučen', _UserID, IFNULL(myname, ''));
            UPDATE `Bookings` SET `FeeChargeID` = NULL WHERE `BookingID` = _BookingID;
        END IF;
    END IF;
    COMMIT;
    SELECT 'booking' AS _set, b.`BookingID`, b.`ClubID`, b.`NoShow`, b.`FeeChargeID`, myslips AS `Slips`
        FROM `Bookings` b WHERE b.`BookingID` = _BookingID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
