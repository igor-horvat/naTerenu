USE `naTerenu`;
DROP PROCEDURE IF EXISTS `LessonPackCancel`;
DELIMITER $$
CREATE PROCEDURE `LessonPackCancel`(
    IN _UserID INT UNSIGNED,
    IN _PackID INT UNSIGNED,
    IN _Reason VARCHAR(200)
)
MyProc:BEGIN
    -- A PACK GOES BACK (PLAN §4.19 step 5; task 72): the PRESIDENT or the TREASURER cancel a pack while none of its lessons was used
    -- (118102 otherwise: the used ones were given), with a reason; its charge goes with it (CourtChargeDrop: what was paid becomes
    -- the member's credit). An expired pack simply lapses: nothing to do.
    -- Codes: 118101 no such pack for you | 117003 | 117004 | 118068 the reason | 118102 a lesson was used. Sets: pack { PackID, Status }.
    DECLARE myclub, mycharge INT UNSIGNED DEFAULT 0;
    DECLARE mypstatus VARCHAR(10) DEFAULT NULL;
    DECLARE myused TINYINT UNSIGNED DEFAULT 0;
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mycode INT DEFAULT 0;
    DECLARE myreason VARCHAR(200) DEFAULT LEFT(TRIM(IFNULL(_Reason, '')), 200);
    DECLARE myname VARCHAR(100) DEFAULT '';
    DECLARE mylock INT UNSIGNED DEFAULT 0;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('LessonPackCancel: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT pk.`ClubID`, pk.`Status`, IFNULL(pk.`ChargeID`, 0) INTO myclub, mypstatus, mycharge
        FROM `LessonPacks` pk WHERE pk.`PackID` = IFNULL(_PackID, 0) LIMIT 1;
    IF mypstatus IS NULL THEN
        SELECT 118101 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR (mypres = 0 AND mytreas = 0) THEN
        SELECT 118101 AS exit_code; LEAVE MyProc;
    END IF;
    -- plan-open: withdraw: a pack may always be given back
    CALL `ClubWriteCheck`(myclub, mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(myreason) < 3 THEN
        SELECT 118068 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 100) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID;
    START TRANSACTION;
    SELECT pk.`PackID`, pk.`Used` INTO mylock, myused FROM `LessonPacks` pk WHERE pk.`PackID` = _PackID FOR UPDATE;
    IF mypstatus <> 'active' OR myused > 0 THEN
        ROLLBACK;
        SELECT 118102 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `LessonPacks` SET `Status` = 'cancelled', `CancelledAt` = UTC_TIMESTAMP(), `CancelledByUserID` = _UserID,
            `CancelledByName` = IFNULL(myname, ''), `CancelReason` = myreason
        WHERE `PackID` = _PackID;
    IF mycharge > 0 THEN
        CALL `CourtChargeDrop`(mycharge, LEFT(CONCAT('Paket otkazan: ', myreason), 300), _UserID, IFNULL(myname, ''));
    END IF;
    COMMIT;
    SELECT 'pack' AS _set, pk.`PackID`, pk.`Status` FROM `LessonPacks` pk WHERE pk.`PackID` = _PackID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
