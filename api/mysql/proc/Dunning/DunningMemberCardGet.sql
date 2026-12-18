USE `naTerenu`;
DROP PROCEDURE IF EXISTS `DunningMemberCardGet`;
DELIMITER $$
CREATE PROCEDURE `DunningMemberCardGet`(
    IN _MemberID INT UNSIGNED
)
MyProc:BEGIN
    -- THE MEMBER CARD FOR AN "OPOMENA" (PLAN §4.6 step 1: "e-mail with the slip and the member card"; task 15):
    -- the card the treasurer sees (ClubMemberFeesGet's `card`: the view MemberLedger in date order with the
    -- running balance), for the worker's PDF that goes to the member's PAYER -- the same person who may open
    -- the card in the app (MemberFeesMineGet). Never the club's reasons or who issued what.
    -- No caller: the worker (DunningMessageWorker). Sets: member { MemberNo, Name, Surname, ClubName },
    -- state { BalanceCents, OverdueCents }, ledger [{ EntryDate, EntryKind, PlanName, Period, DueDate, Status,
    -- DebitCents, CreditCents, BalanceCents }].
    SELECT 'member' AS _set, m.`MemberID`, m.`MemberNo`, m.`Name`, m.`Surname`, c.`ShortName` AS `ClubName`, c.`LegalName`
        FROM `ClubMembers` m INNER JOIN `Clubs` c ON c.`ClubID` = m.`ClubID` WHERE m.`MemberID` = _MemberID;
    SELECT 'state' AS _set, IFNULL(MAX(s.`BalanceCents`), 0) AS `BalanceCents`, IFNULL(MAX(s.`OverdueCents`), 0) AS `OverdueCents`
        FROM `MemberFeeState` s WHERE s.`MemberID` = _MemberID;
    SELECT 'ledger' AS _set, l.`EntryDate`, l.`EntryKind`, l.`PlanName`, l.`Period`, l.`DueDate`, l.`Status`, l.`DebitCents`, l.`CreditCents`,
        CAST(SUM(l.`DebitCents` - l.`CreditCents`) OVER (ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`) AS SIGNED) AS `BalanceCents`
        FROM `MemberLedger` l WHERE l.`MemberID` = _MemberID
        ORDER BY l.`EntryDate`, l.`EntryKind`, l.`RefID`;
    SELECT 0 AS exit_code;
END $$

DELIMITER ;
