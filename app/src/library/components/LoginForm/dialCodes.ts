export interface DialCode {
    code: string;   // ISO 3166-1 alpha-2
    name: string;
    dial: string;   // E.164 prefix, e.g. "+385"
    flag: string;   // emoji flag
}

export const DIAL_CODES: DialCode[] = [
    // Neighbours / common first
    { code: 'HR', name: 'Croatia',            dial: '+385', flag: '🇭🇷' },
    { code: 'BA', name: 'Bosnia & Herzegovina',dial: '+387', flag: '🇧🇦' },
    { code: 'RS', name: 'Serbia',             dial: '+381', flag: '🇷🇸' },
    { code: 'SI', name: 'Slovenia',           dial: '+386', flag: '🇸🇮' },
    { code: 'AT', name: 'Austria',            dial: '+43',  flag: '🇦🇹' },
    { code: 'DE', name: 'Germany',            dial: '+49',  flag: '🇩🇪' },
    // Rest of Europe
    { code: 'AL', name: 'Albania',            dial: '+355', flag: '🇦🇱' },
    { code: 'BE', name: 'Belgium',            dial: '+32',  flag: '🇧🇪' },
    { code: 'BG', name: 'Bulgaria',           dial: '+359', flag: '🇧🇬' },
    { code: 'CH', name: 'Switzerland',        dial: '+41',  flag: '🇨🇭' },
    { code: 'CZ', name: 'Czech Republic',     dial: '+420', flag: '🇨🇿' },
    { code: 'DK', name: 'Denmark',            dial: '+45',  flag: '🇩🇰' },
    { code: 'EE', name: 'Estonia',            dial: '+372', flag: '🇪🇪' },
    { code: 'ES', name: 'Spain',              dial: '+34',  flag: '🇪🇸' },
    { code: 'FI', name: 'Finland',            dial: '+358', flag: '🇫🇮' },
    { code: 'FR', name: 'France',             dial: '+33',  flag: '🇫🇷' },
    { code: 'GB', name: 'United Kingdom',     dial: '+44',  flag: '🇬🇧' },
    { code: 'GR', name: 'Greece',             dial: '+30',  flag: '🇬🇷' },
    { code: 'HU', name: 'Hungary',            dial: '+36',  flag: '🇭🇺' },
    { code: 'IE', name: 'Ireland',            dial: '+353', flag: '🇮🇪' },
    { code: 'IT', name: 'Italy',              dial: '+39',  flag: '🇮🇹' },
    { code: 'LT', name: 'Lithuania',          dial: '+370', flag: '🇱🇹' },
    { code: 'LU', name: 'Luxembourg',         dial: '+352', flag: '🇱🇺' },
    { code: 'LV', name: 'Latvia',             dial: '+371', flag: '🇱🇻' },
    { code: 'ME', name: 'Montenegro',         dial: '+382', flag: '🇲🇪' },
    { code: 'MK', name: 'North Macedonia',    dial: '+389', flag: '🇲🇰' },
    { code: 'MT', name: 'Malta',              dial: '+356', flag: '🇲🇹' },
    { code: 'NL', name: 'Netherlands',        dial: '+31',  flag: '🇳🇱' },
    { code: 'NO', name: 'Norway',             dial: '+47',  flag: '🇳🇴' },
    { code: 'PL', name: 'Poland',             dial: '+48',  flag: '🇵🇱' },
    { code: 'PT', name: 'Portugal',           dial: '+351', flag: '🇵🇹' },
    { code: 'RO', name: 'Romania',            dial: '+40',  flag: '🇷🇴' },
    { code: 'RU', name: 'Russia',             dial: '+7',   flag: '🇷🇺' },
    { code: 'SE', name: 'Sweden',             dial: '+46',  flag: '🇸🇪' },
    { code: 'SK', name: 'Slovakia',           dial: '+421', flag: '🇸🇰' },
    { code: 'TR', name: 'Turkey',             dial: '+90',  flag: '🇹🇷' },
    { code: 'UA', name: 'Ukraine',            dial: '+380', flag: '🇺🇦' },
    { code: 'XK', name: 'Kosovo',             dial: '+383', flag: '🇽🇰' },
    // Rest of world
    { code: 'AU', name: 'Australia',          dial: '+61',  flag: '🇦🇺' },
    { code: 'BR', name: 'Brazil',             dial: '+55',  flag: '🇧🇷' },
    { code: 'CA', name: 'Canada',             dial: '+1',   flag: '🇨🇦' },
    { code: 'CN', name: 'China',              dial: '+86',  flag: '🇨🇳' },
    { code: 'IN', name: 'India',              dial: '+91',  flag: '🇮🇳' },
    { code: 'JP', name: 'Japan',              dial: '+81',  flag: '🇯🇵' },
    { code: 'KR', name: 'South Korea',        dial: '+82',  flag: '🇰🇷' },
    { code: 'MX', name: 'Mexico',             dial: '+52',  flag: '🇲🇽' },
    { code: 'NG', name: 'Nigeria',            dial: '+234', flag: '🇳🇬' },
    { code: 'SA', name: 'Saudi Arabia',       dial: '+966', flag: '🇸🇦' },
    { code: 'US', name: 'United States',      dial: '+1',   flag: '🇺🇸' },
    { code: 'ZA', name: 'South Africa',       dial: '+27',  flag: '🇿🇦' },
];
