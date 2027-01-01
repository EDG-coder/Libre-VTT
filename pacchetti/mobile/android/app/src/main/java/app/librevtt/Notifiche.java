package app.librevtt;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.service.notification.StatusBarNotification;
import android.util.Log;

/** Gli avvisi della partita come notifiche del telefono (vedi web/js/base/notifiche.js). */
final class Notifiche {
    private static final String CANALE = "avvisi";
    private static final int ID = 2;   // 1 è la notifica fissa della partita (Servizio)

    /** false: non mostrata (permesso negato, o app davanti e soloDietro): l'avviso resta nella pagina. */
    static boolean mostra(MainActivity att, String titolo, String testo, String chiave, boolean soloDietro) {
        if (soloDietro && att.davanti) return false;
        NotificationManager nm = (NotificationManager) att.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !nm.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT >= 26) {
            nm.createNotificationChannel(new NotificationChannel(CANALE, att.getString(R.string.canale_avvisi), NotificationManager.IMPORTANCE_HIGH));
            NotificationChannel c = nm.getNotificationChannel(CANALE);
            if (c != null && c.getImportance() == NotificationManager.IMPORTANCE_NONE) return false;
        }
        Intent apri = new Intent(att, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(att, 0, apri,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(att, CANALE)
                : new Notification.Builder(att).setPriority(Notification.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL);
        b.setSmallIcon(R.drawable.ic_notifica)
                .setContentTitle(titolo)
                .setContentText(testo)
                .setStyle(new Notification.BigTextStyle().bigText(testo))
                .setContentIntent(pi)
                .setAutoCancel(true);
        try {
            nm.notify(chiave, ID, b.build());
            return true;
        } catch (Exception e) {
            Log.w(Motore.TAG, "Notifica: " + e);
            return false;
        }
    }

    /** Tornati nell'app: gli avvisi sono letti (resta solo quello fisso della partita). */
    static void togli(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            for (StatusBarNotification n : nm.getActiveNotifications()) if (n.getId() == ID) nm.cancel(n.getTag(), ID);
        } catch (Exception e) {
            Log.w(Motore.TAG, "Notifiche: " + e);
        }
    }
}
