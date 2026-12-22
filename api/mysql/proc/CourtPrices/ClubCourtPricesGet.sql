USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCourtPricesGet`;
DELIMITER $$
CREATE PROCEDURE `ClubCourtPricesGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE COURTS' PRICES (PLAN §4.18 steps 11-16; task 71): the console's Tereni › Cijene. THE PRESIDENT OR THE TREASURER (the money),
    -- with the feature 'courtPrices' on. The rules, the billing, what the month's run would charge (the bookings that owe and have no
    -- charge, per member and month: Ready = the month is over) and the last court charges with their state.
    -- my.FiscalNotice: the club is in VAT, pays profit tax or is not an udruga (ClubTaxSwitchesGet) -- the screen says so.
    -- Codes: 117001 | 117002 | 118035-118037.
    -- Sets: my, rules, settings, pending, charges (the last 100).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myplain, mybooks, mynotice TINYINT UNSIGNED DEFAULT 0;
    DECLARE mybilling, mylaterule VARCHAR(10) DEFAULT '';
    DECLARE mydue SMALLINT UNSIGNED DEFAULT 8;
    DECLARE mynoshow, mystop INT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE myfirst DATE;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureCheck`(_ClubID, 'courtPrices', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET myfirst = mytoday - INTERVAL (DAY(mytoday) - 1) DAY;
    CALL `ClubTaxSwitchesGet`(_ClubID, myplain, mybooks, mynotice);
    CALL `CourtPriceSettingsRead`(_ClubID, mybilling, mydue, mylaterule, mynoshow, mystop);
    SELECT 'my' AS _set, _ClubID AS `ClubID`, c.`ShortName` AS `ClubName`, c.`Status` AS `ClubStatus`, 1 AS `CanPrice`,
            IF(c.`Status` IN ('closed', 'paused'), 0, 1) AS `CanWrite`, mynotice AS `FiscalNotice`, c.`ChargeRunDay`,
            DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`, DATE_FORMAT(myfirst, '%Y-%m-%d') AS `RunBefore`
        FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    SELECT 'rules' AS _set, r.`RuleID`, r.`PlaceID`, IFNULL(p.`Name`, '') AS `Court`, r.`Label`, r.`Days`,
            TIME_FORMAT(r.`FromTime`, '%H:%i') AS `FromTime`, IF(r.`ToTime` >= '24:00:00', '24:00', TIME_FORMAT(r.`ToTime`, '%H:%i')) AS `ToTime`,
            DATE_FORMAT(r.`FromDate`, '%Y-%m-%d') AS `FromDate`, DATE_FORMAT(r.`ToDate`, '%Y-%m-%d') AS `ToDate`,
            r.`MemberCents`, r.`GuestCents`, r.`LightsCents`
        FROM `CourtPriceRules` r LEFT JOIN `Places` p ON p.`PlaceID` = r.`PlaceID`
        WHERE r.`ClubID` = _ClubID
        ORDER BY r.`PlaceID` IS NOT NULL, IFNULL(p.`Name`, ''), r.`FromDate`, r.`FromTime`, r.`RuleID`;
    SELECT 'settings' AS _set, mybilling AS `Billing`, mydue AS `DueDays`, mylaterule AS `LateCancel`, mynoshow AS `NoShowCents`,
            mystop AS `StopOverdueCents`;
    SELECT 'pending' AS _set, b.`ForMemberID` AS `MemberID`, MAX(CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`)))) AS `Name`,
            DATE_FORMAT(b.`StartLocal`, '%Y%m') AS `Period`, COUNT(*) AS `Bookings`,
            CAST(SUM(TIMESTAMPDIFF(MINUTE, b.`StartLocal`, b.`EndLocal`)) AS UNSIGNED) AS `Minutes`, CAST(SUM(b.`BillCents`) AS UNSIGNED) AS `Cents`,
            IF(MAX(b.`StartLocal`) < myfirst, 1, 0) AS `Ready`
        FROM `Bookings` b INNER JOIN `ClubMembers` m ON m.`MemberID` = b.`ForMemberID`
        WHERE b.`ClubID` = _ClubID AND b.`ChargeID` IS NULL AND b.`Priced` = 1 AND b.`BillCents` > 0
        GROUP BY b.`ForMemberID`, DATE_FORMAT(b.`StartLocal`, '%Y%m')
        ORDER BY `Period`, `Name`;
    SELECT 'charges' AS _set, ch.`ChargeID`, ch.`MemberID`, CONCAT(m.`Name`, IF(m.`Surname` = '', '', CONCAT(' ', m.`Surname`))) AS `Name`,
            ch.`PlanNo`, ch.`PlanName`, ch.`Period`, ch.`AmountCents`, ch.`PaidCents`, ch.`Status`, ch.`Reason`,
            DATE_FORMAT(ch.`DueDate`, '%Y-%m-%d') AS `DueDate`, DATE_FORMAT(ch.`EntryDate`, '%Y-%m-%d') AS `EntryDate`, ch.`Reference`
        FROM `Charges` ch INNER JOIN `ClubMembers` m ON m.`MemberID` = ch.`MemberID`
        WHERE ch.`ClubID` = _ClubID AND ch.`IncomeType` = 'court'
        ORDER BY ch.`ChargeID` DESC
        LIMIT 100;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
