USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteRollCorrect`;
DELIMITER $$
CREATE PROCEDURE `VoteRollCorrect`(
    IN _UserID   INT UNSIGNED,
    IN _VoteID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED,
    IN _Eligible TINYINT UNSIGNED,   -- 1 = give the right to vote, 0 = take it away
    IN _Note     VARCHAR(300)        -- the reason (3..300 characters): required, in the log, the member reads it
)
MyProc:BEGIN
    -- THE BOARD CORRECTS A FROZEN ROLL, WITH A REASON (task 80; PLAN §4.25 step 4): the president or the secretary of the vote's club
    -- (VoteBoardAccess: any other caller 118231; the treasurer 118226), ClubWriteCheck, while the vote is called and has not started
    -- (118232), a reason (118233). The change and its log row: VoteRollChangeApply (118234 / 118235).
    -- Sets: row { VoteID, MemberID, Eligible, Reason, AddedLater }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myopen TINYINT UNSIGNED DEFAULT 0;
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VoteRollCorrect: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID` INTO myclub FROM `Votes` v WHERE v.`VoteID` = _VoteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF myclub = 0 OR mycode <> 0 THEN
        SELECT 118231 AS exit_code; LEAVE MyProc;
    END IF;
    IF myenter = 0 THEN
        SELECT 118226 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Note, ''))) < 3 THEN
        SELECT 118233 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT IF(v.`Status` = 'called' AND v.`StartsAt` > UTC_TIMESTAMP(), 1, 0) INTO myopen FROM `Votes` v WHERE v.`VoteID` = _VoteID FOR UPDATE;
    IF myopen = 0 THEN
        ROLLBACK;
        SELECT 118232 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VoteRollChangeApply`(_VoteID, _MemberID, _Eligible, _Note, NULL, _UserID, myname, myrole, mycode);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'row' AS _set, r.`VoteID`, r.`MemberID`, r.`Eligible`, r.`Reason`, r.`AddedLater`
        FROM `VoteRoll` r WHERE r.`VoteID` = _VoteID AND r.`MemberID` = _MemberID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
