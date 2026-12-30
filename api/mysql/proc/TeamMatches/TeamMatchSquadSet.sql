USE `naTerenu`;
DROP PROCEDURE IF EXISTS `TeamMatchSquadSet`;
DELIMITER $$
CREATE PROCEDURE `TeamMatchSquadSet`(
    IN _UserID    INT UNSIGNED,
    IN _EventID   INT UNSIGNED,
    IN _OccurDate DATE,
    IN _MemberIDs JSON,          -- [12, 15, ...]: THE WHOLE SQUAD (a member left out is taken off it)
    IN _Session   CHAR(36)
)
MyProc:BEGIN
    -- THE SQUAD (PLAN §4.24 step 2; task 79): a picker (TeamMatchWriteCheck) picks from the occurrence's list those who answered "Dolazim"
    -- (while the event asks; every member of the list when it does not): else 118194. At most the sport's squad (118196). A VALID MEDICAL
    -- CERTIFICATE ON THE MATCH'S DAY where the sport's rule asks (Zakon o sportu čl. 15; MedicalStatusFill: 'expired' or 'missing'
    -- blocks, 'expiring' is still valid): else 118195, with `blocked` naming only the members whose medical data the caller may see
    -- (MedicalVisibleFill: the board any, a coach their groups') and counting the rest. The certificates looked at are LOGGED (one 'list'
    -- row, context 'squad', with the event and the day). 118208 once the match is finished. Nobody is told here: TeamMatchCallSend.
    -- A member taken off keeps the row as 'removed' (told of it with the next call if they had been told they were called).
    -- Sets: refused [{ MemberID }] (118194), blocked [{ MemberID, Status }] + blockedOther { Count } (118195), squad { TeamMatchID,
    -- Called, Removed, Waiting }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mymatch INT UNSIGNED DEFAULT 0;
    DECLARE mysport VARCHAR(30) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myrsvp, myblockrule, myhasrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mymax, mycount, myblocked, myvisible INT DEFAULT 0;
    DECLARE myrole VARCHAR(20) DEFAULT '';
    DECLARE mymedstatus VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('TeamMatchSquadSet: ', IFNULL(@myerr, '')), 100));
        SELECT 118190 AS exit_code;
    END;
    CALL `TeamMatchWriteCheck`(_UserID, _EventID, _OccurDate, 'picker', mycode, myclub, mysport);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF _MemberIDs IS NULL OR JSON_TYPE(_MemberIDs) <> 'ARRAY' OR JSON_LENGTH(_MemberIDs) > 60 THEN
        SELECT 118196 AS exit_code; LEAVE MyProc;
    END IF;
    SET mystatus = IFNULL((SELECT tm.`Status` FROM `TeamMatches` tm WHERE tm.`EventID` = _EventID AND tm.`OccurDate` = _OccurDate), 'planned');
    IF mystatus = 'finished' THEN
        SELECT 118208 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `TeamMatchSportFill`(mysport);
    SELECT s.`SquadMax`, s.`MedicalBlock` INTO mymax, myblockrule FROM `tmpMatchSports` s LIMIT 1;
    SELECT e.`RsvpOn` INTO myrsvp FROM `Events` e WHERE e.`EventID` = _EventID;
    SET myname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID), '');
    CALL `EventOccMembersFill`();
    DROP TEMPORARY TABLE IF EXISTS `tmpSquadPick`;
    CREATE TEMPORARY TABLE `tmpSquadPick` (
        `MemberID` int(11) UNSIGNED NOT NULL,
        `Ok`       tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
        PRIMARY KEY (`MemberID`)
    ) ENGINE=InnoDB;
    INSERT IGNORE INTO `tmpSquadPick` (`MemberID`)
        SELECT j.`id` FROM JSON_TABLE(_MemberIDs, '$[*]' COLUMNS (`id` INT UNSIGNED PATH '$' NULL ON ERROR)) j WHERE IFNULL(j.`id`, 0) > 0;
    -- on the list, and "Dolazim" while the event asks
    UPDATE `tmpSquadPick` t
        INNER JOIN `tmpOccMembers` om ON om.`MemberID` = t.`MemberID`
        LEFT JOIN `EventReplies` r ON r.`EventID` = om.`EventID` AND r.`OccurDate` = om.`OccurDate` AND r.`MemberID` = om.`MemberID`
        SET t.`Ok` = 1
        WHERE myrsvp = 0 OR r.`Answer` = 'yes';
    IF EXISTS (SELECT 1 FROM `tmpSquadPick` WHERE `Ok` = 0) THEN
        SELECT 'refused' AS _set, t.`MemberID` FROM `tmpSquadPick` t WHERE t.`Ok` = 0 ORDER BY t.`MemberID`;
        SELECT 118194 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mycount FROM `tmpSquadPick`;
    IF mycount > mymax THEN
        SELECT 118196 AS exit_code; LEAVE MyProc;
    END IF;
    -- the certificates on the match's day (logged: the caller looked at them)
    IF myblockrule = 1 AND mycount > 0 THEN
        CALL `MedicalStaffAccess`(_UserID, myclub, myrole, myhasrole, mymedstatus);
        CALL `MedicalVisibleFill`(myclub, myrole);
        CALL `MedicalMembersReset`();
        INSERT IGNORE INTO `tmpMedMembers` (`MemberID`) SELECT t.`MemberID` FROM `tmpSquadPick` t;
        CALL `MedicalStatusFill`(myclub, _OccurDate);
        CALL `SensitiveSubjectsReset`();
        INSERT INTO `tmpSensSubjects` (`MemberID`) SELECT s.`MemberID` FROM `tmpMedStatus` s;
        CALL `SensitiveAccessLogAdd`(myclub, _UserID, IF(myrole = '', 'coach', myrole), 'medical', 'list', 'squad', NULL, _EventID, _OccurDate, _Session);
        SELECT COUNT(*) INTO myblocked FROM `tmpMedStatus` s WHERE s.`Status` IN ('expired', 'missing');
        IF myblocked > 0 THEN
            SELECT 'blocked' AS _set, s.`MemberID`, s.`Status` FROM `tmpMedStatus` s
                INNER JOIN `tmpMedVisible` v ON v.`MemberID` = s.`MemberID`
                WHERE s.`Status` IN ('expired', 'missing') ORDER BY s.`MemberID`;
            SELECT COUNT(*) INTO myvisible FROM `tmpMedStatus` s INNER JOIN `tmpMedVisible` v ON v.`MemberID` = s.`MemberID`
                WHERE s.`Status` IN ('expired', 'missing');
            SELECT 'blockedOther' AS _set, myblocked - myvisible AS `Count`;
            SELECT 118195 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    START TRANSACTION;
    CALL `TeamMatchEnsure`(myclub, _EventID, _OccurDate, mysport, _UserID, mymatch);
    -- taken off: kept as 'removed', not a starter any more
    UPDATE `TeamMatchPlayers` tp
        LEFT JOIN `tmpSquadPick` t ON t.`MemberID` = tp.`MemberID`
        SET tp.`Status` = 'removed', tp.`RemovedAt` = NOW(), tp.`RemovedToldAt` = NULL, tp.`Starter` = 0, tp.`Captain` = 0
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called' AND t.`MemberID` IS NULL;
    -- back on it: called again, to be told again
    UPDATE `TeamMatchPlayers` tp
        INNER JOIN `tmpSquadPick` t ON t.`MemberID` = tp.`MemberID`
        SET tp.`Status` = 'called', tp.`CalledAt` = NOW(), tp.`CalledByUserID` = _UserID, tp.`CalledByName` = myname,
            tp.`ToldAt` = NULL, tp.`RemovedAt` = NULL, tp.`RemovedToldAt` = NULL
        WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'removed';
    INSERT IGNORE INTO `TeamMatchPlayers` (`TeamMatchID`, `MemberID`, `Status`, `CalledAt`, `CalledByUserID`, `CalledByName`)
        SELECT mymatch, t.`MemberID`, 'called', NOW(), _UserID, myname FROM `tmpSquadPick` t;
    UPDATE `TeamMatches` SET `UpdatedAt` = NOW() WHERE `TeamMatchID` = mymatch;
    COMMIT;
    SELECT 'squad' AS _set, mymatch AS `TeamMatchID`, myclub AS `ClubID`,
        (SELECT COUNT(*) FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'called') AS `Called`,
        (SELECT COUNT(*) FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch AND tp.`Status` = 'removed') AS `Removed`,
        (SELECT COUNT(*) FROM `TeamMatchPlayers` tp WHERE tp.`TeamMatchID` = mymatch
            AND ((tp.`Status` = 'called' AND tp.`ToldAt` IS NULL) OR (tp.`Status` = 'removed' AND tp.`ToldAt` IS NOT NULL AND tp.`RemovedToldAt` IS NULL))) AS `Waiting`;
    DROP TEMPORARY TABLE IF EXISTS `tmpSquadPick`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
