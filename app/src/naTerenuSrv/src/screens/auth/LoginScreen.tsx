import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuth } from '@/providers/AuthProvider';
import { Field, Notice } from '@/components/ui';
import { config, APP_VERSION } from '@/environment';

interface RedirectState { from?: string; notAllowed?: boolean }

// The console's door: our admin, and a club's board (PLAN §2.5). Who
// may in is AuthProvider.login's decision; this screen only asks and shows its answer.
export const LoginScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { login, logout, isAuthenticated } = useAuth();
    const navigate = useNavigate();
    const location = useLocation();

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    // Where the gate bounced them from, so a deep link survives signing in.
    const from = (location.state as RedirectState | null)?.from;
    // A stored session whose account no longer has a club role (a role taken away):
    // RequireConsole sends it here; sign it out and say why.
    const notAllowed = (location.state as RedirectState | null)?.notAllowed === true;
    React.useEffect(() => {
        if (notAllowed && isAuthenticated) {
            logout();
            setError(t('shell.notAllowed'));
        }
    }, [notAllowed, isAuthenticated, logout, t]);

    const onSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (busy) return;

        setError(null);
        setBusy(true);
        // The gate lives in AuthProvider.login: valid credentials on an account that
        // may not use the console come back as success:false with an explanation
        // (already in the console's language), so there is nothing extra to check here.
        const result = await login(email, password);
        setBusy(false);

        if (result.success) {
            // '/' picks the person's own first screen (navigation/menu.ts landingPath).
            navigate(from && from !== '/login' ? from : '/', { replace: true });
        } else {
            setError(result.error ?? t('login.failed'));
        }
    };

    return (
        <div className="centered">
            <div className="authcard">
                <div className="authcard__head">
                    <span className="sidebar__mark" aria-hidden="true">NT</span>
                    <h1 className="authcard__title">Na Terenu</h1>
                    <p className="authcard__sub">{t('login.subtitle')}</p>
                </div>

                {error ? <Notice kind="error">{error}</Notice> : null}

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

                <div className="authcard__foot">
                    v{APP_VERSION} · {config.name}
                </div>
            </div>
        </div>
    );
};
