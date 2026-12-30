USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VolunteerBanEnforce`;
DELIMITER $$
CREATE PROCEDURE `VolunteerBanEnforce`(
    IN  _ClubID  INT UNSIGNED,
    IN  _UserID  INT UNSIGNED,
    OUT _Removed INT
)
MyProc:BEGIN
    -- A CHILD-WORK BAN TAKES THE PERSON OFF EVERY VOLUNTEER ACTION WITH CHILDREN THAT HAS NOT ENDED (PLAN §4.28 step 4, §4.13 step 3;
    -- task 83), in the ban's own transaction (ChildWorkBanCreate calls this beside ChildWorkBanGroupsEnforce): the sign-ups of the
    -- account's volunteer rows (Kind adult; a member whose person is this account) become 'removed', with no reason stored and nobody
    -- told why. Nothing puts them back: accepting again asks VolunteerChildWorkOk. Internal; selects nothing; opens no transaction.
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    UPDATE `VolunteerSignups` s
        INNER JOIN `VolunteerActions` a ON a.`ActionID` = s.`ActionID`
        INNER JOIN `Volunteers` v ON v.`VolunteerID` = s.`VolunteerID`
        LEFT JOIN `ClubMembers` m ON m.`MemberID` = v.`MemberID` AND v.`Kind` = 'member'
        LEFT JOIN `Persons` p ON p.`PersonID` = m.`PersonID`
        SET s.`Status` = 'removed', s.`DecidedByUserID` = NULL, s.`DecidedByName` = '', s.`DecidedAt` = UTC_TIMESTAMP(), s.`DecideNote` = ''
        WHERE a.`ClubID` = _ClubID AND a.`WithChildren` = 1 AND a.`Status` <> 'cancelled' AND a.`EndsOn` >= mytoday
          AND s.`Status` IN ('signed', 'accepted') AND IFNULL(v.`UserID`, p.`UserID`) = _UserID;
    SET _Removed = ROW_COUNT();
END $$

DELIMITER ;
