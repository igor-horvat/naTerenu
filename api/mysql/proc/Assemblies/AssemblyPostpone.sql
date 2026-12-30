USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyPostpone`;
DELIMITER $$
CREATE PROCEDURE `AssemblyPostpone`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED,
    IN _Reason VARCHAR(300)        -- why (3..300): "nema kvoruma ni nakon čekanja"
)
MyProc:BEGIN
    -- THE SESSION IS POSTPONED (task 82; PLAN §4.27 step 5): no quorum, even after the statute's wait -- the body has decided nothing.
    -- The president or the secretary (118266), ClubWriteCheck, called and not ended (118270), NO ROUND OPENED YET (118273: a session
    -- that has voted is ended, not postponed), a reason (118289 under 3 characters). Status postponed, FinishedAt; a `postponed`
    -- event. A new call may name it (AssemblyCreate _RepeatOf). Sets: session { VoteID, Status }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myfinished DATETIME DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyPostpone: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Reason, ''))) < 3 THEN
        SELECT 118289 AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT v.`Status`, v.`FinishedAt` INTO mystatus, myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `AssemblyRounds` r WHERE r.`SessionVoteID` = _VoteID) THEN
        ROLLBACK;
        SELECT 118273 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Votes` v SET v.`Status` = 'postponed', v.`FinishedAt` = UTC_TIMESTAMP() WHERE v.`VoteID` = _VoteID;
    UPDATE `Assemblies` a SET a.`PostponeReason` = LEFT(TRIM(_Reason), 300) WHERE a.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'postponed', CAST(JSON_OBJECT('Reason', LEFT(TRIM(_Reason), 300)) AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    COMMIT;
    SELECT 'session' AS _set, _VoteID AS `VoteID`, 'postponed' AS `Status`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
