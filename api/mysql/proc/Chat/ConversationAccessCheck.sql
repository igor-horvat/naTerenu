USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ConversationAccessCheck`;
DELIMITER $$
CREATE PROCEDURE `ConversationAccessCheck`(
    IN  _ConversationID INT UNSIGNED,
    IN  _UserID         INT UNSIGNED,
    OUT _ClubID         INT UNSIGNED,
    OUT _Kind           VARCHAR(10),
    OUT _HasMinors      TINYINT UNSIGNED,
    OUT _Code           INT,            -- 0 = may read
    OUT _WriteCode      INT             -- 0 = may write (send, vote, react); read-only otherwise, and why
)
MyProc:BEGIN
    -- THE ONE MEMBERSHIP RULE OF THE CHAT (weAndMe's ConversationAccessCheck, on the club; PLAN §4.9; task 18;
    -- chatRules.ts conversationAccess is its twin, in this order). EVERY chat proc that reads or writes a conversation, a
    -- message, a picture or a poll calls it first; nothing else lets anybody in.
    --   READ (_Code)
    --     117801  no such conversation, or the caller has no OPEN row in it (LeftAt NULL) -- the same answer, a 403.
    --             RULE 9, NO BACK DOOR: no role is asked here -- not the president's, not the board's, not our admin's
    --             (Users.Role) -- only the caller's own row in ConversationMembers.
    --     117009  the club is not active yet (setup) and the caller is in it as a parent / guardian / player: nothing
    --             is sent to parents before the club starts (PLAN §1.4); staff read and write their own conversations
    --   WRITE (_WriteCode; reading stays possible)
    --     117003 / 117004  the club is closed / paused (ClubWriteCheck)
    --     117802  the conversation is closed (a group switched off, last season's, parents' chat off)
    --     117009  setup, and the conversation holds anybody who is not staff (ClubSendCheck 'parents'); else 'staff'
    --     rule 1 / 4: a direct chat whose pair is no longer allowed (ChatDirectCheck's code: a minor in it is 117806)
    -- Internal (OUT only, no result set, no transaction).
    DECLARE myfound TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclosed DATETIME DEFAULT NULL;
    DECLARE mystanding VARCHAR(10) DEFAULT '';
    DECLARE mysend, mywc, mynonstaff, mydirect INT DEFAULT 0;
    DECLARE myother INT UNSIGNED DEFAULT 0;
    DECLARE mysa, mysb VARCHAR(10) DEFAULT '';
    DECLARE CONTINUE HANDLER FOR NOT FOUND BEGIN END;
    SET _ClubID = 0, _Kind = '', _HasMinors = 0, _Code = 0, _WriteCode = 0;

    SELECT 1, c.`ClubID`, c.`Kind`, c.`HasMinors`, c.`ClosedAt` INTO myfound, _ClubID, _Kind, _HasMinors, myclosed
        FROM `Conversations` c WHERE c.`ConversationID` = _ConversationID LIMIT 1;
    IF myfound = 0 THEN
        SET _ClubID = 0, _Kind = '', _Code = 117801, _WriteCode = 117801; LEAVE MyProc;
    END IF;
    SELECT cm.`Standing` INTO mystanding
        FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` = _UserID AND cm.`LeftAt` IS NULL
        LIMIT 1;
    IF IFNULL(mystanding, '') = '' THEN
        SET _ClubID = 0, _Kind = '', _HasMinors = 0, _Code = 117801, _WriteCode = 117801; LEAVE MyProc;
    END IF;

    -- task 26: a CLOSED club is lost to its members and parents (PLAN §3.1): only its staff still open its conversations
    IF mystanding <> 'staff' AND EXISTS (SELECT 1 FROM `Clubs` cl WHERE cl.`ClubID` = _ClubID AND cl.`Status` = 'closed') THEN
        SET _ClubID = 0, _Kind = '', _HasMinors = 0, _Code = 117801, _WriteCode = 117801; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(_ClubID, 'parents', mysend);
    IF mysend = 117009 AND mystanding <> 'staff' THEN
        SET _Code = 117009, _WriteCode = 117009; LEAVE MyProc;
    END IF;

    CALL `ClubWriteCheck`(_ClubID, mywc);
    IF mywc <> 0 THEN
        SET _WriteCode = mywc; LEAVE MyProc;
    END IF;
    IF myclosed IS NOT NULL THEN
        SET _WriteCode = 117802; LEAVE MyProc;
    END IF;
    SELECT COUNT(*) INTO mynonstaff FROM `ConversationMembers` cm
        WHERE cm.`ConversationID` = _ConversationID AND cm.`LeftAt` IS NULL AND cm.`Standing` <> 'staff';
    CALL `ClubSendCheck`(_ClubID, IF(mynonstaff > 0, 'parents', 'staff'), mysend);
    IF mysend <> 0 THEN
        SET _WriteCode = mysend; LEAVE MyProc;
    END IF;
    IF _Kind = 'direct' THEN
        SELECT cm.`UserID` INTO myother FROM `ConversationMembers` cm
            WHERE cm.`ConversationID` = _ConversationID AND cm.`UserID` <> _UserID AND cm.`LeftAt` IS NULL LIMIT 1;
        IF IFNULL(myother, 0) = 0 THEN
            SET _WriteCode = 117802; LEAVE MyProc;
        END IF;
        CALL `ChatDirectCheck`(_ClubID, _UserID, myother, mydirect, mysa, mysb);
        IF mydirect <> 0 THEN
            SET _WriteCode = mydirect; LEAVE MyProc;
        END IF;
    END IF;
END $$

DELIMITER ;
