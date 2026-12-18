// Moves the app onto the UIScene lifecycle (a SceneDelegate creates the window).
//
// WHY: an app built with the iOS 27 SDK (Xcode 27) that has no UIScene manifest is
// KILLED AT LAUNCH on iOS 27 -- SIGTRAP in
// _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption, before any of our
// code or JS runs. iOS 26 only logged "UIScene lifecycle will soon be required".
// Expo's AppDelegate template (SDK 55, and still SDK 57 -- checked 2026-10-28) creates
// the window in application(_:didFinishLaunchingWithOptions:), the pre-scene way. Found
// 2026-10-10, the first local build onto an iOS 27 iPhone. (busLine does not hit it
// yet because EAS builds it with an older SDK.)
//
// What this does, at prebuild:
//   1. Info.plist: UIApplicationSceneManifest, one scene, SceneDelegate.
//   2. AppDelegate.swift: didFinishLaunching keeps the React Native factory but no
//      longer makes a window; it stores launchOptions for the scene.
//   3. Appends class SceneDelegate to AppDelegate.swift (same file, so nothing has
//      to be added to the Xcode project): makes the window on the scene, starts
//      React Native in it, and forwards URLs / universal links to the AppDelegate's
//      existing handlers -- with scenes iOS stops calling application(_:open:) and
//      application(_:continue:) on the app delegate.
//
// FAILS THE PREBUILD if the AppDelegate template is not the one it knows: a silent
// no-op here is an app that dies on launch. Remove this plugin once the Expo SDK's
// own template adopts scenes (check ios/<name>/AppDelegate.swift after an upgrade).
const { withInfoPlist, withAppDelegate } = require('@expo/config-plugins');

const MARKER = '// naTerenu: scene lifecycle (plugins/withSceneLifecycle.js)';

const WINDOW_BLOCK = `#if os(iOS) || os(tvOS)
    window = UIWindow(frame: UIScreen.main.bounds)
    factory.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
#endif`;

const WINDOW_REPLACEMENT = `    ${MARKER}
    // The window is made by SceneDelegate, on the scene; it starts React Native there.
    self.launchOptions = launchOptions`;

const PROPS_ANCHOR = '  var reactNativeFactory: RCTReactNativeFactory?\n';

const SCENE_DELEGATE = `
${MARKER}
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate = UIApplication.shared.delegate as? AppDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window

    // A cold start from a link: with scenes it arrives here, not in launchOptions.
    var launchOptions = appDelegate.launchOptions ?? [:]
    if let url = connectionOptions.urlContexts.first?.url {
      launchOptions[.url] = url
    }
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)

    if let activity = connectionOptions.userActivities.first {
      _ = appDelegate.application(UIApplication.shared, continue: activity, restorationHandler: { _ in })
    }
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    for context in URLContexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
      if let source = context.options.sourceApplication { options[.sourceApplication] = source }
      _ = appDelegate.application(UIApplication.shared, open: context.url, options: options)
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    guard let appDelegate = UIApplication.shared.delegate as? AppDelegate else { return }
    _ = appDelegate.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }
}
`;

const withSceneManifest = (config) =>
    withInfoPlist(config, (cfg) => {
        cfg.modResults.UIApplicationSceneManifest = {
            UIApplicationSupportsMultipleScenes: false,
            UISceneConfigurations: {
                UIWindowSceneSessionRoleApplication: [
                    {
                        UISceneConfigurationName: 'Default Configuration',
                        UISceneDelegateClassName: '$(PRODUCT_MODULE_NAME).SceneDelegate',
                    },
                ],
            },
        };
        return cfg;
    });

const withSceneDelegate = (config) =>
    withAppDelegate(config, (cfg) => {
        if (cfg.modResults.language !== 'swift') {
            throw new Error('withSceneLifecycle: expected a Swift AppDelegate');
        }
        let src = cfg.modResults.contents;
        if (src.includes(MARKER)) return cfg;

        if (!src.includes(WINDOW_BLOCK) || !src.includes(PROPS_ANCHOR)) {
            throw new Error(
                'withSceneLifecycle: AppDelegate.swift is not the Expo SDK 55 / 57 template this plugin '
                + 'patches. Without the scene lifecycle the app dies at launch on iOS 27 -- update '
                + 'plugins/withSceneLifecycle.js for the new template (or drop it if the template '
                + 'already has a SceneDelegate).',
            );
        }
        src = src.replace(WINDOW_BLOCK, WINDOW_REPLACEMENT);
        src = src.replace(
            PROPS_ANCHOR,
            `${PROPS_ANCHOR}  var launchOptions: [UIApplication.LaunchOptionsKey: Any]?\n`,
        );
        src = `${src.trimEnd()}\n${SCENE_DELEGATE}`;
        cfg.modResults.contents = src;
        return cfg;
    });

module.exports = function withSceneLifecycle(config) {
    return withSceneDelegate(withSceneManifest(config));
};
