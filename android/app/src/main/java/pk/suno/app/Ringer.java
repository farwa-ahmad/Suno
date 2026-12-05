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

/**
 * Rings for a deaf user: alarm-style vibration (it doesn't depend on the Media vibration setting,
 * still buzzes on Mute, and Android allows it from the background) and the flashlight, which needs
 * no camera permission. Used by the incoming-call message (app closed) and by the web app (open).
 */
final class Ringer {

    // Same rhythm as the web app: like a phone ringing, 3.6 s, repeated.
    private static final long[] RING = {0, 800, 400, 800, 400, 800, 400};
    private static final long[] ATTENTION = {0, 400, 150, 400, 150, 400}; // three strong buzzes
    private static final long FLASH_HALF_PERIOD_MS = 250; // 2 flashes a second at most (WCAG 2.3.1)

    private static final Handler handler = new Handler(Looper.getMainLooper());
    private static boolean flashing = false;
    private static boolean torchOn = false;

    private Ringer() {}

    static void ring(Context context, boolean flash, long maxMillis) {
        Context app = context.getApplicationContext();
        stop(app);
        vibrate(app, VibrationEffect.createWaveform(RING, 1));
        if (flash) startFlashing(app);
        handler.postDelayed(() -> stop(app), maxMillis);
    }

    static void buzz(Context context) {
        vibrate(context.getApplicationContext(), VibrationEffect.createWaveform(ATTENTION, -1));
    }

    static void stop(Context context) {
        Context app = context.getApplicationContext();
        handler.removeCallbacksAndMessages(null);
        Vibrator vibrator = vibrator(app);
        if (vibrator != null) vibrator.cancel();
        flashing = false;
        setTorch(app, false);
    }

    static boolean hasVibrator(Context context) {
        Vibrator vibrator = vibrator(context.getApplicationContext());
        return vibrator != null && vibrator.hasVibrator();
    }

    static boolean hasFlashlight(Context context) {
        return torchCamera(context.getApplicationContext()) != null;
    }

    private static Vibrator vibrator(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            VibratorManager manager = (VibratorManager) context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
            return manager == null ? null : manager.getDefaultVibrator();
        }
        return (Vibrator) context.getSystemService(Context.VIBRATOR_SERVICE);
    }

    @SuppressWarnings("deprecation")
    private static void vibrate(Context context, VibrationEffect effect) {
        Vibrator vibrator = vibrator(context);
        if (vibrator == null || !vibrator.hasVibrator()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM));
        } else {
            vibrator.vibrate(effect, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build());
        }
    }

    private static void startFlashing(Context context) {
        if (torchCamera(context) == null) return;
        flashing = true;
        handler.post(new Runnable() {
            @Override
            public void run() {
                if (!flashing) return;
                setTorch(context, !torchOn);
                handler.postDelayed(this, FLASH_HALF_PERIOD_MS);
            }
        });
    }

    private static String torchCamera(Context context) {
        CameraManager cameras = (CameraManager) context.getSystemService(Context.CAMERA_SERVICE);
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

    private static void setTorch(Context context, boolean on) {
        String id = torchCamera(context);
        if (id == null) return;
        try {
            CameraManager cameras = (CameraManager) context.getSystemService(Context.CAMERA_SERVICE);
            cameras.setTorchMode(id, on);
            torchOn = on;
        } catch (CameraAccessException | RuntimeException ignored) {
            torchOn = false; // another app is using the camera
        }
    }
}
