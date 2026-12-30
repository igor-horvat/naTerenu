USE `naTerenu`;
DROP PROCEDURE IF EXISTS `BackgroundPersonSets`;
DELIMITER $$
CREATE PROCEDURE `BackgroundPersonSets`(
    IN _ClubID        INT UNSIGNED,
    IN _SubjectUserID INT UNSIGNED,
    IN _Role          VARCHAR(20),       -- BackgroundAccess's answer
    IN _IsPresident   TINYINT UNSIGNED,
    IN _WriteCode     INT
)
MyProc:BEGIN
    -- sensitive-source: selects one person's BackgroundChecks / ChildWorkBans to the client; every caller has decided the access (BackgroundAccess) and logged the look or the change
    -- ONE PERSON'S CRIMINAL-RECORD PAGE (PLAN §4.13; task 21), the same sets for BackgroundPersonGet and after every write
    -- (a check saved or deleted, a ban recorded, a step, a lift), so a write is not followed by a second logged read:
    --   person  { UserID, Name, Surname, Roles, Why, Groups, AddedKind, BgPersonID }
    --   status  { Status, Icon, IssuedOn, NextCheckOn, DaysLeft, ConsentOn, RequestedOn, BanID, BanKind } (BackgroundStatusFill)
    --   checks  the checks, newest first: ONLY DATES AND "CLEAR" (there is nothing else to leave: the table has no other column)
    --   bans    the bans: the kind, "od", the three dated steps and "done", lifted -- never an offence (no such column)
    --   my      { Role, IsPresident, CanWrite, CanBan, Months }
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    CALL `BackgroundStatusFill`(_ClubID, mytoday);
    SELECT 'person' AS _set, u.`UserID`, u.`Name`, u.`Surname`,
        IFNULL((SELECT GROUP_CONCAT(DISTINCT r.`Role` ORDER BY r.`Role` SEPARATOR ',') FROM `ClubRoles` r
                WHERE r.`ClubID` = _ClubID AND r.`UserID` = u.`UserID` AND r.`Active` = 1), '') AS `Roles`,
        IFNULL(t.`Why`, 'former') AS `Why`, IFNULL(t.`Groups`, '') AS `Groups`, t.`AddedKind`, t.`BgPersonID`
        FROM `Users` u LEFT JOIN `tmpBgStatus` t ON t.`UserID` = u.`UserID` WHERE u.`UserID` = _SubjectUserID;
    SELECT 'status' AS _set, t.`Status`, t.`Icon`, t.`IssuedOn`, t.`NextCheckOn`, t.`DaysLeft`, t.`ConsentOn`, t.`RequestedOn`, t.`BanID`, t.`BanKind`
        FROM `tmpBgStatus` t WHERE t.`UserID` = _SubjectUserID;
    SELECT 'checks' AS _set, b.`BackgroundCheckID`, b.`ConsentOn`, b.`RequestedOn`, b.`IssuedOn`, b.`Clear`, b.`NextCheckOn`, b.`IntervalMonths`,
        b.`EnteredRole`, b.`EnteredByName`, b.`EnteredAt`, b.`ChangedAt`, b.`ChangedByName`
        FROM `BackgroundChecks` b WHERE b.`ClubID` = _ClubID AND b.`UserID` = _SubjectUserID
        ORDER BY b.`BackgroundCheckID` DESC LIMIT 20;
    SELECT 'bans' AS _set, w.`BanID`, w.`Kind`, w.`FromDate`, w.`RemovedOn`, w.`RemovedGroups`, w.`ConvictionOn`, w.`RemovedBy`,
        w.`ContractBy`, w.`ContractStep`, w.`ContractDoneOn`, w.`OfficeBy`, w.`OfficeStep`, w.`OfficeDoneOn`,
        w.`CreatedByName`, w.`CreatedAt`, w.`ChangedAt`, w.`LiftedAt`, w.`LiftedByName`, w.`LiftReason`, IF(w.`LiftedAt` IS NULL, 1, 0) AS `Active`
        FROM `ChildWorkBans` w WHERE w.`ClubID` = _ClubID AND w.`UserID` = _SubjectUserID
        ORDER BY w.`LiftedAt` IS NULL DESC, w.`BanID` DESC;
    SELECT 'my' AS _set, _Role AS `Role`, IFNULL(_IsPresident, 0) AS `IsPresident`, IF(IFNULL(_WriteCode, 0) = 0, 1, 0) AS `CanWrite`,
        IF(IFNULL(_IsPresident, 0) = 1 AND IFNULL(_WriteCode, 0) IN (0, 117401), 1, 0) AS `CanBan`,
        IFNULL((SELECT c.`BackgroundMonths` FROM `Clubs` c WHERE c.`ClubID` = _ClubID), 12) AS `Months`;
END $$

DELIMITER ;
