import React, { useEffect, useState } from 'react';
import { Trans, useTranslation } from 'react-i18next';
import type { ApiResponse } from '@library/types';
import { Notice } from './ui';
import { useReauthService } from '@/services/reauthService';
import {
    REAUTH_REFUSAL_CODES, clearReauth, currentReauthProof, isReauthFresh, reauthGraceMinutes, storeReauthProof,
} from '@/utils/reauth';
import { isReadOnly, subscribeReadOnly } from '@/utils/readOnly';

// The one way an admin write is triggered from this console (ported from busLineSrv).
//
// Every write goes through here so that three things are impossible to forget:
// the pending state (an erase takes seconds, and a second click would run it
// twice), the error (the API answers with a numeric code that ApiClientProvider
// has already turned into a sentence — showing it beats a silent no-op), and the
// confirmation. It is also what read-only mode switches off: a write that bypasses
// this component ignores the sidebar toggle.
//
// Confirmation has three strengths, and the difference is deliberate:
//   * `confirm` — a sentence and a button. For writes that are reversible from
//     this same screen: a saved announcement, closing a request.
//   * `confirmWord` — the same, plus the word has to be typed. For writes that
//     cannot be undone from here. Typing is not security, it is the pause that
//     stops a misaimed click on the wrong row.
//   * `reauth` — the same, plus the operator's own PASSWORD. For the few the API puts
//     behind @RequireReauth: the erase, the export, deleting S3 files, closing the
//     platform, a version floor. This one IS security: a token proves somebody
//     signed in up to eight hours ago, not that the person about to press this is that
//     somebody. The password goes to POST /user/reauth (services/reauthService.ts; any
//     signed-in user: our admin now, owners for certificates and payment secrets later),
//     which answers with a signed proof (five minutes, this user, this session); `run`
//     sends it as X-Reauth-Proof and
//     the endpoint refuses without it. Confirmed once, it is reused for those minutes.
//     If the server refuses the proof anyway (46901/46902/46903 — expired, or signed
//     in again since), this asks for the password once more rather than showing a dead
//     end; the same happens to a button WITHOUT `reauth` that turns out to hit a gated
//     endpoint.
//
// The panel is inline rather than a modal: it appears under the button that
// opened it, so the record you are about to change stays on screen while you read
// the question.

interface ActionButtonProps {
    label: string;
    /** Shown on the button while the request is in flight. */
    pendingLabel?: string;
    tone?: 'default' | 'danger';
    /** `btn` (a form's own button) or `iconbtn` (a toolbar-sized one, the default). */
    look?: 'btn' | 'ghost' | 'iconbtn';
    /** Ask before running. Omit for writes that grant nothing and destroy nothing. */
    confirm?: { title: string; body: React.ReactNode; okLabel?: string };
    /**
     * While set, the confirmation's OK button is disabled and this says why -- for a
     * field the `confirm.body` carries that must be filled first. The screen owns that
     * field's state.
     */
    confirmBlocked?: string | null;
    /** Additionally require this exact word to be typed. Implies `confirm`. */
    confirmWord?: string;
    /**
     * Accept `confirmWord` in any letter case. For a word that is DATA rather than a
     * command — an email address, where `Ana@X.hr` and `ana@x.hr` are the same
     * account to the person typing it.
     */
    confirmWordIgnoreCase?: boolean;
    /**
     * Additionally require the operator's password. For the irreversible few only —
     * asking on everything is how people learn to type it without reading the question
     * above it. `run` must pass its second argument on to the service.
     */
    reauth?: boolean;
    /**
     * Receives what was typed into the confirmation box, trimmed ('' when there is
     * no `confirmWord`). When the server checks the confirmation itself, send THIS —
     * never the value `confirmWord` was built from, or the server's comparison is
     * handed the right answer and can never fail.
     *
     * Second: the step-up proof from /user/reauth for a `reauth` button (or after a
     * re-prompt), '' otherwise. Pass it to the service; never store it anywhere else.
     */
    run: (typedWord: string, reauthProof: string) => Promise<ApiResponse<unknown>>;
    /** Called after a successful run — normally the screen's refresh. */
    onDone?: () => void;
    disabled?: boolean;
    /** Why the button is disabled, as a tooltip. Say it, don't just grey it out. */
    disabledReason?: string;
    /**
     * Still usable in read-only mode. For a button that changes nothing on the
     * platform that matters -- a data export.
     */
    allowedInReadOnly?: boolean;
    /** `data-testid` of the button; the confirmation's OK button gets `<testid>-ok`. */
    testid?: string;
}

