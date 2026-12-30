USE `naTerenu`;
DROP PROCEDURE IF EXISTS `VoteObjectionWithdraw`;
DELIMITER $$
CREATE PROCEDURE `VoteObjectionWithdraw`(
    IN _UserID      INT UNSIGNED,
    IN _ObjectionID INT UNSIGNED
)
MyProc:BEGIN
    -- WHO WROTE AN OBJECTION TAKES IT BACK, WHILE IT IS OPEN (task 80; PLAN §4.25 step 5). Only the account that wrote it (118239, a
    -- 403, for anybody else -- the board decides, it does not withdraw); decided or withdrawn already 118240. ClubWriteCheck.
    -- Sets: objection { ObjectionID, VoteID, MemberID, Status }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, myby INT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('VoteObjectionWithdraw: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT v.`ClubID`, IFNULL(o.`ByUserID`, 0) INTO myclub, myby
        FROM `VoteObjections` o INNER JOIN `Votes` v ON v.`VoteID` = o.`VoteID` WHERE o.`ObjectionID` = _ObjectionID LIMIT 1;
    IF myclub = 0 OR myby = 0 OR myby <> IFNULL(_UserID, 0) THEN
        SELECT 118239 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: called: a vote already called runs to its end
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    START TRANSACTION;
    SELECT o.`Status` INTO mystate FROM `VoteObjections` o WHERE o.`ObjectionID` = _ObjectionID FOR UPDATE;
    IF mystate <> 'open' THEN
        ROLLBACK;
        SELECT 118240 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `VoteObjections` o SET o.`Status` = 'withdrawn', o.`DecidedAt` = UTC_TIMESTAMP()
        WHERE o.`ObjectionID` = _ObjectionID AND o.`Status` = 'open';
    COMMIT;
    SELECT 'objection' AS _set, o.`ObjectionID`, o.`VoteID`, o.`MemberID`, o.`Status` FROM `VoteObjections` o WHERE o.`ObjectionID` = _ObjectionID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
