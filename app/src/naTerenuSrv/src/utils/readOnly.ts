/**
 * Read-only mode: every write button in the console goes inert.
 *
 * For the times somebody is driving this screen for an audience — a demo, training,
 * a screenshot for a ticket — where the risk is not malice but a hand landing on
 * "Turn maintenance on" while talking. It sits with the other guard rails ported from
 * busLineSrv: the environment banner and the confirmations in ActionButton.
 *
 * **It is a guard against accidents, not a permission.** The API knows nothing about
 * it: the same token still authorises the same writes, and anything that bypasses
 * `ActionButton` — a URL, a console fetch, another tab — is unaffected. A person who
 * must not be able to write needs an account that cannot, and there is no such tier;
 * that is a different feature and it is still not built.
 *
 * Per browser, like the sidebar's collapsed state. Deliberately NOT synced to the
 * account: it is a property of the sitting, not of the person.
 */
const KEY = 'naterenusrv_read_only';
const EVENT = 'bgsrv:read-only-changed';

export const isReadOnly = (): boolean => {
    try {
        return window.localStorage.getItem(KEY) === '1';
    } catch {
        // Private mode, blocked storage: fail OPEN. A console that silently refuses
        // every write because it could not read a preference is worse than one that
        // forgets the preference.
        return false;
    }
};

export const setReadOnly = (on: boolean): void => {
    try {
        if (on) window.localStorage.setItem(KEY, '1');
        else window.localStorage.removeItem(KEY);
    } catch { /* see above */ }
    window.dispatchEvent(new Event(EVENT));
};

/** Subscribes to changes, including from another tab. */
export const subscribeReadOnly = (fn: () => void): (() => void) => {
    const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn(); };
    window.addEventListener(EVENT, fn);
    window.addEventListener('storage', onStorage);
    return () => {
        window.removeEventListener(EVENT, fn);
        window.removeEventListener('storage', onStorage);
    };
};
