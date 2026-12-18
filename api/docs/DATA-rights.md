# Data rights: every table, the export and the erase

Task 26 (2026-11-13; PLAN §3.1 "When a club leaves", §5.1 the export / erase rule, §5.8, §5.12, §9 question 19). **One row per
table and view of `mysql/tables/`.** `bin/CheckDataRights.sh` fails when a table is not on this list (or the list names one that is
gone), and when an export set named here is not a set of `UserDataExportGet`; `clubExit.spec.ts` runs it. A new table goes here in
the same change, with its row in `UserDataExportGet` and `AdminUserErase` (`bin/CheckEraseCoverage.sh`).

- **Holds**: `U` an account's id (a `…UserID` column), `P` a person (a name, a member record, a person id, a date of birth),
  `A` an address of a person (e-mail, phone, postal address, an IBAN, an OIB), `H` health or criminal-record data, `T` a text a
  person wrote, `—` nothing about a person.
- **Export** is the person's own copy (`GET /user/export/me`, the sets of `UserDataExportGet`, read by name); our admin's copy for a
  deletion request is the same without the health and criminal-record sets (`_ForStaff`). `(staff)` = a set of what they did as a
  club's staff: that they did and when, never the other people's data.
- **Erase** is `AdminUserErase` (our admin, after the export; the account becomes a tombstone row `deleted-<id>@invalid.local`).
  **"Bivši korisnik"** is what a row they entered says instead of their name, where the name is not the club's own record.
- **L** = the rule is MY GUESS and needs the lawyer (PLAN §10 step 3(g); the questions are at the end and in `ORDERTODO.md`).
- **Nothing is deleted automatically** (question 19), except what was already so before task 26 and is listed at the end.
- The club's own export (Postavke kluba › Izvoz, the president) is the club's data, not a person's: what goes in is
  `clubExit/clubExportParts.ts` (no chat text; health and criminal-record data only when the president asks, logged as `export`).

## The platform (weAndMe's)

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `Users` | U A | `profile` | the tombstone: name, e-mail, phone, password, picture blanked, `DeletedAt` | the row stays so the audit and the rows that outlive them in anonymous form keep pointing somewhere | |
| `UserSettings` | U | `settings` | deleted | theirs only | |
| `UserDevices` | U | `devices` | deleted | theirs only | |
| `UserLogins` | U | `logins` | deleted (before the devices) | theirs only | |
| `UserDeviceTokens` | U | `deviceTokens` (masked) | deleted | a push token is a capability | |
| `UserTokens` | U | `emailLinks` (never the token) | deleted | theirs only | |
| `UserSessions` | U | `sessions` (never the jti) | revoked, not deleted (the denylist); pruned a week after expiry | a deleted live row would fall off the denylist | |
| `UserRequests` | A | `signupRequests` | deleted (by the address) | theirs only | |
| `UserConsents` | U | `consents` | KEPT | the evidence the account agreed to the terms it was used under | L |
| `DataDeletionRequests` | U T | `deletionRequests` | KEPT, closed (`Status` 1) | the evidence the erasure was asked for and done | L |
| `Notifications` | U | `notificationsReceived`, `notificationsTriggered` | theirs deleted; triggered by them deleted, but for the types about the receiver's own role or link (kept, unattributed) | an alert is the receiver's | |
| `MailLog` | U A T | `mailLog` | deleted (by account and by address) | theirs only; also pruned by `mail-log-prune` (task 02) | |
| `ReminderQueue` | U | not exported (a queue; what was sent is in alerts and the mail log) | deleted | pushes still owed to them | |
| `AdminActions` | U | `adminActionsAboutYou` (never which staff) | KEPT (staff accounts are never erased: 115646) | our audit log | |
| `Announcements` | U | not exported (our notices to everybody) | KEPT (staff only) | the service's content | |
| `AnnouncementTexts` | — | — | — | our notices' texts | |
| `AppConfig` | — | — | — | flags | |
| `JobLocks` | — | — | — | the worker's locks | |
| `JobRuns` | — | — | — | the worker's days | |
| `Languages` | — | — | — | a codebook | |
| `Themes` | — | — | — | a codebook | |
| `Log4Procedures` | — | — | — | a proc's error text (never a body) | |
| `VersionApp` | — | — | — | versions | |
| `VersionDB` | — | — | — | versions | |

