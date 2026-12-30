USE `naTerenu`;

-- THE VOTER ROLL OF A VOTE, FROZEN WHEN THE VOTE IS CALLED (popis birača; task 80; PLAN §4.25 steps 4-6, §6 `VoterRoll`): one row
-- per member record the vote is about -- every member of the club on the day of the call for the assembly, the body's members
-- (ClubBodyMembers) for the board or the supervisory board -- WITH OR WITHOUT THE RIGHT TO VOTE, AND WHY NOT (VoteRollFill; its twin
-- voteRules.ts rollEntry). MADE ONCE, IN THE CALL'S TRANSACTION: a payment, a new member, a birthday or a consent after the call
-- changes nothing. Only the board's correction (VoteRollCorrect, with a reason: VoteRollChanges) or an accepted objection
-- (VoteObjectionDecide) changes Eligible / Reason; the frozen values stay beside them.
--   Name / Surname / MemberNo / Category / Age   the member as on the day of the call (the club's record)
--   Eligible / Reason   now: 1 '' | 0 and why not --
--                   category           the member's category does not vote (ClubStatutes.VoterCategories)
--                   no_birth_date      the record has no date of birth: the age cannot be checked
--                   minor_under14      under 14 on the day of the call (and the statute lets no parent vote for a child)
--                   minor_not_allowed  14-17, and the statute lets no minor vote
--                   minor_no_consent   14-17, the statute lets minors vote, but no parent's written consent ('minor_vote')
--                   fee_unpaid         the statute's fee condition (ClubStatutes.FeeRule) was not met on the day of the call
--                   corrected          the board took the right away by a correction (its reason in VoteRollChanges)
--   Casts           self (the member) | guardian (a parent casts the vote of a member under 14: the statute's ParentVotes)
--   FrozenEligible / FrozenReason   as the call froze them
--   AddedLater      1 = put on the roll by the board's correction after the call (a record missed at the call)
CREATE TABLE IF NOT EXISTS `VoteRoll` (
    `VoteRollID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`          int(11) UNSIGNED NOT NULL,
    `MemberID`        int(11) UNSIGNED NOT NULL,
    `MemberNo`        int(11) UNSIGNED NOT NULL DEFAULT '0',
    `Name`            varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Surname`         varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Category`        enum('active','supporting','honorary','executive') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'active',
    `Age`             tinyint(3) UNSIGNED NULL DEFAULT NULL,
    `Eligible`        tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `Reason`          enum('','category','no_birth_date','minor_under14','minor_not_allowed','minor_no_consent','fee_unpaid','corrected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Casts`           enum('self','guardian') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'self',
    `FrozenEligible`  tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `FrozenReason`    enum('','category','no_birth_date','minor_under14','minor_not_allowed','minor_no_consent','fee_unpaid','corrected') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `AddedLater`      tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `CorrectedAt`     datetime NULL DEFAULT NULL,
    PRIMARY KEY (`VoteRollID`),
    UNIQUE KEY `UK_VoteRoll_Member` (`VoteID`, `MemberID`),
    KEY `IX_VoteRoll_Member` (`MemberID`),
    CONSTRAINT `FK_VoteRoll_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_VoteRoll_ClubMembers`
        FOREIGN KEY (`MemberID`) REFERENCES `ClubMembers` (`MemberID`) ON DELETE RESTRICT ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
