USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberInviteBatch`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberInviteBatch`(
    IN _UserID    INT UNSIGNED,
    IN _ClubID    INT UNSIGNED,
    IN _MemberIDs TEXT              -- '12,15,18': the members picked (at most 500)
)
MyProc:BEGIN
    -- "ČLANOVI -> POZIVNICE": THE BATCH (PLAN §3.2 step 1, §4.1 step 4; iZgrada's invite batch; task
    -- 10): THE PRESIDENT OR THE SECRETARY. For every member picked, an invitation is QUEUED to
    --   * each PARENT's e-mail on the record (contacts mother / father / legal_guardian), or, when
    --     there is none, the first 'other' contact with an e-mail -- for a member not of full age;
    --   * the member's OWN e-mail (contact 'self') -- for a member of full age.
    -- (Grandparents are never invited by the club: a guardian adds a helper. A 16-17-year-old's own
    -- account is invited one by one: ClubMemberInviteOne.) MemberInviteQueue decides each one and
    -- says why it skipped. NOTHING IS SENT HERE: the worker mails the queued rows of an ACTIVE club;
    -- IN SETUP THE BATCH IS PREPARED and goes out when the club goes active (Prepared = 1).
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117554 no members, or too many | 117010.
    -- Sets: results [{ MemberID, MemberNo, Name, Surname, Email, InviteID, Skip }] (a member with
    --       no usable address comes once, Skip 'noEmail'), summary { Queued, Skipped, Prepared }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydone INT DEFAULT 0;
    DECLARE mymember, mycontact, myinvite INT UNSIGNED DEFAULT 0;
    DECLARE myemail, mycname VARCHAR(100) DEFAULT '';
    DECLARE myrel VARCHAR(20) DEFAULT '';
    DECLARE myskip VARCHAR(12) DEFAULT '';
    DECLARE myqueued, myreached, mypicked INT DEFAULT 0;
    DECLARE mycur CURSOR FOR
        SELECT m.`MemberID`, k.`ContactID`, k.`Email`, k.`Name`, k.`Relation`
        FROM `tmpInvitePick` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` AND m.`ClubID` = _ClubID
        INNER JOIN `MemberContacts` k ON k.`MemberID` = m.`MemberID` AND k.`Email` <> ''
        WHERE (k.`Relation` = 'self' AND (m.`BirthDate` IS NULL OR TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) >= 18))
           OR (k.`Relation` IN ('mother', 'father', 'legal_guardian'))
           OR (k.`Relation` = 'other'
               AND NOT EXISTS (SELECT 1 FROM `MemberContacts` o WHERE o.`MemberID` = m.`MemberID` AND o.`Email` <> ''
                               AND (o.`Relation` IN ('mother', 'father', 'legal_guardian')
                                    OR (o.`Relation` = 'other' AND (o.`Ord` < k.`Ord` OR (o.`Ord` = k.`Ord` AND o.`ContactID` < k.`ContactID`))))))
        ORDER BY m.`MemberID`, k.`Ord`, k.`ContactID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubMemberInviteBatch: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_MemberIDs, '') NOT REGEXP '^[0-9]+(,[0-9]+){0,499}$' THEN
        SELECT 117554 AS exit_code; LEAVE MyProc;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS `tmpInvitePick`;
    CREATE TEMPORARY TABLE `tmpInvitePick` (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpInvitePick` (`MemberID`)
        SELECT j.`id` FROM JSON_TABLE(CONCAT('[', _MemberIDs, ']'), '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$')) j;
    DROP TEMPORARY TABLE IF EXISTS `tmpInviteResult`;
    CREATE TEMPORARY TABLE `tmpInviteResult` (`MemberID` INT UNSIGNED NOT NULL, `Email` VARCHAR(100) NOT NULL DEFAULT '',
        `InviteID` INT UNSIGNED NOT NULL DEFAULT 0, `Skip` VARCHAR(12) NOT NULL DEFAULT '') ENGINE=MEMORY;
    START TRANSACTION;
    SET mydone = 0;
    OPEN mycur;
    readLoop: LOOP
        FETCH mycur INTO mymember, mycontact, myemail, mycname, myrel;
        IF mydone = 1 THEN
            LEAVE readLoop;
        END IF;
        CALL `MemberInviteQueue`(mymember, myemail, mycname, myrel, _UserID, myinvite, myskip);
        INSERT INTO `tmpInviteResult` (`MemberID`, `Email`, `InviteID`, `Skip`) VALUES (mymember, LOWER(TRIM(myemail)), myinvite, myskip);
        -- only FETCH may end the loop (a SELECT ... INTO that finds nothing raises NOT FOUND too)
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;
    -- (a temporary table cannot be named twice in one statement: the counts one by one)
    SELECT COUNT(*), COUNT(DISTINCT r.`MemberID`) INTO myqueued, myreached FROM `tmpInviteResult` r WHERE r.`InviteID` > 0;
    SELECT COUNT(*) INTO mypicked FROM `tmpInvitePick` t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` AND m.`ClubID` = _ClubID;
    SELECT 'results' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, IFNULL(r.`Email`, '') AS `Email`,
        IFNULL(r.`InviteID`, 0) AS `InviteID`, IFNULL(r.`Skip`, IF(m.`LeftDate` IS NULL, 'noEmail', 'left')) AS `Skip`
        FROM `tmpInvitePick` t
        INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID` AND m.`ClubID` = _ClubID
        LEFT JOIN `tmpInviteResult` r ON r.`MemberID` = m.`MemberID`
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    SELECT 'summary' AS _set, myqueued AS `Queued`, mypicked - myreached AS `Skipped`, IF(mystatus = 'active', 0, 1) AS `Prepared`;
    DROP TEMPORARY TABLE IF EXISTS `tmpInvitePick`;
    DROP TEMPORARY TABLE IF EXISTS `tmpInviteResult`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
