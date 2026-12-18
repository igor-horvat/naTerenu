USE `naTerenu`;
DROP PROCEDURE IF EXISTS `EventOccMembersFill`;
DELIMITER $$
CREATE PROCEDURE `EventOccMembersFill`()
MyProc:BEGIN
    -- THE OCCURRENCE'S LIST (PLAN §4.7, §4.1 step 7; task 16): who is asked "Dolazim / Ne dolazim" for each row of
    -- tmpEventOcc (EventOccurrencesFill first) -- into the TEMPORARY table tmpOccMembers (EventID, OccurDate, MemberID).
    -- A member is on it when one of their stays in one of the event's groups COVERS THE OCCURRENCE'S DAY (FromDate <= day
    -- and ToDate after it or open: a member moved today is in the new group today) and they had not left by that day.
    -- So a member who left or moved drops out of the FUTURE lists, and the past ones keep them (history stays).
    -- calendarRules.ts onList is its twin. Internal: no result set.
    DROP TEMPORARY TABLE IF EXISTS `tmpOccMembers`;
    CREATE TEMPORARY TABLE `tmpOccMembers` (
        `EventID`   int(11) UNSIGNED NOT NULL,
        `OccurDate` date NOT NULL,
        `MemberID`  int(11) UNSIGNED NOT NULL,
        `GroupID`   int(11) UNSIGNED NOT NULL,
        PRIMARY KEY (`EventID`, `OccurDate`, `MemberID`),
        KEY `IX_tmpOccMembers_Member` (`MemberID`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpOccMembers` (`EventID`, `OccurDate`, `MemberID`, `GroupID`)
        SELECT o.`EventID`, o.`OccurDate`, mg.`MemberID`, MIN(mg.`GroupID`)
        FROM `tmpEventOcc` o
        INNER JOIN `EventGroups` eg ON eg.`EventID` = o.`EventID`
        INNER JOIN `MemberGroups` mg ON mg.`GroupID` = eg.`GroupID` AND mg.`FromDate` <= o.`OccurDate`
                                    AND (mg.`ToDate` IS NULL OR mg.`ToDate` > o.`OccurDate`)
        INNER JOIN `ClubMembers` m ON m.`MemberID` = mg.`MemberID` AND (m.`LeftDate` IS NULL OR m.`LeftDate` > o.`OccurDate`)
        GROUP BY o.`EventID`, o.`OccurDate`, mg.`MemberID`;
END $$

DELIMITER ;
