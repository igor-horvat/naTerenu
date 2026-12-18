USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserDeletionRequestWithdraw`;
DELIMITER $$
CREATE PROCEDURE `UserDeletionRequestWithdraw`(
    IN _UserID    INT UNSIGNED,
    IN _RequestID INT UNSIGNED     -- 0 = whichever open request this account has
)
MyProc:BEGIN
    -- Takes back a deletion request that has not been acted on yet. Thirty days
    -- is a long time to have changed your mind with no way to say so.
    --
    -- _UserID is part of the WHERE clause, not just a check: a request that is
    -- not yours and one that does not exist give the SAME refusal, so this never
    -- confirms the existence of somebody else's row. Only Status 0 can be
    -- withdrawn.
    --
    -- Exit codes: 0 ok | 115621 no open request of yours with that id.
    -- Returns data[0] = { RequestID, Status }.

    DECLARE mycode   INT DEFAULT 0;
    DECLARE mytarget INT UNSIGNED DEFAULT NULL;

    SELECT `RequestID` INTO mytarget
        FROM `DataDeletionRequests`
        WHERE `UserID` = _UserID
          AND `Status` = 0
          AND (_RequestID = 0 OR `RequestID` = _RequestID)
        ORDER BY `RequestID` ASC
        LIMIT 1;

    IF mytarget IS NULL THEN
        SET mycode = 115621;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    UPDATE `DataDeletionRequests`
        SET `Status` = 3,               -- 3 = withdrawn by the user
            `ProcessedAt` = NOW(),
            `ProcessedByUserID` = _UserID,
            `ProcessedNote` = 'Withdrawn by the user.'
        WHERE `RequestID` = mytarget;

    SELECT mytarget AS RequestID, 3 AS Status;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
