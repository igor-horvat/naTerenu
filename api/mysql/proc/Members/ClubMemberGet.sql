USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubMemberGet`;
DELIMITER $$
CREATE PROCEDURE `ClubMemberGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- A MEMBER'S PAGE, PER ROLE (PLAN §4.1 "Who", §5.12: a member's page for a coach never carries
    -- the OIB, the address, amounts or criminal-record data, AND THE API DOES NOT SEND WHAT THE
    -- SCREEN DOES NOT SHOW). The club comes from the row. Three shapes; a column a role may not see
    -- is not in its row at all:
    --   the president, the secretary   the whole record -- OibEnc (the API opens it for them and for
    --                                  nobody else), the address, the note, every contact, the
    --                                  history of groups, the log of the statutory fields
    --   the treasurer                  the number, the name, the category, the groups, and the
    --                                  PAYER contacts only
    --   a coach, a team manager        only a member NOW in one of their groups: the number, the
    --                                  name, the birth date, the current groups, the contacts (to
    --                                  reach a parent). No OIB, no address, no note, no log.
    -- Codes: 117501 no such member, or not of a club (a group) of yours.
    -- Sets: member, groups, contacts, changes, guardians, invites, requests (the last four: the
    --       president / the secretary), my.
    DECLARE myfound, mypres, mytreas, mysec, mycoach, mymgr, myrole TINYINT UNSIGNED DEFAULT 0;
    DECLARE mystatus VARCHAR(10) DEFAULT '';
    DECLARE mywide, myboard TINYINT UNSIGNED DEFAULT 0;
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    SELECT m.`ClubID` INTO myclub FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID LIMIT 1;
    IF IFNULL(myclub, 0) = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    CALL `ClubAccessGet`(myclub, _UserID, myfound, mystatus, mypres, mytreas, mysec, mycoach, mymgr, myrole);
    IF myrole = 0 THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    SET mywide = IF(mypres = 1 OR mysec = 1, 1, 0), myboard = IF(mywide = 1 OR mytreas = 1, 1, 0);
    IF myboard = 0 AND NOT EXISTS (SELECT 1 FROM `MemberGroups` mg
            INNER JOIN `GroupCoaches` gc ON gc.`GroupID` = mg.`GroupID`
            INNER JOIN `ClubRoles` r ON r.`ClubRoleID` = gc.`ClubRoleID`
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL AND r.`UserID` = _UserID AND r.`ClubID` = myclub AND r.`Active` = 1) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;

    IF mywide = 1 THEN
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`OibEnc`, IF(m.`OibHash` IS NULL, 0, 1) AS `HasOib`,
            m.`BirthDate`, m.`Sex`, m.`Address`, m.`PostalCode`, m.`City`, m.`JoinedDate`, m.`Category`, m.`LeftDate`, m.`LeftReason`, m.`Note`,
            IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `IsMinor`,
            IF((m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))), 1, 0) AS `Claimed`,
            CASE WHEN (m.`PersonID` IS NOT NULL AND (EXISTS (SELECT 1 FROM `Persons` cp WHERE cp.`PersonID` = m.`PersonID` AND cp.`UserID` IS NOT NULL) OR EXISTS (SELECT 1 FROM `Guardians` cg WHERE cg.`ChildPersonID` = m.`PersonID` AND cg.`EndedAt` IS NULL AND cg.`Level` = 'full'))) THEN 'claimed'
                 WHEN EXISTS (SELECT 1 FROM `MemberInvites` ci WHERE ci.`MemberID` = m.`MemberID`
                              AND (ci.`Status` IN ('queued', 'sending') OR (ci.`Status` = 'pending' AND ci.`ExpiresAt` > NOW()))) THEN 'invited'
                 WHEN m.`ClaimCodeHash` IS NOT NULL AND m.`ClaimCodeExpiresAt` > NOW() THEN 'letter'
                 ELSE 'none' END AS `ClaimState`,
            IF(m.`ClaimCodeHash` IS NOT NULL AND m.`ClaimCodeExpiresAt` > NOW(), m.`ClaimCodeExpiresAt`, NULL) AS `ClaimCodeExpiresAt`, m.`CreatedAt`
            FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'groups' AS _set, mg.`MemberGroupID`, mg.`GroupID`, g.`Name`, s.`Name` AS `SeasonName`, s.`IsCurrent`, mg.`FromDate`, mg.`ToDate`
            FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
            WHERE mg.`MemberID` = _MemberID ORDER BY (mg.`ToDate` IS NULL) DESC, mg.`FromDate` DESC, mg.`MemberGroupID` DESC;
        SELECT 'contacts' AS _set, k.`ContactID`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`, k.`IsPayer`
            FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID ORDER BY k.`Ord`, k.`ContactID`;
        SELECT 'changes' AS _set, c.`ChangeID`, c.`Field`, c.`OldValue`, c.`NewValue`, c.`ByName`, c.`At`
            FROM `MemberChanges` c WHERE c.`MemberID` = _MemberID ORDER BY c.`ChangeID` DESC LIMIT 200;
        -- task 10: THE GUARDIANS WHO CLAIMED (name and relation; level full) and the member's own
        -- account (Relation 'self', GuardianID 0) -- never a contact of theirs; the open invitations;
        -- the guardians' open requests (the Oib's value is ciphertext: the API opens it).
        SELECT 'guardians' AS _set, g.`GuardianID`, u.`Name`, u.`Surname`, g.`Relation`, g.`CreatedAt` AS `Since`,
            IF(m.`PayerUserID` IS NULL OR m.`PayerUserID` = g.`AdultUserID`, 1, 0) AS `IsPayer`
            FROM `ClubMembers` m INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL AND g.`Level` = 'full'
            INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID`
            WHERE m.`MemberID` = _MemberID
        UNION ALL
        SELECT 'guardians', 0, u.`Name`, u.`Surname`, 'self', p.`CreatedAt`, 0
            FROM `ClubMembers` m INNER JOIN `Persons` p ON p.`PersonID` = m.`PersonID` INNER JOIN `Users` u ON u.`UserID` = p.`UserID`
            WHERE m.`MemberID` = _MemberID;
        SELECT 'invites' AS _set, i.`InviteID`, i.`Email`, i.`Name`, i.`Relation`,
            IF(i.`Status` = 'pending' AND i.`ExpiresAt` <= NOW(), 'expired', IF(i.`Status` = 'sending', 'queued', i.`Status`)) AS `Status`,
            i.`CreatedAt`, i.`SentAt`, i.`ExpiresAt`
            FROM `MemberInvites` i WHERE i.`MemberID` = _MemberID AND i.`Status` IN ('queued', 'sending', 'pending', 'failed')
            ORDER BY i.`InviteID` DESC LIMIT 20;
        SELECT 'requests' AS _set, r.`RequestID`, r.`Kind`, r.`Field`, r.`NewValue`, r.`Note`, r.`ByName`, r.`CreatedAt`
            FROM `MemberRequests` r WHERE r.`MemberID` = _MemberID AND r.`Status` = 'open' ORDER BY r.`RequestID`;
    ELSEIF mytreas = 1 THEN
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`Category`, m.`LeftDate`
            FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'groups' AS _set, mg.`MemberGroupID`, mg.`GroupID`, g.`Name`, s.`Name` AS `SeasonName`, s.`IsCurrent`, mg.`FromDate`, mg.`ToDate`
            FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
            WHERE mg.`MemberID` = _MemberID ORDER BY (mg.`ToDate` IS NULL) DESC, mg.`FromDate` DESC, mg.`MemberGroupID` DESC;
        SELECT 'contacts' AS _set, k.`ContactID`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`, k.`IsPayer`
            FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID AND k.`IsPayer` = 1 ORDER BY k.`Ord`, k.`ContactID`;
    ELSE
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, m.`MemberNo`, m.`Name`, m.`Surname`, m.`BirthDate`,
            IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `IsMinor`
            FROM `ClubMembers` m WHERE m.`MemberID` = _MemberID;
        SELECT 'groups' AS _set, mg.`MemberGroupID`, mg.`GroupID`, g.`Name`, s.`Name` AS `SeasonName`, s.`IsCurrent`, mg.`FromDate`, mg.`ToDate`
            FROM `MemberGroups` mg INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID` INNER JOIN `Seasons` s ON s.`SeasonID` = g.`SeasonID`
            WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL ORDER BY g.`Name`;
        SELECT 'contacts' AS _set, k.`ContactID`, k.`Name`, k.`Relation`, k.`Email`, k.`Phone`
            FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID ORDER BY k.`Ord`, k.`ContactID`;
    END IF;
    SELECT 'my' AS _set, mypres AS `IsPresident`, mytreas AS `IsTreasurer`, mysec AS `IsSecretary`,
        mycoach AS `IsCoach`, mymgr AS `IsTeamManager`, mywide AS `CanEdit`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
