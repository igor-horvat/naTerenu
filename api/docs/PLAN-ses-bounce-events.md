# PLAN — SES bounce and complaint events to S3

> **Na Terenu note (2026-11-08):** this plan was ported from weAndMe with the platform. It
> describes the SES identity `staronaut.app` that the staronaut apps share (its suppression list,
> its default configuration set made on 2026-10-11, renamed here with the rest). Na Terenu sends
> from its own `naterenu.app` identity (RUNBOOK-environments.md §2): when bounce handling is built,
> set up the same thing on that identity.

**Status: deferred** (2026-10-12). Pick it up when the AWS account is moved to the
paid plan, or sooner if bounces start to matter (before a large invite wave, say).
Set-up reference: `RUNBOOK-environments.md` §2b.

## Why it waits

Creating the Firehose stream for the configuration set's event destination failed
on 2026-10-11 with *"The AWS Access Key Id needs a subscription for the service"*:
the account is on AWS's Free plan, which does not include Firehose. The fix is
**Billing → Upgrade plan**; the free credits carry over and Firehose costs cents a
month at our volume. Nothing else in the mail set-up depends on it.

## What already protects us

The part that keeps the SES account healthy is **already on**:

- **Account-level suppression list** (bounces + complaints). An address that bounced
  or complained is dropped at send time, so the bounce rate cannot climb from
  repeated sends to a dead address — that is what gets an SES account paused.
- Every send is logged by the API as `|mail sent to=… id=<SES message id>`, and a
  refusal as `|mail FAILED to=… reason=…`.

What is missing is only the **record**: we cannot see *which* addresses bounced or
complained, or when. The suppression list itself can be browsed in SES → Suppression
list, which answers "is this address blocked?" in the meantime.

## What to do (after the upgrade)

1. SES → Configuration sets → `naterenu` (created 2026-10-11, no destination yet; create
   it if missing).
2. Event destinations → Add → type **Amazon Kinesis Data Firehose**, name
   `ses-events-to-s3`, events *Rejected, Bounce, Complaint, Delivery delay*.
3. Firehose stream: Create new → source Direct PUT, destination S3, name
   `ses-events-naterenu`, bucket `staronaut-mail`, prefix `ses-events/`, default
   buffering. Back in SES pick the stream, IAM role **Create new role**.
4. SES → Identities → `staronaut.app` → Configuration set → default **`naterenu`**. Only
   now: an identity's default set with no destination records nothing.
5. Test with the mailbox simulator (does not count against the bounce rate): send to
   `bounce@simulator.amazonses.com` and `complaint@simulator.amazonses.com`. JSON
   lands under `s3://staronaut-mail/ses-events/` within ~5 minutes. The bucket's
   90-day lifecycle rule already covers the prefix.

## Alternative without Firehose (untested on the Free plan)

Destination type **Amazon SNS** instead: topic `ses-events-naterenu`, an *Email*
subscription to `ses-events@staronaut.app` (confirmed by opening the confirmation
mail from `s3://staronaut-mail/inbound/`). Each event then arrives through the
existing receipt rule as a mail in `inbound/`, with the event JSON as its body.
Whether the Free plan allows it was not tried.

## Later: the API reacting to bounces

Not part of this plan; recorded so the design is not re-derived. Send the events to
SNS → SQS and let the API poll the queue (no public endpoint), then mark the user's
address as bouncing and show it in the app / admin. Needs busLine's `MailKind` +
`MailLog` ported first, so a bounce (by SES message id) can be matched to the mail
that caused it.
