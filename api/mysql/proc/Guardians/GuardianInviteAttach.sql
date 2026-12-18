USE `naTerenu`;
DROP PROCEDURE IF EXISTS `GuardianInviteAttach`;
DELIMITER $$
CREATE PROCEDURE `GuardianInviteAttach`(
    IN  _InviteID INT UNSIGNED,
    IN  _UserID   INT UNSIGNED,
    OUT _Attached INT UNSIGNED,     -- how many children the account is now tied to by it
    OUT _Code     INT
)
MyProc:BEGIN
    -- Carry out one pending guardian invitation FOR A PROVEN ADDRESS (InviteAccept,
    -- GuardianInviteDecide, InviteSignUp -- which check whose it is; this proc does not).
    --   guardian     one Guardians row per named child (GuardianAttach: the pair rule, the
    --                limit of 6). A child that is full, gone, or already the account's is
    --                skipped; the invitation is spent when at least one link exists after it.
    --   own_account  the account ATTACHES TO THE EXISTING PERSON: Persons.UserID. Refused
    --                under 16 (117307, checked again here: the birth date may have been
    --                corrected) and when the person has an account (117314). The account's own
    --                blank person (PersonEnsureMember made it) is dropped; an account that is
    --                already somebody's child or has children of its own keeps its person and
    --                is refused (117315): a second person for one human is never made.
    -- _Code: 0 | 117101 not pending | 117303 every child is full | 117306 already tied to all |
    --        117307 | 117314 | 117315. Internal: the caller's transaction, selects nothing.
    DECLARE mykind VARCHAR(12) DEFAULT '';
    DECLARE myrelation VARCHAR(20) DEFAULT '';
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myby INT UNSIGNED DEFAULT 0;
    DECLARE mydone INT DEFAULT 0;
    DECLARE mychild INT UNSIGNED DEFAULT 0;
    DECLARE myguardian INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    DECLARE myfull INT DEFAULT 0;
    DECLARE myalready INT DEFAULT 0;
    DECLARE myown INT UNSIGNED DEFAULT 0;
    DECLARE mychilduser INT UNSIGNED DEFAULT NULL;
    DECLARE mybirth DATE DEFAULT NULL;
    DECLARE mycur CURSOR FOR
        SELECT gc.`ChildPersonID` FROM `GuardianInviteChildren` gc WHERE gc.`InviteID` = _InviteID ORDER BY gc.`ChildPersonID`;
    DECLARE CONTINUE HANDLER FOR NOT FOUND SET mydone = 1;
    SET _Attached = 0, _Code = 0;
    SELECT gi.`Kind`, gi.`Relation`, gi.`Level`, IFNULL(gi.`InvitedByUserID`, 0) INTO mykind, myrelation, mylevel, myby
        FROM `GuardianInvites` gi
        WHERE gi.`InviteID` = _InviteID AND gi.`Status` = 'pending' AND gi.`ExpiresAt` > NOW() LIMIT 1 FOR UPDATE;
    IF mykind = '' THEN
        SET _Code = 117101; LEAVE MyProc;
    END IF;
    SET mydone = 0;
    IF mykind = 'own_account' THEN
        SELECT gc.`ChildPersonID` INTO mychild FROM `GuardianInviteChildren` gc WHERE gc.`InviteID` = _InviteID LIMIT 1;
        SELECT p.`UserID`, p.`BirthDate` INTO mychilduser, mybirth FROM `Persons` p WHERE p.`PersonID` = mychild LIMIT 1;
        SET mydone = 0;
        IF IFNULL(mychild, 0) = 0 THEN
            SET _Code = 117101; LEAVE MyProc;
        END IF;
        IF mychilduser IS NOT NULL THEN
            SET _Code = 117314; LEAVE MyProc;
        END IF;
        IF mybirth IS NULL OR TIMESTAMPDIFF(YEAR, mybirth, CURDATE()) < 16 THEN
            SET _Code = 117307; LEAVE MyProc;
        END IF;
        SELECT p.`PersonID` INTO myown FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
        SET mydone = 0;
        IF IFNULL(myown, 0) > 0 THEN
            IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = myown)
               OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL) THEN
                SET _Code = 117315; LEAVE MyProc;
            END IF;
            DELETE FROM `Persons` WHERE `PersonID` = myown;
        END IF;
        UPDATE `Persons` SET `UserID` = _UserID WHERE `PersonID` = mychild;
        -- The account's name is the person's from now on (the guardians typed it).
        UPDATE `Users` u INNER JOIN `Persons` p ON p.`PersonID` = mychild
            SET u.`Name` = IF(TRIM(u.`Name`) = '', p.`Name`, u.`Name`), u.`Surname` = IF(TRIM(u.`Surname`) = '', p.`Surname`, u.`Surname`)
            WHERE u.`UserID` = _UserID;
        CALL `PersonAccountSync`(_UserID);
        SET _Attached = 1;
        -- task 18: the 16-year-old's own account comes into the group's conversation
        CALL `ChatRosterSyncPerson`(mychild);
    ELSE
        OPEN mycur;
        readLoop: LOOP
            FETCH mycur INTO mychild;
            IF mydone = 1 THEN
                LEAVE readLoop;
            END IF;
            CALL `GuardianAttach`(mychild, _UserID, myrelation, mylevel, myby, myguardian, mycode);
            IF mycode = 0 THEN
                SET _Attached = _Attached + 1;
                INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                    SELECT _UserID, NULLIF(myby, 0), 'guardian_added', mychild, LEFT(TRIM(CONCAT(p.`Name`, ' ', p.`Surname`)), 255)
                    FROM `Persons` p WHERE p.`PersonID` = mychild;
            ELSEIF mycode = 117306 THEN
                SET myalready = myalready + 1;
            ELSEIF mycode = 117303 THEN
                SET myfull = myfull + 1;
            END IF;
            -- A SELECT ... INTO that finds nothing inside a called proc raises NOT FOUND into
            -- this handler; only FETCH may end the loop.
            SET mydone = 0;
        END LOOP;
        CLOSE mycur;
        IF _Attached = 0 AND myalready = 0 THEN
            SET _Code = IF(myfull > 0, 117303, 117101); LEAVE MyProc;
        END IF;
    END IF;
    UPDATE `GuardianInvites` SET `Status` = 'accepted', `AcceptedByUserID` = _UserID, `AcceptedAt` = NOW()
        WHERE `InviteID` = _InviteID;
END $$

DELIMITER ;
