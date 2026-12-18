import AuthenticationServices
import Capacitor
import Security
import UIKit

// AUTH-GOOGLE — in-app Capacitor plugin, JS side in lib/auth/native-auth.ts.
// No third-party SDK: everything here is AuthenticationServices.
@objc(NativeAuthPlugin)
public class NativeAuthPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeAuthPlugin"
    public let jsName = "NativeAuth"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "openAuthSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "signInWithApple", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "savePassword", returnType: CAPPluginReturnPromise)
    ]

    private static let cancelled = "CANCELLED"

    // Strong references: both objects are released mid-flow otherwise.
    private var webSession: ASWebAuthenticationSession?
    private var appleFlow: AppleSignInFlow?

    private var anchor: ASPresentationAnchor? {
        bridge?.viewController?.view.window
    }

    // MARK: - Google (any OAuth page) in the system browser sheet

    @objc func openAuthSession(_ call: CAPPluginCall) {
        guard let raw = call.getString("url"), let url = URL(string: raw), url.scheme == "https",
              let scheme = call.getString("callbackScheme"), !scheme.isEmpty else {
            call.reject("An https url and a callbackScheme are required")
            return
        }
        DispatchQueue.main.async {
            let session = ASWebAuthenticationSession(url: url, callbackURLScheme: scheme) { callback, error in
                DispatchQueue.main.async {
                    self.webSession = nil
                    if callback != nil {
                        call.resolve()
                    } else if (error as? ASWebAuthenticationSessionError)?.code == .canceledLogin {
                        call.reject("Sign-in cancelled", Self.cancelled)
                    } else {
                        call.reject(error?.localizedDescription ?? "Sign-in failed")
                    }
                }
            }
            session.presentationContextProvider = self
            // Keep Safari's cookies: an already signed-in Google account is one tap.
            session.prefersEphemeralWebBrowserSession = false
            self.webSession = session
            if !session.start() {
                self.webSession = nil
                call.reject("Could not open the sign-in page")
            }
        }
    }

    // MARK: - Apple

    @objc func signInWithApple(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let anchor = self.anchor else {
                call.reject("No window to present from")
                return
            }
            let flow = AppleSignInFlow(anchor: anchor) { result in
                self.appleFlow = nil
                switch result {
                case .success(let token):
                    call.resolve(["identityToken": token])
                case .failure(let error):
                    if (error as? ASAuthorizationError)?.code == .canceled {
                        call.reject("Sign-in cancelled", Self.cancelled)
                    } else {
                        call.reject(error.localizedDescription)
                    }
                }
            }
            self.appleFlow = flow
            flow.start()
        }
    }

    // MARK: - "Save password?"

    @objc func savePassword(_ call: CAPPluginCall) {
        guard let domain = call.getString("domain"), !domain.isEmpty,
              let username = call.getString("username"), !username.isEmpty,
              let password = call.getString("password"), !password.isEmpty else {
            call.reject("domain, username and password are required")
            return
        }
        if #available(iOS 26.2, *) {
            Task { @MainActor in
                guard let anchor = self.anchor else {
                    call.reject("No window to present from")
                    return
                }
                do {
                    try await ASCredentialDataManager().save(
                        password: ASPasswordCredential(user: username, password: password),
                        for: ASAutoFillURLScope(host: domain),
                        title: "Climbritz",
                        anchor: anchor
                    )
                    call.resolve()
                } catch {
                    call.reject(error.localizedDescription)
                }
            }
        } else {
            SecAddSharedWebCredential(domain as CFString, username as CFString, password as CFString) { error in
                DispatchQueue.main.async {
                    if let error = error {
                        call.reject(error.localizedDescription)
                    } else {
                        call.resolve()
                    }
                }
            }
        }
    }
}

extension NativeAuthPlugin: ASWebAuthenticationPresentationContextProviding {
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        anchor ?? ASPresentationAnchor()
    }
}

// One Sign in with Apple request, start to finish.
private final class AppleSignInFlow: NSObject, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    private let anchor: ASPresentationAnchor
    private let completion: (Result<String, Error>) -> Void

    init(anchor: ASPresentationAnchor, completion: @escaping (Result<String, Error>) -> Void) {
        self.anchor = anchor
        self.completion = completion
    }

    func start() {
        let request = ASAuthorizationAppleIDProvider().createRequest()
        request.requestedScopes = [.fullName, .email]
        let controller = ASAuthorizationController(authorizationRequests: [request])
        controller.delegate = self
        controller.presentationContextProvider = self
        controller.performRequests()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let data = credential.identityToken,
              let token = String(data: data, encoding: .utf8) else {
            completion(.failure(ASAuthorizationError(.invalidResponse)))
            return
        }
        completion(.success(token))
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        completion(.failure(error))
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        anchor
    }
}

// Root view controller (Main.storyboard): registers the in-app plugin, which
// `cap sync` does not know about.
class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(NativeAuthPlugin())
    }
}
