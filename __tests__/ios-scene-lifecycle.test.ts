import fs from 'fs';
import path from 'path';

// iOS 27 refuses to launch an app built with the iOS 27 SDK that has not
// adopted the UIScene life cycle (UIKit traps in
// `__UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption`). Builds
// 33/34 crashed on open on a real iPhone for this; the simulator (iOS 26) did
// not show it. Both halves must stay: the manifest and the delegate class.
const root = path.join(__dirname, '..');
const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');

describe('iOS UIScene life cycle', () => {
  it('declares a scene manifest pointing at SceneDelegate and the Main storyboard', () => {
    const plist = read('ios/App/App/Info.plist');
    expect(plist).toContain('<key>UIApplicationSceneManifest</key>');
    expect(plist).toContain('<string>$(PRODUCT_MODULE_NAME).SceneDelegate</string>');
    expect(plist).toMatch(/<key>UISceneStoryboardFile<\/key>\s*<string>Main<\/string>/);
  });

  it('has a SceneDelegate that keeps the window and forwards links to Capacitor', () => {
    const swift = read('ios/App/App/AppDelegate.swift');
    expect(swift).toContain('class SceneDelegate: UIResponder, UIWindowSceneDelegate');
    expect(swift).toContain('openURLContexts');
    expect(swift).toContain('continue userActivity: NSUserActivity');
    expect(swift).toContain('(UIApplication.shared.delegate as? AppDelegate)?.window = window');
  });
});
