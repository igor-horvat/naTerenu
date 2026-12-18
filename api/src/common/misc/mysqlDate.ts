/**
 * A Date as MySQL's 'YYYY-MM-DD HH:MM:SS' in the SERVER's local time — what NOW()
 * compares against in the session procs (UserSessions.ExpiresAt is local, like NOW()).
 */
export const toMysqlDateTime = (d: Date): string => {
    const p = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};
