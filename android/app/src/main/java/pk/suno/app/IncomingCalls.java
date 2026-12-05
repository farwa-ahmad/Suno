package pk.suno.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.app.Person;
import androidx.core.content.ContextCompat;

/**
 * The incoming-call notification. On a locked or idle phone its full-screen intent opens Suno's
 * incoming screen straight away, like WhatsApp; on a phone in use it shows as a call banner with
 * Answer and Decline. Both open the web app's incoming screen (MainActivity loads /?call=<id>).
 */
final class IncomingCalls {

    static final String CHANNEL = "incoming_calls";
    static final String EXTRA_CALL_ID = "callId";
    static final String EXTRA_DECLINE = "decline";

    private IncomingCalls() {}

    static void ensureChannel(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (manager == null || manager.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Incoming calls", NotificationManager.IMPORTANCE_HIGH);
        channel.setDescription("Calls Suno can answer for you");
        channel.setSound(null, null); // Suno rings by vibration and flashlight (Ringer)
        channel.enableVibration(false);
        channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        manager.createNotificationChannel(channel);
    }

    static int notificationId(String callId) {
        return ("call:" + callId).hashCode();
    }

    private static PendingIntent openCall(Context context, String callId, boolean decline, int requestCode) {
        Intent intent = new Intent(context, MainActivity.class)
            .setAction(decline ? "pk.suno.app.DECLINE_CALL" : "pk.suno.app.OPEN_CALL")
            .putExtra(EXTRA_CALL_ID, callId)
            .putExtra(EXTRA_DECLINE, decline)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, requestCode, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void show(Context context, String callId, String caller, String title, String body, long ringMillis) {
        ensureChannel(context);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            return; // notifications are off: the ringing alone tells the user (Ringer)
        }
        int id = notificationId(callId);
        PendingIntent open = openCall(context, callId, false, id);
        PendingIntent answer = openCall(context, callId, false, id + 1);
        PendingIntent decline = openCall(context, callId, true, id + 2);
        Person person = new Person.Builder().setName(caller).setImportant(true).build();
        Notification notification = new NotificationCompat.Builder(context, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_suno)
            .setColor(0xFF132175)
            .setContentTitle(title)
            .setContentText(body)
            .setCategory(NotificationCompat.CATEGORY_CALL)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setContentIntent(open)
            .setFullScreenIntent(open, true)
            .setOngoing(true)
            .setAutoCancel(true)
            .setTimeoutAfter(ringMillis)
            .setStyle(NotificationCompat.CallStyle.forIncomingCall(person, decline, answer))
            .build();
        try {
            NotificationManagerCompat.from(context).notify(id, notification);
        } catch (SecurityException ignored) {
            // notifications were turned off in the meantime
        }
    }

    static void cancel(Context context, String callId) {
        NotificationManagerCompat.from(context).cancel(notificationId(callId));
    }
}
