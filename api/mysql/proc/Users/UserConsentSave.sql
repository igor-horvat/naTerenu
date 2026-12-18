USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserConsentSave`;
DELIMITER $$
CREATE PROCEDURE `UserConsentSave`(
    IN _UserID     INT UNSIGNED,
    IN _DocType    VARCHAR(20),   -- 'privacy' | 'terms'
    IN _DocVersion VARCHAR(20),   -- stamped by the API from LEGAL_VERSIONS
    IN _Source     VARCHAR(20),   -- 'app' (re-accepted after a change)
    IN _AppName    VARCHAR(20),
    IN _Locale     VARCHAR(5)
)
MyProc:BEGIN
    -- One acceptance of one document (ported from busLine). Append-only. Accepting the
    -- SAME version twice is a no-op, not an error (INSERT IGNORE on the unique key).
    -- Exit codes: 0 ok | 115661 unknown document | 115662 no version | 106701 no user.
    IF _DocType NOT IN ('privacy', 'terms') THEN
        SELECT 115661 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF IFNULL(_DocVersion, '') = '' THEN
        SELECT 115662 AS exit_code;
        LEAVE MyProc;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM `Users` WHERE `UserID` = _UserID AND `DeletedAt` IS NULL) THEN
        SELECT 106701 AS exit_code;
        LEAVE MyProc;
    END IF;
    INSERT IGNORE INTO `UserConsents` (`UserID`, `DocType`, `DocVersion`, `Source`, `AppName`, `Locale`)
        VALUES (_UserID, _DocType, _DocVersion, LEFT(IFNULL(_Source, ''), 20), LEFT(IFNULL(_AppName, ''), 20), LEFT(IFNULL(_Locale, ''), 5));
    SELECT 0 AS exit_code;
END $$
DELIMITER ;
