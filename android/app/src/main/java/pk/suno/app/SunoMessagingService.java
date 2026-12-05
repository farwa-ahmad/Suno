package pk.suno.app;

import androidx.annotation.NonNull;

import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;

import java.util.Map;

/**
 * The backend's wake-up messages (backend/app/fcm.py), delivered even when Suno is closed:
 * "incoming_call" rings and shows the full-screen call screen; "call_cancel" stops it once the
 * call was answered, declined or missed.
 */
public class SunoMessagingService extends FirebaseMessagingService {

    @Override
    public void onMessageReceived(@NonNull RemoteMessage message) {
        Map<String, String> data = message.getData();
        String callId = data.get("callId");
        if (callId == null || callId.isEmpty()) return;
        String type = data.get("type");
        if ("incoming_call".equals(type)) {
            long ringMillis = seconds(data.get("ringSeconds"), 15) * 1000L;
            IncomingCalls.show(
                this,
                callId,
                text(data.get("caller"), "Unknown caller"),
                text(data.get("title"), "Incoming call"),
                text(data.get("body"), ""),
                ringMillis
            );
            Ringer.ring(this, !"0".equals(data.get("flash")), ringMillis);
        } else if ("call_cancel".equals(type)) {
            Ringer.stop(this);
            IncomingCalls.cancel(this, callId);
        }
    }

    @Override
    public void onNewToken(@NonNull String token) {
        // The web app asks for the current token each time it starts (SunoNativePlugin.pushToken).
    }

    private static String text(String value, String fallback) {
        return value == null || value.trim().isEmpty() ? fallback : value;
    }

    private static long seconds(String value, long fallback) {
        try {
            long parsed = Long.parseLong(value);
            return parsed > 0 && parsed <= 60 ? parsed : fallback;
        } catch (RuntimeException e) {
            return fallback;
        }
    }
}
