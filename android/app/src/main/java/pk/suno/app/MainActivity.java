package pk.suno.app;

import android.Manifest;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;

import androidx.activity.EdgeToEdge;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    private static final int ASK_NOTIFICATIONS = 7;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(SunoNativePlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        IncomingCalls.ensureChannel(this);
        askForNotifications();
        openCall(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        openCall(intent);
    }

    @Override
    public void onStop() {
        super.onStop();
        showOverLockScreen(false); // only while a call is on screen
    }

    /** The call notification (or its full-screen intent) opened the app: show that call's screen. */
    private void openCall(Intent intent) {
        String callId = intent == null ? null : intent.getStringExtra(IncomingCalls.EXTRA_CALL_ID);
        if (callId == null || callId.isEmpty() || bridge == null || bridge.getServerUrl() == null) return;
        boolean decline = intent.getBooleanExtra(IncomingCalls.EXTRA_DECLINE, false);
        intent.removeExtra(IncomingCalls.EXTRA_CALL_ID); // once: not again after a rotation
        IncomingCalls.cancel(this, callId);
        if (decline) {
            Ringer.stop(this);
        } else {
            showOverLockScreen(true); // a locked phone shows the call without unlocking, like WhatsApp
        }
        String url = bridge.getServerUrl() + "/?call=" + Uri.encode(callId) + (decline ? "&decline=1" : "");
        bridge.getWebView().post(() -> bridge.getWebView().loadUrl(url));
    }

    @SuppressWarnings("deprecation")
    private void showOverLockScreen(boolean on) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(on);
            setTurnScreenOn(on);
        } else if (on) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        } else {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
    }

    private void askForNotifications() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
            && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, ASK_NOTIFICATIONS);
        }
    }
}
