USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserDeletionRequestGet`;
DELIMITER $$
CREATE PROCEDURE `UserDeletionRequestGet`(
    IN _UserID INT UNSIGNED)
MyProc:BEGIN
    -- This account's own deletion requests, newest first, so Settings can show
    -- "requested on X, we will finish by Y" instead of a button that has already
    -- been pressed and looks like it has not. The whole history, not just the
    -- open one: a withdrawn request is worth showing back to whoever withdrew it.
    --
    -- NAMED sets, because 'deletionRequests' is empty for essentially everybody
    -- and an untagged empty set is dropped.
    --
    -- 'eligibility': BlockedCode is 0 when this account may file a request, else
    -- the code UserDeletionRequestCreate would refuse it with (115613 staff, 115614 the last
    -- president of a club that is not closed). Keep the
    -- two the same tests.
    --
    -- Exit codes: 0 ok (an empty set is a valid answer).

    DECLARE mycode INT DEFAULT 0;

    SELECT
        'deletionRequests' AS _set,
        d.`RequestID`,
        d.`RequestedAt`,
        d.`Reason`,
        d.`Source`,
        d.`Status`,
        d.`ProcessedAt`,
        d.`ProcessedNote`,
        -- The date the request commits to. Computed here so the app and any
        -- later console screen cannot drift apart on what "30 days" means.
        DATE_ADD(d.`RequestedAt`, INTERVAL 30 DAY) AS `DueAt`
    FROM `DataDeletionRequests` d
    WHERE d.`UserID` = _UserID
    ORDER BY d.`RequestID` DESC;

    SELECT
        'eligibility' AS _set,
        CASE
            WHEN u.`Role` < 2 THEN 115613
            WHEN EXISTS (SELECT 1 FROM `ClubRoles` r INNER JOIN `Clubs` c ON c.`ClubID` = r.`ClubID`
                         WHERE r.`UserID` = u.`UserID` AND r.`Role` = 'president' AND r.`Active` = 1 AND c.`Status` <> 'closed'
                           AND NOT EXISTS (SELECT 1 FROM `ClubRoles` o WHERE o.`ClubID` = r.`ClubID` AND o.`Role` = 'president'
                                           AND o.`Active` = 1 AND o.`UserID` <> u.`UserID`)) THEN 115614
            ELSE 0
        END AS `BlockedCode`
    FROM `Users` u
    WHERE u.`UserID` = _UserID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
