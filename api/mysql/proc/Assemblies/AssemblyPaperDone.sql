USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyPaperDone`;
DELIMITER $$
CREATE PROCEDURE `AssemblyPaperDone`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED             -- a round
)
MyProc:BEGIN
    -- "PAPIR JE UNESEN" (task 82; PLAN §4.27 step 2): the desk says every paper ballot of the round is in. A public round: no first
    -- entry waiting for its second person (118294; withdraw it or confirm it); a secret one with paper voters: its totals confirmed
    -- (118294). The desk (AssemblyRoundDesk), the round not counted (118270), not said before (118282). The round is then counted at
    -- once if its minutes are over or every phone has voted (VoteFinishApply), else at its end (AssemblyRoundsTick, VotesTickDue).
    -- Sets: round { VoteID, PaperDoneAt, Finished }.
    DECLARE mysession, myclub INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE mysecret TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfinished, mypaperdone DATETIME DEFAULT NULL;
    DECLARE mypapervoters INT DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyPaperDone: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyRoundDesk`(_UserID, _VoteID, mysession, myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT v.`FinishedAt`, v.`Secret` INTO myfinished, mysecret FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT r.`PaperDoneAt`, r.`PaperVoters` INTO mypaperdone, mypapervoters FROM `AssemblyRounds` r WHERE r.`VoteID` = _VoteID;
    IF myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypaperdone IS NOT NULL THEN
        ROLLBACK;
        SELECT 118282 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = _VoteID AND e.`Status` = 'pending')
       OR (mysecret = 1 AND mypapervoters > 0
           AND NOT EXISTS (SELECT 1 FROM `AssemblyPaperEntries` e WHERE e.`VoteID` = _VoteID AND e.`Kind` = 'totals' AND e.`Status` = 'confirmed')) THEN
        ROLLBACK;
        SELECT 118294 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `AssemblyRounds` r SET r.`PaperDoneAt` = UTC_TIMESTAMP(), r.`PaperDoneByUserID` = _UserID, r.`PaperDoneByName` = IFNULL(myname, '')
        WHERE r.`VoteID` = _VoteID;
    CALL `VoteFinishApply`(_VoteID);
    COMMIT;
    SELECT 'round' AS _set, r.`VoteID`, DATE_FORMAT(r.`PaperDoneAt`, '%Y-%m-%dT%H:%i:%sZ') AS `PaperDoneAt`, (v.`FinishedAt` IS NOT NULL) AS `Finished`
        FROM `AssemblyRounds` r INNER JOIN `Votes` v ON v.`VoteID` = r.`VoteID` WHERE r.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
