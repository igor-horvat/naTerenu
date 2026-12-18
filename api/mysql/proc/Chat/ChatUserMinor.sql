USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ChatUserMinor`;
DELIMITER $$
CREATE PROCEDURE `ChatUserMinor`(
    IN  _UserID  INT UNSIGNED,
    OUT _Minor   TINYINT UNSIGNED,   -- 1 = under 18 by the person's birth date or by any club's record of that person
    OUT _Under16 TINYINT UNSIGNED    -- 1 = under 16 the same way (there should be no account at all: rule 3)
)
MyProc:BEGIN
    -- IS THIS ACCOUNT A MINOR? (task 18; chatRules.ts userIsMinor is its twin.) An account belongs to its own person
    -- (Persons.UserID); the person's birth date, or the birth date of ANY club's member record that points at that person,
    -- under 18 makes the account a minor's. No birth date anywhere = an adult (an account a grown-up made for themself:
    -- a 16-17-year-old's account only ever attaches with a birth date -- GuardianInviteAttach, MemberClaimApply 'self').
    -- Internal (OUT only), no transaction; never leaks NOT FOUND into a caller's cursor.
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _Minor = 0, _Under16 = 0;
    SELECT IF(COUNT(*) > 0, 1, 0) INTO _Minor
        FROM `Persons` p
        WHERE p.`UserID` = _UserID
          AND (p.`BirthDate` > CURDATE() - INTERVAL 18 YEAR
               OR EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`PersonID` = p.`PersonID` AND m.`BirthDate` > CURDATE() - INTERVAL 18 YEAR));
    SELECT IF(COUNT(*) > 0, 1, 0) INTO _Under16
        FROM `Persons` p
        WHERE p.`UserID` = _UserID
          AND (p.`BirthDate` > CURDATE() - INTERVAL 16 YEAR
               OR EXISTS (SELECT 1 FROM `ClubMembers` m WHERE m.`PersonID` = p.`PersonID` AND m.`BirthDate` > CURDATE() - INTERVAL 16 YEAR));
    SET _Minor = IFNULL(_Minor, 0), _Under16 = IFNULL(_Under16, 0);
END $$

DELIMITER ;