## Persons and guardian links

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `Persons` | U P | `person`, `children`, `photos` | their own person deleted (a 16–17-year-old's own account with guardians still tied: only unlinked); a child whose last guardian they were: deleted when no club points at it, else KEPT "not claimed" (`PersonEraseIfOrphan`); `CreatedByUserID` cleared | PLAN §3.2 step 4; the club's member record keeps its person so the club can invite anew | |
| `Guardians` | U P | `children` (relation, level), `guardiansOfYou` | every active link ends (`GuardianEnd`), then their rows go; `AddedBy` / `EndedBy` cleared | a child with another guardian stays untouched | |
| `GuardianInvites` | U A | `guardianInvitesForYou`, `guardianInvitesSent` | addressed to them: deleted; sent by them: revoked and unattributed | the invitee's address is the invitee's | |
| `GuardianInviteChildren` | P | with `guardianInvitesSent` | deleted with the invitation | | |

## Clubs and onboarding

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `Clubs` | U | `clubRoles` (the club's name) | `SafeguardingUserID`, `CreatedByUserID` cleared | the club's data (its OIB is public register data) | |
| `ClubRoles` | U | `clubRoles` | THE ROLE ENDS (rows deleted); `GivenByUserID` cleared; the last president of a club that is not closed is REFUSED (115647) | PLAN §2.5: a club always has its zastupnik | |
| `GroupCoaches` | U | with `clubRoles` | deleted with the role | the groups a coach's role covers (the UserID is on the role) | |
| `ClubRequests` | U A T | `clubRequests` | an open one withdrawn and its empty club row deleted; a decided one kept without the person and the note; a president named by their address: blanked | the club's history | |
| `Invites` | U A | `invitesForYou`, `invitesSent` | addressed to them: deleted; sent by them: unattributed | | |
| `ClubContracts` | P | not exported (our contracts) | KEPT (staff); `SignedByName` is the club's signatory on the paper | our contract record | |
| `ClubBankAccounts` | — | — | — | the club's accounts (the holder is the club) | |
| `ClubPlans` | — | — | — | | |
| `Seasons` | — | — | — | | |
| `Sections` | — | — | — | | |
| `Places` | — | — | — | a place's address, not a person's | |
| `ClubGroups` | — | — | — | | |
| `RnoRegistry` | — | — | — | the public register of organisations | |
| `RnoStaging` | — | — | — | the same, while loading | |
| `RnoLoads` | U | not exported (staff work) | KEPT (staff only) | | |
| `ClubExports` | U | `clubExportsByYou` | id cleared, the requester "Bivši korisnik"; THE ZIP ITSELF expires after 7 days (`ClubExportSweep`) | the export is the club's; the ZIP is a copy, not the data | L |
| `ClubClosures` | U T | `clubClosuresByYou` | ids cleared, the asker "Bivši korisnik"; the reason stays | the club's record of why it left | |

## Members, import, claims, sign-up and consents

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `ClubMembers` | U P A | `memberRecords` (theirs and their children's as a full guardian; never the OIB, only HasOib), `memberPayerOf` | THE CLUB'S STATUTORY RECORD STAYS (an adult member's too) "until the club deletes it" -- no proc deletes one; the person's link goes (`PersonID` SET NULL: "not claimed"); `CreatedByUserID`, `PayerUserID` cleared | Zakon o udrugama čl. 12, GDPR čl. 6(1)(c) (RESEARCH §4.7); how long after a member leaves: question 19 | L |
| `MemberCounters` | — | — | — | | |
| `MemberGroups` | P | `memberGroups` | KEPT; `AddedByUserID` cleared | the member's stays, the club's record | |
| `MemberContacts` | U A | `memberContactsAboutYou` | KEPT as the club typed it; `UserID` cleared | the club is the controller of what it typed from the paper form: a request to remove it goes to the club | L |
| `MemberChanges` | U P | `memberChangesByYou` (that they did; never the values) | KEPT; `ByUserID` cleared, `ByName` "Bivši korisnik" | the log of the statutory fields | L |
| `MemberInvites` | U A | `memberInvitesForYou`, `memberInvitesSent` | addressed to them: deleted; sent: revoked and unattributed | | |
| `MemberRequests` | U T | `memberRequestsByYou`, `memberRequestsDecidedByYou` | an open one withdrawn, the note cleared, the ids cleared, the names "Bivši korisnik" | the club's record that a correction was asked | |
| `ImportBatches` | U | `memberImportsByYou` | id cleared, `ByName` "Bivši korisnik"; THE FILE (with OIBs) is pruned after 7 / 90 days (`import-files-prune`, task 09) | the club's import log | |
| `ImportMappings` | — | — | — | headers only | |
| `SignupForms` | U | `signupFormsSavedByYou` | id cleared | | |
| `SignupQuestions` | — | — | — | | |
| `SignupRequests` | U P A T | `signupRequestsByYou`, `signupRequestsDecidedByYou` | NOT APPROVED: everything typed about the person blanked, an open one withdrawn; APPROVED: kept as the application, without the phone, the other adults' contacts and the device, `ByName` "Bivši korisnik"; who decided: id cleared, name "Bivši korisnik". `QuestionByName` (who asked the applicant a question) has no id to find it by and stays | the application for membership is the club's record | L |
| `MemberConsents` | U P | `memberConsentsSignedByYou` | THE ROWS STAY (append-only, PLAN §5.12), THE SIGNER ANONYMISED: `SignedByName` "Bivši korisnik", `DeviceID` blanked, `SignedByUserID` keeps pointing at the tombstone | the club must be able to show a consent was given (GDPR čl. 7(1)); who gave it is erased (task 26) | L |

## Fees, slips, statements, payments, reminders

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `FeePlans` | U | `feePlansMadeByYou` | id cleared | | |
| `FeePlanGroups` | — | — | — | | |
| `MemberFeeRules` | U P | `feeRulesSetByYou` | KEPT; ids cleared, `ByName` "Bivši korisnik" | a member's discount is the club's bookkeeping | |
| `ChargeRuns` | U | `chargeRunsByYou` | ids cleared, names "Bivši korisnik" | | |
| `ChargeRunLines` | U P | `chargeRunLinesCorrectedByYou` | id cleared | | |
| `Charges` | U P | `feeChargesOfYou`, `feeChargesOfYourChildren` (full guardian or named payer), `chargesHandledByYou` | KEPT (the club's books); ids cleared, names "Bivši korisnik" | the cash book's 7 years are the floor (question 19) | L |
| `Slips` | U | `slipsSentToYou` (never the link) | the payer cleared, the link's hash gone, a queued mail dropped | the club's record of what it sent | |
| `BankStatements` | U A | `statementsImportedByYou` | id cleared, `ImportedByName` "Bivši korisnik"; the file (under `statements/`, never swept) stays | the bank's statement is the club's accounting document | L |
| `BankTransactions` | U P A | `bankLinesDecidedByYou` (staff) | KEPT -- a payer's name and IBAN as the bank wrote them are not tied to an account, so an erase cannot find them; who decided: id cleared, name "Bivši korisnik" | the club's accounting document | L |
| `CsvMappings` | U | `csvMappingsSetByYou` | id cleared, name "Bivši korisnik" | | |
| `PayerHints` | P A | not exported (a hashed IBAN and a name the bank gave, not tied to an account) | KEPT | the club's matching memory | L |
| `Payments` | U P | `paymentsOfYou`, `paymentsOfYourChildren`, `paymentsHandledByYou` | KEPT (the club's books); ids cleared; `UndoneByName`, `CreatedByName` "Bivši korisnik"; `TakenByName` and `PayerName` STAY (printed on the numbered cash confirmation) | a numbered document is never edited (PLAN §5.12) | L |
| `PaymentAllocations` | U P | `paymentAllocationsByYou` | id cleared, name "Bivši korisnik" | | |
| `CashCounters` | — | — | — | | |
| `DunningSteps` | U | `reminderStepsSetByYou` | id cleared, name "Bivši korisnik" | | |
| `DunningSent` | U P | `remindersSentToYou` | the payer cleared, a queued one dropped | the club's record of what it sent | |
| `DunningPauses` | U P T | `reminderPausesByYou` | ids cleared, names "Bivši korisnik" | | |
| `MemberCredits` (view) | P | `paymentsOfYou` | — (a view: no storage) | | |
| `MemberLedger` (view) | P | `feeChargesOfYou` | — (a view) | | |
| `MemberFeeState` (view) | P | `feeChargesOfYou` | — (a view) | | |
| `SlipCharges` (view) | P A | `slipsSentToYou` | — (a view) | | |

## The team's week: calendar, RSVP, attendance

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `Events` | U | `eventsByYou` | ids cleared | the club's calendar | |
| `EventGroups` | — | — | — | | |
| `EventExceptions` | U | `eventChangesByYou` | id cleared | | |
| `EventReplies` | U P T | `eventRepliesByYou` (the RSVPs they gave) | KEPT (the answer, the reason); `ByUserID` cleared, `ByName` "Bivši korisnik" | the club's record of who was expected | |
| `EventRsvpReminders` | U | `rsvpRemindersToYou` | deleted | theirs only | |
| `Attendance` | U P | `attendanceOfYou` (theirs and their children's), `attendanceMarkedByYou`, `attendanceAsCoach` | KEPT; ids cleared; who marked: "Bivši korisnik"; THE COACH PRESENT (`CoachName`) STAYS | the later proof for grants (the grant rules' 7 years: question 19) | L |
| `AttendanceChanges` | U | `attendanceChangesByYou` | id cleared, name "Bivši korisnik" | | |

## The chat (Svlačionica)

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `Conversations` | U | `conversationsOfYou`, `conversationsMadeByYou` | `CreatedByUserID` cleared | | |
| `ConversationMembers` | U | `conversationsOfYou` | deleted: they leave every conversation | | |
| `ConversationMemberLog` | U | `conversationChangesOfYou` | `UserID` cleared (that somebody left stays) | | |
| `Messages` | U T | `messagesYouSent` (the text opened for this file only) | THE TEXT GOES, the line stays as "Poruka je obrisana" under "Bivši korisnik"; in a conversation with minors the ciphertext is first copied to `MessageKept` for 90 days (rule 8); without minors their pictures and polls go | the others' history shows no hole; an erase is no back door around rule 8 | L |
| `MessageHidden` | U | `messagesHiddenByYou` | deleted | | |
| `MessageReactions` | U | `messageReactionsByYou` | deleted (theirs, and others' on their erased messages) | | |
| `MessagePollVotes` | U | `messagePollVotesByYou` | deleted | | |
| `MessagePhotos` | — (files) | with `messagesYouSent` | of their messages without minors: deleted with the files; with minors: kept with the 90-day copy until `chat-kept-purge` | | |
| `MessagePolls` | — | with `messagesYouSent` | of their messages without minors: deleted | | |
| `MessagePollOptions` | T | with `messagesYouSent` | with the poll | | |
| `MessageKept` | U P T | `messagesKeptOfYou` (dates only) | id cleared, THE NAME AND THE COPY KEPT TO THEIR TERM (90 days, then `chat-kept-purge`, task 18) | the safeguarding contact's record (PLAN §4.9 rule 8) | L |
| `MessageKeptOpens` | U T | `keptCopiesOpenedByYou` | id cleared, `UserName` "Bivši korisnik" (the reason stays) | an access log, anonymised like the sensitive-data log | |
| `MessageReports` | U P T | `messageReportsByYou`, `messageReportsOfYourMessages`, `messageReportsHandledByYou` | KEPT with the names and the reported text's copy; ids cleared | the club's safeguarding record; its term is the lawyer's | L |
| `ConcernReports` | U P T | `concernsByYou`, `concernsHandledByYou` | KEPT with the names; ids cleared | the club's safeguarding record | L |
| `ChatExclusions` | U | `chatExclusionsOfYou` | theirs deleted; who excluded / lifted: ids cleared | | |

## Announcements, polls and decisions

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `ClubAnnouncements` | U T | `announcementsByYou` | KEPT; ids cleared; `AuthorName`, `WithdrawnByName` "Bivši korisnik" | the club's record of what it told whom | |
| `ClubAnnouncementTargets` | — | — | — | | |
| `ClubAnnouncementFiles` | — (files) | — | — | the club's attachments | |
| `ClubAnnouncementRecipients` | U | `announcementsToYou` (with SeenAt: the announcements seen) | deleted | what reached them | |
| `ClubAnnouncementPrefs` | U | `announcementSettings` | deleted | | |
| `ClubAnnouncementEdits` | U T | `announcementEditsByYou` | id cleared, `ByName` "Bivši korisnik" | | |
| `Polls` | U | `pollsAskedByYou` | ids cleared, names "Bivši korisnik" | | |
| `PollTargets` | — | — | — | | |
| `PollOptions` | — | — | — | | |
| `PollRecipients` | U | `pollsAskedOfYou` (the polls answered: AnsweredAt) | `UserID`, `Via` cleared (the count stays) | | |
| `PollAnswers` | U P | `pollsAskedOfYou.YourChoice` (a named poll only; an anonymous poll stores no link) | `UserID` cleared, `Name` blanked (the tally stays) | | |
| `Decisions` | U | `decisionsEnteredByYou` | KEPT, NEVER EDITED but for `EnteredByUserID` cleared and `EnteredByName` "Bivši korisnik" | the register of decisions | L |
| `DecisionFiles` | U | `decisionFilesAddedByYou` | id cleared, name "Bivši korisnik" | | |
| `DecisionCounters` | — | — | — | | |

## Medical certificates, coaches and criminal-record certificates

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `MedicalChecks` | U P H | `medicalChecksOfYours` (their own copy only), `medicalChecksEnteredByYou` | KEPT (dates and the consent tick only); who entered / confirmed: ids cleared, names "Bivši korisnik" | the club must show its members were fit (Zakon o sportu čl. 15) | L |
| `MedicalReminders` | U P | `medicalRemindersToYou` | deleted | | |
| `SensitiveAccessLog` | U | `sensitiveAccessByYou`, `sensitiveAccessToYours`, `sensitiveAccessToYourRecord` ("who looked at mine") | ANONYMISED: `ByUserID` cleared, `ByName` blanked; the role, the club, what and when stay (PLAN §5.8) | the log survives an erase as an anonymised row; how long: question 19 | L |
| `SensitiveAccessSubjects` | P | with the log's sets | KEPT (a member record, or a person id that points at nothing once the person is erased: ids are never reused) | | |
| `CoachProfiles` | U P | `coachProfilesOfYours`, `coachProfilesUpdatedByYou` | KEPT with `CoachName` (the coach register); `UserID` cleared; `UpdatedByName` "Bivši korisnik" | Zakon o sportu čl. 29: the club's register of its expert staff | L |
| `CoachProposals` | U | `coachProposalsOfYours`, `coachProposalsDecidedByYou` | theirs deleted; who decided: id cleared, name "Bivši korisnik" | | |
| `BackgroundAdded` | U | `backgroundListsOfYours`, `backgroundPeopleAddedByYou` | theirs deleted; who added / ended: ids cleared, `AddedByName` "Bivši korisnik" | | |
| `BackgroundChecks` | U P H | `backgroundChecksOfYours` (own copy only), `backgroundChecksEnteredByYou` | KEPT with `PersonName` (dates and "uredno" only); `UserID` cleared; who entered / changed: "Bivši korisnik" | the club must show it checked the people who work with children | L |
| `ChildWorkBans` | U P H | `childWorkBansOfYours` (own copy only), `childWorkBansByYou` | KEPT with `PersonName`; ids cleared; who recorded / lifted: "Bivši korisnik" | the club acted on a ban (Zakon o sportu čl. 111) | L |
| `BackgroundReminders` | U | `backgroundRemindersToYou` | deleted | | |

## The treasury and the books; the obligations list

| Table | Holds | Export | Erase | Why | L |
|---|---|---|---|---|---|
| `TreasuryTypes` | — | — | — | a codebook | |
| `TreasuryAccounts` | U | `treasuryOpeningsByYou` | id cleared, name "Bivši korisnik" | | |
| `TreasuryEntries` | U P A | `treasuryEntriesByYou` (staff; a person's own fee payments are `paymentsOfYou`) | KEPT (the books); ids cleared; `CreatedByName` "Bivši korisnik" EXCEPT on a numbered cash document (uplatnica / isplatnica prints its cashier); `UpdatedByName` "Bivši korisnik". A partner who is a natural person (name, OIB encrypted) is not tied to an account: an erase cannot find them | the cash book and the receipts book (PNR; 7 years at least) | L |
| `TreasuryFiles` | U | `treasuryFilesByYou` | id cleared, name "Bivši korisnik" | the bills' photos are the club's | |
| `MonthClosings` | U | `monthsClosedByYou` | id cleared, name "Bivši korisnik" | | |
| `ObligationKinds` | — | — | — | a codebook | |
| `Obligations` | U P | `obligationsDecidedByYou`, `obligationsAboutYou` | an open or resolved data line ABOUT them deleted (the fill raises again what still holds); a decided one kept with `SubjectName` "Bivši korisnik"; who decided: "Bivši korisnik" | | |
| `ClubRegisterChanges` | U P | `clubRegisterChangesByYou` | id cleared, `ByName` "Bivši korisnik"; the old and new values stay (a president's name: the public registers' history) | | |

## Done automatically before task 26 (not retention decisions about a person's data)

- `UserSessions` pruned a week after expiry; `MailLog` pruned (`mail-log-prune`); an import's FILE pruned (`import-files-prune`);
  a 90-day chat copy and its pictures purged at the term (`chat-kept-purge`, PLAN §4.9 rule 8); the S3 orphan sweep.
- Task 26 adds one: a club's export ZIP is a copy for downloading and expires after 7 days (`ClubExportSweep`; the row stays).

## For the lawyer (PLAN §9 question 19, §10 step 3(g)) -- the rows marked L

1. **Retention, the three questions of question 19** (also `ORDERTODO.md`): (a) how long a member's record stays after they leave
   (`ClubMembers`, `MemberGroups`, `MemberChanges`, `MemberConsents`, `Attendance`); (b) how long a CLOSED club's data stays with us
   (every club table; the export was made at closing); (c) how long the sensitive-data log stays (`SensitiveAccessLog`). Until then
   nothing is deleted automatically; the cash book's 7 years and the grant rules' 7 years are the floor for finance and attendance.
2. **The consent's signer anonymised** (`MemberConsents`, `SignupRequests`): GDPR čl. 7(1) wants a controller to show consent was
   given; is the row with "Bivši korisnik" and the account's tombstone id enough, or must the signer's name stay?
3. **Names that stay as the club's record** after an erase: the cashier on a numbered cash document, the payer the bank names, the
   receiver of cash, the coach present at a session, the subject of a coach profile, a criminal-record check or a ban, the register's
   history of presidents (`TreasuryEntries`, `Payments`, `BankTransactions`, `PayerHints`, `Attendance`, `CoachProfiles`,
   `BackgroundChecks`, `ChildWorkBans`, `ClubRegisterChanges`). Is "the club's legal duty" (čl. 17(3)(b)) the right basis for each?
4. **Contacts the club typed** (`MemberContacts`): kept as the club's record when the guardian erases their account -- or removed?
5. **Health and criminal-record records** of an erased person kept by the club (`MedicalChecks`, `BackgroundChecks`, `ChildWorkBans`):
   kept as dates only -- for how long?
6. **The chat after an erase**: the text goes, a 90-day copy in a conversation with minors is kept for the safeguarding contact (also
   for messages older than 24 hours, which the person could not have deleted themself); reports and concerns are kept with the names
   (`Messages`, `MessageKept`, `MessageReports`, `ConcernReports`): their term?
7. **The register of decisions** keeps the decision and only loses who typed it (`Decisions`): enough?
8. **The deletion request and the terms accepted** stay as evidence (`DataDeletionRequests`, `UserConsents`): for how long?
9. **A club's export ZIP** kept 7 days (`ClubExports`): long enough for a club that leaves, or should a closing export stay longer?
