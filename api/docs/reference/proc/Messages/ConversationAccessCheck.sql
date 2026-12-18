USE `weAndMe`;
DROP PROCEDURE IF EXISTS `ConversationAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `ConversationAccessCheck`(
    IN  _ConversationID INT UNSIGNED,
    IN  _UserID         INT UNSIGNED,
    OUT _HouseholdID    INT UNSIGNED,
    OUT _Kind           VARCHAR(10),
    OUT _Code           INT
)
MyProc:BEGIN
    -- DB 50. THE access rule of Messages, in one place: the conversation exists
    -- (104201), the caller is still in its household (103001) and in the
    -- conversation itself (104202). All three, every time -- being in the family is
    -- not being in a group, so a child never reads a group they are not in, and
    -- somebody who has left the family no longer reads its chats even though their
    -- ConversationMembers row may still be there.
    --
    -- Returns through OUT parameters and SELECTs nothing, so a caller's result sets
    -- are its own. _Code 0 = allowed; _HouseholdID and _Kind are set only then.
    DECLARE myhouseid INT UNSIGNED DEFAULT 0;
    DECLARE mykind    VARCHAR(10) DEFAULT '';
    DECLARE myrole    INT DEFAULT -1;
    DECLARE myin      INT DEFAULT 0;

    SET _HouseholdID = 0;
    SET _Kind = '';
    SET _Code = 0;

    SELECT c.`HouseholdID`, c.`Kind` INTO myhouseid, mykind
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID LIMIT 1;
    IF myhouseid = 0 THEN
        SET _Code = 104201;
        LEAVE MyProc;
    END IF;

    SELECT hm.`Role` INTO myrole
        FROM `HouseholdMembers` hm
        INNER JOIN `Households` h
            ON h.`HouseholdID` = hm.`HouseholdID` AND h.`IsDeleted` = 0
        WHERE hm.`HouseholdID` = myhouseid AND hm.`UserID` = _UserID
        LIMIT 1;
    IF myrole < 0 THEN
        SET _Code = 103001;
        LEAVE MyProc;
    END IF;

    SELECT COUNT(*) INTO myin
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID;
    IF myin = 0 THEN
        SET _Code = 104202;
        LEAVE MyProc;
    END IF;

    SET _HouseholdID = myhouseid;
    SET _Kind = mykind;
END $$
DELIMITER ;
