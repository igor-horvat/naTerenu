USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundMine`;
DELIMITER $$
CREATE PROCEDURE `BackgroundMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- sensitive-exempt: the caller's OWN criminal-record records only (PLAN §4.13 step 4 "the person sees their own record and who looked at it"); a look at one's own data is never logged
    -- MY POSEBNO UVJERENJE, IN EVERY CLUB (task 21): the checks the clubs recorded about me (dates and "clear"), the bans (the
    -- kind, "od", the steps, lifted -- never an offence: there is none), the clubs whose list I am on, and WHO LOOKED: every row
    -- of the sensitive-data log whose subject is my person (who, as which role, when, what, from which app). Nothing about
    -- anybody else. Sets: checks, bans, lists, looks.
    DECLARE myperson INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT p.`PersonID` INTO myperson FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
    SELECT 'checks' AS _set, b.`BackgroundCheckID`, b.`ClubID`, c.`ShortName` AS `ClubName`, b.`ConsentOn`, b.`RequestedOn`, b.`IssuedOn`, b.`Clear`,
        b.`NextCheckOn`, b.`EnteredByName`, b.`EnteredAt`
        FROM `BackgroundChecks` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID`
        WHERE b.`UserID` = _UserID ORDER BY b.`BackgroundCheckID` DESC;
    SELECT 'bans' AS _set, w.`BanID`, w.`ClubID`, c.`ShortName` AS `ClubName`, w.`Kind`, w.`FromDate`, w.`RemovedOn`, w.`ConvictionOn`, w.`ContractBy`,
        w.`ContractStep`, w.`ContractDoneOn`, w.`OfficeBy`, w.`OfficeStep`, w.`OfficeDoneOn`, w.`LiftedAt`, w.`LiftReason`
        FROM `ChildWorkBans` w INNER JOIN `Clubs` c ON c.`ClubID` = w.`ClubID`
        WHERE w.`UserID` = _UserID ORDER BY w.`BanID` DESC;
    SELECT 'lists' AS _set, b.`BgPersonID`, b.`ClubID`, c.`ShortName` AS `ClubName`, b.`Kind`, b.`AddedAt`
        FROM `BackgroundAdded` b INNER JOIN `Clubs` c ON c.`ClubID` = b.`ClubID`
        WHERE b.`UserID` = _UserID AND b.`EndedAt` IS NULL ORDER BY b.`BgPersonID`;
    SELECT 'looks' AS _set, l.`LogID`, l.`ClubID`, c.`ShortName` AS `ClubName`, l.`At`, l.`ByName`, l.`ByRole`, l.`Action`, l.`Context`, l.`App`
        FROM `SensitiveAccessSubjects` s
        INNER JOIN `SensitiveAccessLog` l ON l.`LogID` = s.`LogID` AND l.`Kind` = 'background'
        INNER JOIN `Clubs` c ON c.`ClubID` = l.`ClubID`
        WHERE s.`PersonID` = myperson AND s.`MemberID` IS NULL AND myperson > 0
        ORDER BY l.`LogID` DESC LIMIT 200;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
