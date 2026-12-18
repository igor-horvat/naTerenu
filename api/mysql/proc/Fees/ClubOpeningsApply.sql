USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubOpeningsApply`;
DELIMITER $$
CREATE PROCEDURE `ClubOpeningsApply`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED,
    IN _Rows   JSON,                 -- [{ MemberNo, Cents }]: Cents above zero = the member owes, below = the club owes
    IN _OnDate DATE                  -- the day the balances are of; NULL = today
)
MyProc:BEGIN
    -- THE OPENING BALANCES FROM THE SMALL EXCEL (PLAN §4.3 step 5; task 12): THE TREASURER OR THE
    -- PRESIDENT. The API checked the file (checkOpeningRows) and sends only the rows that passed;
    -- EVERY ROW IS CHECKED AGAIN HERE by FeeOpeningInsert (the member is this club's, has not
    -- left, has no opening balance), and a row that fails now is counted as skipped, not written.
    -- One transaction. Audited by the controller as fees.openings-import.
    -- Codes: 117001 | 117002 | 117003 | 117004 | 117010.
    -- Sets: result { ClubID, Added, Skipped }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE mydone TINYINT DEFAULT 0;
    DECLARE myno, mymember, mycharge, myadded, myskipped INT UNSIGNED DEFAULT 0;
    DECLARE mycents BIGINT DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mycur CURSOR FOR
        SELECT j.`MemberNo`, j.`Cents`
        FROM JSON_TABLE(IFNULL(_Rows, JSON_ARRAY()), '$[*]' COLUMNS (`MemberNo` INT UNSIGNED PATH '$.MemberNo', `Cents` BIGINT PATH '$.Cents')) j;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubOpeningsApply: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(_ClubID, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SET mybyname = IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1), '');
    START TRANSACTION;
    SET mydone = 0;
    OPEN mycur;
    rows_loop: LOOP
        FETCH mycur INTO myno, mycents;
        IF mydone = 1 THEN
            LEAVE rows_loop;
        END IF;
        SET mymember = IFNULL((SELECT m.`MemberID` FROM `ClubMembers` m WHERE m.`ClubID` = _ClubID AND m.`MemberNo` = myno LIMIT 1), 0);
        SET mycode = 117501;
        IF mymember > 0 AND IFNULL(mycents, 0) <> 0 THEN
            CALL `FeeOpeningInsert`(mymember, IF(mycents > 0, 'debt', 'credit'), ABS(mycents), _OnDate, _UserID, mybyname, mycode, mycharge);
        END IF;
        IF mycode = 0 THEN
            SET myadded = myadded + 1;
        ELSE
            SET myskipped = myskipped + 1;
        END IF;
        SET mydone = 0;
    END LOOP;
    CLOSE mycur;
    COMMIT;
    SELECT 'result' AS _set, _ClubID AS `ClubID`, myadded AS `Added`, myskipped AS `Skipped`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
