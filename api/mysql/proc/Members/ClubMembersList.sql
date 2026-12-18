USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMembersList`;
DELIMITER $$
CREATE PROCEDURE `ClubMembersList`(
    IN _UserID   INT UNSIGNED,
    IN _ClubID   INT UNSIGNED,
    IN _Search   VARCHAR(100),       -- a part of the name or the surname, or the member number
    IN _OibHash  CHAR(64),           -- '' or the keyed hash of an OIB typed into the search (the president / the secretary only)
    IN _GroupID  INT UNSIGNED,       -- 0 = every group
    IN _Category VARCHAR(12),        -- '' = every category
    IN _Status   VARCHAR(8),         -- 'active' (default) | 'left' | 'all'
    IN _Missing  VARCHAR(12),        -- '' | oib | birthDate | joined | address | group | contact (the president / the secretary only)
    IN _Claim    VARCHAR(10)         -- '' | none | invited | claimed (the president / the secretary only; task 10)
)
MyProc:BEGIN
    -- THE CLUB'S MEMBERS, AS FAR AS THE CALLER'S ROLE SEES THEM (PLAN §4.1 "Who", §5.12: THE API
    -- DOES NOT SEND WHAT THE SCREEN DOES NOT SHOW). One of three shapes -- the columns a role may
    -- not see are NOT IN ITS ROWS AT ALL:
    --   the president, the secretary   everything the list shows, and what is missing per member
    --                                  (HasOib ...; never the OIB itself: that is the member's page);
    --                                  task 10: ClaimState none | invited | letter | claimed and
    --                                  Guardians, the guardians who claimed (name and relation).
    --                                  Claimed = somebody can act for the record NOW (an own
    --                                  account or a guardian): a record whose last guardian left
    --                                  is not claimed again
    --   the treasurer                  the number, the name, the groups, the category, left or not
    --   a coach, a team manager        ONLY the members now in THEIR groups: the number, the name,
    --                                  the birth date, the groups. No OIB, no address, no status of
    --                                  former members.
    -- FEES (task 12; the view MemberFeeState is the one place): the president and the secretary
    -- get `Owes` 0 | 1 ("owes / doesn't": all the secretary may know); the treasurer `FeeState`
    -- and `BalanceCents`; a coach and a team manager `FeeState` ok | warn | bad -- ONE ICON PER
    -- PLAYER (paid / owes / owes long), NEVER AN AMOUNT.
    -- The roster of one group is this list with _GroupID (a coach's own group, or 117505).
    -- Codes: 117001 no such club / no role there | 117505 that group is not yours to see.
    -- Sets: members, my { IsPresident, IsTreasurer, IsSecretary, IsCoach, IsTeamManager, CanEdit },
    --       missing { Members, NoOib, NoBirthDate, NoJoined, NoAddress, NoGroup, NoContact } (over
    --       the club's CURRENT members; the president and the secretary only).
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mywide, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE mysearch VARCHAR(100) DEFAULT TRIM(IFNULL(_Search, ''));
    DECLARE mylike VARCHAR(210) DEFAULT '';
    DECLARE mywhich VARCHAR(8) DEFAULT IF(IFNULL(_Status, '') IN ('left', 'all'), _Status, 'active');
    DECLARE mymissing VARCHAR(12) DEFAULT IFNULL(_Missing, '');
    DECLARE myclaim VARCHAR(10) DEFAULT IFNULL(_Claim, '');
    DECLARE mygroup INT UNSIGNED DEFAULT IFNULL(_GroupID, 0);
    CALL `ClubAccessGet`(_ClubID, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myfound = 0 OR myrole = 0 THEN
        SELECT 117001 AS exit_code; LEAVE MyProc;
    END IF;
    SET mywide = IF(mypres = 1 OR mysec = 1, 1, 0), myboard = IF(mywide = 1 OR mytreas = 1, 1, 0);
    IF mygroup > 0 AND NOT EXISTS (SELECT 1 FROM `ClubGroups` g WHERE g.`GroupID` = mygroup AND g.`ClubID` = _ClubID
            AND (myboard = 1 OR EXISTS (SELECT 1 FROM `GroupCoaches` gc INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                        WHERE gc.`GroupID` = g.`GroupID` AND r.`UserID` = _UserID AND r.`Active` = 1))) THEN
        SELECT 117505 AS exit_code; LEAVE MyProc;
    END IF;
    IF myboard = 0 THEN
        SET mywhich = 'active';
    END IF;
    IF mywide = 0 THEN
        SET mymissing = '', myclaim = '';
    END IF;
    SET mylike = CONCAT('%', REPLACE(REPLACE(REPLACE(mysearch, '\\', '\\\\'), '%', '\\%'), '_', '\\_'), '%');

    DROP TEMPORARY TABLE IF EXISTS tmp_member_ids;
    CREATE TEMPORARY TABLE tmp_member_ids (`MemberID` INT UNSIGNED NOT NULL PRIMARY KEY) ENGINE=MEMORY;
    INSERT INTO tmp_member_ids (`MemberID`)
        SELECT m.`MemberID` FROM `ClubMembers` m
        WHERE m.`ClubID` = _ClubID
          AND (mywhich = 'all' OR (mywhich = 'active' AND m.`LeftDate` IS NULL) OR (mywhich = 'left' AND m.`LeftDate` IS NOT NULL))
          -- an OIB typed into the search: by its hash, and only for who may see OIBs (anybody else finds nobody)
          AND ((IFNULL(_OibHash, '') <> '' AND mywide = 1 AND m.`OibHash` = _OibHash)
               OR (IFNULL(_OibHash, '') = '' AND (mysearch = '' OR m.`Name` LIKE mylike OR m.`Surname` LIKE mylike
                    OR CONCAT(m.`Name`, ' ', m.`Surname`) LIKE mylike OR CONCAT(m.`Surname`, ' ', m.`Name`) LIKE mylike
                    OR (mysearch REGEXP '^[0-9]{1,9}$' AND m.`MemberNo` = CAST(mysearch AS UNSIGNED)))))
          AND (IFNULL(_Category, '') = '' OR m.`Category` = _Category)
          AND (mygroup = 0 OR EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`GroupID` = mygroup AND mg.`ToDate` IS NULL))
          -- a coach and a team manager: only who is NOW in a group their role covers
          AND (myboard = 1 OR EXISTS (SELECT 1 FROM `MemberGroups` mg
                                      INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
                                      INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
                                      WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL
                                        AND r.`UserID` = _UserID AND r.`ClubID` = _ClubID AND r.`Active` = 1))
          AND (mymissing = ''
               OR (mymissing = 'oib' AND m.`OibHash` IS NULL)
               OR (mymissing = 'birthDate' AND m.`BirthDate` IS NULL)
               OR (mymissing = 'joined' AND m.`JoinedDate` IS NULL)
               OR (mymissing = 'address' AND (m.`Address` = '' OR m.`City` = ''))
               OR (mymissing = 'group' AND NOT EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL))
               OR (mymissing = 'contact' AND NOT EXISTS (SELECT 1 FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID`)))
          AND (myclaim = ''
               OR (myclaim = 'claimed' AND (m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))))
               OR (myclaim IN ('none', 'invited') AND NOT (m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full')))
                   AND (myclaim = 'invited') = (EXISTS (SELECT 1 FROM `MemberInvites` ci WHERE ci.`MemberID` = m.`MemberID`
                            AND (ci.`Status` IN ('queued', 'sending') OR (ci.`Status` = 'pending' AND ci.`ExpiresAt` > NOW())))
                        OR (m.`ClaimCodeHash` IS NOT NULL AND m.`ClaimCodeExpiresAt` > NOW()))))
        ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`
        LIMIT 3000;

    IF mywide = 1 THEN
        SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`, m.`Sex`, m.`Category`, m.`JoinedDate`,
            m.`LeftDate`, m.`City`,
            IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `IsMinor`,
            IF(m.`OibHash` IS NULL, 0, 1) AS `HasOib`, IF(m.`Address` = '' OR m.`City` = '', 0, 1) AS `HasAddress`,
            IF(EXISTS (SELECT 1 FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID`), 1, 0) AS `HasContact`,
            IF((m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))), 1, 0) AS `Claimed`,
            CASE WHEN (m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))) THEN 'claimed'
                 WHEN EXISTS (SELECT 1 FROM `MemberInvites` ci WHERE ci.`MemberID` = m.`MemberID`
                              AND (ci.`Status` IN ('queued', 'sending') OR (ci.`Status` = 'pending' AND ci.`ExpiresAt` > NOW()))) THEN 'invited'
                 WHEN m.`ClaimCodeHash` IS NOT NULL AND m.`ClaimCodeExpiresAt` > NOW() THEN 'letter'
                 ELSE 'none' END AS `ClaimState`,
            IFNULL((SELECT GROUP_CONCAT(CONCAT(TRIM(CONCAT(gu.`Name`, ' ', gu.`Surname`)), ' (', gg.`Relation`, ')') ORDER BY gg.`GuardianID` SEPARATOR ', ')
                    FROM `Guardians` gg INNER JOIN `Users` gu ON gu.`UserID` = gg.`AdultUserID`
                    WHERE gg.`ChildPersonID` = m.`PersonID` AND gg.`EndedAt` IS NULL AND gg.`Level` = 'full'), '') AS `Guardians`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            IFNULL((SELECT GROUP_CONCAT(mg.`GroupID` ORDER BY mg.`GroupID` SEPARATOR ',') FROM `MemberGroups` mg
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `GroupIDs`,
            IF(IFNULL(fs.`FeeState`, 'ok') <> 'ok', 1, 0) AS `Owes`
            FROM tmp_member_ids t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
            LEFT JOIN `MemberFeeState` fs ON fs.`MemberID` = m.`MemberID`
            ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    ELSEIF mytreas = 1 THEN
        SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`, m.`LeftDate`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            IFNULL((SELECT GROUP_CONCAT(mg.`GroupID` ORDER BY mg.`GroupID` SEPARATOR ',') FROM `MemberGroups` mg
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `GroupIDs`,
            IFNULL(fs.`FeeState`, 'ok') AS `FeeState`, IFNULL(fs.`BalanceCents`, 0) AS `BalanceCents`
            FROM tmp_member_ids t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
            LEFT JOIN `MemberFeeState` fs ON fs.`MemberID` = m.`MemberID`
            ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    ELSE
        SELECT 'members' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`,
            IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `IsMinor`,
            IFNULL((SELECT GROUP_CONCAT(g.`Name` ORDER BY g.`Name` SEPARATOR ', ') FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `Groups`,
            IFNULL((SELECT GROUP_CONCAT(mg.`GroupID` ORDER BY mg.`GroupID` SEPARATOR ',') FROM `MemberGroups` mg
                    WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL), '') AS `GroupIDs`,
            IFNULL(fs.`FeeState`, 'ok') AS `FeeState`
            FROM tmp_member_ids t INNER JOIN `ClubMembers` m ON m.`MemberID` = t.`MemberID`
            LEFT JOIN `MemberFeeState` fs ON fs.`MemberID` = m.`MemberID`
            ORDER BY m.`Surname`, m.`Name`, m.`MemberNo`;
    END IF;
    DROP TEMPORARY TABLE IF EXISTS tmp_member_ids;

    SELECT 'my' AS _set, mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`,
        mycoach AS `IsCoach`, mymgr AS `IsTeamManager`, mywide AS `CanEdit`;
    -- WHAT IS MISSING ("12 članova bez OIB-a"; PLAN §4.2 step 1): shown, and blocks nothing.
    SELECT 'missing' AS _set, COUNT(*) AS `Members`,
        CAST(IFNULL(SUM(m.`OibHash` IS NULL), 0) AS UNSIGNED) AS `NoOib`, CAST(IFNULL(SUM(m.`BirthDate` IS NULL), 0) AS UNSIGNED) AS `NoBirthDate`,
        CAST(IFNULL(SUM(m.`JoinedDate` IS NULL), 0) AS UNSIGNED) AS `NoJoined`, CAST(IFNULL(SUM(m.`Address` = '' OR m.`City` = ''), 0) AS UNSIGNED) AS `NoAddress`,
        CAST(IFNULL(SUM(NOT EXISTS (SELECT 1 FROM `MemberGroups` mg WHERE mg.`MemberID` = m.`MemberID` AND mg.`ToDate` IS NULL)), 0) AS UNSIGNED) AS `NoGroup`,
        CAST(IFNULL(SUM(NOT EXISTS (SELECT 1 FROM `MemberContacts` k WHERE k.`MemberID` = m.`MemberID`)), 0) AS UNSIGNED) AS `NoContact`
        FROM `ClubMembers` m
        WHERE mywide = 1 AND m.`ClubID` = _ClubID AND m.`LeftDate` IS NULL
        HAVING mywide = 1;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
