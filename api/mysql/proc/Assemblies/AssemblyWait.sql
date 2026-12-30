USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AssemblyWait`;
DELIMITER $$
CREATE PROCEDURE `AssemblyWait`(
    IN _UserID INT UNSIGNED,
    IN _VoteID INT UNSIGNED
)
MyProc:BEGIN
    -- "ČEKAMO KVORUM" (task 82; PLAN §4.27 step 5): the statute's wait with no quorum at the start ("sjednica se odgađa za 30 minuta,
    -- nakon čega se pravovaljano odlučuje ako je prisutna trećina članova"). The desk (118266), ClubWriteCheck, the session opened and
    -- not ended (118268 / 118270), the statute has a wait (WaitMinutes > 0), no wait started yet and no quorum now (118288). From
    -- WaitStartedAt + WaitMinutes a round opens with the statute's lower quorum (AssemblyRoundOpen: Reduced). A `waited` event.
    -- Sets: wait { WaitStartedAt, WaitEndsAt }.
    DECLARE myclub, mylock INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myboard, myenter, mydesk TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE myopened, myfinished, mywaited DATETIME DEFAULT NULL;
    DECLARE mywaitmin SMALLINT UNSIGNED DEFAULT 0;
    DECLARE mywaitq, myquorum VARCHAR(12) DEFAULT '';
    DECLARE mywart VARCHAR(30) DEFAULT '';
    DECLARE mypresent, myeligible INT DEFAULT 0;
    DECLARE myseq INT UNSIGNED DEFAULT 0;
    DECLARE myhash CHAR(64) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('AssemblyWait: ', IFNULL(@myerr, '')), 100));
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
    SELECT v.`Status`, v.`OpenedAt`, v.`FinishedAt`, v.`Quorum`, v.`RollEligible` INTO mystatus, myopened, myfinished, myquorum, myeligible
        FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    SELECT a.`WaitMinutes`, a.`WaitQuorum`, a.`WaitArticle`, a.`WaitStartedAt` INTO mywaitmin, mywaitq, mywart, mywaited
        FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    IF mystatus <> 'called' OR myfinished IS NOT NULL THEN
        ROLLBACK;
        SELECT 118270 AS exit_code; LEAVE MyProc;
    END IF;
    IF myopened IS NULL THEN
        ROLLBACK;
        SELECT 118268 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `AssemblyLiveFill`(_VoteID);
    SELECT COUNT(*) INTO mypresent FROM `tmpAsmVoters`;
    DROP TEMPORARY TABLE IF EXISTS `tmpAsmVoters`;
    IF mywaitmin = 0 OR mywaited IS NOT NULL
       OR (myquorum = 'none') OR (myquorum = 'third' AND mypresent * 3 >= myeligible) OR (myquorum = 'half' AND mypresent * 2 > myeligible)
       OR (myquorum = 'two_thirds' AND mypresent * 3 >= 2 * myeligible) THEN
        ROLLBACK;
        SELECT 118288 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `Assemblies` a SET a.`WaitStartedAt` = UTC_TIMESTAMP() WHERE a.`VoteID` = _VoteID;
    CALL `VoteChainAdd`(_VoteID, 'waited',
        CAST(JSON_OBJECT('Present', mypresent, 'Eligible', myeligible, 'WaitMinutes', mywaitmin, 'WaitQuorum', mywaitq, 'Article', mywart) AS CHAR CHARACTER SET utf8mb4),
        myseq, myhash);
    COMMIT;
    SELECT 'wait' AS _set, DATE_FORMAT(a.`WaitStartedAt`, '%Y-%m-%dT%H:%i:%sZ') AS `WaitStartedAt`,
           DATE_FORMAT(a.`WaitStartedAt` + INTERVAL a.`WaitMinutes` MINUTE, '%Y-%m-%dT%H:%i:%sZ') AS `WaitEndsAt`
        FROM `Assemblies` a WHERE a.`VoteID` = _VoteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
