USE `naTerenu`;
CREATE TABLE IF NOT EXISTS `Notifications` (
    `NotificationID` INT UNSIGNED NOT NULL AUTO_INCREMENT,
    `UserID`         INT UNSIGNED NOT NULL COMMENT 'Recipient',
    `FromUserID`     INT UNSIGNED DEFAULT NULL COMMENT 'Who triggered it',
    -- The alerts inbox. RefID is what the alert is about:
    --   club_role_added   you got a role in a club (RefID = ClubID; message = the club's name)
    --   guardian_added    you are now tied to a child (RefID = the child's PersonID; its name)
    --   guardian_invite   somebody invites you to be a child's adult, or a child to an own
    --                     account: open and confirm (RefID = GuardianInvites.InviteID; the names)
    --   guardian_removed  your link to a child was ended by somebody else (RefID = PersonID)
    --   guardian_changed  your level for a child changed (RefID = PersonID; 'full' | 'helper')
    --   reminder          a ReminderQueue row fired (RefID = its RefID; the feeder's text)
    --   club_request_approved  your club request was approved and you have your role there
    --                          (RefID = ClubID; message = the club's name)          (task 07)
    --   club_request_refused   your club request was refused (RefID = ClubRequests.RequestID;
    --                          the club's name; the reason is on the request)       (task 07)
    --   member_invite     a club tied you to a member record: open and confirm (RefID =
    --                     MemberInvites.InviteID; message = 'NK Primjer: Luka H.')        (task 10)
    --   member_request    a guardian asked the club something: a correction, leaving (to the
    --                     president and the secretaries; RefID = ClubID; the member's name) (task 10)
    --   member_request_decided  your request was accepted or refused (RefID = MemberID)    (task 10)
    --   guardian_age18    the member turns 18 in 30 days: the guardians' access ends then unless
    --                     the member keeps them on (RefID = PersonID; the name)            (task 10)
    --   signup_request    a sign-up request arrived, or its sender answered the club's question (to
    --                     the president and the secretaries; RefID = ClubID; the name)     (task 11)
    --   signup_decided    your sign-up request was approved or refused (RefID =
    --                     SignupRequests.RequestID; message = 'NK Primjer: Luka Horvat')   (task 11)
    --   signup_question   the club asks you something about your sign-up request (RefID =
    --                     SignupRequests.RequestID; the same message)                      (task 11)
    --   slip_new          a new slip (uplatnica) for a member whose fees you pay: the charge
    --                     run or a charge was issued (RefID = MemberID; message = 'NK Primjer:
    --                     Luka H., 36,00 €'); with the mail and the push               (task 13)
    --   fee_reminder      a reminder ("podsjetnik" / "opomena") of a fee you pay for a member:
    --                     the daily step's message (RefID = MemberID; message = the club's text
    --                     of the step in your language); a push, and with a mail by its step (task 15)
    --   chat_report       a message of the club's chat was reported (to the safeguarding contact and
    --                     the presidents; RefID = MessageReports.ReportID; message = the club's name,
    --                     NEVER the message's text)                                         (task 18)
    --   chat_concern      a concern was sent from ☰ (to the safeguarding contact, else the presidents;
    --                     RefID = ConcernReports.ConcernID; message = the club's name, never the text) (task 18)
    --   announcement      a club's announcement (obavijest) reached you (RefID = ClubAnnouncements.AnnouncementID; message =
    --                     'NK Primjer: <title>', '❗ ' before an important one's title); pushed unless your switch for that
    --                     club is off (ClubAnnouncementPrefs)                                               (task 19)
    --   announcement_corrected  an announcement you had opened was corrected (RefID = the announcement; 'NK Primjer:
    --                     Ispravljeno: <title>' in your language)                                           (task 19)
    --   medical_reminder  a medical certificate is needed by a day: 30 and 7 days before and on the day, to the member's
    --                     guardians and own account (RefID = the member; message = the sentence in your language) (task 20)
    --   medical_digest    the weekly counts of certificates running out / expired / missing, to the secretary and each
    --                     coach (RefID = the club; message = the sentence)                                     (task 20)
    --   poll              a club's poll (anketa) reached you (RefID = Polls.PollID; message = 'Anketa: savjetodavno,
    --                     nije odluka kluba · NK Primjer: <question>' in your language); pushed unless your switch for
    --                     that club's announcements is off (ClubAnnouncementPrefs)                          (task 24)
    --   club_export_ready  the club's export (ZIP) the president asked for is made (RefID = ClubExports.ExportID;
    --                     message = 'NK Primjer'); download it in the console, Postavke kluba > Izvoz       (task 26)
    --   club_export_failed the club's export could not be made (RefID = the export; message = the club)    (task 26)
    --   club_close_asked  OUR ADMIN: a president asked to close a club (RefID = ClubClosures.ClosureID;
    --                     message = the club)                                                             (task 26)
    --   club_closed       the club was closed (RefID = the club; message = the club): its board            (task 26)
    -- A new value is appended (one ALTER in that task's transform, folded back into this
    -- file). AdminUserErase lists the types that are KEPT (unattributed) when the person
    -- who triggered them is erased.
    `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed') NOT NULL,
    `RefID`          INT UNSIGNED DEFAULT NULL COMMENT 'What the alert is about, depending on type',
    `Message`        VARCHAR(255) NOT NULL,
    `IsRead`         TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `IsDeleted`      TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `DateLC`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`NotificationID`),
    KEY `idx_user_date` (`UserID`, `DateLC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
