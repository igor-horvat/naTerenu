USE `naTerenu`;
DROP PROCEDURE IF EXISTS `MemberFeesMine`;
DELIMITER $$
CREATE PROCEDURE `MemberFeesMine`(
    IN _UserID INT UNSIGNED
)
MyProc:BEGIN
    -- "ČLANARINE" IN THE APP: THE MEMBERS WHOSE FEES I MAY SEE (PLAN §2.1, §4.3 step 7; task 12),
    -- each with the balance and what is open. The rule is MemberFeesAccessCheck's (MemberAccessCheck
    -- first), applied to a list as MembersMine applies MemberAccessCheck:
    --   own, full   me, and each child I am a GUARDIAN of
    --   helper      ONLY a member whose NAMED PAYER I am (ClubMembers.PayerUserID); a helper who is
    --               not the payer gets no row -- not even that the member has fees
    -- A club that is not yet active (requested, setup) shows nothing to parents; only ISSUED
    -- charges exist for them (a draft is the board's).
    -- Sets: members [{ MemberID, ClubID, ClubName, Name, Surname, Level, BalanceCents, OverdueCents,
    --       FeeState, OpenCount, OpenCents, NextDue }].
    SELECT 'members' AS _set, m.`MemberID`, m.`ClubID`, c.`ShortName` AS `ClubName`, m.`Name`, m.`Surname`, x.`Level`,
        IFNULL(s.`BalanceCents`, 0) AS `BalanceCents`, IFNULL(s.`OverdueCents`, 0) AS `OverdueCents`, IFNULL(s.`FeeState`, 'ok') AS `FeeState`,
        (SELECT COUNT(*) FROM `Charges` ch WHERE ch.`MemberID` = m.`MemberID` AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')) AS `OpenCount`,
        CAST(IFNULL((SELECT SUM(ch.`AmountCents` - ch.`PaidCents`) FROM `Charges` ch
                     WHERE ch.`MemberID` = m.`MemberID` AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')), 0) AS UNSIGNED) AS `OpenCents`,
        (SELECT MIN(ch.`DueDate`) FROM `Charges` ch WHERE ch.`MemberID` = m.`MemberID` AND ch.`Kind` IN ('fee', 'opening') AND ch.`Status` IN ('open', 'partly')) AS `NextDue`
        FROM `ClubMembers` m
        INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` AND c.`Status` IN ('active', 'paused')
        INNER JOIN (
            SELECT p.`PersonID`, 'own' AS `Level` FROM `Persons` p WHERE p.`UserID` = _UserID
            UNION ALL
            SELECT g.`ChildPersonID`, g.`Level` FROM `Guardians` g
                WHERE g.`AdultUserID` = _UserID AND g.`EndedAt` IS NULL
                  AND NOT EXISTS (SELECT 1 FROM `Persons` o WHERE o.`PersonID` = g.`ChildPersonID` AND o.`UserID` = _UserID)
        ) x ON x.`PersonID` = m.`PersonID`
        LEFT JOIN `MemberFeeState` s ON s.`MemberID` = m.`MemberID`
        WHERE IFNULL(_UserID, 0) > 0
          AND (x.`Level` IN ('own', 'full') OR (x.`Level` = 'helper' AND m.`PayerUserID` = _UserID))
        ORDER BY (x.`Level` = 'own') DESC, m.`Name`, m.`Surname`, c.`ShortName`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
