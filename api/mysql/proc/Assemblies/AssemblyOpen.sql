USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyOpen`;
DELIMITER $$
CREATE PROCEDURE `AssemblyOpen`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- THE CHAIR OPENS THE SESSION (task 82; PLAN §4.27 step 1): the desk (AssemblyAccess _Desk: 118266), ClubWriteCheck, from its start
    -- (118269 before it, or opened already), called (118270 cancelled or postponed). THE CONTENT IS LOCKED: the agenda, the files and
    -- the roll (AssemblyContentBuild) into the chain's `opened` event, and Votes.ContentHash = its SHA-256 -- from here the roll takes
    -- no correction and the session no file (VoteRollCorrect, VoteFileAdd: the start has come). Rounds may open from now.
    -- Sets: session { VoteID, OpenedAt, ContentHash }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mycontent MEDIUMTEXT DEFAULT NULL;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mystarts, myopened DATETIME DEFAULT NULL;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyOpen: ', IFNULL(@myerr, '')), 100));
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
    START TRANSACTION;
    SELECT v.`Status`, v.`StartsAt`, v.`OpenedAt` INTO mystatus, mystarts, myopened FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF mystatus <> 'called' THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NOT NULL OR mystarts > UTC_TIMESTAMP() THEN
        ROLLBACK;
        SELECT 118269 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyContentBuild`(_VoteID, mycontent);
    UPDATE `Votes` v SET v.`OpenedAt` = UTC_TIMESTAMP(), v.`ContentHash` = SHA2(CONVERT(mycontent USING utf8mb4), 256) WHERE v.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'opened', mycontent, myseq, myhash);
    COMMIT;
    SELECT 'session' AS _set, v.`VoteID`, DATE_FORMAT(v.`OpenedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `OpenedAt`, v.`ContentHash`
        FROM `Votes` v WHERE v.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
