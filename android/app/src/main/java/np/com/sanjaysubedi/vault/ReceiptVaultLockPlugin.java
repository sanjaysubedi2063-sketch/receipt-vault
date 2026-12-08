package np.com.sanjaysubedi.vault;

import android.app.Activity;
import android.app.KeyguardManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import androidx.activity.result.ActivityResult;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.Executor;

@CapacitorPlugin(name = "ReceiptVaultLock")
public class ReceiptVaultLockPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private BiometricPrompt biometricPrompt;
    private PluginCall activeCall = null;
    private String pendingTitle = "Unlock ReceiptVault";
    private String pendingSubtitle = "Verify your identity to access your vault";
    private long promptStartedAtMs = 0L;

    @Override
    public void load() {
        super.load();
        final AppCompatActivity activity = getActivity();
        if (activity != null) {
            activity.runOnUiThread(() -> initBiometricPrompt(activity));
        }
    }

    private void initBiometricPrompt(final AppCompatActivity activity) {
        if (biometricPrompt != null || activity == null) return;
        Executor executor = ContextCompat.getMainExecutor(activity);
        biometricPrompt = new BiometricPrompt(
            activity,
            executor,
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    super.onAuthenticationError(errorCode, errString);
                    PluginCall call = activeCall;
                    activeCall = null;
                    if (call == null) return;

                    long elapsed = SystemClock.elapsedRealtime() - promptStartedAtMs;

                    // Hand off to Android's native OS Credential screen (supports Fingerprint + PIN/Pattern)
                    // if user tapped "Use PIN / Pattern", hit biometric lockout, or OEM firmware auto-dismissed in < 1.5s
                    if (
                        errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                        errorCode == BiometricPrompt.ERROR_LOCKOUT ||
                        errorCode == BiometricPrompt.ERROR_LOCKOUT_PERMANENT ||
                        elapsed < 1500L
                    ) {
                        launchDeviceCredentialFallback(call, pendingTitle, pendingSubtitle);
                        return;
                    }

                    call.reject(errString.toString(), String.valueOf(errorCode));
                }

                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    super.onAuthenticationSucceeded(result);
                    PluginCall call = activeCall;
                    activeCall = null;
                    if (call != null) {
                        call.resolve();
                    }
                }

                @Override
                public void onAuthenticationFailed() {
                    super.onAuthenticationFailed();
                }
            }
        );
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        Context ctx = getContext();
        BiometricManager bm = BiometricManager.from(ctx);

        int bioStatus = bm.canAuthenticate(
            BiometricManager.Authenticators.BIOMETRIC_STRONG |
            BiometricManager.Authenticators.BIOMETRIC_WEAK
        );
        boolean hasBiometric = (bioStatus == BiometricManager.BIOMETRIC_SUCCESS);

        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        boolean deviceIsSecure = (km != null && km.isDeviceSecure());

        JSObject ret = new JSObject();
        ret.put("isAvailable", hasBiometric || deviceIsSecure);
        ret.put("hasBiometric", hasBiometric);
        ret.put("deviceIsSecure", deviceIsSecure);
        call.resolve(ret);
    }

    @PluginMethod
    public void authenticate(final PluginCall call) {
        final String title = call.getString("title", "Unlock ReceiptVault");
        final String subtitle = call.getString("subtitle", "Verify your identity to access your vault");
        final String description = call.getString("description", null);
        final boolean pinOnly = Boolean.TRUE.equals(call.getBoolean("pinOnly", false));

        final AppCompatActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Activity unavailable", "15");
            return;
        }

        activity.runOnUiThread(() -> {
            if (activeCall != null) {
                activeCall.reject("Superseded by new request", "10");
                activeCall = null;
            }

            pendingTitle = title;
            pendingSubtitle = subtitle;

            if (pinOnly) {
                launchDeviceCredentialFallback(call, title, subtitle);
                return;
            }

            initBiometricPrompt(activity);

            BiometricManager bm = BiometricManager.from(activity);
            BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setNegativeButtonText("Use PIN / Pattern");

            if (description != null && !description.isEmpty()) {
                builder.setDescription(description);
            }

            // Use biometric-only authenticators here (avoids OEM BIOMETRIC_STRONG | DEVICE_CREDENTIAL auto-cancel bug)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                if (bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS) {
                    builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
                } else if (bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS) {
                    builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK);
                } else {
                    launchDeviceCredentialFallback(call, title, subtitle);
                    return;
                }
            } else {
                int legacyStatus = bm.canAuthenticate();
                if (legacyStatus != BiometricManager.BIOMETRIC_SUCCESS) {
                    launchDeviceCredentialFallback(call, title, subtitle);
                    return;
                }
            }

            activeCall = call;
            showPromptWhenFocused(activity, builder.build(), call, 0);
        });
    }

    private void showPromptWhenFocused(
        final AppCompatActivity activity,
        final BiometricPrompt.PromptInfo promptInfo,
        final PluginCall call,
        final int attempt
    ) {
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            activeCall = null;
            call.reject("Activity unavailable", "15");
            return;
        }
        if (!activity.hasWindowFocus() && attempt < 15) {
            mainHandler.postDelayed(() -> showPromptWhenFocused(activity, promptInfo, call, attempt + 1), 100);
            return;
        }

        promptStartedAtMs = SystemClock.elapsedRealtime();
        biometricPrompt.authenticate(promptInfo);
    }

    @SuppressWarnings("deprecation")
    private void launchDeviceCredentialFallback(PluginCall call, String title, String subtitle) {
        KeyguardManager km = (KeyguardManager) getContext().getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && km.isDeviceSecure()) {
            Intent intent = km.createConfirmDeviceCredentialIntent(title, subtitle);
            if (intent != null) {
                startActivityForResult(call, intent, "handleCredentialResult");
                return;
            }
        }
        call.reject("No screen lock or biometric enrolled on device", "11");
    }

    @ActivityCallback
    private void handleCredentialResult(PluginCall call, ActivityResult result) {
        if (result.getResultCode() == Activity.RESULT_OK) {
            call.resolve();
        } else {
            call.reject("Verification canceled", "10");
        }
    }
}