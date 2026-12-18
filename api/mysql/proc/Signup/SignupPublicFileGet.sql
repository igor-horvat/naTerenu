USE `naTerenu`;
DROP PROCEDURE IF EXISTS `SignupPublicFileGet`;
DELIMITER $$
CREATE PROCEDURE `SignupPublicFileGet`(
    IN _Slug VARCHAR(60),
    IN _What VARCHAR(10)      -- 'logo' (the public page's) | 'rules' (the open form's PDF)
)
MyProc:BEGIN
    -- The two files anybody may fetch with no login, and only while their page is public:
    --   logo   the club's logo, when the public page is on AND shows the logo (117561 otherwise)
    --   rules  the club's rules as a PDF, when the form is open in an active club (117562 / 117579)
    -- The key never leaves the API: it streams the file.
    -- Sets: file { S3Key, FileName }.
    DECLARE mykey VARCHAR(255) DEFAULT NULL;
    DECLARE myname VARCHAR(150) DEFAULT '';
    IF IFNULL(_What, '') = 'logo' THEN
        SELECT c.`LogoS3Key` INTO mykey FROM `Clubs` c LEFT JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
            WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) AND c.`Status` = 'active' AND c.`PublicPage` = 1 AND IFNULL(f.`PageLogo`, 1) = 1 LIMIT 1;
        IF mykey IS NULL THEN
            SELECT 117561 AS exit_code; LEAVE MyProc;
        END IF;
    ELSE
        IF NOT EXISTS (SELECT 1 FROM `Clubs` c INNER JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
                       WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) AND c.`Status` = 'active' AND f.`Open` = 1) THEN
            SELECT 117562 AS exit_code; LEAVE MyProc;
        END IF;
        SELECT f.`RulesFileS3Key`, f.`RulesFileName` INTO mykey, myname FROM `Clubs` c INNER JOIN `SignupForms` f ON f.`ClubID` = c.`ClubID`
            WHERE c.`Slug` = LOWER(TRIM(IFNULL(_Slug, ''))) LIMIT 1;
        IF mykey IS NULL THEN
            SELECT 117579 AS exit_code; LEAVE MyProc;
        END IF;
    END IF;
    SELECT 'file' AS _set, mykey AS `S3Key`, myname AS `FileName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
