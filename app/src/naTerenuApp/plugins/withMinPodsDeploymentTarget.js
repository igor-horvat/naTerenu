// Raises every CocoaPods target's iOS deployment target to a floor.
//
// WHY: Xcode 27 refuses to build any target below iOS 15.0 ("the range of
// supported deployment target versions is 15.0 to 27.0.x"), and two pods this app
// depends on still declare older ones -- RNCAsyncStorage's resource bundle (13.4)
// and RNSVG's filters target (12.4). One such target fails the WHOLE workspace
// build, so every iOS build on an up-to-date Mac stopped (found 2026-10-10 while
// compiling the expo-iap store billing).
//
// A plugin rather than a Podfile edit: ios/ is generated (`expo prebuild --clean`
// deletes it), so a hand edit would vanish on the next prebuild. The snippet is
// appended inside the existing post_install block, after react_native_post_install,
// and only RAISES a lower value -- a pod that already asks for more keeps it.
const { withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const MARKER = '# naTerenu: min pods deployment target';

module.exports = function withMinPodsDeploymentTarget(config, { floor = '15.1' } = {}) {
    return withDangerousMod(config, ['ios', async (cfg) => {
        const podfile = path.join(cfg.modRequest.platformProjectRoot, 'Podfile');
        let src = fs.readFileSync(podfile, 'utf8');
        if (src.includes(MARKER)) return cfg;

        const snippet = [
            `    ${MARKER}`,
            '    installer.pods_project.targets.each do |t|',
            '      t.build_configurations.each do |c|',
            "        current = c.build_settings['IPHONEOS_DEPLOYMENT_TARGET']",
            `        if current.nil? || Gem::Version.new(current) < Gem::Version.new('${floor}')`,
            `          c.build_settings['IPHONEOS_DEPLOYMENT_TARGET'] = '${floor}'`,
            '        end',
            '      end',
            '    end',
        ].join('\n');

        // Insert right after the react_native_post_install(...) call inside post_install.
        const re = /(post_install do \|installer\|[\s\S]*?react_native_post_install\([\s\S]*?\n\s*\)\n)/;
        if (!re.test(src)) {
            throw new Error('withMinPodsDeploymentTarget: post_install / react_native_post_install not found in the Podfile');
        }
        src = src.replace(re, `$1${snippet}\n`);
        fs.writeFileSync(podfile, src);
        return cfg;
    }]);
};
