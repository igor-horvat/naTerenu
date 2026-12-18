USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberMineGet`;
DELIMITER $$
CREATE PROCEDURE `MemberMineGet`(
    IN _UserID   INT UNSIGNED,
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- MY OWN MEMBER RECORD, OR MY CHILD'S (PLAN §4.1 "guardians and the member read their own"):
    -- MemberAccessCheck decides, and the level decides what comes back.
    --   own, full   the record as the club keeps it: the number, the name, the birth date, the
    --               joining date, the category, the end date, the address, whether the club has an
    --               OIB (NEVER the OIB: it is returned only to the president and the secretary)
    --   helper      the name, the club, the groups -- what PLAN §2.1 leaves a helper
    -- The club's contact rows are NOT here: two adults of one child never see each other's contacts.
    -- A club that is not yet active shows nothing to parents (117501).
    -- Codes: 117501 no such member, or not yours.
    -- task 10, for own / full only: `adults` (the child's adults BY NAME AND RELATION, with who pays:
    -- IsPayer -- every guardian, or the one a guardian named), `myContact` (MY OWN contact row of the
    -- member: never another adult's), `requests` (MY corrections and my request to leave, with the
    -- secretary's answer; an Oib's value is never returned). A helper's row carries IsPayer: 1 =
    -- a guardian named them the payer (the one thing that opens the fees to a helper).
    -- Sets: member, groups (the groups now: name, sport, place), adults, myContact, requests.
    DECLARE mylevel VARCHAR(10) DEFAULT '';
    DECLARE myclub INT UNSIGNED DEFAULT 0;
    CALL `MemberAccessCheck`(_UserID, _MemberID, mylevel, myclub);
    IF mylevel = '' OR NOT EXISTS (SELECT 1 FROM `Clubs` c WHERE c.`ClubID` = myclub AND c.`Status` IN ('active', 'paused')) THEN
        SELECT 117501 AS exit_code; LEAVE MyProc;
    END IF;
    IF mylevel = 'helper' THEN
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`Name`, m.`Surname`, mylevel AS `Level`,
            IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`, IF(m.`PayerUserID` = _UserID, 1, 0) AS `IsPayer`
            FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    ELSE
        SELECT 'member' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`MemberNo`, m.`Name`, m.`Surname`, mylevel AS `Level`,
            m.`BirthDate`, m.`JoinedDate`, m.`Category`, m.`LeftDate`, IF(m.`LeftDate` IS NULL, 0, 1) AS `HasLeft`,
            m.`Address`, m.`PostalCode`, m.`City`, IF(m.`OibHash` IS NULL, 0, 1) AS `HasOib`, m.`PersonID`,
            IF(m.`BirthDate` IS NOT NULL AND TIMESTAMPDIFF(YEAR, m.`BirthDate`, CURDATE()) < 18, 1, 0) AS `IsMinor`
            FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    END IF;
    SELECT 'groups' AS _set, g.`GroupID`, g.`Name`, sc.`Sport`, IFNULL(p.`Name`, '') AS `PlaceName`, mg.`FromDate`
        FROM `MemberGroups` mg
        INNER JOIN `ClubGroups` g ON g.`GroupID` = mg.`GroupID`
        INNER JOIN `Sections` sc ON sc.`SectionID` = g.`SectionID`
        LEFT JOIN `Places` p ON p.`PlaceID` = g.`PlaceID`
        WHERE mg.`MemberID` = _MemberID AND mg.`ToDate` IS NULL ORDER BY g.`Name`;
    IF mylevel <> 'helper' THEN
        SELECT 'adults' AS _set, g.`GuardianID`, u.`Name`, u.`Surname`, g.`Relation`, g.`Level`, IF(g.`AdultUserID` = _UserID, 1, 0) AS `IsMe`,
            IF((m.`PayerUserID` IS NULL AND g.`Level` = 'full') OR m.`PayerUserID` = g.`AdultUserID`, 1, 0) AS `IsPayer`,
            IF(m.`PayerUserID` = g.`AdultUserID`, 1, 0) AS `IsNamedPayer`
            FROM `ClubMembers` m INNER JOIN `Guardians` g ON g.`ChildPersonID` = m.`PersonID` AND g.`EndedAt` IS NULL
            INNER JOIN `Users` u ON u.`UserID` = g.`AdultUserID`
            WHERE m.`MemberID` = _MemberID ORDER BY (g.`Level` = 'full') DESC, g.`GuardianID`;
        SELECT 'myContact' AS _set, k.`ContactID`, k.`Phone`, k.`Email`
            FROM `MemberContacts` k WHERE k.`MemberID` = _MemberID AND k.`UserID` = _UserID ORDER BY k.`Ord` LIMIT 1;
        SELECT 'requests' AS _set, r.`RequestID`, r.`Kind`, r.`Field`, IF(r.`Field` = 'Oib', NULL, r.`NewValue`) AS `NewValue`, r.`Note`, r.`Status`,
            r.`DecideReason`, r.`CreatedAt`, r.`DecidedAt`
            FROM `MemberRequests` r WHERE r.`MemberID` = _MemberID AND r.`ByUserID` = _UserID ORDER BY r.`RequestID` DESC LIMIT 20;
    END IF;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
