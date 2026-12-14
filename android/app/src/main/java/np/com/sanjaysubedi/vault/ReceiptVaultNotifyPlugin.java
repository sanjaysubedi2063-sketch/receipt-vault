package np.com.sanjaysubedi.vault;

import android.content.Intent;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.lang.ref.WeakReference;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(name = "ReceiptVaultNotify")
public class ReceiptVaultNotifyPlugin extends Plugin {

    private static WeakReference<ReceiptVaultNotifyPlugin> activePluginRef = new WeakReference<>(null);

    @Override
    public void load() {
        super.load();
        activePluginRef = new WeakReference<>(this);
    }

    public static void emitCapturedAlert(JSONObject alertObj) {
        ReceiptVaultNotifyPlugin plugin = activePluginRef.get();
        if (plugin == null || alertObj == null) return;
        try {
            JSObject payload = JSObject.fromJSONObject(alertObj);
            plugin.notifyListeners("notificationCaptured", payload);
        } catch (Exception ignored) {
        }
    }

    private JSObject buildStatusObject() {
        JSObject ret = new JSObject();
        boolean granted = ReceiptVaultNotificationService.isNotificationAccessGranted(getContext());
        boolean enabled = ReceiptVaultNotificationService.isAutoCaptureEnabled(getContext());
        int pendingCount = ReceiptVaultNotificationService.readPendingAlerts(getContext()).length();
        ret.put("supported", true);
        ret.put("permissionGranted", granted);
        ret.put("enabled", enabled && granted);
        ret.put("pendingCount", pendingCount);
        return ret;
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void openPermissionSettings(PluginCall call) {
        try {
            Intent intent = new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve(buildStatusObject());
        } catch (Exception e) {
            call.reject("Could not open Notification Access settings: " + e.getMessage());
        }
    }

    @PluginMethod
    public void setEnabled(PluginCall call) {
        boolean enabled = call.getBoolean("enabled", false);
        ReceiptVaultNotificationService.setAutoCaptureEnabled(getContext(), enabled);
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void getPendingAlerts(PluginCall call) {
        try {
            JSONArray raw = ReceiptVaultNotificationService.readPendingAlerts(getContext());
            JSArray out = new JSArray();
            for (int i = 0; i < raw.length(); i++) {
                JSONObject obj = raw.optJSONObject(i);
                if (obj != null) {
                    out.put(JSObject.fromJSONObject(obj));
                }
            }
            JSObject ret = new JSObject();
            ret.put("alerts", out);
            call.resolve(ret);
        } catch (Exception e) {
            call.reject("Failed to read pending alerts: " + e.getMessage());
        }
    }

    @PluginMethod
    public void dismissAlert(PluginCall call) {
        String id = call.getString("id", "");
        ReceiptVaultNotificationService.removeAlertById(getContext(), id);
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void clearAlerts(PluginCall call) {
        ReceiptVaultNotificationService.clearPendingAlerts(getContext());
        call.resolve(buildStatusObject());
    }
}
