USE `weAndMe`;
DROP PROCEDURE IF EXISTS `PersonRelationRemove`;
DELIMITER $$
CREATE PROCEDURE `PersonRelationRemove`(
    IN _RelationID INT UNSIGNED,
    IN _UserID     INT UNSIGNED
)
MyProc:BEGIN
    -- DB 36. Untie two people. The PersonRelationAdd rule: whoever may change either.
    --
    -- Exit codes: 0 ok | 103001 not a member | 105509 no such relation
    --   | 105502 not yours to change.
    DECLARE mycode     INT DEFAULT 0;
    DECLARE myrole     INT DEFAULT -1;
    DECLARE mya        INT UNSIGNED DEFAULT 0;
    DECLARE myb        INT UNSIGNED DEFAULT 0;
    DECLARE myhouse    INT UNSIGNED DEFAULT 0;
    DECLARE mycanedit  TINYINT DEFAULT 0;
    DECLARE mycanedit2 TINYINT DEFAULT 0;

    SELECT r.`PersonID`, r.`RelatedPersonID` INTO mya, myb
        FROM `PersonRelations` r WHERE r.`RelationID` = _RelationID LIMIT 1;
    IF mya = 0 THEN
        SET mycode = 105509;
        SELECT mycode AS exit_code;
        LEAVE MyProc;
    END IF;
    CALL `PersonAccess`(mya, _UserID, myhouse, myrole, mycanedit);
    IF myhouse > 0 AND myrole >= 0 AND mycanedit = 0 THEN
        CALL `PersonAccess`(myb, _UserID, myhouse, myrole, mycanedit2);
    END IF;
    IF myhouse = 0 THEN
        SET mycode = 105509;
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

    DELETE FROM `PersonRelations` WHERE `RelationID` = _RelationID;

    SELECT mycode AS exit_code;
END $$
DELIMITER ;
