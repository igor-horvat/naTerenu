USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberClaimApply`;
DELIMITER $$
CREATE PROCEDURE `MemberClaimApply`(
    IN  _MemberID      INT UNSIGNED,
    IN  _UserID        INT UNSIGNED,   -- the claimer: a VERIFIED account (the caller checked whose it is)
    IN  _As            VARCHAR(10),    -- 'guardian' (my child) | 'self' (this is me)
    IN  _Relation      VARCHAR(20),    -- guardian: mother | father | legal_guardian
    IN  _MatchPersonID INT UNSIGNED,   -- guardian, a record nobody claimed: a child of the claimer's it is (0 = a new person)
    IN  _ByUserID      INT UNSIGNED,   -- who invited (the club's secretary); 0 = by code
    OUT _PersonID      INT UNSIGNED,
    OUT _Code          INT
)
MyProc:BEGIN
    -- WHAT THE CLAIM DOES (PLAN §3.2 step 3; task 10) -- THE ONE PLACE a member record gets its
    -- person and the claimer their standing. Called by MemberInviteAttach (the mailed invitation)
    -- and MemberClaimByCode (the letter's code), inside their transaction. The four cases:
    --   1 a CHILD, record not claimed, no match   a Persons row is made from the record (name,
    --                                             birth date, sex); the claimer is its GUARDIAN
    --                                             (level full; mama, tata or skrbnik)
    --   2 a CHILD, record not claimed, matched    the record points at a child the claimer is
    --                                             ALREADY a guardian of (same name and birth date,
    --                                             the parent said yes): no second person is made
    --   3 a record that HAS a person              the second parent the club invited (or a parent
    --                                             after the last one left): a full link to THE SAME
    --                                             person
    --   4 'self'                                  an adult member, or a child's own account FROM 16:
    --                                             the person is the claimer's own; a record whose
    --                                             person has no account yet gets the account
    --                                             attached to that person (nothing is copied)
    -- Rules: only while the club is ACTIVE (ClubSendCheck 'parents': nothing reaches parents in
    -- setup); not for a member who left; 'self' only from 16 BY THE RECORD'S BIRTH DATE (none = not
    -- proven = no); a guardian's claim not for a member of full age; one person is never two
    -- members of one club. The link itself is GuardianAttach's (the pair rule, at most 6).
    -- _Code: 0 | 117501 | 117541 left | 117009 / 117003 / 117004 | 117553 under 16 or no birth
    --        date | 117544 of full age | 117547 say mama, tata or skrbnik | 117301 the matched child
    --        is not yours as a guardian | 117545 it does not match | 117542 | 117543 | 117308 |
    --        117315 | GuardianAttach's (117303, 117309).
    -- Internal: the caller's transaction, selects nothing.
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    DECLARE myperson INT UNSIGNED DEFAULT NULL;
    DECLARE mypersonuser INT UNSIGNED DEFAULT NULL;
    DECLARE myname, mysurname VARCHAR(50) DEFAULT '';
    DECLARE mybirth, myleft DATE DEFAULT NULL;
    DECLARE mysex VARCHAR(1) DEFAULT '';
    DECLARE myage INT DEFAULT NULL;
    DECLARE myown INT UNSIGNED DEFAULT 0;
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myguardian INT UNSIGNED DEFAULT 0;
    DECLARE mycode INT DEFAULT 0;
    SET _PersonID = 0, _Code = 0;
    SELECT m.`ClubID`, m.`PersonID`, m.`Name`, m.`Surname`, m.`BirthDate`, m.`Sex`, m.`LeftDate`
        INTO myclub, myperson, myname, mysurname, mybirth, mysex, myleft
        FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1 FOR UPDATE;
    IF IFNULL(myclub, 0) = 0 OR IFNULL(_UserID, 0) = 0 THEN
        SET _Code = 117501; LEAVE MyProc;
    END IF;
    IF myleft IS NOT NULL THEN
        SET _Code = 117541; LEAVE MyProc;
    END IF;
    CALL `ClubSendCheck`(myclub, 'parents', mycode);
    IF mycode <> 0 THEN
        SET _Code = mycode; LEAVE MyProc;
    END IF;
    SET myage = IF(mybirth IS NULL, NULL, TIMESTAMPDIFF(YEAR, mybirth, CURDATE()));
    CALL `PersonEnsureMember`(_UserID);
    SELECT p.`PersonID` INTO myown FROM `Persons` p WHERE p.`UserID` = _UserID LIMIT 1;
    IF myperson IS NOT NULL THEN
        SELECT p.`UserID` INTO mypersonuser FROM `Persons` p WHERE p.`PersonID` = myperson LIMIT 1;
    END IF;

    IF IFNULL(_As, '') = 'self' THEN
        IF myage IS NULL OR myage < 16 THEN
            SET _Code = 117553; LEAVE MyProc;
        END IF;
        IF myperson IS NULL THEN
            IF EXISTS (SELECT 1 FROM `ClubMembers` o WHERE o.`ClubID` = myclub AND o.`PersonID` = myown AND o.`MemberID` <> _MemberID) THEN
                SET _Code = 117542; LEAVE MyProc;
            END IF;
            UPDATE `ClubMembers` SET `PersonID` = myown WHERE `MemberID` = _MemberID;
            UPDATE `Persons` SET `BirthDate` = IFNULL(`BirthDate`, mybirth), `Sex` = IF(`Sex` = '', mysex, `Sex`) WHERE `PersonID` = myown;
            SET myperson = myown;
        ELSEIF mypersonuser IS NOT NULL AND mypersonuser <> _UserID THEN
            SET _Code = 117543; LEAVE MyProc;
        ELSEIF mypersonuser IS NULL THEN
            -- The person exists (the guardians claimed the child): the account ATTACHES to it, as a
            -- guardian's own-account invitation does (GuardianInviteAttach). Never a second person.
            IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = myperson AND g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL) THEN
                SET _Code = 117308; LEAVE MyProc;
            END IF;
            IF myown > 0 THEN
                IF EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`ChildPersonID` = myown)
                   OR EXISTS (SELECT 1 FROM `Guardians` g WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL)
                   OR EXISTS (SELECT 1 FROM `ClubMembers` o WHERE o.`PersonID` = myown) THEN
                    SET _Code = 117315; LEAVE MyProc;
                END IF;
                DELETE FROM `Persons` WHERE `PersonID` = myown;
            END IF;
            UPDATE `Persons` SET `UserID` = _UserID WHERE `PersonID` = myperson;
            UPDATE `Users` u INNER JOIN `Persons` p ON p.`PersonID` = myperson
                SET u.`Name` = IF(TRIM(u.`Name`) = '', p.`Name`, u.`Name`), u.`Surname` = IF(TRIM(u.`Surname`) = '', p.`Surname`, u.`Surname`)
                WHERE u.`UserID` = _UserID;
            CALL `PersonAccountSync`(_UserID);
        END IF;
    ELSE
        IF IFNULL(_Relation, '') NOT IN ('mother', 'father', 'legal_guardian') THEN
            SET _Code = 117547; LEAVE MyProc;
        END IF;
        IF myage IS NOT NULL AND myage >= 18 THEN
            SET _Code = 117544; LEAVE MyProc;
        END IF;
        IF mypersonuser IS NOT NULL AND mypersonuser = _UserID THEN
            SET _Code = 117308; LEAVE MyProc;
        END IF;
        IF myperson IS NULL THEN
            IF IFNULL(_MatchPersonID, 0) > 0 THEN
                CALL `PersonAccessCheck`(_UserID, _MatchPersonID, mylevel);
                IF mylevel <> 'full' THEN
                    SET _Code = 117301; LEAVE MyProc;
                END IF;
                IF NOT EXISTS (SELECT 1 FROM `Persons` p WHERE p.`PersonID` = _MatchPersonID
                               AND p.`Name` = myname AND p.`Surname` = mysurname AND (mybirth IS NULL OR p.`BirthDate` <=> mybirth)) THEN
                    SET _Code = 117545; LEAVE MyProc;
                END IF;
                IF EXISTS (SELECT 1 FROM `ClubMembers` o WHERE o.`ClubID` = myclub AND o.`PersonID` = _MatchPersonID) THEN
                    SET _Code = 117542; LEAVE MyProc;
                END IF;
                SET myperson = _MatchPersonID;
            ELSE
                INSERT INTO `Persons` (`Name`, `Surname`, `BirthDate`, `Sex`, `CreatedByUserID`) VALUES (myname, mysurname, mybirth, mysex, _UserID);
                SET myperson = LAST_INSERT_ID();
            END IF;
            UPDATE `ClubMembers` SET `PersonID` = myperson WHERE `MemberID` = _MemberID;
        END IF;
        CALL `GuardianAttach`(myperson, _UserID, _Relation, 'full', IF(IFNULL(_ByUserID, 0) > 0, _ByUserID, _UserID), myguardian, mycode);
        -- 117306: already tied to that child (the parent who added the child, then matched it): fine.
        IF mycode NOT IN (0, 117306) THEN
            SET _Code = mycode; LEAVE MyProc;
        END IF;
        IF mycode = 0 THEN
            INSERT INTO `Notifications` (`UserID`, `FromUserID`, `Type`, `RefID`, `Message`)
                VALUES (_UserID, NULLIF(IFNULL(_ByUserID, 0), 0), 'guardian_added', myperson, LEFT(TRIM(CONCAT(myname, ' ', mysurname)), 255));
        END IF;
    END IF;
    -- The club's contact row with the claimer's address is theirs from now on (MemberContactMineSet).
    UPDATE `MemberContacts` k SET k.`UserID` = _UserID
        WHERE k.`MemberID` = _MemberID AND k.`UserID` IS NULL AND k.`Email` <> ''
          AND k.`Email` = (SELECT LOWER(u.`Email`) FROM `Users` u WHERE u.`UserID` = _UserID)
        ORDER BY k.`Ord` LIMIT 1;
    -- task 18: the record's person, the claimer as its guardian or its own account: the chats follow
    CALL `ChatRosterSyncPerson`(myperson);
    SET _PersonID = myperson;
END $$

DELIMITER ;
