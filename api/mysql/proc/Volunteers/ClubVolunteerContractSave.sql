USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubVolunteerContractSave`;
DELIMITER $$
CREATE PROCEDURE `ClubVolunteerContractSave`(
    IN _UserID   INT UNSIGNED,
    IN _SignupID INT UNSIGNED,
    IN _S3Key    VARCHAR(255),       -- volunteer-contracts/<ClubID>/<uuid> (made by the API, never by a client)
    IN _Name     VARCHAR(200),
    IN _Type     VARCHAR(60),
    IN _Size     INT UNSIGNED,
    IN _Sha256   CHAR(64),
    IN _SignedOn DATE                -- the day both signed (not in the future)
)
MyProc:BEGIN
    -- THE SIGNED CONTRACT, KEPT WITH THE VOLUNTEER (PLAN §4.28 step 5; Zakon o volonterstvu čl. 26, 27; task 83): the president or the
    -- secretary stores the scan of the signed paper (PDF or image up to 10 MB: the controller checks the bytes). A new scan replaces
    -- the one before (its file is no longer referenced: the S3 sweep takes it). Audited by the controller (volunteers.contract).
    -- POST /volunteer-signups/:id/contract (multipart).
    -- Codes: 118321 | 118301 | 117401 | 117003 | 117004 | 118336 the file or the day | 117010. Sets: contract { SignupID, OldKey }.
    DECLARE mycode INT DEFAULT 0;
    DECLARE myclub, mysignup INT UNSIGNED DEFAULT 0;
    DECLARE myboard, mymoney TINYINT UNSIGNED DEFAULT 0;
    DECLARE myold VARCHAR(255) DEFAULT NULL;
    DECLARE mybyname VARCHAR(101) DEFAULT '';
    DECLARE mytoday DATE DEFAULT DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb'));
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    DECLARE EXIT HANDLER FOR SQLEXCEPTION
    BEGIN
        GET DIAGNOSTICS CONDITION 1 @myerr = MESSAGE_TEXT;
        ROLLBACK;
        INSERT INTO `Log4Procedures` (`Log`) VALUES (LEFT(CONCAT('ClubVolunteerContractSave: ', IFNULL(@myerr, '')), 100));
        SELECT 117010 AS exit_code;
    END;
    SELECT s.`SignupID`, s.`ClubID`, s.`ContractS3Key` INTO mysignup, myclub, myold FROM `VolunteerSignups` s WHERE s.`SignupID` = _SignupID LIMIT 1;
    IF IFNULL(mysignup, 0) = 0 THEN
        SELECT 118321 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `VolunteerBoardAccess`(_UserID, myclub, 1, mycode, myboard, mymoney);
    IF mycode <> 0 THEN
        SELECT IF(mycode = 117001, 118321, mycode) AS exit_code; LEAVE MyProc;
    END IF;
    IF CHAR_LENGTH(IFNULL(_S3Key, '')) < 20 OR _S3Key NOT LIKE CONCAT('volunteer-contracts/', myclub, '/%') OR IFNULL(_Size, 0) = 0
       OR _Size > 10485760 OR NOT (IFNULL(_Sha256, '') REGEXP '^[0-9a-f]{64}$') OR _SignedOn IS NULL OR _SignedOn > mytoday
       OR _SignedOn < mytoday - INTERVAL 3 YEAR THEN
        SELECT 118336 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) INTO mybyname FROM `Users` u WHERE u.`UserID` = _UserID LIMIT 1;
    START TRANSACTION;
    UPDATE `VolunteerSignups` s SET s.`ContractS3Key` = _S3Key, s.`ContractName` = LEFT(IFNULL(_Name, ''), 200), s.`ContractType` = LEFT(IFNULL(_Type, ''), 60),
            s.`ContractSize` = _Size, s.`ContractSha256` = _Sha256, s.`ContractSignedOn` = _SignedOn, s.`ContractByUserID` = _UserID,
            s.`ContractByName` = IFNULL(mybyname, ''), s.`ContractAt` = UTC_TIMESTAMP()
        WHERE s.`SignupID` = _SignupID;
    COMMIT;
    SELECT 'contract' AS _set, _SignupID AS `SignupID`, myold AS `OldKey`, myclub AS `ClubID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
