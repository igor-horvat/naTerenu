const crypto = require('crypto');
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

// Get the workspace root (two levels up from this file)
const projectRoot = __dirname;
// projectRoot is: src/naTerenuApp
// Going up one levels: src (where library is)
const workspaceRoot = path.resolve(projectRoot, '..');
// library is at: src/library
const libraryPath = path.resolve(workspaceRoot, 'library');

// Configure Metro with the workspace root as the project root
const config = getDefaultConfig(projectRoot);

// An export (`expo export`, `eas update`, Xcode's Release bundle step) writes the EXPO_PUBLIC_*
// values into the code (babel-preset-expo inlines them), but Metro's cache key leaves them out: an
// export with other values got the old code from the cache (weAndMe, 2026-11-19: a `development`
// export right after a `coding` one had `EXPO_PUBLIC_APP_ENV: "coding"` in it, the LAN API in a
// bundle for the Dev build). Their hash in cacheVersion gives every set of values its own cache
// (task 36, as weAndMe's task 35 and myTasks 0.10.1). Hashed, so no value is ever in it.
// EXPO_PUBLIC_PROJECT_ROOT is Expo's own (this folder's path), left out so the key is the same
// whether or not Expo set it yet. The scripts' `--clear` stays (scripts/postWebExport.js checks
// the web bundle's API too); this covers an export run by hand or by Xcode.
const publicEnv = Object.keys(process.env)
    .filter((name) => name.startsWith('EXPO_PUBLIC_') && name !== 'EXPO_PUBLIC_PROJECT_ROOT')
    .sort()
    .map((name) => `${name}=${process.env[name]}`)
    .join('\n');
const envHash = crypto.createHash('sha256').update(publicEnv).digest('hex').slice(0, 16);
config.cacheVersion = `${config.cacheVersion || ''}-env-${envHash}`;

// Add support for web
config.resolver.platforms = ['ios', 'android', 'native', 'web'];

// Configure watchFolders to include the library directory and assets
const assetsPath = path.resolve(workspaceRoot, 'assets');
config.watchFolders = [libraryPath, assetsPath];

// Configure resolver to look for modules in the project's node_modules first
// This ensures React is resolved from a single location
config.resolver.nodeModulesPaths = [
    path.resolve(projectRoot, 'node_modules'),
];

// Force React and React Native to resolve from app's node_modules only
// This prevents multiple React instances which cause "Invalid hook call" errors
config.resolver.extraNodeModules = {
    'react': path.resolve(projectRoot, 'node_modules', 'react'),
    'react-native': path.resolve(projectRoot, 'node_modules', 'react-native'),
};

// Override resolveRequest to ensure React always comes from app's node_modules
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
    // Force React and React Native to always resolve from app's node_modules
    if (moduleName === 'react' || moduleName === 'react-native') {
        const appNodeModules = path.resolve(projectRoot, 'node_modules');
        const modulePath = path.join(appNodeModules, moduleName);
        try {
            // Try to resolve the main entry point
            const resolved = require.resolve(modulePath, { paths: [appNodeModules] });
            return {
                type: 'sourceFile',
                filePath: resolved,
            };
        } catch (e) {
            // If that fails, try resolving by name from app's node_modules
            try {
                const resolved = require.resolve(moduleName, { paths: [appNodeModules] });
                return {
                    type: 'sourceFile',
                    filePath: resolved,
                };
            } catch (e2) {
                // Fall through to default resolution
            }
        }
    }
    
    // Use default resolution for other modules
    if (originalResolveRequest) {
        return originalResolveRequest(context, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
};

// Configure for web bundling
config.transformer.getTransformOptions = async () => ({
    transform: {
        experimentalImportSupport: false,
        inlineRequires: true,
    },
});

// Fix for web platform URL parsing issue
// This fixes both HTTP requests and HMR WebSocket messages
// The entry point is package.json `main` (index.ts since task 34; it was
// node_modules/expo/AppEntry.js), read here so the two cannot drift apart.
const entryPath = `/${require('./package.json').main}`;
const originalRewriteRequestUrl = config.server?.rewriteRequestUrl;
config.server = {
    ...config.server,
    // Rewrite request URLs to ensure they always have a path component
    // This is called by the HMR server before parsing URLs
    rewriteRequestUrl: (url) => {
        // First, call the original rewriteRequestUrl if it exists (preserves Expo's behavior)
        let rewrittenUrl = originalRewriteRequestUrl ? originalRewriteRequestUrl(url) : url;
        
        // Skip if it's a native platform URL (exp://)
        if (rewrittenUrl.startsWith('exp://')) {
            return rewrittenUrl;
        }
        
        // Only fix empty path issue for WEB platform URLs that explicitly have platform=web
        // This prevents interfering with native app HTTP requests to Metro bundler
        const hasWebPlatform = rewrittenUrl.includes('platform=web');
        
        // Only apply fix if:
        // 1. URL explicitly has platform=web in query params, AND
        // 2. URL has an empty pathname
        if (hasWebPlatform) {
            try {
                const urlObj = new URL(rewrittenUrl);
                // If pathname is empty or just "/", add the actual entry point path
                if (!urlObj.pathname || urlObj.pathname === '/') {
                    // Use the actual entry point from package.json as the pathname
                    // This ensures Metro can resolve it properly
                    urlObj.pathname = entryPath;
                    return urlObj.toString();
                }
            } catch (e) {
                // If URL parsing fails, try to fix it manually
                // Only handle URLs that explicitly have platform=web
                if (rewrittenUrl && rewrittenUrl.includes('platform=web')) {
                    if (rewrittenUrl === '/?platform=web' || rewrittenUrl.match(/^\/\?.*platform=web/)) {
                        const queryString = rewrittenUrl.includes('?') ? rewrittenUrl.split('?')[1] : '';
                        return `http://localhost:8095${entryPath}?${queryString}`;
                    }
                    // Handle full URLs without path that have platform=web
                    if (rewrittenUrl.match(/^https?:\/\/[^\/]+\?.*platform=web/)) {
                        const [base, query] = rewrittenUrl.split('?');
                        return `${base}${entryPath}?${query}`;
                    }
                }
            }
        }
        
        return rewrittenUrl;
    },
    enhanceMiddleware: (middleware) => {
        return (req, res, next) => {
            // Fix empty path issue ONLY for web platform HTTP requests
            // Only modify URLs that explicitly have platform=web to avoid interfering with native apps
            if (req.url && req.url.includes('platform=web')) {
                // Handle various URL patterns that might have empty paths
                // Use the actual entry point from package.json
                if (req.url === '/?platform=web' || req.url === '/') {
                    req.url = `${entryPath}?platform=web`;
                } else if (req.url && req.url.startsWith('/?') && req.url.includes('platform=web') && !req.url.includes('/node_modules/')) {
                    // Handle URLs like "/?platform=web" by adding a path
                    const queryString = req.url.split('?')[1] || '';
                    req.url = `${entryPath}?${queryString}`;
                }
            }
            return middleware(req, res, next);
        };
    },
};

module.exports = config;
