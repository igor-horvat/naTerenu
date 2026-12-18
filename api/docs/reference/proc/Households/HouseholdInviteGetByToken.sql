USE `weAndMe`;
DROP PROCEDURE IF EXISTS `HouseholdInviteGetByToken`;
DELIMITER $$
CREATE PROCEDURE `HouseholdInviteGetByToken`(
    IN _Token CHAR(36)
)
MyProc:BEGIN
    DECLARE mycode INT DEFAULT 0;
    DECLARE found INT DEFAULT 0;

    -- Read unauthenticated by weAndMeWeb's /invite/:token landing page, exactly as
    -- /verifyemail/:uuid already works. It therefore returns the household name and
    -- who invited you — enough to decide — and nothing else about the household.
    SELECT COUNT(*) INTO found
        FROM `HouseholdInvites`
        WHERE `Token` = _Token AND `Status` = 'pending' AND `ExpiresAt` > NOW();

    IF found = 0 THEN
        SET mycode = 103004; SELECT mycode AS exit_code; LEAVE MyProc;
    END IF;

    SELECT
        i.`InviteID`,
        i.`HouseholdID`,
        i.`Email`,
        i.`Role`,
        i.`ExpiresAt`,
        h.`Name` AS `HouseholdName`,
        TRIM(CONCAT(u.`Name`, ' ', u.`Surname`)) AS `InvitedByName`
    FROM `HouseholdInvites` i
    INNER JOIN `Households` h ON h.`HouseholdID` = i.`HouseholdID`
    INNER JOIN `Users` u      ON u.`UserID` = i.`InvitedBy`
    WHERE i.`Token` = _Token
    LIMIT 1;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
