USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AttendanceGuestsFind`;
DELIMITER $$
CREATE PROCEDURE `AttendanceGuestsFind`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,
    IN _Q         VARCHAR(60)      -- at least 2 characters of a name or surname, or a member number
)
MyProc:BEGIN
    -- "A PLAYER FROM ANOTHER GROUP OF THE CLUB AS A GUEST" (PLAN §4.8 step 1; task 17): the picker. Only for whoever may
    -- WRITE the sheet now (AttendanceAccessCheck), at most 20 members of the event's club who are in one of its groups
    -- that day, had not left by then and are NOT on the occurrence's list or the sheet already -- with the number, the
    -- name and the group only (a coach sees no other field of another group's member). Codes: 117721 (403) | 117707 |
    -- the write codes (117722 ...) | 117734 fewer than 2 characters.
    -- Sets: guests { MemberID, MemberNo, Name, Surname, GroupName }.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE myuntil DATE DEFAULT NULL;
    DECLARE myq VARCHAR(60) DEFAULT TRIM(IFNULL(_Q, ''));
    CALL `AttendanceAccessCheck`(_UserID, _EventID, _OccurDate, mycode, myclub, myboard, mywc, myuntil);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mywc <> 0 THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myq) < 2 THEN
        SELECT 117734 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `EventOccMembersFill`();
    SELECT 'guests' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, MIN(g.`Name`) AS `GroupName`
        FROM `ClubMembers` m
        INNER JOIN `MemberGroups` mg ON mg.`MemberID` = m.`MemberID` AND mg.`FromDate` <= _OccurDate AND (mg.`ToDate` IS NULL OR mg.`ToDate` > _OccurDate)
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` AND g.`ClubID` = myclub
        WHERE m.`ClubID` = myclub AND (m.`LeftDate` IS NULL OR m.`LeftDate` > _OccurDate)
          AND (CONCAT(m.`Name`, ' ', m.`Surname`) LIKE CONCAT('%', myq, '%') OR CONCAT(m.`Surname`, ' ', m.`Name`) LIKE CONCAT('%', myq, '%')
               OR CAST(m.`MemberNo` AS CHAR) COLLATE utf8mb4_unicode_ci = myq)
          AND NOT EXISTS (SELECT 1 FROM `tmpOccMembers` om WHERE om.`MemberID` = m.`MemberID`)
          AND NOT EXISTS (SELECT 1 FROM `Attendance` a WHERE a.`EventID` = _EventID AND a.`OccurDate` = _OccurDate AND a.`MemberID` = m.`MemberID`)
        GROUP BY m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`
        ORDER BY m.`Surname`, m.`Name`
        LIMIT 20;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
