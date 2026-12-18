import React, { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAdminService, type AdminActionRow, type AdminListQuery } from '@/services/adminService';
import { useAdminList } from '@/hooks/useAdminList';
import { Pager } from '@/components/DataTable';
import { useHeaderTools } from '@/components/AppShell';
import { AUDIT_TARGET_TYPES, AuditTable } from '@/components/AuditTable';
import { Notice } from '@/components/ui';
import { SavedFilters } from '@/components/SavedFilters';

// The audit trail: everything the admin console has done, newest first (ported from
// busLineSrv; it used to be a table at the foot of System).
//
// The filter comes from the URL rather than component state, so a target link in the
// table can hand over a scoped view and the result stays linkable — which is the whole
// point of an audit screen you might paste into a ticket.
//
// No text search: GET /admin/actions filters by target only (AdminActionsList has no
// search argument). busLine's screen has one; it needs the proc first.

/** '' = everything, then every TargetType the API writes (AuditTable's list). */
const TARGET_TYPES: readonly string[] = ['', ...AUDIT_TARGET_TYPES];

export const AuditScreen: React.FC = () => {
    const { t } = useTranslation('srv');
    const { actions } = useAdminService();
    const [params, setParams] = useSearchParams();

    const targetType = params.get('targetType') ?? '';
    const targetID = Number(params.get('targetID') ?? 0) || 0;

    const fetcher = useCallback(
        (query: AdminListQuery) => actions({ ...query, targetType, targetID }),
        // useAdminService returns a fresh object each render; the filter is the
        // only real dependency.
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [targetType, targetID],
    );

    const list = useAdminList<AdminActionRow>(fetcher);

    useHeaderTools(
        t('audit.title'),
        [
            { id: 'refresh', label: t('common.refresh'), icon: '⟳', onClick: list.refresh, disabled: list.loading },
        ],
        [list.loading, list.refresh, t],
        list.loading ? t('common.loading') : t('audit.count', { count: list.total }),
    );

    const setTargetType = (value: string) => {
        const next = new URLSearchParams(params);
        if (value) next.set('targetType', value); else next.delete('targetType');
        // A type change invalidates an id from the previous type.
        next.delete('targetID');
        setParams(next, { replace: true });
    };

    const clearTargetID = () => {
        const next = new URLSearchParams(params);
        next.delete('targetID');
        setParams(next, { replace: true });
    };

    /** The filter's label: a known type by its key, an unknown one (a pasted link) as it is. */
    const filterLabel = useCallback((type: string): string =>
        (TARGET_TYPES.includes(type) ? t(`audit.filter.${type || 'all'}`) : type), [t]);

    const scopeNote = useMemo(() => {
        if (!targetType) return null;
        if (targetID) {
            const target = TARGET_TYPES.includes(targetType) ? t(`auditTable.target.${targetType}`) : targetType;
            return t('audit.scopeOne', { target, id: targetID });
        }
        return t('audit.scopeType', { target: filterLabel(targetType) });
    }, [targetType, targetID, t, filterLabel]);

    return (
        <div className="page">
            <Notice kind="info">{t('audit.intro')}</Notice>

            <div className="tablebar">
                <select
                    className="input input--select"
                    value={targetType}
                    onChange={(e) => setTargetType(e.target.value)}
                    aria-label={t('audit.filterLabel')}
                >
                    {/* An unknown type from a pasted link still shows as selected. */}
                    {TARGET_TYPES.includes(targetType) ? null : (
                        <option value={targetType}>{targetType}</option>
                    )}
                    {TARGET_TYPES.map((type) => (
                        <option key={type || 'all'} value={type}>{filterLabel(type)}</option>
                    ))}
                </select>

                {targetID ? (
                    <button type="button" className="iconbtn" onClick={clearTargetID}>
                        #{targetID} ✕
                    </button>
                ) : null}

                <div className="header__spacer" />
                <Pager
                    total={list.total}
                    limit={list.limit}
                    offset={list.offset}
                    onOffsetChange={list.setOffset}
                    disabled={list.loading}
                />
                <SavedFilters />
            </div>

            {scopeNote ? <div className="panel__hint">{scopeNote}</div> : null}

            <AuditTable
                rows={list.rows}
                loading={list.loading}
                error={list.error}
                emptyMessage={targetType ? t('audit.emptyFiltered') : t('audit.empty')}
            />
        </div>
    );
};
