/** Small helpers of the member screens (task 08): what the API sent, put into words. */

export const fullName = (p: { Name: string; Surname?: string | null }): string => `${p.Name} ${p.Surname ?? ''}`.trim();

/** 'YYYY-MM-DD…' -> the year, or null. */
export const birthYear = (birthDate: string | null | undefined): number | null => {
    const m = /^(\d{4})-\d{2}-\d{2}/.exec(String(birthDate ?? ''));
    return m ? Number(m[1]) : null;
};

/** Full years today, from a calendar day; null without one. */
export const ageOf = (birthDate: string | null | undefined, today: Date = new Date()): number | null => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(birthDate ?? ''));
    if (!m) return null;
    let age = today.getFullYear() - Number(m[1]);
    const month = today.getMonth() + 1;
    if (month < Number(m[2]) || (month === Number(m[2]) && today.getDate() < Number(m[3]))) age -= 1;
    return age >= 0 && age < 130 ? age : null;
};
