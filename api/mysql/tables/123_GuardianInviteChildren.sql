USE `naTerenu`;

-- The children one invitation names (one or several of the inviter's; exactly one for
-- own_account). A child that is erased takes its row along.
CREATE TABLE IF NOT EXISTS `GuardianInviteChildren` (
    `InviteID`       int(11) UNSIGNED NOT NULL,
    `ChildPersonID`  int(11) UNSIGNED NOT NULL,
    PRIMARY KEY (`InviteID`, `ChildPersonID`),
    KEY `IX_GuardianInviteChildren_Child` (`ChildPersonID`),
    CONSTRAINT `FK_GuardianInviteChildren_Invites`
        FOREIGN KEY (`InviteID`) REFERENCES `GuardianInvites` (`InviteID`) ON DELETE CASCADE ON UPDATE NO ACTION,
    CONSTRAINT `FK_GuardianInviteChildren_Persons`
        FOREIGN KEY (`ChildPersonID`) REFERENCES `Persons` (`PersonID`) ON DELETE CASCADE ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
