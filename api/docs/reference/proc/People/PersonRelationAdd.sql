USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonRelationAdd`;
DELIMITER $$
CREATE PROCEDURE `PersonRelationAdd`(
    IN _PersonID        INT UNSIGNED,
    IN _RelatedPersonID INT UNSIGNED,
    -- 'parent': _PersonID is a parent of _RelatedPersonID. 'partner' / 'sibling' go
    -- both ways and are stored with the lower PersonID first.
    IN _Kind            VARCHAR(10),
    IN _UserID          INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Tie two people of one family together. Whoever may change EITHER of them
    -- (PersonAccess) may tie them: a parent typing in their child's classmate may add
    -- the classmate's mum. Adding a tie that exists answers the existing one.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105501 no such person (either, or not
    --   one family) | 105502 not yours to change | 105510 not with themself
    --   | 105511 that would make each the other's parent.
    DECLARE mycode    INT DEFAULT 0;
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myhouse   INT UNSIGNED DEFAULT 0;
    DECLARE myhouse2  INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit TINYINT DEFAULT 0;
    DECLARE mycanedit2 TINYINT DEFAULT 0;
    DECLARE mya       INT UNSIGNED DEFAULT 0;
    DECLARE myb       INT UNSIGNED DEFAULT 0;

    CALL `PersonAccess`(_PersonID, _UserID, myhouse, myrole, mycanedit);
    CALL `PersonAccess`(_RelatedPersonID, _UserID, myhouse2, myrole, mycanedit2);
    IF myhouse = 0 OR myhouse2 <> myhouse THEN
        SET mycode = 105501;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF myrole < 0 THEN
        SET mycode = 103001;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF mycanedit = 0 AND mycanedit2 = 0 THEN
        SET mycode = 105502;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    IF _PersonID = _RelatedPersonID THEN
        SET mycode = 105510;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;

    IF _Kind = 'parent' THEN
        IF EXISTS (SELECT 1 FROM `PersonRelations`
                    WHERE `PersonID` = _RelatedPersonID AND `RelatedPersonID` = _PersonID AND `Kind` = 'parent') THEN
            SET mycode = 105511;
            SELECT mycode AS exit_code;
            LEAVE MyProc;
        END IF;
        SET mya = _PersonID;
        SET myb = _RelatedPersonID;
    ELSE
        SET mya = LEAST(_PersonID, _RelatedPersonID);
        SET myb = GREATEST(_PersonID, _RelatedPersonID);
    END IF;

    INSERT IGNORE INTO `PersonRelations` (`HouseholdID`, `PersonID`, `RelatedPersonID`, `Kind`)
        VALUES (myhouse, mya, myb, IF(_Kind IN ('parent', 'partner', 'sibling'), _Kind, 'sibling'));

    SELECT 'relation' AS _set, r.`RelationID`, r.`PersonID`, r.`RelatedPersonID`, r.`Kind`
        FROM `PersonRelations` r
        WHERE r.`PersonID` = mya AND r.`RelatedPersonID` = myb AND r.`Kind` = _Kind;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
