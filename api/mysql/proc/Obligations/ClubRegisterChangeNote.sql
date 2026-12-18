USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubRegisterChangeNote`;
DELIMITER $$
CREATE PROCEDURE `ClubRegisterChangeNote`(
    IN _ClubID   INT UNSIGNED,
    IN _Field    VARCHAR(10),       -- name | address | president
    IN _Old      VARCHAR(300),
    IN _New      VARCHAR(300),
    IN _ByUserID INT UNSIGNED
)
MyProc:BEGIN
    -- A CHANGE THE REGISTERS MUST BE TOLD OF (task 25; PLAN §4.16: the Registar udruga within 60 days, the RNO within 7 working
    -- days, "raised when the president, the address or the name changes"). THE ONE WRITER of ClubRegisterChanges, called IN THE
    -- SAME CALL as the change: ClubUpdate (the name = LegalName, the address = street, postal code and city), ClubRoleAdd (a new
    -- president) and ClubRoleRemove (a president who goes). Writes ONLY for an ACTIVE or PAUSED club (what is typed in setup is the
    -- club's first entry, not a change) and only when the value really changed (byte for byte). The daily step `obligations`
    -- (ObligationsFill) turns a day's changes into one registry_change and one rno_change. Internal: no result set, no transaction
    -- of its own (it runs inside the caller's), safe inside a cursor loop.
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT c.`Status` INTO mystatus FROM `Clubs` c WHERE c.`ClubID` = _ClubID;
    IF IFNULL(mystatus, '') NOT IN ('active', 'paused') OR _Field NOT IN ('name', 'address', 'president')
       OR BINARY IFNULL(_Old, '') = BINARY IFNULL(_New, '') THEN
        LEAVE MyProc;
    END IF;
    INSERT INTO `ClubRegisterChanges` (`ClubID`, `Field`, `OldValue`, `NewValue`, `ChangedOn`, `ByUserID`, `ByName`)
        VALUES (_ClubID, _Field, LEFT(IFNULL(_Old, ''), 300), LEFT(IFNULL(_New, ''), 300), DATE(CONVERT_TZ(UTC_TIMESTAMP(), 'UTC', 'Europe/Zagreb')),
                NULLIF(_ByUserID, 0), IFNULL((SELECT LEFT(TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)), 101) FROM `Users` u WHERE u.`UserID` = _ByUserID), ''));
END $$

DELIMITER ;
