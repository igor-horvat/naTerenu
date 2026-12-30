USE `naTerenu`;

-- WHAT HAPPENED IN A MATCH, TAP BY TAP (task 79; PLAN §4.24 step 4, §6 `MatchEvent`): APPEND-ONLY -- one row per tap the scorer
-- made, sent from the phone's outbox (it works with no signal) with THE PHONE'S OWN ID (ClientID, a UUID): THE SAME TAP SENT TWICE
-- IS ONE ROW (UNIQUE per match: a resend adds nothing). Kind: goal (Points 1, basketball 1-3; Side 'them' = theirs, never a name;
-- ours names the scorer or nobody: OwnGoal 1 = their own goal) | point (volleyball's rally) | yellow | red | suspension (handball's
-- 2 minutes, water polo's exclusion) | foul (basketball's) | sub (MemberID off, InMemberID on) | period_start | period_end | end |
-- undo (UndoesClientID: the tap it takes back; THAT row gets Undone 1, the only change a row ever gets). Period 1.., Minute the
-- match's minute as the phone worked it out (teamMatchRules.ts minuteAt; NULL for volleyball), TappedAt the phone's instant (UTC,
-- clamped to the server's now). Who tapped: ByUserID / ByName (an erase clears the id, the name "Bivši korisnik").
CREATE TABLE IF NOT EXISTS `TeamMatchEvents` (
    `TeamMatchEventID`   int(11) UNSIGNED NOT NULL AUTO_INCREMENT,
    `TeamMatchID`        int(11) UNSIGNED NOT NULL,
    `ClientID`           char(36) COLLATE utf8mb4_unicode_ci NOT NULL,
    `Kind`               enum('goal','point','yellow','red','suspension','foul','sub','period_start','period_end','end','undo') COLLATE utf8mb4_unicode_ci NOT NULL,
    `Side`               enum('us','them') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'us',
    `Period`             tinyint(3) UNSIGNED NOT NULL DEFAULT '0',
    `Minute`             smallint(5) UNSIGNED NULL DEFAULT NULL,
    `MemberID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `InMemberID`         int(11) UNSIGNED NULL DEFAULT NULL,
    `Points`             tinyint(3) UNSIGNED NOT NULL DEFAULT '1',
    `OwnGoal`            tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `UndoesClientID`     char(36) COLLATE utf8mb4_unicode_ci NULL DEFAULT NULL,
    `Undone`             tinyint(1) UNSIGNED NOT NULL DEFAULT '0',
    `TappedAt`           datetime(3) NOT NULL,
    `ByUserID`           int(11) UNSIGNED NULL DEFAULT NULL,
    `ByName`             varchar(101) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
    `CreatedAt`          datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    PRIMARY KEY (`TeamMatchEventID`),
    UNIQUE KEY `UK_TeamMatchEvents_Client` (`TeamMatchID`, `ClientID`),
    KEY `IX_TeamMatchEvents_Member` (`MemberID`),
    KEY `IX_TeamMatchEvents_InMember` (`InMemberID`),
    KEY `IX_TeamMatchEvents_By` (`ByUserID`),
    CONSTRAINT `FK_TeamMatchEvents_TeamMatches`
        FOREIGN KEY (`TeamMatchID`) REFERENCES `TeamMatches` (`TeamMatchID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
