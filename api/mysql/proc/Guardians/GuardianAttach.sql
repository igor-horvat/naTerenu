USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianAttach`;
DELIMITER $$
CREATE PROCEDURE `GuardianAttach`(
    IN  _ChildPersonID INT UNSIGNED,
    IN  _AdultUserID   INT UNSIGNED,
    IN  _Relation      VARCHAR(20),
    IN  _Level         VARCHAR(10),
    IN  _ByUserID      INT UNSIGNED,
    OUT _GuardianID    INT UNSIGNED,
    OUT _Code          INT
)
MyProc:BEGIN
    -- THE ONE PLACE A GUARDIAN LINK IS MADE (PersonChildAdd, GuardianInviteAttach; task 10's
    -- claim will call it too), so the rules live once:
    --   * one row per (child, adult): an active link is left as it is (_Code 117306), an ended
    --     one is re-opened with the new relation and level;
    --   * AT MOST 6 ACTIVE ADULTS PER CHILD (117303);
    --   * nobody is their own guardian (117308), and the child must be a child: a person with
    --     no account, or with an own account and under 18 (PLAN §3.2 step 5: at 18 the
    --     guardians' access ends -- no new link is made after it).
    -- Internal: no transaction of its own, selects nothing.
    DECLARE myexisting INT UNSIGNED DEFAULT 0;
    DECLARE myended DATETIME DEFAULT NULL;
    DECLARE mychilduser INT UNSIGNED DEFAULT NULL;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE myfound INT UNSIGNED DEFAULT 0;
    SET _GuardianID = 0, _Code = 0;
    IF IFNULL(_Relation, '') NOT IN ('mother', 'father', 'legal_guardian', 'grandmother', 'grandfather', 'other')
       OR IFNULL(_Level, '') NOT IN ('full', 'helper') THEN
        SET _Code = 117311; LEAVE MyProc;
    END IF;
    SELECT COUNT(*), MAX(p.`UserID`), MAX(p.`BirthDate`) INTO myfound, mychilduser, mybirth
        FROM `Persons` p WHERE p.`PersonID` = _ChildPersonID;
    IF myfound = 0 THEN
        SET _Code = 117301; LEAVE MyProc;
    END IF;
    IF mychilduser IS NOT NULL AND mychilduser = _AdultUserID THEN
        SET _Code = 117308; LEAVE MyProc;
    END IF;
    IF mychilduser IS NOT NULL AND (mybirth IS NULL OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) >= 18) THEN
        SET _Code = 117309; LEAVE MyProc;
    END IF;
    SELECT g.`GuardianID`, g.`EndedAt` INTO myexisting, myended FROM `Guardians` g
        WHERE g.`ChildPersonID` = _ChildPersonID AND g.`AdultUserID` = _AdultUserID LIMIT 1 FOR UPDATE;
    IF myexisting > 0 AND myended IS NULL THEN
        SET _GuardianID = myexisting, _Code = 117306; LEAVE MyProc;
    END IF;
    IF (SELECT COUNT(*) FROM `Guardians` g WHERE g.`ChildPersonID` = _ChildPersonID AND g.`EndedAt` IS NULL) >= 6 THEN
        SET _Code = 117303; LEAVE MyProc;
    END IF;
    IF myexisting > 0 THEN
        UPDATE `Guardians` SET `Relation` = _Relation, `Level` = _Level, `AddedByUserID` = NULLIF(_ByUserID, 0),
               `CreatedAt` = NOW(), `EndedAt` = NULL, `EndedByUserID` = NULL
            WHERE `GuardianID` = myexisting;
        SET _GuardianID = myexisting;
    ELSE
        INSERT INTO `Guardians` (`ChildPersonID`, `AdultUserID`, `Relation`, `Level`, `AddedByUserID`)
            VALUES (_ChildPersonID, _AdultUserID, _Relation, _Level, NULLIF(_ByUserID, 0));
        SET _GuardianID = LAST_INSERT_ID();
    END IF;
    -- task 18: the child's clubs' chat rosters follow the new link (ChatRosterSyncPerson)
    CALL `ChatRosterSyncPerson`(_ChildPersonID);
END $$

DELIMITER ;
