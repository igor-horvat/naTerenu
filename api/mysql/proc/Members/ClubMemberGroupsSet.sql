USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberGroupsSet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberGroupsSet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _GroupIDs VARCHAR(255)        -- '3,5': the groups the member is in from today; '' = in none
)
MyProc:BEGIN
    -- MOVE A MEMBER BETWEEN GROUPS, HISTORY KEPT (PLAN §4.1 step 7): THE PRESIDENT OR THE
    -- SECRETARY. The list is the member's groups from today: a group that is not in it any more
    -- gets ToDate = today (the row stays), a new one a row from today, one that stays is not
    -- touched. Only active groups of the club's CURRENT season. The club comes from the row.
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117505 a group that is not an active group of this club's current season
    --        | 117511 the member has left.
    -- Sets: member { MemberID, ClubID, GroupIDs }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myleft DATE DEFAULT NULL;
    DECLARE mylist VARCHAR(255) DEFAULT TRIM(IFNULL(_GroupIDs, ''));
    DECLARE mycount, myvalid INT DEFAULT 0;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberGroupsSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT m.`ClubID`, m.`LeftDate` INTO myclub, myleft FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL THEN
        SELECT 117511 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylist <> '' THEN
        IF mylist NOT REGEXP '^[0-9]+(,[0-9]+){0,19}$' THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT COUNT(DISTINCT j.`id`), COUNT(DISTINCT g.`GroupID`) INTO mycount, myvalid
            FROM JSON_TABLE(CONCAT('[', mylist, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            LEFT JOIN `ClubGroups` g ON g.`GroupID` = j.`id` AND g.`ClubID` = myclub AND g.`Active` = 1
                AND g.`SeasonID` IN (SELECT s.`SeasonID` FROM `Seasons` s WHERE s.`ClubID` = myclub AND s.`IsCurrent` = 1);
        IF myvalid <> mycount THEN
            SELECT 117505 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    UPDATE `MemberGroups` mg SET mg.`ToDate` = GREATEST(CURDATE(), mg.`FromDate`)
        WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL
          AND (mylist = '' OR NOT FIND_IN_SET(mg.`GroupID`, mylist));
    IF mylist <> '' THEN
        INSERT INTO `MemberGroups` (`MemberID`, `GroupID`, `FromDate`, `AddedByUserID`)
            SELECT DISTINCT _MemberID, j.`id`, CURDATE(), _UserID
            FROM JSON_TABLE(CONCAT('[', mylist, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j
            WHERE NOT EXISTS (SELECT 1 FROM `MemberGroups` o WHERE o.`MemberID` = _MemberID AND o.`GroupID` = j.`id` AND o.`ToDate` IS NULL);
    END IF;
    -- task 18: the chat's rosters follow, in the same call (ChatRosterSync)
    CALL `ChatRosterSync`(myclub);
    COMMIT;
    SELECT 'member' AS _set, _MemberID AS `MemberID`, myclub AS `ClubID`,
        IFNULL((SELECT GROUP_CONCAT(mg.`GroupID` ORDER BY mg.`GroupID` SEPARATOR ',')
                FROM `MemberGroups` mg WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL), '') AS `GroupIDs`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
