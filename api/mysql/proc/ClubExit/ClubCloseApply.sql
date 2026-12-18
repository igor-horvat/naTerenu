USE `naTerenu`;
DROP PROCEDURE IF EXISTS `ClubCloseApply`;
DELIMITER $$
CREATE PROCEDURE `ClubCloseApply`(
    IN _ClubID INT UNSIGNED
)
MyProc:BEGIN
    -- THE ONE PLACE A CLUB BECOMES `closed` (task 26; PLAN §3.1 "its status becomes closed, parents keep their accounts and lose that
    -- club"): AdminClubCloseConfirm (the president asked, our admin confirmed once the closing export was ready) and our admin's
    -- status switch (AdminClubStatusSet -> closed). FINAL: a closed club never opens again.
    --   * NOTHING MORE IS SENT: the invitations to a role and to claim a member are revoked, the queued pushes / reminders withdrawn,
    --     the slips', reminders' and announcements' mails still queued dropped (the jobs' claims also skip a club that is not
    --     active); the public page and the sign-up form go off.
    --   * "Klub" mode is cleared for everybody there. Parents and members LOSE THE CLUB: the members' side lists only active and
    --     paused clubs (MembersMine and the rest; clubExit.spec.ts holds them to it); their accounts stay, and their own export
    --     (UserDataExportGet) still carries their records of it.
    --   * NOTHING IS DELETED: the club's records stay as they are, read-only (ClubWriteCheck: 117003) and readable by its board --
    --     how long we keep them is the lawyer's (PLAN §9 question 19).
    -- Internal: no transaction of its own (the caller's), selects nothing; who may is the caller's business.
    UPDATE `Clubs` SET `Status` = 'closed', `StatusAt` = NOW(), `PublicPage` = 0 WHERE `ClubID` = _ClubID;
    UPDATE `SignupForms` SET `Open` = 0 WHERE `ClubID` = _ClubID;
    UPDATE `Invites` SET `Status` = 'revoked' WHERE `ClubID` = _ClubID AND `Status` = 'pending';
    UPDATE `MemberInvites` SET `Status` = 'revoked' WHERE `ClubID` = _ClubID AND `Status` IN ('queued', 'sending', 'pending');
    UPDATE `UserSettings` SET `ActiveClubID` = NULL WHERE `ActiveClubID` = _ClubID;
    UPDATE `ReminderQueue` SET `Status` = 4 WHERE `ClubID` = _ClubID AND `Status` = 0;
    UPDATE `Slips` SET `MailState` = 'dropped' WHERE `ClubID` = _ClubID AND `MailState` = 'queued';
    UPDATE `DunningSent` SET `State` = 'dropped', `DropReason` = 'clubClosed' WHERE `ClubID` = _ClubID AND `State` = 'queued';
    UPDATE `ClubAnnouncementRecipients` r INNER JOIN `ClubAnnouncements` a ON a.`AnnouncementID` = r.`AnnouncementID`
        SET r.`MailState` = 'dropped', r.`MailClaimedAt` = NULL
        WHERE a.`ClubID` = _ClubID AND r.`MailState` = 'queued';
END $$
DELIMITER ;
