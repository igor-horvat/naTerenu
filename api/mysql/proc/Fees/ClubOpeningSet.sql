USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubOpeningSet`;
DELIMITER $$
CREATE PROCEDURE `ClubOpeningSet`(
    IN _UserID      INT UNSIGNED,
    IN _MemberID    INT UNSIGNED,
    IN _Kind        VARCHAR(8),      -- debt | credit
    IN _AmountCents INT UNSIGNED,
    IN _OnDate      DATE             -- NULL = today
)
MyProc:BEGIN
    -- A MEMBER'S OPENING BALANCE, BY HAND (PLAN §4.3 step 5; task 12): THE TREASURER OR THE
    -- PRESIDENT. The rule and the row are FeeOpeningInsert's. To change one: cancel it (with a
    -- reason) and enter it again. Audited by the controller as fees.opening.
    -- Codes: 117501 no such member of a club of yours | 117002 | 117003 | 117004 | 117010
    --        | 117614 the member left | 117617 the member has an opening balance | 117618 the
    --          amount or the day | 117619.
    -- Sets: charge { ChargeID, ClubID, MemberID, Kind, AmountCents }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mycharge INT UNSIGNED DEFAULT 0;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubOpeningSet: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SET myclub = IFNULL((SELECT m.`ClubID` FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1), 0);
    IF myclub = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mytreas = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    CALL `FeeOpeningInsert`(_MemberID, _Kind, _AmountCents, _OnDate, _UserID, mybyname, mycode, mycharge);
    IF mycode <> 0 THEN
        ROLLBACK;
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    COMMIT;
    SELECT 'charge' AS _set, mycharge AS `ChargeID`, myclub AS `ClubID`, _MemberID AS `MemberID`,
        IF(_Kind = 'debt', 'opening', 'opening_credit') AS `Kind`, _AmountCents AS `AmountCents`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
