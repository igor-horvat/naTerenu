USE `naTerenu`;
DROP PROCEDURE IF EXISTS `UserGetForCaller`;
DELIMITER $$
CREATE PROCEDURE `UserGetForCaller`(
    IN _CallerUserID INT UNSIGNED,   -- from the token, never from the request
    IN _UserID       INT UNSIGNED    -- the account asked for (the route's :UserID)
)
MyProc:BEGIN
    -- GET /user/:UserID (the platform's "basic data for one user", ported from weAndMe): ONLY THE CALLER'S OWN ACCOUNT, or our
    -- admin (Users.Role 0 / 1, the console's admin area). Task 19's contact-details check found that the route answered ANY
    -- account's e-mail, phone, name and role to any signed-in user -- members' contact details are hidden from each other
    -- (PLAN §4.0, §4.9 rule 5); before the fix only a broken parameter conversion kept it from answering. Anybody else's id is
    -- 115674 (a 403), whether that account exists or not. The row is UserGet's.
    DECLARE myrole TINYINT UNSIGNED DEFAULT 255;
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SELECT u.`Role` INTO myrole FROM `Users` u WHERE u.`UserID` = _CallerUserID AND u.`DeletedAt` IS NULL LIMIT 1;
    IF IFNULL(_CallerUserID, 0) = 0 OR (_CallerUserID <> IFNULL(_UserID, 0) AND IFNULL(myrole, 255) > 1) THEN
        SELECT 115674 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `UserGet`(_UserID);
END $$
DELIMITER ;
