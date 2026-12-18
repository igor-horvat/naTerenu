USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserConsentsGet`;
DELIMITER $$
CREATE PROCEDURE `UserConsentsGet`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- Everything this account has accepted, newest first. The API compares the newest
    -- per document with LEGAL_VERSIONS to say what is outstanding. The set names
    -- itself: it is empty for every account made before DB 22.
    SELECT 'consents' AS _set, c.`ConsentID`, c.`DocType`, c.`DocVersion`, c.`AcceptedAt`,
           c.`Source`, c.`AppName`, c.`Locale`
        FROM `UserConsents` c
        WHERE c.`UserID` = _UserID
        ORDER BY c.`ConsentID` DESC;
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