const LOOK_CLASS: Record<NonNullable<ActionButtonProps['look']>, string> = {
    btn: 'btn',
    ghost: 'btn btn--ghost',
    iconbtn: 'iconbtn',
};

export const ActionButton: React.FC<ActionButtonProps> = ({
    label, pendingLabel, tone = 'default', look = 'iconbtn', confirm, confirmBlocked, confirmWord, confirmWordIgnoreCase,
    reauth, run, onDone, disabled, disabledReason, allowedInReadOnly, testid,
}) => {
    const { t } = useTranslation('srv');
    const { reauth: verifyPassword } = useReauthService();
    const [asking, setAsking] = useState(false);
    const [typed, setTyped] = useState('');
    const [password, setPassword] = useState('');
    // Re-read on change rather than at mount: the toggle is in the sidebar and the
    // buttons are on the screen, so they have to hear about it.
    const [readOnlyMode, setReadOnlyState] = useState(isReadOnly);
    useEffect(() => subscribeReadOnly(() => setReadOnlyState(isReadOnly())), []);
    const readOnly = readOnlyMode && !allowedInReadOnly;
    const [pending, setPending] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [done, setDone] = useState<string | null>(null);
    // Set when the SERVER asked for the password (46901-46903) — the proof had run
    // out, or this button did not know its endpoint was gated. Cleared on success
    // and on Cancel.
    const [reprompt, setReprompt] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);

    const wantsProof = Boolean(reauth) || reprompt;
    const needsAsk = Boolean(confirm) || Boolean(confirmWord) || wantsProof;
    // A proof still in date is reused without asking — the grace window.
    const needsPassword = wantsProof && !isReauthFresh();
    const typedWord = typed.trim();
    const wordOk = !confirmWord || (confirmWordIgnoreCase
        ? typedWord.toLowerCase() === confirmWord.trim().toLowerCase()
        : typedWord === confirmWord);

    const askForPassword = (message: string) => {
        setReprompt(true);
        setAsking(true);
        setNotice(message);
    };

    const execute = async () => {
        setPending(true);
        setError(null);

        // The password is checked BEFORE the action, and a failure stops here: the
        // write must not run on a half-proven identity. What comes back is the
        // server's proof, and that — not this browser's say-so — is what the
        // endpoint checks.
        let proof = '';
        let mintedNow = false;
        if (wantsProof) {
            const cached = currentReauthProof();
            if (cached) {
                proof = cached;
            } else if (!password) {
                // It was in date when the panel opened and ran out before the click.
                setPending(false);
                askForPassword(t('actionButton.proofRanOut'));
                return;
            } else {
                const answer = await verifyPassword(password);
                setPassword('');
                if (!answer.success || !answer.data?.ReauthProof) {
                    setPending(false);
                    setError(answer.success
                        ? t('actionButton.noProofIssued')
                        : (answer.error ?? t('actionButton.passwordRefused')));
                    return;
                }
                storeReauthProof(answer.data.ReauthProof, answer.data.ExpiresInSeconds);
                proof = answer.data.ReauthProof;
                mintedNow = true;
            }
        }

        const response = await run(typedWord, proof);
        setPending(false);

        if (response.success) {
            setAsking(false);
            setTyped('');
            setReprompt(false);
            setNotice(null);
            setDone(t('actionButton.done'));
            // The row on screen is now stale; the caller reloads it.
            onDone?.();
            window.setTimeout(() => setDone(null), 2500);
        } else if (response.errorCode && REAUTH_REFUSAL_CODES.has(String(response.errorCode))) {
            // The server wants the password (again). Whatever proof is held is no use
            // to it — drop it, so no other button sends it either.
            clearReauth();
            if (mintedNow) {
                // A proof made for THIS click was refused: asking again would loop.
                // Say what the server said and leave the box open to retry by hand.
                setReprompt(true);
                setError(response.error ?? t('actionButton.proofRefused'));
            } else {
                askForPassword(reauth
                    ? t('actionButton.proofNoLongerAccepted')
                    : t('actionButton.needsPassword'));
            }
        } else {
            // Stay open on failure: the reader needs to see which write failed and
            // why, next to the question they just answered.
            setError(response.error ?? t('actionButton.failed'));
        }
    };

    const dangerClass = tone === 'danger' ? (look === 'iconbtn' ? ' iconbtn--danger' : ' btn--danger') : '';

    return (
        <div className="action">
            <button
                type="button"
                className={`${LOOK_CLASS[look]}${dangerClass}`}
                onClick={() => (needsAsk ? setAsking((v) => !v) : void execute())}
                disabled={disabled || pending || readOnly}
                title={readOnly ? t('actionButton.readOnly') : disabled ? disabledReason : undefined}
                aria-expanded={needsAsk ? asking : undefined}
                data-testid={testid}
            >
                {pending ? (pendingLabel ?? t('actionButton.working')) : label}
            </button>

            {done ? <span className="action__done">{done}</span> : null}

            {asking ? (
                <div className="action__ask" role="group" aria-label={confirm?.title ?? label}>
                    <div className="action__asktitle">{confirm?.title ?? label}</div>
                    <div className="action__askbody">{confirm?.body}</div>

                    {confirmWord ? (
                        <label className="action__type">
                            <span>
                                <Trans
                                    t={t}
                                    i18nKey="actionButton.typeWord"
                                    values={{ word: confirmWord }}
                                    components={{ code: <code className="mono" /> }}
                                />
                            </span>
                            <input
                                className="input"
                                value={typed}
                                onChange={(e) => setTyped(e.target.value)}
                                // Not a password field, but browsers should not offer
                                // to remember or complete a confirmation word.
                                autoComplete="off"
                                spellCheck={false}
                                aria-label={t('actionButton.typeWordPlain', { word: confirmWord })}
                            />
                        </label>
                    ) : null}

                    {notice ? <Notice kind="warning">{notice}</Notice> : null}

                    {needsPassword ? (
                        <label className="action__type">
                            <span>{t('actionButton.passwordLabel')}</span>
                            <input
                                className="input"
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                autoComplete="current-password"
                                aria-label={t('actionButton.passwordAria')}
                            />
                        </label>
                    ) : wantsProof ? (
                        <div className="action__askbody table__muted">
                            {t('actionButton.passwordFresh', { minutes: reauthGraceMinutes })}
                        </div>
                    ) : null}

                    {error ? <Notice kind="error">{error}</Notice> : null}

                    <div className="action__askrow">
                        <button
                            type="button"
                            className={`btn${tone === 'danger' ? ' btn--danger' : ''}`}
                            onClick={() => void execute()}
                            disabled={pending || !wordOk || (needsPassword && !password) || Boolean(confirmBlocked) || readOnly}
                            title={!wordOk ? t('actionButton.typeWordFirst', { word: confirmWord }) : (confirmBlocked || undefined)}
                            data-testid={testid ? `${testid}-ok` : undefined}
                        >
                            {pending ? (pendingLabel ?? t('actionButton.working')) : (confirm?.okLabel ?? label)}
                        </button>
                        <button
                            type="button"
                            className="btn btn--ghost"
                            onClick={() => {
                                setAsking(false); setTyped(''); setPassword(''); setError(null);
                                setReprompt(false); setNotice(null);
                            }}
                            disabled={pending}
                        >
                            {t('common.cancel')}
                        </button>
                    </div>
                </div>
            ) : null}

            {/* A failure with no confirmation panel open still has to be visible. */}
            {!asking && error ? <Notice kind="error">{error}</Notice> : null}
        </div>
    );
};
