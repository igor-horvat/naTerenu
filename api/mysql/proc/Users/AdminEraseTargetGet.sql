USE `naTerenu`;
DROP PROCEDURE IF EXISTS `AdminEraseTargetGet`;
DELIMITER $$
CREATE PROCEDURE `AdminEraseTargetGet`(
    IN _UserID INT UNSIGNED)
MyProc:BEGIN
    -- The two facts POST /user/admin/:UserID/erase checks BEFORE it runs
    -- AdminUserErase (eraseConfirmation.ts, busLine's): the address the account
    -- holds now -- compared with what the operator typed -- and whether it is
    -- already a tombstone. Also the address the closing mail goes to, captured
    -- before the scrub destroys it. No row = no such account.
    --
    -- Exit codes: 0 ok, always.
    DECLARE mycode INT DEFAULT 0;

    SELECT `UserID`, `Email`, `DeletedAt` FROM `Users` WHERE `UserID` = _UserID LIMIT 1;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
