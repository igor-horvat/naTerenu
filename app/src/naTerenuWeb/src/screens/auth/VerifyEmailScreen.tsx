import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useUserService } from '@library/services/userService';
import { ensureErrorCodes } from '@/i18n';
import { useSiteMeta } from '@/components/SiteMeta';
import { UUID_RE } from '@/utils/password';

// Target of the mailed verification link: /verifyemail/<uuid>, built by the API from
// fixLinks.verifyEMailLink (api/src/configs/hosts.ts: this site on every profile, :5974 locally).
// Ported from weAndMe's site. Two behaviours worth keeping:
//   - a malformed or missing uuid says "invalid link" without calling the API
//   - the failure card shows the API's error code, so support can act on a report
// A token page: noindex, and a title that names nobody (PLAN §2.6).

type State =
    | { kind: 'checking' }
    | { kind: 'invalid' }
    | { kind: 'ok' }
    | { kind: 'failed'; message: string; code?: string };

export const VerifyEmailScreen: React.FC = () => {
    const { uuid } = useParams<{ uuid: string }>();
    const { t } = useTranslation();
    const { verifyEmail } = useUserService();

    useSiteMeta('web.verifyEmail.metaTitle', 'web.verifyEmail.metaDescription', { noindex: true });

    const [state, setState] = useState<State>({ kind: 'checking' });

    // React 19 dev mode mounts effects twice; verification is a one-shot action, so
    // guard it rather than POSTing the token twice.
    const startedRef = useRef(false);

    useEffect(() => {
        if (startedRef.current) return;
        startedRef.current = true;

        if (!uuid || !UUID_RE.test(uuid)) {
            setState({ kind: 'invalid' });
            return;
        }

        // ApiClientProvider reads `errorcode.NNNNNN` out of i18n to turn a numeric
        // failure into a sentence, and this site loads that bundle on demand. Wait
        // for it, or a failure here renders the generic fallback instead.
        void ensureErrorCodes()
            .then(() => verifyEmail({ Uuid: uuid }))
            .then((result) => {
                if (result.success) {
                    setState({ kind: 'ok' });
                } else {
                    setState({
                        kind: 'failed',
                        message: result.error ?? t('web.verifyEmail.failedFallback'),
                        code: result.errorCode,
                    });
                }
            });
        // verifyEmail comes from a hook that returns a fresh object each render; the
        // startedRef guard is what keeps this to a single call.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [uuid]);

    return (
        <div className="centered">
            <div className="authcard">
                {state.kind === 'checking' ? (
                    <div className="authcard__head">
                        <div className="spinner" role="status" aria-label={t('web.verifyEmail.checking')} />
                        <h1 className="authcard__title">{t('web.verifyEmail.checking')}</h1>
                        <p className="authcard__sub">{t('web.verifyEmail.checkingSub')}</p>
                    </div>
                ) : null}

                {state.kind === 'invalid' ? (
                    <>
                        <div className="authcard__head">
                            <span className="authcard__icon" aria-hidden="true">❌</span>
                            <h1 className="authcard__title">{t('web.verifyEmail.invalidTitle')}</h1>
                            <p className="authcard__sub">{t('web.verifyEmail.invalidBody')}</p>
                        </div>
                        <Link className="btn btn--block" to="/">{t('web.auth.backToSite')}</Link>
                    </>
                ) : null}

                {state.kind === 'ok' ? (
                    <>
                        <div className="authcard__head">
                            <span className="authcard__icon" aria-hidden="true">✅</span>
                            <h1 className="authcard__title">{t('web.verifyEmail.okTitle')}</h1>
                            {/* Deliberately "open the app", not "sign in here": there is
                                no sign-in on this site, and telling someone to log in on
                                a page with no login form is how support tickets start. */}
                            <p className="authcard__sub">{t('web.verifyEmail.okBody')}</p>
                        </div>
                        <Link className="btn btn--block" to="/">{t('web.auth.backToSite')}</Link>
                    </>
                ) : null}

                {state.kind === 'failed' ? (
                    <>
                        <div className="authcard__head">
                            <span className="authcard__icon" aria-hidden="true">❌</span>
                            <h1 className="authcard__title">{t('web.verifyEmail.failedTitle')}</h1>
                            <p className="authcard__sub">{state.message}</p>
                        </div>
                        {state.code ? (
                            <div className="authcard__foot">{t('web.auth.code')}: {state.code}</div>
                        ) : null}
                        <Link className="btn btn--block" to="/">{t('web.auth.backToSite')}</Link>
                    </>
                ) : null}
            </div>
        </div>
    );
};
