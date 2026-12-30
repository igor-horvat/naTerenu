USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatuteReturn`;
DELIMITER $$
CREATE PROCEDURE `ClubStatuteReturn`(
    IN _UserID    INT UNSIGNED,
    IN _StatuteID INT UNSIGNED,
    IN _Note      VARCHAR(300)      -- what is wrong (3..300 characters): the president reads it on the draft
)
MyProc:BEGIN
    -- THE SECOND BOARD MEMBER SENDS THE DRAFT BACK (task 80; PLAN §4.25 step 1): the same people who may confirm it (a board member
    -- who did not type it: 118223) write what does not match the statute; the draft stays a draft with the note until the president
    -- saves it again (ClubStatuteDraftSave clears the note). Nothing else changes. VoteBoardAccess, ClubWriteCheck; no draft 118224;
    -- no note 118233.
    -- Sets: statute { StatuteID, Version, Status, ReturnedByName }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE mytypist INT UNSIGNED DEFAULT NULL;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubStatuteReturn: ', IFNULL(@myerr, '')), 100));
        SELECT 118221 AS exit_code;
    END;
    SELECT s.`ClubID` INTO myclub FROM `ClubStatutes` s WHERE s.`StatuteID` = _StatuteID LIMIT 1;
    CALL `VoteBoardAccess`(_UserID, myclub, mycode, mystatus, mypres, myenter, myrole);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubFeatureWriteCheck`(myclub, 'votes', mycode);
    IF mycode <> 0 THEN
        SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(TRIM(IFNULL(_Note, ''))) < 3 THEN
        SELECT 118233 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO myname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    SELECT s.`Status`, s.`TypedByUserID` INTO mystate, mytypist FROM `ClubStatutes` s WHERE s.`StatuteID` = _StatuteID FOR UPDATE;
    IF IFNULL(mystate, '') <> 'draft' THEN
        ROLLBACK;
        SELECT 118224 AS exit_code; LEAVE MyProc;
    END IF;
    IF IFNULL(mytypist, 0) = _UserID THEN
        ROLLBACK;
        SELECT 118223 AS exit_code; LEAVE MyProc;
    END IF;
    UPDATE `ClubStatutes` s
        SET s.`ReturnedByUserID` = _UserID, s.`ReturnedByName` = IFNULL(myname, ''), s.`ReturnedAt` = UTC_TIMESTAMP(),
            s.`ReturnNote` = LEFT(TRIM(_Note), 300)
        WHERE s.`StatuteID` = _StatuteID AND s.`Status` = 'draft';
    COMMIT;
    SELECT 'statute' AS _set, s.`StatuteID`, s.`ClubID`, s.`Version`, s.`Status`, s.`ReturnedByName`
        FROM `ClubStatutes` s WHERE s.`StatuteID` = _StatuteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
