package np.com.sanjaysubedi.vault;

import android.app.KeyguardManager;
import android.content.Context;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.Executor;

@CapacitorPlugin(name = "ReceiptVaultLock")
public class ReceiptVaultLockPlugin extends Plugin {

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private PluginCall activeCall = null;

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
        final String negativeButtonText = call.getString("negativeButtonText", "Cancel");
        final boolean allowDeviceCredential = Boolean.TRUE.equals(call.getBoolean("allowDeviceCredential", true));

        final AppCompatActivity activity = getActivity();
        if (activity == null || activity.isFinishing()) {
            call.reject("Activity unavailable", "15");
            return;
        }

        activity.runOnUiThread(() -> {
            if (activeCall != null) {
                activeCall.reject("Superseded by new authentication request", "10");
                activeCall = null;
            }
            activeCall = call;

            BiometricPrompt.PromptInfo.Builder builder = new BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle);

            if (description != null && !description.isEmpty()) {
                builder.setDescription(description);
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                int authenticators =
                    BiometricManager.Authenticators.BIOMETRIC_STRONG |
                    BiometricManager.Authenticators.BIOMETRIC_WEAK;
                if (allowDeviceCredential) {
                    authenticators |= BiometricManager.Authenticators.DEVICE_CREDENTIAL;
                }
                builder.setAllowedAuthenticators(authenticators);
                if (!allowDeviceCredential) {
                    builder.setNegativeButtonText(negativeButtonText);
                }
            } else {
                if (allowDeviceCredential) {
                    builder.setDeviceCredentialAllowed(true);
                } else {
                    builder.setNegativeButtonText(negativeButtonText);
                }
            }

            BiometricPrompt.PromptInfo promptInfo = builder.build();
            showPromptWhenFocused(activity, promptInfo, call, 0);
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

        Executor executor = ContextCompat.getMainExecutor(activity);
        BiometricPrompt biometricPrompt = new BiometricPrompt(
            activity,
            executor,
            new BiometricPrompt.AuthenticationCallback() {
                @Override
                public void onAuthenticationError(int errorCode, @NonNull CharSequence errString) {
                    super.onAuthenticationError(errorCode, errString);
                    activeCall = null;
                    call.reject(errString.toString(), String.valueOf(errorCode));
                }

                @Override
                public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                    super.onAuthenticationSucceeded(result);
                    activeCall = null;
                    call.resolve();
                }

                @Override
                public void onAuthenticationFailed() {
                    super.onAuthenticationFailed();
                }
            }
        );

        biometricPrompt.authenticate(promptInfo);
    }
}