USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubLogoGet`;
DELIMITER $$
CREATE PROCEDURE `ClubLogoGet`(
    IN _UserID INT UNSIGNED,
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- The logo's key, for the API to stream: anybody with a role in the club. (The public
    -- club page -- task 04 / 07 -- gets its own read when PublicPage is on.)
    -- Codes: 117001 | 117017 no logo.
    -- Sets: logo { S3Key }.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mykey VARCHAR(255) DEFAULT NULL;
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`LogoS3Key` INTO mykey FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    IF mykey IS NULL THEN
        SELECT 117017 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'logo' AS _set, mykey AS `S3Key`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
