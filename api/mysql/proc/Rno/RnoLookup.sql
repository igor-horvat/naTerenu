USE `naTerenu`;
DROP PROCEDURE IF EXISTS `RnoLookup`;
DELIMITER $$
CREATE PROCEDURE `RnoLookup`(
    IN _UserID INT UNSIGNED,
    IN _Oib    VARCHAR(20)
)
MyProc:BEGIN
    -- THE LOOKUP BY OIB of the club request (PLAN §3.1 step 1): the checksum first, then "is
    -- this club in Na Terenu already", then our copy of the RNO register. Any signed-in account
    -- may ask (the API limits how often, per account: the register is public, but nobody should
    -- walk it through us).
    --   found      the register's name, RNO number, address and legal form fill the form
    --   not found  an s.d.d., a d.o.o., a new club, a row marked gone: the asker types the
    --              fields and our admin checks them
    -- Codes: 115203 no such active account | 117011 the OIB's checksum |
    --        117021 that club is in Na Terenu: "ask your president for an invitation" |
    --        117022 a request for that club is waiting already.
    -- Sets: lookup { Oib, Found, Name, RnoNumber, Address, PostalCode, City, LegalForm, LoadedAt }.
    DECLARE myvalid TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystate VARCHAR(10) DEFAULT NULL;
    IF NOT EXISTS (SELECT 1 FROM `Users` u WHERE u.`UserID` = _UserID AND u.`Activity` = 1 AND u.`DeletedAt` IS NULL) THEN
        SELECT 115203 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `OibCheck`(_Oib, myvalid);
    IF myvalid = 0 THEN
        SELECT 117011 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT c.`Status` INTO mystate FROM `Clubs` c WHERE c.`Oib` = _Oib LIMIT 1;
    IF mystate = 'requested' THEN
        SELECT 117022 AS exit_code; LEAVE MyProc;
    ELSEIF mystate IS NOT NULL THEN
        SELECT 117021 AS exit_code; LEAVE MyProc;
    END IF;
    SELECT 'lookup' AS _set, _Oib AS `Oib`, IF(r.`Oib` IS NULL, 0, 1) AS `Found`,
        IFNULL(r.`Name`, '') AS `Name`, IFNULL(r.`RnoNumber`, '') AS `RnoNumber`, IFNULL(r.`Address`, '') AS `Address`,
        IFNULL(r.`PostalCode`, '') AS `PostalCode`, IFNULL(r.`City`, '') AS `City`, IFNULL(r.`LegalForm`, '') AS `LegalForm`,
        r.`LoadedAt`
        FROM (SELECT 1 AS `x`) one
        LEFT JOIN `RnoRegistry` r ON r.`Oib` = _Oib AND r.`Status` = 'listed';
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
