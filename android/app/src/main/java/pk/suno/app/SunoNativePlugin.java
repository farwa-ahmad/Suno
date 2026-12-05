package pk.suno.app;

import android.content.Context;
import android.hardware.camera2.CameraAccessException;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CameraManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Alerts a website can't give: vibration with the "alarm" usage, so it doesn't depend on the
 * Media vibration setting and still buzzes on Mute (a deaf user relies on it), and the flashlight
 * without camera permission. The web app calls it through window.Capacitor (src/lib/native.ts).
 */
@CapacitorPlugin(name = "SunoNative")
public class SunoNativePlugin extends Plugin {

    // Same rhythm as the web app: like a phone ringing, 3.6 s, repeated.
    private static final long[] RING = {0, 800, 400, 800, 400, 800, 400};
    private static final long[] ATTENTION = {0, 400, 150, 400, 150, 400}; // three strong buzzes
    private static final long RING_LIMIT_MS = 30_000;
    private static final long FLASH_HALF_PERIOD_MS = 250; // 2 flashes a second at most (WCAG 2.3.1)

    private final Handler handler = new Handler(Looper.getMainLooper());
    private boolean torchOn = false;
    private boolean flashing = false;

    @PluginMethod
    public void ring(PluginCall call) {
        boolean flash = Boolean.TRUE.equals(call.getBoolean("flash", false));
        stopAll();
        vibrate(VibrationEffect.createWaveform(RING, 1));
        if (flash) startFlashing();
        handler.postDelayed(this::stopAll, RING_LIMIT_MS);
        call.resolve(status());
    }

    @PluginMethod
    public void buzz(PluginCall call) {
        vibrate(VibrationEffect.createWaveform(ATTENTION, -1));
        call.resolve(status());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        stopAll();
        call.resolve(status());
    }

    @Override
    protected void handleOnPause() {
        // Leaving the app stops the ringing, like leaving the incoming screen in the browser.
        stopAll();
        super.handleOnPause();
    }

    private JSObject status() {
        JSObject result = new JSObject();
        result.put("vibrator", vibrator() != null && vibrator().hasVibrator());
        result.put("flashlight", torchCamera() != null);
        return result;
    }

    private void stopAll() {
        handler.removeCallbacksAndMessages(null);
        Vibrator vibrator = vibrator();
        if (vibrator != null) vibrator.cancel();
        flashing = false;
        setTorch(false);
    }

    private Vibrator vibrator() {
        Context context = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager == null ? null : manager.getDefaultVibrator();
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private void vibrate(VibrationEffect effect) {
        Vibrator vibrator = vibrator();
        if (vibrator == null || !vibrator.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
        } else {
            AudioAttributes alarm = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build();
            vibrator.vibrate(effect, alarm);
        }
    }

    private void startFlashing() {
        if (torchCamera() == null) return;
        flashing = true;
        handler.post(new Runnable() {
            @Override
            public void run() {
                if (!flashing) return;
                setTorch(!torchOn);
                handler.postDelayed(this, FLASH_HALF_PERIOD_MS);
            }
        });
    }

    private String torchCamera() {
        CameraManager cameras = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
        if (cameras == null) return null;
        try {
            for (String id : cameras.getCameraIdList()) {
                Boolean hasFlash = cameras.getCameraCharacteristics(id).get(CameraCharacteristics.FLASH_INFO_AVAILABLE);
                if (Boolean.TRUE.equals(hasFlash)) return id;
            }
        } catch (CameraAccessException | RuntimeException ignored) {
            // no usable flashlight
        }
        return null;
    }

    private void setTorch(boolean on) {
        String id = torchCamera();
        if (id == null) return;
        try {
            CameraManager cameras = (CameraManager) getContext().getSystemService(Context.CAMERA_SERVICE);
            cameras.setTorchMode(id, on); // needs no camera permission
            torchOn = on;
        } catch (CameraAccessException | RuntimeException ignored) {
            torchOn = false; // the camera is busy (another app is using it)
        }
    }
}
