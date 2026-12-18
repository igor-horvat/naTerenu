USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberRulesFileGet`;
DELIMITER $$
CREATE PROCEDURE `MemberRulesFileGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- The club's rules as a PDF, for somebody who acts for one of its members (☰ -> Privole: "the
    -- texts to read"), also when the club's form is closed. MemberAccessCheck: own or a guardian.
    -- Codes: 117501 | 117302 a helper | 117579 no file.
    -- Sets: file { S3Key, FileName }.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 117302 AS exit_code; LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `SignupForms` f WHERE f.`ClubID` = myclub AND f.`RulesFileS3Key` IS NOT NULL) THEN
        SELECT 117579 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'file' AS _set, f.`RulesFileS3Key` AS `S3Key`, f.`RulesFileName` AS `FileName` FROM `SignupForms` f WHERE f.`ClubID` = myclub;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
