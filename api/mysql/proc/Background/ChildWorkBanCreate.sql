USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChildWorkBanCreate`;
DELIMITER $$
CREATE PROCEDURE `ChildWorkBanCreate`(
    IN _UserID        INT UNSIGNED,
    IN _ClubID        INT UNSIGNED,
    IN _SubjectUserID INT UNSIGNED,
    IN _Kind          VARCHAR(12),      -- pending (a case is open) | conviction
    IN _FromDate      DATE,             -- "ne smije raditi s djecom od"; NULL = today
    IN _ConvictionOn  DATE,             -- a conviction: the day the club learned of it (the steps count from it); NULL = FromDate
    IN _Session       CHAR(36)
)
MyProc:BEGIN
    -- "NE SMIJE RADITI S DJECOM OD <DATE>" (PLAN §4.13 step 3; Zakon o sportu čl. 111; task 21): THE PRESIDENT ONLY (117892 for
    -- the secretary even with the switch), THE ROUTE NEEDS THE STEP-UP. IN ONE TRANSACTION:
    --   1 the ban (ChildWorkBans) -- a pending case, or a conviction; a pending case of the same person BECOMES the conviction
    --     (the same row: its "od" stays, the steps count from ConvictionOn); a second open ban is refused (117900)
    --   2 THE PERSON LEAVES EVERY GROUP WITH MINORS AND ITS CONVERSATIONS: ChatRemoveFromMinors (an open ChatExclusions row,
    --     then ChatRosterSync, whose first step ChildWorkBanGroupsEnforce deletes their GroupCoaches rows of the current groups
    --     with minors; then the chat's rosters follow without them) -- RemovedOn = today
    --   3 for a conviction THE THREE DATED STEPS (backgroundRules.ts banSteps is the twin): removed by ConvictionOn + 3 days (done
    --     by 2, at once), the contract ended by + 8 days (open when the person coaches / manages or has a contract with the club,
    --     else n/a), the office left by + 30 days (open when they hold a board office, else n/a) -- the president marks them
    --   2b off every volunteers' action with children that has not ended (VolunteerBanEnforce; task 83, PLAN §4.28 step 4)
    --   4 the sensitive-data log ('background' / create | change / 'ban')
    -- NEVER THE OFFENCE: there is no such column, no such parameter. The days: today or before, at most a year back (117901).
    -- Codes: 117001 | 117891 | 117892 | 117401 | 117003 / 117004 | 117893 | 117900 | 117901 | 117903 a kind | 117919.
    -- Sets: ban { BanID, Created, Kind, FromDate, ConvictionOn, RemovedBy, ContractBy, OfficeBy }, removed [{ GroupID, Name }]
    -- (the groups left), then BackgroundPersonSets'.
    DECLARE mycode, mywc INT DEFAULT 0;
    DECLARE myvolremoved INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mypres TINYINT UNSIGNED DEFAULT 0;
    DECLARE myopen INT UNSIGNED DEFAULT 0;
    DECLARE myopenkind VARCHAR(12) DEFAULT '';
    DECLARE myopenfrom DATE DEFAULT NULL;
    DECLARE myfrom, myconv DATE DEFAULT NULL;
    DECLARE mycontract, myoffice VARCHAR(4) DEFAULT 'na';
    DECLARE myban INT UNSIGNED DEFAULT 0;
    DECLARE mycreated TINYINT UNSIGNED DEFAULT 0;
    DECLARE myremoved INT DEFAULT 0;
    DECLARE myname, mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ChildWorkBanCreate: ', IFNULL(@myerr, '')), 100));
        SELECT 117919 AS exit_code;
    END;
    CALL `BackgroundAccess`(_UserID, _ClubID, mycode, myrole, mypres, mywc);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 THEN
        SELECT 117892 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: child: a ban on working with children is always recorded and carried out
    IF mywc NOT IN (0, 117401) THEN
        SELECT mywc AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(_Kind, '') NOT IN ('pending', 'conviction') THEN
        SELECT 117903 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubPeopleFill`(_ClubID);
    IF IFNULL(_SubjectUserID, 0) = 0 OR (NOT EXISTS (SELECT 1 FROM `tmpClubPeople` t WHERE t.`UserID` = _SubjectUserID)
                                         AND NOT EXISTS (SELECT 1 FROM `BackgroundAdded` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _SubjectUserID AND p.`EndedAt` IS NULL)) THEN
        SELECT 117893 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT w.`BanID`, w.`Kind`, w.`FromDate` INTO myopen, myopenkind, myopenfrom FROM `ChildWorkBans` w
        WHERE w.`ClubID` = _ClubID AND w.`UserID` = _SubjectUserID AND w.`LiftedAt` IS NULL ORDER BY w.`BanID` DESC LIMIT 1;
    IF IFNULL(myopen, 0) > 0 AND (myopenkind = 'conviction' OR _Kind = 'pending') THEN
        SELECT 117900 AS exit_code; LEAVE MyProc;
    END IF;
    SET myfrom = IF(IFNULL(myopen, 0) > 0, myopenfrom, IFNULL(_FromDate, mytoday));
    IF myfrom > mytoday OR myfrom < mytoday - INTERVAL 1 YEAR THEN
        SELECT 117901 AS exit_code; LEAVE MyProc;
    END IF;
    IF _Kind = 'conviction' THEN
        SET myconv = IFNULL(_ConvictionOn, IF(IFNULL(myopen, 0) > 0, mytoday, myfrom));
        IF myconv > mytoday OR myconv < myfrom OR myconv < mytoday - INTERVAL 1 YEAR THEN
            SELECT 117901 AS exit_code; LEAVE MyProc;
        END IF;
        -- which of the two steps apply: the contract (a coach / team manager, or a contract on the coach's profile), the office
        SET mycontract = IF(EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = _SubjectUserID AND r.`Active` = 1 AND r.`Role` IN ('coach', 'team_manager'))
                            OR EXISTS (SELECT 1 FROM `CoachProfiles` p WHERE p.`ClubID` = _ClubID AND p.`UserID` = _SubjectUserID AND p.`HasContract` = 1), 'open', 'na');
        SET myoffice = IF(EXISTS (SELECT 1 FROM `ClubRoles` r WHERE r.`ClubID` = _ClubID AND r.`UserID` = _SubjectUserID AND r.`Active` = 1 AND r.`Role` IN ('president', 'treasurer', 'secretary')), 'open', 'na');
    END IF;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _SubjectUserID), '');
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    -- the groups they will leave (for the answer): their roles' rows of the current groups with minors
    CALL `ClubMinorGroupsFill`(_ClubID, mytoday);
    DROP TEMPORARY TABLE IF EXISTS `tmpBanRemoved`;
    CREATE TEMPORARY TABLE `tmpBanRemoved` (`GroupID` INT UNSIGNED NOT NULL PRIMARY KEY, `Name` VARCHAR(60) NOT NULL) ENGINE=MEMORY;
    INSERT IGNORE INTO `tmpBanRemoved` (`GroupID`, `Name`)
        SELECT g.`GroupID`, g.`Name` FROM `GroupCoaches` gc
        INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID` AND r.`ClubID` = _ClubID AND r.`UserID` = _SubjectUserID
        INNER JOIN `tmpMinorGroups` t ON t.`GroupID` = gc.`GroupID` AND t.`Minors` = 1
        INNER JOIN `ClubGroups` g ON g.`GroupID` = gc.`GroupID`;
    SELECT COUNT(*) INTO myremoved FROM `tmpBanRemoved`;
    START TRANSACTION;
    IF IFNULL(myopen, 0) > 0 THEN
        UPDATE `ChildWorkBans` SET `Kind` = 'conviction', `ConvictionOn` = myconv, `RemovedBy` = myconv + INTERVAL 3 DAY,
            `ContractBy` = myconv + INTERVAL 8 DAY, `ContractStep` = mycontract, `OfficeBy` = myconv + INTERVAL 30 DAY, `OfficeStep` = myoffice,
            `RemovedGroups` = `RemovedGroups` + myremoved, `RemovedOn` = IFNULL(`RemovedOn`, mytoday), `ChangedAt` = NOW()
            WHERE `BanID` = myopen;
        SET myban = myopen, mycreated = 0;
    ELSE
        INSERT INTO `ChildWorkBans` (`ClubID`, `UserID`, `PersonName`, `Kind`, `FromDate`, `RemovedOn`, `RemovedGroups`, `ConvictionOn`, `RemovedBy`,
            `ContractBy`, `ContractStep`, `OfficeBy`, `OfficeStep`, `CreatedByUserID`, `CreatedByName`)
        VALUES (_ClubID, _SubjectUserID, myname, _Kind, myfrom, mytoday, myremoved, myconv,
            IF(_Kind = 'conviction', myconv + INTERVAL 3 DAY, NULL),
            IF(_Kind = 'conviction', myconv + INTERVAL 8 DAY, NULL), IF(_Kind = 'conviction', mycontract, NULL),
            IF(_Kind = 'conviction', myconv + INTERVAL 30 DAY, NULL), IF(_Kind = 'conviction', myoffice, NULL),
            _UserID, mybyname);
        SET myban = LAST_INSERT_ID(), mycreated = 1;
    END IF;
    -- out of every group with minors and every conversation with minors, IN THIS CALL (ChatRosterSync -> ChildWorkBanGroupsEnforce)
    CALL `ChatRemoveFromMinors`(_ClubID, _SubjectUserID, 'safeguarding', _UserID);
    -- and off every volunteers' action with children that has not ended (task 83, PLAN §4.28 step 4)
    CALL `VolunteerBanEnforce`(_ClubID, _SubjectUserID, myvolremoved);
    CALL `SensitiveSubjectsReset`();
    INSERT IGNORE INTO `tmpSensPersons` (`PersonID`) SELECT p.`PersonID` FROM `Persons` p WHERE p.`UserID` = _SubjectUserID;
    CALL `SensitiveAccessLogAdd`(_ClubID, _UserID, myrole, 'background', IF(mycreated = 1, 'create', 'change'), 'ban', NULL, NULL, NULL, _Session);
    COMMIT;
    SELECT 'ban' AS _set, w.`BanID`, mycreated AS `Created`, w.`Kind`, w.`FromDate`, w.`RemovedOn`, w.`ConvictionOn`, w.`RemovedBy`,
        w.`ContractBy`, w.`ContractStep`, w.`OfficeBy`, w.`OfficeStep`
        FROM `ChildWorkBans` w WHERE w.`BanID` = myban;
    SELECT 'removed' AS _set, r.`GroupID`, r.`Name` FROM `tmpBanRemoved` r ORDER BY r.`Name`;
    DROP TEMPORARY TABLE IF EXISTS `tmpBanRemoved`;
    CALL `BackgroundPersonSets`(_ClubID, _SubjectUserID, myrole, mypres, mywc);
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
