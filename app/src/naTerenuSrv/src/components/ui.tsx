import React, { type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { dateLocale } from '@/i18n';

// Small presentational pieces shared across screens. Styling lives in
// theme/global.css so these stay markup-only.

export const Card: React.FC<{ title?: string; children: ReactNode; className?: string }> = ({
    title, children, className,
}) => (
    <section className={`card${className ? ` ${className}` : ''}`}>
        {title ? <h2 className="card__title">{title}</h2> : null}
        {children}
    </section>
);

export const Stat: React.FC<{ label: string; value: ReactNode; hint?: string }> = ({ label, value, hint }) => (
    <div className="card">
        <div className="stat__label">{label}</div>
        <div className="stat__value">{value}</div>
        {hint ? <div className="stat__hint">{hint}</div> : null}
    </div>
);

export const Spinner: React.FC<{ label?: string }> = ({ label }) => {
    const { t } = useTranslation('srv');
    return (
        <div style={{ padding: 24, textAlign: 'center' }}>
            <div className="spinner" role="status" aria-label={label ?? t('common.loading')} />
            {label ? <div className="stat__hint" style={{ marginTop: 10 }}>{label}</div> : null}
        </div>
    );
};

type NoticeKind = 'error' | 'warning' | 'success' | 'info';

export const Notice: React.FC<{ kind: NoticeKind; children: ReactNode }> = ({ kind, children }) => (
    <div className={`notice notice--${kind}`} role={kind === 'error' ? 'alert' : 'status'}>
        {children}
    </div>
);

export const EmptyState: React.FC<{ children: ReactNode }> = ({ children }) => (
    <div className="empty">{children}</div>
);

export type BadgeTone = 'success' | 'danger' | 'warning' | 'primary' | 'indigo' | 'neutral';

export const Badge: React.FC<{ tone: BadgeTone; children: ReactNode; title?: string }> = ({
    tone, children, title,
}) => (
    <span className={`badge badge--${tone}`} title={title}>{children}</span>
);

export const Field: React.FC<{
    label: string;
    htmlFor: string;
    children: ReactNode;
}> = ({ label, htmlFor, children }) => (
    <div className="field">
        <label className="field__label" htmlFor={htmlFor}>{label}</label>
        {children}
    </div>
);

// A row in the `kv` definition grid. Both detail screens are mostly these, and
// writing the two spans by hand every time is how one of them ends up with the
// wrong class.
export const KV: React.FC<{ label: string; children: ReactNode; title?: string }> = ({
    label, children, title,
}) => (
    <>
        <span className="kv__k" title={title}>{label}</span>
        <span className="kv__v">{children}</span>
    </>
);

// A titled block inside a detail screen: heading, optional count, optional
// right-hand tools, then whatever the caller renders.
export const Panel: React.FC<{
    title: string;
    count?: number;
    hint?: string;
    actions?: ReactNode;
    children: ReactNode;
}> = ({ title, count, hint, actions, children }) => (
    <section className="panel">
        <div className="panel__head">
            <h2 className="panel__title">
                {title}
                {count != null ? <span className="panel__count">{count}</span> : null}
            </h2>
            {actions ? <div className="panel__actions">{actions}</div> : null}
        </div>
        {hint ? <div className="panel__hint">{hint}</div> : null}
        {children}
    </section>
);

// Read-only JSON, for the audit trail's Details and the raw settings blob. Pretty
// -printed and scrollable in its own box so a long object cannot widen the page.
export const JsonBlock: React.FC<{ value: unknown }> = ({ value }) => {
    if (value == null) return <span className="table__muted">—</span>;
    let text: string;
    try {
        text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    } catch {
        // Circular or otherwise unserialisable: say so rather than crashing a screen
        // whose whole job is to show what is there.
        text = String(value);
    }
    return <pre className="jsonblock">{text}</pre>;
};

// Yes/no rendered as a badge — settings and flag columns are full of these.
export const BoolBadge: React.FC<{ value: unknown; on?: string; off?: string }> = ({
    value, on, off,
}) => {
    const { t } = useTranslation('srv');
    const truthy = value === 1 || value === '1' || value === true;
    return truthy
        ? <Badge tone="success">{on ?? t('common.on')}</Badge>
        : <Badge tone="neutral">{off ?? t('common.off')}</Badge>;
};

// ── shared formatters ───────────────────────────────────────────────────────
// The API returns MySQL DATETIME values, which arrive as ISO strings over JSON. The
// console's language picks the locale (hr-HR or en-GB: day first, 24 h) at call time.

export const formatDate = (value: unknown): string => {
    if (!value) return '—';
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return '—';
    // The API seeds "never" dates as 1970-01-01; showing the epoch is noise.
    if (d.getFullYear() <= 1970) return '—';
    return d.toLocaleDateString(dateLocale(), { year: 'numeric', month: 'short', day: '2-digit' });
};

export const formatDateTime = (value: unknown): string => {
    if (!value) return '—';
    const d = new Date(String(value));
    if (Number.isNaN(d.getTime())) return '—';
    if (d.getFullYear() <= 1970) return '—';
    return d.toLocaleString(dateLocale(), {
        year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit',
    });
};

/** A count as the console's language writes it (1.234 or 1,234); '—' for nothing numeric. */
export const formatNumber = (value: unknown): string => {
    const n = Number(value ?? 0);
    return Number.isFinite(n) ? n.toLocaleString(dateLocale()) : '—';
};

export const dash = (value: unknown): ReactNode => {
    const s = value == null ? '' : String(value).trim();
    return s.length ? s : <span className="table__muted">—</span>;
};
