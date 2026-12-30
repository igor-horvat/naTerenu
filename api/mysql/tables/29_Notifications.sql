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
    --   booking_cancelled the club cancelled a court booking (RefID = Bookings.BookingID; message = the
    --                     sentence with the court, the time and the reason): the booker              (task 70)
    --   lesson_booked     a private lesson was booked (RefID = Lessons.LessonID; message = who, the type and the
    --                     time): the lesson's coach                                                      (task 72)
    --   lesson_cancelled  a private lesson was cancelled (RefID = Lessons.LessonID; message = the sentence with
    --                     the time and the reason): the coach cancelled -> each player's own account, every
    --                     full guardian and the booker; a member cancelled -> the coach                  (task 72)
    --   ladder_challenged a ladder challenge was made (RefID = LadderChallenges.ChallengeID; message = who, the
    --                     ladder and the answer's day): the challenged side's adults -- the player's own
    --                     account and every FULL guardian of a child (never a helper)                   (task 73)
    --   ladder_answered   accepted with the times / declined / a time picked: the other side's adults    (task 73)
    --   ladder_deadline   a deadline near or passed (the answer's last day, the play's, expired, lapsed):
    --                     the side(s) concerned (the daily step 'ladder')                               (task 73)
    --   ladder_result     a result was entered, to confirm within 48 hours: the other side's adults      (task 73)
    --   ladder_disputed   a result was disputed: the club's president and secretary                     (task 73)
    --   ladder_decided    the board decided a dispute or entered a result: both sides' adults           (task 73)
    --   ladder_moved      the board moved a player by hand (RefID = Ladders.LadderID; message = from, to,
    --                     why): the player's adults                                                     (task 73)
    --   tournament_partner a doubles partner is asked to confirm an entry (RefID = Tournaments.TournamentID;
    --                     message = who, the event): the partner's own account and every FULL guardian  (task 74)
    --   tournament_entry  the partner answered, or the board withdrew an entry (RefID = the tournament): the
    --                     entry's adults                                                               (task 74)
    --   tournament_draw   an event's draw was made or made again (RefID = TournamentEvents.TournamentEventID):
    --                     every entered player's adults                                                (task 74)
    --   tournament_match  a match was set on a court and a time, or moved (RefID = TournamentMatches.MatchID;
    --                     message = the court, the time, the opponent): both sides' adults             (task 74)
    --   tournament_result a result to confirm within 48 hours, or confirmed (RefID = the match): a side's adults (task 74)
    --   tournament_disputed a result was disputed (RefID = the match): the club's president and secretary  (task 74)
    --   instalment_asked    a payer asked to pay a charge in instalments (RefID = the request): the treasurers and presidents (task 77)
    --   instalment_decided  the club split the charge or refused (RefID = the member): the payer who asked  (task 77)
    --   vote_called       a vote was called and its voter roll frozen (RefID = Votes.VoteID; message = "Glasanje" or
    --                     "Savjetovanje, nije odluka kluba" FIRST, the number, the club, the title): the own account
    --                     of each member on the roll and the full guardians of each minor on it         (task 80)
    --   vote_objection    a member (or a parent) objected to the roll (RefID = the vote): the president and the
    --                     secretaries                                                                   (task 80)
    --   vote_objection_decided  the board accepted or refused the objection (RefID = the vote): who objected (task 80)
    --   vote_cancelled    the board cancelled a vote it had called (RefID = the vote): everybody told of the call (task 80)
    -- A new value is appended (one ALTER in that task's transform, folded back into this
    -- file). AdminUserErase lists the types that are KEPT (unattributed) when the person
    -- who triggered them is erased.
    `Type`           ENUM('club_role_added','guardian_added','guardian_invite','guardian_removed','guardian_changed','reminder','club_request_approved','club_request_refused','member_invite','member_request','member_request_decided','guardian_age18','signup_request','signup_decided','signup_question','slip_new','fee_reminder','event_cancelled','event_changed','rsvp_reminder','chat_report','chat_concern','announcement','announcement_corrected','medical_reminder','medical_digest','background_reminder','coach_warnings','coach_proposal','coach_proposal_decided','poll','club_export_ready','club_export_failed','club_close_asked','club_closed','booking_cancelled','lesson_booked','lesson_cancelled','ladder_challenged','ladder_answered','ladder_deadline','ladder_result','ladder_disputed','ladder_decided','ladder_moved','tournament_partner','tournament_entry','tournament_draw','tournament_match','tournament_result','tournament_disputed','instalment_asked','instalment_decided','match_called','match_result','vote_called','vote_objection','vote_objection_decided','vote_cancelled','vote_reminder','vote_result','session_round','volunteer_signup','volunteer_decided','volunteer_hours','volunteer_confirmation','volunteer_report','volunteer_cancelled') NOT NULL,
    `RefID`          INT UNSIGNED DEFAULT NULL COMMENT 'What the alert is about, depending on type',
    `Message`        VARCHAR(255) NOT NULL,
    `IsRead`         TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `IsDeleted`      TINYINT UNSIGNED NOT NULL DEFAULT 0,
    `DateLC`         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`NotificationID`),
    KEY `idx_user_date` (`UserID`, `DateLC`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
