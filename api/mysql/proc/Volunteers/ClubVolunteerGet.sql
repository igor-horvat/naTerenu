USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerGet`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerGet`(
    IN _UserID      INT UNSIGNED,
    IN _VolunteerID INT UNSIGNED
)
MyProc:BEGIN
    -- ONE VOLUNTEER FOR THE BOARD (PLAN §4.28; task 83): the president and the secretary (everything), the treasurer (the name, the
    -- actions, the costs). Sets: my { Board, Money }, volunteer [the person: Kind, the name; the board also the birth date, the age,
    -- the sex, the citizenship, the parent's paper consent and the app's consent of a minor (MemberConsentCheck 'volunteering')],
    -- signups [every action: VolunteerSignupFill with the board's checks], hours [every entry], weeks [Monday-weeks with more than 38
    -- confirmed hours: Zakon o volonterstvu čl. 11(2) -- a warning], costs [Money: the Blagajna entries tied to them], unlinked [Money:
    -- the club's booked expenses of the type `volunteer` tied to nobody, to link a bank payment], confirmations.
    -- GET /volunteers/:id. Codes: 118303 (a 403) | 117401.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymember INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney, myhas TINYINT UNSIGNED DEFAULT 0;
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT v.`ClubID`, IFNULL(v.`MemberID`, 0) INTO myclub, mymember FROM `Volunteers` v WHERE v.`VolunteerID` = _VolunteerID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 118303 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 0, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode IN (117001, 118301), 118303, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF mymember > 0 THEN
        CALL `MemberConsentCheck`(mymember, 'volunteering', myhas);
    END IF;
    CALL `VolunteerSignupFill`(0, _VolunteerID, myboard);
    SELECT 'my' AS _set, myboard AS `Board`, mymoney AS `Money`, DATE_FORMAT(mytoday, '%Y-%m-%d') AS `Today`;
    SELECT 'volunteer' AS _set, v.`VolunteerID`, v.`ClubID`, v.`Kind`, v.`MemberID`, m.`MemberNo`, v.`Name`, v.`Surname`,
           IF(myboard = 1, DATE_FORMAT(IFNULL(m.`BirthDate`, v.`BirthDate`), '%Y-%m-%d'), NULL) AS `BirthDate`,
           IF(myboard = 1, IF(m.`BirthDate` IS NULL, 0, 1), NULL) AS `BirthFromRecord`,
           IF(myboard = 1, TIMESTAMPDIFF(YEAR, IFNULL(m.`BirthDate`, v.`BirthDate`), mytoday), NULL) AS `Age`,
           IF(myboard = 1, IF(IFNULL(m.`Sex`, '') <> '', m.`Sex`, v.`Sex`), NULL) AS `Sex`,
           IF(myboard = 1, v.`ForeignCitizen`, NULL) AS `ForeignCitizen`,
           IF(myboard = 1, DATE_FORMAT(v.`PaperConsentOn`, '%Y-%m-%d'), NULL) AS `PaperConsentOn`,
           IF(myboard = 1, v.`PaperConsentByName`, NULL) AS `PaperConsentByName`,
           IF(myboard = 1, myhas, NULL) AS `AppConsent`,
           IF(IFNULL(v.`UserID`, p.`UserID`) IS NULL, 0, 1) AS `HasAccount`, v.`AddedByName`, DATE_FORMAT(v.`AddedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AddedAt`
        FROM `Volunteers` v
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID`
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        WHERE v.`VolunteerID` = _VolunteerID;
    SELECT 'signups' AS _set, t.`SignupID`, t.`ActionID`, a.`Title`, DATE_FORMAT(a.`StartsOn`, '%Y-%m-%d') AS `StartsOn`, DATE_FORMAT(a.`EndsOn`, '%Y-%m-%d') AS `EndsOn`,
           a.`Status` AS `ActionStatus`, a.`LongTerm`, a.`WithChildren`, t.`Status`, t.`Reasons`, t.`ContractSigned`, s.`ContractName`,
           IF(myboard = 1, t.`AgeCode`, NULL) AS `AgeCode`, IF(myboard = 1, t.`ChildWorkOk`, NULL) AS `ChildWorkOk`,
           CAST(IFNULL((SELECT SUM(h.`Minutes`) FROM `VolunteerHours` h WHERE h.`SignupID` = t.`SignupID` AND h.`Status` = 'confirmed'), 0) AS UNSIGNED) AS `MinutesConfirmed`
        FROM `tmpVolSignups` t
        INNER JOIN `VolunteerSignups` s ON s.`SignupID` = t.`SignupID`
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = t.`ActionID`
        ORDER BY a.`StartsOn` DESC, a.`ActionID` DESC;
    SELECT 'hours' AS _set, h.`HoursID`, h.`SignupID`, h.`ActionID`, a.`Title`, DATE_FORMAT(h.`Day`, '%Y-%m-%d') AS `Day`, TIME_FORMAT(h.`FromTime`, '%H:%i') AS `From`,
           TIME_FORMAT(h.`ToTime`, '%H:%i') AS `To`, h.`Minutes`, h.`Status`, h.`ConfirmedHow`, h.`DisputeReason`, h.`EnteredByName`, h.`ConfirmedByName`
        FROM `VolunteerHours` h INNER JOIN `VolunteerActions` a ON a.`ActionID` = h.`ActionID`
        WHERE h.`VolunteerID` = _VolunteerID ORDER BY h.`Day` DESC, h.`FromTime`;
    SELECT 'weeks' AS _set, DATE_FORMAT(h.`Day` - INTERVAL WEEKDAY(h.`Day`) DAY, '%Y-%m-%d') AS `Monday`, CAST(SUM(h.`Minutes`) AS UNSIGNED) AS `Minutes`
        FROM `VolunteerHours` h WHERE h.`VolunteerID` = _VolunteerID AND h.`Status` = 'confirmed'
        GROUP BY `Monday` HAVING SUM(h.`Minutes`) > 38 * 60 ORDER BY `Monday` DESC;
    SELECT 'costs' AS _set, k.`CostID`, k.`ActionID`, k.`Kind`, e.`EntryID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `Day`, e.`AmountCents`, e.`DocumentNo`,
           e.`CashDocKind`, e.`CashDocYear`, e.`CashDocNo`, IF(e.`StornoByEntryID` IS NULL, 0, 1) AS `Stornoed`, k.`AddedByName`
        FROM `VolunteerCosts` k INNER JOIN `TreasuryEntries` e ON e.`EntryID` = k.`EntryID`
        WHERE k.`VolunteerID` = _VolunteerID AND mymoney = 1 ORDER BY e.`EntryDate` DESC, e.`EntryID` DESC;
    SELECT 'unlinked' AS _set, e.`EntryID`, DATE_FORMAT(e.`EntryDate`, '%Y-%m-%d') AS `Day`, e.`AmountCents`, e.`Description`, e.`DocumentNo`, e.`AccountID`
        FROM `TreasuryEntries` e
        WHERE e.`ClubID` = myclub AND mymoney = 1 AND e.`Kind` = 'out' AND e.`Type` = 'volunteer' AND e.`Status` = 'booked' AND e.`AmountCents` > 0
          AND e.`StornoByEntryID` IS NULL AND e.`StornoOfEntryID` IS NULL
          AND NOT EXISTS (SELECT 1 FROM `VolunteerCosts` k WHERE k.`EntryID` = e.`EntryID`)
        ORDER BY e.`EntryDate` DESC LIMIT 50;
    SELECT 'confirmations' AS _set, c.`ConfirmationID`, c.`Status`, DATE_FORMAT(c.`FromDay`, '%Y-%m-%d') AS `FromDay`, DATE_FORMAT(c.`ToDay`, '%Y-%m-%d') AS `ToDay`,
           c.`Minutes`, c.`AskedByName`, DATE_FORMAT(c.`AskedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `AskedAt`, c.`IssuedByName`,
           DATE_FORMAT(c.`IssuedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `IssuedAt`
        FROM `VolunteerConfirmations` c WHERE c.`VolunteerID` = _VolunteerID ORDER BY c.`ConfirmationID` DESC;
    DROP TEMPORARY TABLE IF EXISTS `tmpVolSignups`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
