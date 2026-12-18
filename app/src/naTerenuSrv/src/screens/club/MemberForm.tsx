import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ApiResponse } from '@library/types';
import type { ClubGroup } from '@library/services/clubsService';
import { isValidOib } from '@library/services/clubRequestsService';
import {
    CONTACT_RELATIONS, MAX_MEMBER_CONTACTS, MEMBER_CATEGORIES,
    type ContactRelation, type MemberCategory, type MemberContact, type MemberDetail, type MemberInput, type MemberSaved,
} from '@library/services/membersService';
import { Field, Notice } from '@/components/ui';
import { isReadOnly } from '@/utils/readOnly';
import { dayOf } from './clubUi';
import { CATEGORY_KEY, RELATION_KEY, today } from './membersUi';

/**
 * A member record's form (PLAN §4.1 step 7; task 08): a NEW member (with an optional own member number and the
 * groups) or a change of one. Only the name is required: missing data blocks nothing, the list counts it. The OIB's
 * check digit is checked here before the call and again by the API, which then encrypts it.
 *
 * A change sends the OIB only when it was touched (absent = keep; '' = none) and the contacts only when they were
 * (absent = keep; a list = the whole new list).
 */
interface ContactForm { name: string; relation: ContactRelation; email: string; phone: string; payer: boolean }
interface Props {
    /** The record to change; absent = a new member. */
    member?: MemberDetail;
    contacts?: MemberContact[];
    /** A new member: the current season's active groups to choose from. */
    groups?: ClubGroup[];
    save: (input: MemberInput) => Promise<ApiResponse<MemberSaved>>;
    onSaved: (saved: MemberSaved) => void;
    onCancel: () => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9 ()/-]{6,20}$/;

const contactForms = (list: MemberContact[] | undefined): ContactForm[] =>
    (list ?? []).map((c) => ({ name: c.Name, relation: c.Relation, email: c.Email ?? '', phone: c.Phone ?? '', payer: Number(c.IsPayer ?? 0) === 1 }));

