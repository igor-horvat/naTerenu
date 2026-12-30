USE `naTerenu`;

-- AN OBJECTION TO A FROZEN ROLL (prigovor; task 80; PLAN §4.25 step 5 "can object before the vote"): a member (own account) or a full
-- guardian of a minor member writes why the roll is wrong for that member, BEFORE THE VOTE OPENS (Votes.StartsAt); the president or the
-- secretary accepts it (the roll is corrected in the same transaction: VoteRollChanges.ObjectionID) or refuses it, with a note either
-- way. At most one open objection per (vote, member).
--   Status   open | accepted | refused | withdrawn (by who wrote it, while open)
--   Text     what the member wrote (5-500 characters): the board reads it; never sent anywhere else, never logged
-- Who wrote or decided it keeps the name when the account is erased (the text of an open one is cleared then).
CREATE TABLE IF NOT EXISTS `VoteObjections` (
    `ObjectionID`      int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `VoteID`           int(11) UNSIGNED NOT NULL,
    `MemberID`         int(11) UNSIGNED NOT NULL,
    `ByUserID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`           varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Text`             varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `Status`           enum('open','accepted','refused','withdrawn') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'open',
    `CreatedAt`        datetime NOT NULL,
    `DecidedByUserID`  int(11) UNSIGNED NULL DEFAULT NULL,
    `DecidedByName`    varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DecidedAt`        datetime NULL DEFAULT NULL,
    `Note`             varchar(300) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `DateLC`           timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    PRIMARY KEY (`ObjectionID`),
    KEY `IX_VoteObjections_Vote` (`VoteID`, `Status`),
    KEY `IX_VoteObjections_Member` (`MemberID`),
    KEY `IX_VoteObjections_By` (`ByUserID`),
    KEY `IX_VoteObjections_DecidedBy` (`DecidedByUserID`),
    CONSTRAINT `FK_VoteObjections_Votes`
        FOREIGN KEY (`VoteID`) REFERENCES `Votes` (`VoteID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
