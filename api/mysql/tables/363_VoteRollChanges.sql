USE `naTerenu`;

-- THE LOG OF A FROZEN ROLL'S CORRECTIONS (task 80; PLAN §4.25 step 4 "the board can correct it with a reason, in the log"):
-- APPEND-ONLY -- one row per change of a VoteRoll row's right to vote, by the board's correction or an accepted objection; no proc
-- updates or deletes a row (votes.spec.ts reads every proc). Task 81's hash chain starts from these rows.
--   FromEligible / FromReason   before (FromEligible NULL = the member was not on the roll: added by the correction)
--   ToEligible / ToReason       after
--   Note                        THE BOARD'S REASON (required, up to 300 characters): what the member and the board see
--   ObjectionID                 the objection it answered, if any
-- Who made it keeps the name when the account is erased.
CREATE TABLE IF NOT EXISTS `VoteRollChanges` (
    `ChangeID`       int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`         int(11) UNSIGNED NOT NULL,
    `MemberID`       int(11) UNSIGNED NOT NULL,
    `FromEligible`   tinyint(1) UNSIGNED NULL DEFAULT NULL,
    `FromReason`     varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ToEligible`     tinyint(1) UNSIGNED NOT NULL,
    `ToReason`       varchar(20) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Note`           varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL,
    `ObjectionID`    int(11) UNSIGNED NULL DEFAULT NULL,
    `ByUserID`       int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`         varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `ByRole`         varchar(12) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `At`             datetime NOT NULL,
    PRIMARY KEY (`ChangeID`),
    KEY `IX_VoteRollChanges_Vote` (`VoteID`, `ChangeID`),
    KEY `IX_VoteRollChanges_Member` (`MemberID`),
    KEY `IX_VoteRollChanges_By` (`ByUserID`),
    CONSTRAINT `FK_VoteRollChanges_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
