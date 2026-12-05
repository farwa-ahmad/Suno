package pk.suno.app;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.firebase.messaging.FirebaseMessaging;

/**
 * What the web app (src/lib/native.ts) can ask of the Android app: ring and buzz through Ringer
 * (alarm-style vibration and the flashlight), and the push token that lets the backend wake the
 * app for an incoming call.
 */
@CapacitorPlugin(name = "SunoNative")
public class SunoNativePlugin extends Plugin {

    private static final long RING_LIMIT_MS = 30_000;

    @PluginMethod
    public void ring(PluginCall call) {
        Ringer.ring(getContext(), Boolean.TRUE.equals(call.getBoolean("flash", false)), RING_LIMIT_MS);
        call.resolve(status());
    }

    @PluginMethod
    public void buzz(PluginCall call) {
        Ringer.buzz(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        Ringer.stop(getContext());
        call.resolve(status());
    }

    @PluginMethod
    public void pushToken(PluginCall call) {
        FirebaseMessaging.getInstance().getToken().addOnCompleteListener(task -> {
            if (!task.isSuccessful() || task.getResult() == null) {
                call.reject("No push token yet");
                return;
            }
            JSObject result = new JSObject();
            result.put("token", task.getResult());
            call.resolve(result);
        });
    }

    private JSObject status() {
        JSObject result = new JSObject();
        result.put("vibrator", Ringer.hasVibrator(getContext()));
        result.put("flashlight", Ringer.hasFlashlight(getContext()));
        return result;
    }
}
