import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/providers/AuthProvider';
import { Field, Notice } from '@/components/ui';
import { config, APP_VERSION, IS_KLUB, type ConsoleKind } from '@/environment';

interface RedirectState { from?: string; notAllowed?: boolean; goTo?: ConsoleKind }

/** Where the other console is, as a link: the full address, so it reads as a place (the host is the part people remember). */
const ConsoleLink: React.FC<{ kind: ConsoleKind; testid: string }> = ({ kind, testid }) => {
    const url = config.consoles[kind];
    return <a href={`${url}/login`} data-testid={testid}>{url.replace(/^https?:\/\//, '')}</a>;
};

// The console's door (PLAN §2.5), by the build (task 75): klub is for a club's board, admin is ours. Who
// may in is AuthProvider.login's decision; this screen only asks and shows its answer -- with the way to
// the other console when the account belongs there.
export const LoginScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { login, logout, isAuthenticated } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [goTo, setGoTo] = useState<ConsoleKind | null>(null);
    const [appOnly, setAppOnly] = useState(false);
    const [busy, setBusy] = useState(false);

    const state = location.state as RedirectState | null;
    // Where the gate bounced them from, so a deep link survives signing in.
    const from = state?.from;
    // A stored session this console does not take (a role taken away; on admin, a board's session from before the split):
    // RequireConsole sends it here; sign it out and say why.
    const notAllowed = state?.notAllowed === true;
    React.useEffect(() => {
        if (notAllowed && isAuthenticated) {
            const ours = state?.goTo === 'staff';
            logout();
            setError(IS_KLUB ? t(ours ? 'klubBrand.oursGoAdmin' : 'shell.notAllowed') : t('staffBrand.onlyOurs'));
            setGoTo(state?.goTo ?? null);
        }
    }, [notAllowed, isAuthenticated, logout, t, state?.goTo]);

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;

        setError(null);
        setGoTo(null);
        setAppOnly(false);
        setBusy(true);
        // The gate lives in AuthProvider.login: valid credentials on an account that
        // may not use this console come back as success:false with an explanation
        // (already in the console's language), and where it belongs.
        const result = await login(email, password);
        setBusy(false);

        if (result.success) {
            // '/' picks the person's own first screen (navigation/menu.ts landingPath).
            navigate(from && from !== '/login' ? from : '/', { replace: true });
        } else {
            setError(result.error ?? t('login.failed'));
            setGoTo(result.goTo ?? null);
            setAppOnly(result.appOnly === true);
        }
    };

    return (
        <div className="centered">
            <div className="authcard" data-testid={IS_KLUB ? 'login-klub' : 'login-staff'}>
                <div className="authcard__head">
                    <span className="sidebar__mark" aria-hidden="true">NT</span>
                    <h1 className="authcard__title">{t(IS_KLUB ? 'klubBrand.title' : 'staffBrand.title')}</h1>
                    <p className="authcard__sub">{t(IS_KLUB ? 'klubBrand.login' : 'staffBrand.login')}</p>
                </div>

                {error ? (
                    <div data-testid="login-error">
                        <Notice kind={appOnly || goTo ? 'warning' : 'error'}>
                            {appOnly ? <strong>{t('appOnly.title')}. </strong> : null}
                            {error}
                            {appOnly ? <> {t('appOnly.where')}</> : null}
                            {goTo ? <> <ConsoleLink kind={goTo} testid={`login-goto-${goTo}`} /></> : null}
                        </Notice>
                    </div>
                ) : null}

                <form className="authcard__form" onSubmit={onSubmit}>
                    <Field label={t('login.email')} htmlFor="login-email">
                        <input
                            id="login-email"
                            className="input"
                            type="email"
                            autoComplete="username"
                            autoFocus
                            required
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            disabled={busy}
                        />
                    </Field>

                    <Field label={t('login.password')} htmlFor="login-password">
                        <input
                            id="login-password"
                            className="input"
                            type="password"
                            autoComplete="current-password"
                            required
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            disabled={busy}
                        />
                    </Field>

                    <button className="btn btn--block" type="submit" disabled={busy || !email || !password}>
                        {busy ? t('login.signingIn') : t('login.signIn')}
                    </button>
                </form>

                <div className="authcard__links">
                    <Link to="/forgotpassword">{t('login.forgotPassword')}</Link>
                </div>

                {/* Ours only: a test phone not updated yet still opens admin from "Otvori konzolu", and a board member who
                    remembers the old address lands here. The way to klub is always on the page. */}
                {IS_KLUB ? null : (
                    <p className="authcard__sub" data-testid="login-klub-way">
                        {t('staffBrand.klubWay')} <ConsoleLink kind="klub" testid="login-klub-link" />
                    </p>
                )}

                <div className="authcard__foot">
                    v{APP_VERSION} · {config.name}
                </div>
            </div>
        </div>
    );
};
