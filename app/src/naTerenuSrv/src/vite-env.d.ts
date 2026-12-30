/// <reference types="vite/client" />

// Injected by `define` in vite.config.ts (from package.json's version).
declare const __APP_VERSION__: string;

interface ImportMetaEnv {
    readonly VITE_APP_ENV?: 'coding' | 'code' | 'development' | 'dev' | 'production' | 'prod';
    /** Task 75: 'klub' = the clubs' console (klub.*); unset = ours (admin.*). Read ONLY by environment/console.ts. */
    readonly VITE_CONSOLE?: 'staff' | 'klub';
}

interface ImportMeta {
    readonly env: ImportMetaEnv;
}
