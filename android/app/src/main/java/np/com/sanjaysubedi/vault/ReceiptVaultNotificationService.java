package np.com.sanjaysubedi.vault;

import android.app.Notification;
import android.content.ComponentName;
import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.provider.Settings;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public class ReceiptVaultNotificationService extends NotificationListenerService {

    public static final String PREFS_NAME = "rv_notify_prefs";
    public static final String KEY_ENABLED = "auto_capture_enabled";
    public static final String KEY_ALERTS = "pending_alerts";
    private static final int MAX_PENDING_ALERTS = 50;
    private static final long DEDUPE_WINDOW_MS = 120_000L;
    private static final Object LOCK = new Object();

    private static final Pattern AMOUNT_PATTERN = Pattern.compile(
        "(?i)(?:npr|rs\\.?|nrs\\.?|usd|inr)\\s*[0-9][0-9,]*(?:\\.[0-9]{1,2})?|[0-9][0-9,]*(?:\\.[0-9]{1,2})?\\s*(?:npr|rs\\.?|nrs\\.?)"
    );
    private static final Pattern DEBIT_PATTERN = Pattern.compile(
        "(?i)\\b(debited|debit|paid|payment|sent|transferred|withdrawn|deducted|purchase|purchased|spent|qr\\s*payment|fonepay|merchant\\s*payment|topup|bill\\s*payment)\\b"
    );
    private static final Pattern IGNORE_PATTERN = Pattern.compile(
        "(?i)\\b(otp|one\\s*time\\s*password|verification\\s*code|login\\s*code|mpin|credited|credit\\s*alert|received\\s+from|has\\s+sent\\s+you|deposited|cashback|offer|discount|promo)\\b"
    );
    private static final Pattern ACCOUNT_NUM_PATTERN = Pattern.compile("\\b\\d{10,19}\\b");

    private static final String[] SMS_PACKAGES = new String[] {
        "com.google.android.apps.messaging",
        "com.samsung.android.messaging",
        "com.android.mms",
        "com.miui.sms",
        "com.oneplus.mms",
        "com.coloros.mms",
        "com.vivo.message",
        "com.huawei.message"
    };

    private static final String[] FINANCE_HINTS = new String[] {
        "esewa", "khalti", "imepay", "fonepay", "connectips", "prabhupay", "cellpay",
        "namastepay", "f1soft", "nabil", "nicasia", "globalime", "siddhartha", "sanima",
        "himalayan", "prabhu", "kumari", "laxmi", "machhapuchchhre", "everest", "citizens",
        "nmb", "rbb", "adbl", "nepalbank", "sbi", "scb", "bank", "smartbank", "mbank", "wallet"
    };

    public static boolean isNotificationAccessGranted(Context context) {
        try {
            String flat = Settings.Secure.getString(
                context.getContentResolver(),
                "enabled_notification_listeners"
            );
            if (flat == null || flat.isEmpty()) return false;
            ComponentName cn = new ComponentName(context, ReceiptVaultNotificationService.class);
            return flat.contains(cn.flattenToString()) || flat.contains(context.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    public static boolean isAutoCaptureEnabled(Context context) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        return prefs.getBoolean(KEY_ENABLED, false);
    }

    public static void setAutoCaptureEnabled(Context context, boolean enabled) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putBoolean(KEY_ENABLED, enabled).apply();
    }

    public static JSONArray readPendingAlerts(Context context) {
        synchronized (LOCK) {
            SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String raw = prefs.getString(KEY_ALERTS, "[]");
            try {
                return new JSONArray(raw);
            } catch (Exception e) {
                return new JSONArray();
            }
        }
    }

    public static void removeAlertById(Context context, String alertId) {
        if (alertId == null || alertId.isEmpty()) return;
        synchronized (LOCK) {
            JSONArray current = readPendingAlerts(context);
            JSONArray next = new JSONArray();
            for (int i = 0; i < current.length(); i++) {
                JSONObject obj = current.optJSONObject(i);
                if (obj != null && !alertId.equals(obj.optString("id"))) {
                    next.put(obj);
                }
            }
            savePendingAlertsLocked(context, next);
        }
    }

    public static void clearPendingAlerts(Context context) {
        synchronized (LOCK) {
            savePendingAlertsLocked(context, new JSONArray());
        }
    }

    private static void savePendingAlertsLocked(Context context, JSONArray alerts) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        prefs.edit().putString(KEY_ALERTS, alerts.toString()).apply();
    }

    @Override
    public void onNotificationPosted(StatusBarNotification sbn) {
        if (sbn == null || sbn.isOngoing()) return;
        if (!isAutoCaptureEnabled(this)) return;

        String pkg = sbn.getPackageName();
        if (pkg == null || pkg.equals(getPackageName())) return;

        Notification notification = sbn.getNotification();
        if (notification == null || notification.extras == null) return;

        Bundle extras = notification.extras;
        String title = charSeqToString(extras.getCharSequence(Notification.EXTRA_TITLE));
        String bigText = charSeqToString(extras.getCharSequence(Notification.EXTRA_BIG_TEXT));
        String text = charSeqToString(extras.getCharSequence(Notification.EXTRA_TEXT));
        String body = !bigText.isEmpty() ? bigText : text;

        if (title.isEmpty() && body.isEmpty()) return;
        String combined = (title + " " + body).trim();

        boolean isSms = isSmsPackage(pkg);
        boolean isFinance = isFinancePackage(pkg, title);
        if (!isSms && !isFinance) return;

        if (IGNORE_PATTERN.matcher(combined).find()) return;
        if (!AMOUNT_PATTERN.matcher(combined).find()) return;
        if (!DEBIT_PATTERN.matcher(combined).find()) return;

        String maskedTitle = maskAccountNumbers(title);
        String maskedBody = maskAccountNumbers(body);
        long postedAt = sbn.getPostTime() > 0 ? sbn.getPostTime() : System.currentTimeMillis();
        String appLabel = resolveAppLabel(pkg);

        JSONObject captured = appendAlertIfNotDuplicate(
            this,
            pkg,
            appLabel,
            maskedTitle,
            maskedBody,
            postedAt
        );
        if (captured != null) {
            ReceiptVaultNotifyPlugin.emitCapturedAlert(captured);
        }
    }

    private static JSONObject appendAlertIfNotDuplicate(
        Context context,
        String pkg,
        String appLabel,
        String title,
        String text,
        long postedAt
    ) {
        synchronized (LOCK) {
            JSONArray current = readPendingAlerts(context);
            String sig = (pkg + "|" + title + "|" + text).toLowerCase(Locale.ROOT).trim();

            for (int i = 0; i < current.length(); i++) {
                JSONObject existing = current.optJSONObject(i);
                if (existing == null) continue;
                String exSig = (
                    existing.optString("packageName") + "|" +
                    existing.optString("title") + "|" +
                    existing.optString("text")
                ).toLowerCase(Locale.ROOT).trim();
                long exTime = existing.optLong("postedAt", 0L);
                if (sig.equals(exSig) && Math.abs(postedAt - exTime) <= DEDUPE_WINDOW_MS) {
                    return null;
                }
            }

            try {
                JSONObject item = new JSONObject();
                item.put("id", "rvn_" + postedAt + "_" + Math.abs(sig.hashCode() % 10000));
                item.put("packageName", pkg);
                item.put("appLabel", appLabel);
                item.put("title", title);
                item.put("text", text);
                item.put("postedAt", postedAt);

                JSONArray next = new JSONArray();
                next.put(item);
                for (int i = 0; i < current.length() && next.length() < MAX_PENDING_ALERTS; i++) {
                    next.put(current.get(i));
                }
                savePendingAlertsLocked(context, next);
                return item;
            } catch (Exception e) {
                return null;
            }
        }
    }

    private boolean isSmsPackage(String pkg) {
        String lower = pkg.toLowerCase(Locale.ROOT);
        for (String smsPkg : SMS_PACKAGES) {
            if (lower.equals(smsPkg)) return true;
        }
        return lower.contains("messaging") || lower.endsWith(".mms") || lower.endsWith(".sms");
    }

    private boolean isFinancePackage(String pkg, String title) {
        String hay = (pkg + " " + title).toLowerCase(Locale.ROOT);
        for (String hint : FINANCE_HINTS) {
            if (hay.contains(hint)) return true;
        }
        return false;
    }

    private String resolveAppLabel(String pkg) {
        try {
            PackageManager pm = getPackageManager();
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(info);
            return label != null ? label.toString() : pkg;
        } catch (Exception e) {
            return pkg;
        }
    }

    private static String charSeqToString(CharSequence cs) {
        return cs == null ? "" : cs.toString().trim();
    }

    private static String maskAccountNumbers(String input) {
        if (input == null || input.isEmpty()) return "";
        Matcher m = ACCOUNT_NUM_PATTERN.matcher(input);
        return m.replaceAll("XXXX");
    }
}