export const MemberForm: React.FC<Props> = ({ member, contacts, groups, save, onSaved, onCancel }) => {
    const { t } = useTranslation('srv');
    const isNew = !member;
    const oibWas = member?.Oib ?? '';
    const [f, setF] = useState({
        name: member?.Name ?? '', surname: member?.Surname ?? '', oib: oibWas, birth: dayOf(member?.BirthDate), sex: member?.Sex ?? '',
        address: member?.Address ?? '', postal: member?.PostalCode ?? '', city: member?.City ?? '',
        joined: isNew ? today() : dayOf(member?.JoinedDate), category: (member?.Category ?? 'active') as MemberCategory,
        memberNo: '', note: member?.Note ?? '',
    });
    const [groupIDs, setGroupIDs] = useState<number[]>([]);
    const [people, setPeople] = useState<ContactForm[]>(() => contactForms(contacts));
    const [peopleWere] = useState(() => JSON.stringify(contactForms(contacts)));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const set = (patch: Partial<typeof f>) => setF((v) => ({ ...v, ...patch }));
    const setPerson = (i: number, patch: Partial<ContactForm>) => setPeople((list) => list.map((c, n) => (n === i ? { ...c, ...patch } : c)));

    const oib = f.oib.trim();
    const day = today();
    const bad = !f.name.trim() ? t('members.form.badName')
        : oib && !isValidOib(oib) ? t('members.form.badOib')
            : (f.birth && f.birth > day) || (f.joined && f.joined > day) ? t('members.form.badFuture')
                : f.birth && f.joined && f.joined < f.birth ? t('members.form.badJoined')
                    : f.memberNo && !/^\d{1,9}$/.test(f.memberNo.trim()) ? t('members.form.badMemberNo')
                        : people.some((c) => !c.name.trim()) ? t('members.form.badContactName')
                            : people.some((c) => (c.email.trim() && !EMAIL_RE.test(c.email.trim())) || (c.phone.trim() && !PHONE_RE.test(c.phone.trim())))
                                ? t('members.form.badContact') : null;

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (bad || busy || isReadOnly()) return;
        const input: MemberInput = {
            Name: f.name.trim(), Surname: f.surname.trim(), BirthDate: f.birth || null, Sex: f.sex as '' | 'm' | 'f',
            Address: f.address.trim(), PostalCode: f.postal.trim(), City: f.city.trim(), JoinedDate: f.joined || null,
            Category: f.category, Note: f.note.trim(),
        };
        if (isNew) {
            if (oib) input.Oib = oib;
            if (f.memberNo.trim()) input.MemberNo = Number(f.memberNo.trim());
            if (groupIDs.length) input.GroupIDs = groupIDs;
        } else if (oib !== oibWas) {
            // An OIB that could not be read arrives as none: an empty box then keeps what is stored.
            if (oib || Number(member?.OibUnreadable ?? 0) !== 1) input.Oib = oib;
        }
        if (isNew ? people.length > 0 : JSON.stringify(people) !== peopleWere) {
            input.Contacts = people.map((c) => ({
                Name: c.name.trim(), Relation: c.relation, Email: c.email.trim() || undefined, Phone: c.phone.trim() || undefined,
                IsPayer: (c.payer ? 1 : 0) as 0 | 1,
            }));
        }
        setBusy(true);
        setError(null);
        const r = await save(input);
        setBusy(false);
        if (r.success && r.data) onSaved(r.data); else setError(r.error ?? t('common.error'));
    };

    return (
        <form onSubmit={submit} className="formstack" data-testid="member-form" noValidate>
            {error ? <Notice kind="error">{error}</Notice> : null}
            <div className="formgrid">
                <Field label={t('members.form.name')} htmlFor="mf-name">
                    <input id="mf-name" className="input" maxLength={50} value={f.name} onChange={(e) => set({ name: e.target.value })} />
                </Field>
                <Field label={t('members.form.surname')} htmlFor="mf-surname">
                    <input id="mf-surname" className="input" maxLength={50} value={f.surname} onChange={(e) => set({ surname: e.target.value })} />
                </Field>
                <Field label="OIB" htmlFor="mf-oib">
                    <input id="mf-oib" className="input mono" inputMode="numeric" maxLength={11} autoComplete="off" value={f.oib}
                        onChange={(e) => set({ oib: e.target.value.replace(/\D/g, '') })} />
                </Field>
                <Field label={t('members.form.birthDate')} htmlFor="mf-birth">
                    <input id="mf-birth" className="input" type="date" max={day} value={f.birth} onChange={(e) => set({ birth: e.target.value })} />
                </Field>
                <Field label={t('members.form.sex')} htmlFor="mf-sex">
                    <select id="mf-sex" className="input input--select" value={f.sex} onChange={(e) => set({ sex: e.target.value })}>
                        <option value="">—</option>
                        <option value="m">{t('members.sex.m')}</option>
                        <option value="f">{t('members.sex.f')}</option>
                    </select>
                </Field>
                <Field label={t('members.form.category')} htmlFor="mf-category">
                    <select id="mf-category" className="input input--select" value={f.category} onChange={(e) => set({ category: e.target.value as MemberCategory })}>
                        {MEMBER_CATEGORIES.map((c) => <option key={c} value={c}>{t(CATEGORY_KEY[c])}</option>)}
                    </select>
                </Field>
                <Field label={t('members.form.address')} htmlFor="mf-address">
                    <input id="mf-address" className="input" maxLength={200} value={f.address} onChange={(e) => set({ address: e.target.value })} />
                </Field>
                <Field label={t('members.form.postalCode')} htmlFor="mf-postal">
                    <input id="mf-postal" className="input" maxLength={10} value={f.postal} onChange={(e) => set({ postal: e.target.value })} />
                </Field>
                <Field label={t('members.form.city')} htmlFor="mf-city">
                    <input id="mf-city" className="input" maxLength={80} value={f.city} onChange={(e) => set({ city: e.target.value })} />
                </Field>
                <Field label={t('members.form.joinedDate')} htmlFor="mf-joined">
                    <input id="mf-joined" className="input" type="date" max={day} value={f.joined} onChange={(e) => set({ joined: e.target.value })} />
                </Field>
                {isNew ? (
                    <Field label={t('members.form.memberNo')} htmlFor="mf-no">
                        <input id="mf-no" className="input" inputMode="numeric" maxLength={9} placeholder={t('members.form.memberNoAuto')} value={f.memberNo}
                            onChange={(e) => set({ memberNo: e.target.value.replace(/\D/g, '') })} />
                    </Field>
                ) : null}
            </div>
            {!isNew && Number(member?.OibUnreadable ?? 0) === 1 ? <Notice kind="warning">{t('members.form.oibUnreadable')}</Notice> : null}

            {isNew ? (
                <Field label={t('members.form.groups')} htmlFor="mf-groups">
                    {(groups ?? []).length === 0 ? <p className="panel__hint">{t('members.form.noGroups')}</p> : (
                        <div className="chips" role="group" aria-label={t('members.form.groups')} data-testid="mf-groups">
                            {(groups ?? []).map((g) => {
                                const on = groupIDs.includes(g.GroupID);
                                return (
                                    <button key={g.GroupID} type="button" className={`chip${on ? ' chip--on' : ''}`} aria-pressed={on}
                                        onClick={() => setGroupIDs(on ? groupIDs.filter((id) => id !== g.GroupID) : [...groupIDs, g.GroupID])}>
                                        {g.Name}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </Field>
            ) : null}

            <Field label={t('members.form.note')} htmlFor="mf-note">
                <textarea id="mf-note" className="input" rows={2} maxLength={1000} value={f.note} onChange={(e) => set({ note: e.target.value })} />
            </Field>

            <h3 className="panel__subtitle">{t('members.form.contacts')}</h3>
            <p className="panel__hint">{t('members.form.contactsHint', { n: MAX_MEMBER_CONTACTS })}</p>
            {people.map((c, i) => (
                // The row's place is its identity: rows are only added at the end or removed.
                <div className="formrow" key={i} data-testid={`mf-contact-${String(i)}`}>
                    <input className="input" maxLength={100} placeholder={t('members.form.contactName')} aria-label={t('members.form.contactName')}
                        value={c.name} onChange={(e) => setPerson(i, { name: e.target.value })} />
                    <select className="input input--select" style={{ flex: '0 1 150px' }} aria-label={t('members.form.relation')} value={c.relation}
                        onChange={(e) => setPerson(i, { relation: e.target.value as ContactRelation })}>
                        {CONTACT_RELATIONS.map((r) => <option key={r} value={r}>{t(RELATION_KEY[r])}</option>)}
                    </select>
                    <input className="input" type="email" maxLength={100} placeholder={t('common.email')} aria-label={t('common.email')}
                        value={c.email} onChange={(e) => setPerson(i, { email: e.target.value })} />
                    <input className="input" type="tel" maxLength={20} placeholder={t('members.form.phone')} aria-label={t('members.form.phone')}
                        value={c.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} />
                    <label className="checkline" title={t('members.form.payerHint')}>
                        <input type="checkbox" checked={c.payer} onChange={(e) => setPerson(i, { payer: e.target.checked })} /> {t('members.form.payer')}
                    </label>
                    <button type="button" className="btn btn--ghost btn--danger" onClick={() => setPeople(people.filter((_, n) => n !== i))}>{t('common.remove')}</button>
                </div>
            ))}
            {people.length < MAX_MEMBER_CONTACTS ? (
                <div className="actionrow">
                    <button type="button" className="btn btn--ghost" data-testid="mf-contact-add"
                        onClick={() => setPeople([...people, { name: '', relation: 'mother', email: '', phone: '', payer: people.length === 0 }])}>
                        {t('members.form.contactAdd')}
                    </button>
                </div>
            ) : null}

            {bad ? <p className="panel__hint" data-testid="member-form-bad">{bad}</p> : null}
            <div className="actionrow">
                <button type="submit" className="btn" data-testid="member-save" disabled={Boolean(bad) || busy || isReadOnly()}>
                    {busy ? t('common.loading') : isNew ? t('members.form.create') : t('common.save')}
                </button>
                <button type="button" className="btn btn--ghost" onClick={onCancel}>{t('common.cancel')}</button>
            </div>
        </form>
    );
};
