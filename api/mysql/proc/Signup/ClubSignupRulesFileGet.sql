USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubSignupRulesFileGet`;
DELIMITER $$
CREATE PROCEDURE `ClubSignupRulesFileGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- The rules' PDF for the club's board (the console's preview; also while the form is closed).
    -- The public route is SignupPublicFileGet. Codes: 117001 | 117002 | 117579 no file.
    -- Sets: file { S3Key, FileName }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    IF mypres = 0 AND mysec = 0 THEN
        SELECT 117002 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `SignupForms` f WHERE f.`ClubID` = _ClubID AND f.`RulesFileS3Key` IS NOT NULL) THEN
        SELECT 117579 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`RulesFileS3Key` AS `S3Key`, f.`RulesFileName` AS `FileName` FROM `SignupForms` f WHERE f.`ClubID` = _ClubID;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
