import UIKit
import UserNotifications

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        Motore.avvia()
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}

// con l'app davanti iOS non mostrerebbe niente: glielo chiediamo
extension AppDelegate: UNUserNotificationCenterDelegate {
    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }
}

/// Gli avvisi della partita come notifiche del telefono (vedi web/js/base/notifiche.js).
enum Notifiche {
    static func chiedi() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { _, _ in }
    }

    /// fatto(false): non mostrata (permesso negato, o app davanti e soloDietro): l'avviso resta nella pagina.
    static func mostra(titolo: String, testo: String, chiave: String, soloDietro: Bool, fatto: @escaping (Bool) -> Void) {
        if soloDietro && UIApplication.shared.applicationState == .active { fatto(false); return }
        let centro = UNUserNotificationCenter.current()
        centro.getNotificationSettings { s in
            let ok = s.authorizationStatus == .authorized || s.authorizationStatus == .provisional
            guard ok else { DispatchQueue.main.async { fatto(false) }; return }
            let c = UNMutableNotificationContent()
            c.title = titolo
            c.body = testo
            c.sound = .default
            centro.add(UNNotificationRequest(identifier: chiave, content: c, trigger: nil)) { errore in
                DispatchQueue.main.async { fatto(errore == nil) }
            }
        }
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var tempoExtra: UIBackgroundTaskIdentifier = .invalid

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.backgroundColor = Colori.sfondo
        w.rootViewController = ViewController()
        w.makeKeyAndVisible()
        window = w
    }

    /// Passando a un'altra app iOS ferma tutto dopo pochi secondi: chiediamo un po' di tempo in più,
    /// così una risposta veloce a un messaggio non fa cadere la partita.
    func sceneDidEnterBackground(_ scene: UIScene) {
        guard tempoExtra == .invalid else { return }
        tempoExtra = UIApplication.shared.beginBackgroundTask(withName: "partita") { [weak self] in
            self?.fineTempoExtra()
        }
    }

    func sceneWillEnterForeground(_ scene: UIScene) {
        fineTempoExtra()
        UNUserNotificationCenter.current().removeAllDeliveredNotifications()
        (window?.rootViewController as? ViewController)?.tornaInPrimoPiano()
    }

    private func fineTempoExtra() {
        if tempoExtra != .invalid {
            UIApplication.shared.endBackgroundTask(tempoExtra)
            tempoExtra = .invalid
        }
    }
}

/// Gli stessi colori della pagina: scuri se l'iPhone è in modalità scura, chiari altrimenti.
enum Colori {
    static let sfondo = UIColor { t in
        t.userInterfaceStyle == .dark
            ? UIColor(red: 0x12 / 255.0, green: 0x15 / 255.0, blue: 0x1C / 255.0, alpha: 1)
            : UIColor(red: 0xF3 / 255.0, green: 0xF5 / 255.0, blue: 0xF9 / 255.0, alpha: 1)
    }
}
