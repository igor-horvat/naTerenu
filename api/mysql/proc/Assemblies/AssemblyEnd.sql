USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyEnd`;
DELIMITER $$
CREATE PROCEDURE `AssemblyEnd`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CHAIR ENDS THE SESSION (task 82; PLAN §4.27 step 6): the desk (118266), ClubWriteCheck, opened (118268) and not ended
    -- (118270), NO ROUND STILL OPEN OR UNCOUNTED (118273: its paper first). FinishedAt; the chain's `ended` event lists every round
    -- with its close's hash ([RoundVoteID, ItemSeq, RoundNo, ClosedHash]), so the session's chain names each round's own. The minutes
    -- come after (AssemblyMinutesSave). Sets: session { VoteID, FinishedAt }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myopened, myfinished DATETIME DEFAULT NULL;
    DECLARE myrounds MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyEnd: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    CALL `AssemblyAccess`(_UserID, _VoteID, myclub, mycode, myboard, myenter, mydesk, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF mydesk = 0 THEN
        SELECT 118266 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a session already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyRoundsTick`(_VoteID);
    SET SESSION group_concat_max_len = 16777216;
    START TRANSACTION;
    SELECT v.`Status`, v.`OpenedAt`, v.`FinishedAt` INTO mystatus, myopened, myfinished FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NULL THEN
        ROLLBACK;
        SELECT 118268 AS exit_code; LEAVE MyProc;
    END IF;
    IF EXISTS (SELECT 1 FROM `Votes` v WHERE v.`ParentVoteID` = _VoteID AND v.`Mode` = 'round' AND v.`FinishedAt` IS NULL) THEN
        ROLLBACK;
        SELECT 118273 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT GROUP_CONCAT(CONCAT('[', v.`VoteID`, ',', v.`ItemSeq`, ',', v.`RoundNo`, ',"', IFNULL(c.`Hash`, ''), '"]') ORDER BY v.`ItemSeq`, v.`RoundNo` SEPARATOR ',')
        INTO myrounds FROM `Votes` v LEFT JOIN `VoteChain` c ON c.`VoteID` = v.`VoteID` AND c.`Kind` = 'closed'
        WHERE v.`ParentVoteID` = _VoteID AND v.`Mode` = 'round';
    UPDATE `Votes` v SET v.`FinishedAt` = UTC_TIMESTAMP() WHERE v.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'ended', CAST(JSON_OBJECT('Rounds', CAST(CONCAT('[', IFNULL(myrounds, ''), ']') AS JSON)) AS CHAR CHARACTER SET utf8mb4), myseq, myhash);
    COMMIT;
    SELECT 'session' AS _set, _VoteID AS `VoteID`, DATE_FORMAT(v.`FinishedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `FinishedAt` FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
