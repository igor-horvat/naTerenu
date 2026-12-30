# docs/reference/

Copied from weAndMe read-only on 2026-11-11 (task 02), from `~/_mycode/weAndMe/api`, **as it
was** (DB version 55). Reference only: never imported, never compiled (the `.ts` files are
renamed `.ts.txt`), never loaded into a database, never edited to match. Every file still says
`USE weAndMe` and still hangs on the household: that is the point, the later tasks compare with it.

| What | Where here | Who uses it |
|---|---|---|
| **households**: members, roles, the invitation by e-mail with a token, the join code | `src/households/`, `proc/Households/`, `tables/50_Households.sql`, `51_HouseholdMembers.sql`, `52_HouseholdInvites.sql`, `101_HouseholdJoinRequests.sql` | **Not ported** (PLAN §8 decision 9). Only the invitation's mechanics were taken, for `GuardianInvites` (task 02). The join code that only asks is the shape of the sign-up request (task 11) and the claim code (task 10) |
| **people**: one row per human, `UserID` NULL until an account, `PersonEnsureMember`, `PersonAccountSync`, "pick or type" (`PersonResolve`) | `src/people/`, `proc/People/`, `tables/122_People.sql`, `123_PersonRelations.sql` | Ported in task 02 as `Persons` (`mysql/tables/120_Persons.sql`, `mysql/proc/Persons/`), without the household |
| **messages** (DB 50): `ConversationAccessCheck`, `MessageInsert`, system lines, read marks, replies, photos, polls, mute | `src/messages/`, `proc/Messages/`, `tables/71_`–`73_`, `136_`–`142_` | **Task 18** (the chat with the safeguarding rules) ports it onto clubs and groups |
| **calendar**: `Events`, the recurrence expanded in one place (`EventOccurrencesFill`), attendees with and without an account, reminders fed from it | `src/calendar/`, `proc/Calendars/`, `proc/Events/`, `tables/63_`–`65_`, `78_`, `79_`, `133_` | **Task 16** (the calendar and RSVP) |
| **school**: one row per year tied by a group key, "new year" copies it | `src/school/`, `proc/School/`, `tables/118_`–`120_`, `128_` | **Task 08** (groups per season: `ClubGroups.GroupKey`) |
| **plans**: `Plans`, `UserEffectivePlanIDGet`, `PlansGet` | `proc/UserEffectivePlanIDGet.sql`, `proc/PlansGet.sql`, `tables/36_Plans.sql` | Ported in task 02 as `ClubPlans` and `ClubEffectivePlanGet`; by feature, with the club's subscription, since task 84 |
| **reminders**: the queue, its claim with every feeder's re-check, the feeders, the daily digest | `src/reminders/`, `proc/Reminders/`, `tables/58_ReminderQueue.sql` | The queue and its worker were ported in task 02, emptied of feeders. A task that adds a kind (16, 15, 20) compares with the feeder and the re-check it replaces |

What was dropped and is NOT here (PLAN §5.2): bills, birthdays, lists, notes, habits, journal,
fitness, measurements, cycle, cars, pins, stories, jokes, location, medications, secretSanta,
daysOff, chores, points and allowance, inventory, recipes, the modules catalogue and its guard,
module settings, store billing and billing. Their source is weAndMe itself, which stays read-only.
