/* eslint-disable @typescript-eslint/no-non-null-assertion */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import * as fs from 'fs';
import * as nodemailer from 'nodemailer';
import { Inject, Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { IEnvConfigMail } from '../../configs/configEnv.interface';
import { DatabaseService } from '../database/mysql2.db.service';
import { type MailKind, mailLogEntry } from './mailLog';

/**
 * Outgoing mail: verification, password reset, account data, staff and owner
 * invitations.
 *
 * Every profile sends through Amazon SES over authenticated SMTP
 * (email-smtp.<region>.amazonaws.com). There is no local-sendmail branch any
 * more: the server has no /usr/sbin/sendmail, and a message leaving the box
 * directly would fail SPF/DKIM for the From domain anyway. Only mail that leaves
 * through SES carries the domain's DKIM signature.
 */
/** An attachment held in memory (nodemailer's own shape). */
export interface MailAttachment {
    filename: string;
    content: Buffer | string;
    contentType?: string;
}

@Injectable()
export class MailService implements OnApplicationBootstrap {

    private mailsConf: IEnvConfigMail;

    constructor(
        @Inject(ConfigService) private configService: ConfigService,
        // For the mail log (DB 29). DatabaseModule is @Global, so no module import.
        @Inject(DatabaseService) private dbService: DatabaseService,
    ) {
        this.mailsConf = this.configService.get('mails')!;
    }
    // 'MailService', not 'DBservice' -- it said DBservice until 2026-10-06, which
    // filed every send under the database layer's name, so the one context you
    // would search to answer "did our mail go out?" returned query timings.
    private readonly logger = new Logger('MailService');

    /**
     * One pooled transport for the life of the process, built on first use.
     *
     * It used to be built per message, which opened a fresh TCP+TLS+AUTH
     * handshake for every mail; SES throttles connections and a burst of sends
     * (a secretary inviting a club's coaches) trips it.
     */
    private transporter?: nodemailer.Transporter;

    private getTransporter(): nodemailer.Transporter {
        if (this.transporter === undefined) {
            const port = this.mailsConf.sendMailPort ?? 465;
            this.transporter = nodemailer.createTransport({
                host: this.mailsConf.sendMailServer,
                port,
                // secure:true for 465 (implicit TLS), false for 587 (STARTTLS).
                secure: this.mailsConf.sendMailSecure ?? port === 465,
                auth: {
                    user: this.mailsConf.sendMailAuthMail,
                    pass: this.mailsConf.sendMailAuthPass,
                },
                // On 587 the connection MUST be upgraded -- never send the
                // password over a plaintext session if STARTTLS is missing.
                requireTLS: true,
                // Certificates ARE checked. This used to carry
                // `tls: { rejectUnauthorized: false }`, which accepts any
                // certificate at all -- anyone able to intercept the connection
                // could present their own and read the SMTP password.
                pool: true,
                maxConnections: 2,
            });
        }

        return this.transporter;
    }

    /**
     * Check the SES login once at boot, in the background. A wrong SMTP_PASS
     * otherwise shows up the first time somebody waits for a verification mail;
     * this puts it in the log of the deploy that introduced it.
     */
    onApplicationBootstrap(): void {
        if (!this.canSend().ok) return;
        void this.verify('boot').then((r) => {
            if (r.ok) this.logger.log({ requestID: 'boot', message: `|mail transport OK: ${r.detail}` });
            else this.logger.error({ requestID: 'boot', message: `|mail transport NOT working: ${r.detail}` });
        });
    }

    /** True when this profile actually sends; false means suppressed (see below). */
    private canSend(): { ok: true } | { ok: false; why: string } {
        // mails.spamanje is the send switch (0 = no, 1 = yes). The local `code`
        // profile has it at 0: a signup or a password reset there is a test, and a
        // test must never put a real message in a real inbox.
        if (this.mailsConf.spamanje !== 1) {
            return { ok: false, why: `mails.spamanje=${String(this.mailsConf.spamanje)}` };
        }
        // Second line of defence: no credentials means no attempt. Better a
        // suppressed mail than an AUTH failure per send.
        if (!this.mailsConf.sendMailAuthMail || !this.mailsConf.sendMailAuthPass) {
            return { ok: false, why: 'no SMTP credentials (SMTP_USER / SMTP_PASS)' };
        }
        return { ok: true };
    }

    /**
     * `attachment` is a path on disk, or (2026-10-11) an in-memory file -- the data
     * export, which must never be written to the server's disk to be mailed: the
     * rule is that nothing personal from a request is written to disk.
     *
     * `kind` (DB 29) names the mail for the mail log; every outcome -- sent, failed,
     * suppressed -- is recorded (mailLog.ts decides what is kept). A kind in
     * REDACTED_KINDS is sent normally but recorded and logged without its recipient.
     */
    public async sendThatMail(
        requestID: string, toMail: string, subjectMail: string, textMail: string, htmlMail: string,
        attachment?: string | MailAttachment, kind: MailKind = 'other',
    ): Promise<boolean> {
        const entry = mailLogEntry(kind, toMail, textMail,
            attachment === undefined ? null : typeof attachment === 'string' ? attachment : attachment.filename);
        // The application log never names the recipient (busLine, 2026-10-13): who
        // got a mail is in MailLog (the console's Mail log), and its RequestID links
        // the row to the log line. An SMTP refusal that quotes the address back has
        // it replaced too.
        const withoutAddress = (text: string, replacement: string): string => (
            toMail
                ? text.replace(new RegExp(toMail.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), replacement)
                : text
        );
        const mailOptions = {
            from: this.mailsConf.sendMailFrom,
            replyTo: this.mailsConf.sendMailReplayTo,
            to: toMail, // list of receivers
            subject: subjectMail, // Subject line
            text: textMail, // plain text body
            html: htmlMail, // html body
            attachments: Array<{ path: string } | MailAttachment>(), // privitci
        };

        if (typeof attachment === 'string' && fs.existsSync(attachment)) {
            mailOptions.attachments.push({ path: attachment });
        } else if (attachment !== undefined && typeof attachment !== 'string') {
            mailOptions.attachments.push(attachment);
        }

        const gate = this.canSend();
        if (!gate.ok) {
            this.logger.warn({
                requestID,
                message: `|mail SUPPRESSED (${gate.why}) kind=${kind} subject="${subjectMail}"`,
            });
            // THE LOCAL PROFILE ONLY: the links the mail carried, so a sign-up, a reset or
            // an invitation can be finished on the Mac without a real mail. Never on a
            // server (dev / prod send, and their logs must not hold one-shot links).
            if (this.configService.get('config') === 'code') {
                const links = (textMail.match(/https?:\/\/[^\s"'<>]+/g) ?? []).filter((l, i, a) => a.indexOf(l) === i);
                if (links.length > 0) {
                    this.logger.warn({ requestID, message: `|mail (code profile, not sent) kind=${kind} links: ${links.join(' ')}` });
                }
            }
            await this.record(requestID, kind, subjectMail, 2, null, gate.why, entry);
            return true;
        }

        try {
            const info = await this.getTransporter().sendMail(mailOptions);
            // WHAT, not just "successfully". WHO is MailLog's (the row this
            // request writes below), not the log file's. The message id is SES's, so
            // a bounce can be traced back.
            this.logger.log({
                requestID,
                message: `|mail sent kind=${kind} subject="${subjectMail}" id=${String(info.messageId)}`,
            });
            await this.record(requestID, kind, subjectMail, 1, String(info.messageId), null, entry);
            return true;
        } catch (err) {
            // The reason matters: an auth failure, a blocked port, an unverified
            // From identity and the SES sandbox refusing an unverified recipient
            // all land here and are indistinguishable without it.
            const raw = err instanceof Error ? err.message : String(err);
            // An SMTP refusal often quotes the recipient back.
            const reason = entry.redacted ? raw.split(toMail).join(entry.toMail) : raw;
            this.logger.error({
                requestID,
                message: `|mail FAILED kind=${kind} subject="${subjectMail}" reason=${withoutAddress(reason, '[recipient]')}`,
            });
            await this.record(requestID, kind, subjectMail, 0, null, reason, entry);
            return false;
        }
    }

    /**
     * One MailLog row. Best effort: a failed write is logged and never turns a sent
     * mail into an error. MailLogAdd resolves the UserID and strips one-shot links again.
     */
    private async record(
        requestID: string, kind: MailKind, subject: string, sent: 0 | 1 | 2,
        messageID: string | null, reason: string | null, entry: ReturnType<typeof mailLogEntry>,
    ): Promise<void> {
        try {
            await this.dbService.procedureExecute(requestID, 'CALL MailLogAdd(?,?,?,?,?,?,?,?,?)', [
                String(requestID).slice(0, 36), kind, entry.toMail.slice(0, 190), subject.slice(0, 255), sent,
                messageID ? messageID.slice(0, 190) : null, reason ? reason.slice(0, 255) : null,
                entry.bodyText, entry.attachment ? entry.attachment.slice(0, 255) : null,
            ]);
        } catch (err) {
            this.logger.warn({ requestID, message: `|mail log write failed: ${err instanceof Error ? err.message : String(err)}` });
        }
    }

    /**
     * Can we still send mail? Answered WITHOUT sending any.
     *
     * `transporter.verify()` opens the connection and authenticates, then stops.
     * That is the half that breaks silently -- rotated SMTP credentials, a blocked
     * port -- and nobody notices until somebody cannot reset their password.
     *
     * It does NOT prove a message would be accepted: an unverified From identity
     * or the SES sandbox only refuse at send time.
     */
    public async verify(requestID: string): Promise<{ ok: boolean; detail: string }> {
        const gate = this.canSend();
        if (!gate.ok) {
            return { ok: false, detail: `sending is off: ${gate.why}` };
        }
        try {
            await this.getTransporter().verify();
            return { ok: true, detail: `${this.mailsConf.sendMailServer} authenticated` };
        } catch (err) {
            const why = err instanceof Error ? err.message : String(err);
            this.logger.warn({ requestID, message: `|mail verify failed: ${why}` });
            return { ok: false, detail: why };
        }
    }
}
