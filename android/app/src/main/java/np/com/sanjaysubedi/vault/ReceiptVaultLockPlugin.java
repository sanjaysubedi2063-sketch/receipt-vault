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
import androidx.lifecycle.Lifecycle;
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
    private PluginCall activeCall = null;
    private String pendingTitle = "Unlock ReceiptVault";
    private String pendingSubtitle = "Verify your identity to access your vault";
    private long promptStartedAtMs = 0L;
    private boolean retriedTransientCancel = false;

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
        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            call.reject("Activity unavailable", "15");
            return;
        }

        activity.runOnUiThread(() -> {
            // Do NOT cancel an in-flight prompt if React triggers a duplicate call
            if (activeCall != null) {
                call.reject("Authentication already in progress", "16");
                return;
            }

            pendingTitle = title;
            pendingSubtitle = subtitle;
            retriedTransientCancel = false;

            if (pinOnly) {
                activeCall = call;
                launchDeviceCredentialFallback(call, title, subtitle);
                return;
            }

            BiometricManager bm = BiometricManager.from(activity);
            BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
                .setNegativeButtonText("Use PIN / Pattern");

            if (description != null && !description.isEmpty()) {
                builder.setDescription(description);
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                int combined = BiometricManager.Authenticators.BIOMETRIC_STRONG |
                               BiometricManager.Authenticators.BIOMETRIC_WEAK;
                if (bm.canAuthenticate(combined) == BiometricManager.BIOMETRIC_SUCCESS) {
                    builder.setAllowedAuthenticators(combined);
                } else {
                    activeCall = call;
                    launchDeviceCredentialFallback(call, title, subtitle);
                    return;
                }
            } else {
                @SuppressWarnings("deprecation")
                int legacyStatus = bm.canAuthenticate();
                if (legacyStatus != BiometricManager.BIOMETRIC_SUCCESS) {
                    activeCall = call;
                    launchDeviceCredentialFallback(call, title, subtitle);
                    return;
                }
            }

            activeCall = call;
            showPromptWhenResumedAndFocused(activity, builder.build(), call, 0);
        });
    }

    private void showPromptWhenResumedAndFocused(
        final AppCompatActivity activity,
        final BiometricPrompt.PromptInfo promptInfo,
        final PluginCall call,
        final int attempt
    ) {
        if (activeCall != call) return;

        if (activity == null || activity.isFinishing() || activity.isDestroyed()) {
            activeCall = null;
            call.reject("Activity unavailable", "15");
            return;
        }

        boolean isResumed = activity.getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.RESUMED);
        boolean hasFocus = activity.hasWindowFocus();

        if ((!isResumed || !hasFocus) && attempt < 25) {
            mainHandler.postDelayed(() -> showPromptWhenResumedAndFocused(activity, promptInfo, call, attempt + 1), 100);
            return;
        }

        // Wait 150ms after window focus so splash/theme transitions finish before opening BiometricPrompt
        mainHandler.postDelayed(() -> {
            if (activeCall != call || activity.isFinishing() || activity.isDestroyed()) return;

            Executor executor = ContextCompat.getMainExecutor(activity);
            final BiometricPrompt[] promptHolder = new BiometricPrompt[1];
            promptHolder[0] = new BiometricPrompt(
                activity,
                executor,
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                        super.onAuthenticationError(errorCode, errString);
                        if (activeCall != call) return;

                        long elapsed = SystemClock.elapsedRealtime() - promptStartedAtMs;

                        // If Android canceled due to a transient window transition in < 1s, retry once cleanly
                        if (errorCode == BiometricPrompt.ERROR_CANCELED && elapsed < 1000L && !retriedTransientCancel) {
                            retriedTransientCancel = true;
                            mainHandler.postDelayed(() -> {
                                if (activeCall == call && !activity.isFinishing()) {
                                    promptStartedAtMs = SystemClock.elapsedRealtime();
                                    promptHolder[0].authenticate(promptInfo);
                                }
                            }, 350);
                            return;
                        }

                        activeCall = null;

                        // Only switch to PIN/Pattern when user explicitly tapped the negative button or hit lockout
                        if (
                            errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                            errorCode == BiometricPrompt.ERROR_LOCKOUT ||
                            errorCode == BiometricPrompt.ERROR_LOCKOUT_PERMANENT ||
                            errorCode == BiometricPrompt.ERROR_NO_BIOMETRICS
                        ) {
                            activeCall = call;
                            launchDeviceCredentialFallback(call, pendingTitle, pendingSubtitle);
                            return;
                        }

                        call.reject(errString.toString() + " (code " + errorCode + ")", String.valueOf(errorCode));
                    }

                    @Override
                    public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                        super.onAuthenticationSucceeded(result);
                        if (activeCall != call) return;
                        activeCall = null;
                        call.resolve();
                    }

                    @Override
                    public void onAuthenticationFailed() {
                        super.onAuthenticationFailed();
                    }
                }
            );

            promptStartedAtMs = SystemClock.elapsedRealtime();
            promptHolder[0].authenticate(promptInfo);
        }, 150);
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
        activeCall = null;
        call.reject("No screen lock or biometric enrolled on device", "11");
    }

    @ActivityCallback
    private void handleCredentialResult(PluginCall call, ActivityResult result) {
        if (activeCall == call) {
            activeCall = null;
        }
        if (result.getResultCode() == Activity.RESULT_OK) {
            call.resolve();
        } else {
            call.reject("Verification canceled", "10");
        }
    }
}