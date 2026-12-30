USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubStatuteConfirm`;
DELIMITER $$
CREATE PROCEDURE `ClubStatuteConfirm`(
    IN _UserID    INT UNSIGNED,
    IN _StatuteID INT UNSIGNED
)
MyProc:BEGIN
    -- A SECOND BOARD MEMBER CONFIRMS THE RULES THE PRESIDENT TYPED (task 80; PLAN §4.25 step 1 "confirmed by a second board member"):
    -- the treasurer or the secretary -- any board member who did NOT type the draft (118223, a 403; the president typed it, so it is
    -- never the president alone). The draft becomes THE CLUB'S RULES (confirmed) and the version confirmed before it 'replaced', in
    -- one transaction; a vote already called keeps the version it was called under (Votes.StatuteID). VoteBoardAccess (the board:
    -- 118225 / 117001), ClubWriteCheck; no draft = 118224.
    -- Sets: statute { StatuteID, Version, Status, ConfirmedByName, ReplacedStatuteID }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mypres, myenter TINYINT UNSIGNED DEFAULT 0;
    DECLARE myrole VARCHAR(12) DEFAULT '';
    DECLARE myclub, myold INT UNSIGNED DEFAULT 0;
    DECLARE mytypist INT UNSIGNED DEFAULT NULL;
    DECLARE mystate VARCHAR(10) DEFAULT '';
    DECLARE myname VARCHAR(101) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubStatuteConfirm: ', IFNULL(@myerr, '')), 100));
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
    SELECT IFNULL(MAX(s.`StatuteID`), 0) INTO myold FROM `ClubStatutes` s WHERE s.`ClubID` = myclub AND s.`Status` = 'confirmed';
    UPDATE `ClubStatutes` s SET s.`Status` = 'replaced', s.`ReplacedAt` = UTC_TIMESTAMP()
        WHERE s.`ClubID` = myclub AND s.`Status` = 'confirmed';
    UPDATE `ClubStatutes` s
        SET s.`Status` = 'confirmed', s.`ConfirmedByUserID` = _UserID, s.`ConfirmedByName` = IFNULL(myname, ''),
            s.`ConfirmedByRole` = myrole, s.`ConfirmedAt` = UTC_TIMESTAMP()
        WHERE s.`StatuteID` = _StatuteID AND s.`Status` = 'draft';
    COMMIT;
    SELECT 'statute' AS _set, s.`StatuteID`, s.`ClubID`, s.`Version`, s.`Status`, s.`ConfirmedByName`, myold AS `ReplacedStatuteID`
        FROM `ClubStatutes` s WHERE s.`StatuteID` = _StatuteID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
