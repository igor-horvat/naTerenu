import React from 'react';
import { Link } from 'react-router-dom';
import { BRAND_MARK, BRAND_NAME } from '@/site';

/**
 * The name with a PLACEHOLDER mark: the "NT" on green of the console's icon
 * (app/bin/GenerateIcons.sh) until the owner's real mark. Both come from src/site.ts.
 */
export const BrandMark: React.FC = () => (
    <Link className="brand" to="/">
        <span className="brand__mark" aria-hidden="true">{BRAND_MARK}</span>
        {BRAND_NAME}
    </Link>
);
