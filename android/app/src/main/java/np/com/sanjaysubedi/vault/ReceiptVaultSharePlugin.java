package np.com.sanjaysubedi.vault;

import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.webkit.MimeTypeMap;
import com.getcapacitor.Bridge;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

@CapacitorPlugin(name = "ReceiptVaultShare")
public class ReceiptVaultSharePlugin extends Plugin {

    private static final String EXTRA_CONSUMED = "np.com.sanjaysubedi.vault.SHARE_CONSUMED";
    private static final int MAX_FILES_PER_SHARE = 10;
    private static final long MAX_FILE_BYTES = 20L * 1024L * 1024L;

    private static final class PendingShareItem {
        final File cachedFile;
        final String filename;
        final String mimeType;
        final String sharedText;

        PendingShareItem(File cachedFile, String filename, String mimeType, String sharedText) {
            this.cachedFile = cachedFile;
            this.filename = filename;
            this.mimeType = mimeType;
            this.sharedText = sharedText;
        }
    }

    private static final List<PendingShareItem> PENDING_SHARES = new ArrayList<>();
    private static volatile ReceiptVaultSharePlugin activeInstance = null;

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        cleanupStaleCache(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) {
            activeInstance = null;
        }
        super.handleOnDestroy();
    }

    public static void ingestIntent(Context context, Intent intent) {
        if (context == null || intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            return;
        }
        if (intent.getBooleanExtra(EXTRA_CONSUMED, false)) {
            return;
        }
        intent.putExtra(EXTRA_CONSUMED, true);

        Set<Uri> uris = new LinkedHashSet<>();
        if (Intent.ACTION_SEND.equals(action)) {
            Uri streamUri = getParcelableUri(intent, Intent.EXTRA_STREAM);
            if (streamUri != null) {
                uris.add(streamUri);
            }
        } else {
            ArrayList<Uri> streamUris = getParcelableUriList(intent, Intent.EXTRA_STREAM);
            if (streamUris != null) {
                uris.addAll(streamUris);
            }
        }

        ClipData clipData = intent.getClipData();
        if (clipData != null) {
            for (int i = 0; i < clipData.getItemCount(); i++) {
                Uri clipUri = clipData.getItemAt(i).getUri();
                if (clipUri != null) {
                    uris.add(clipUri);
                }
            }
        }

        if (uris.isEmpty()) return;

        CharSequence textExtra = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        String sharedText = textExtra != null ? textExtra.toString().trim() : "";

        File incomingDir = new File(context.getCacheDir(), "incoming_shares");
        if (!incomingDir.exists() && !incomingDir.mkdirs()) {
            return;
        }

        ContentResolver resolver = context.getContentResolver();
        String fallbackType = intent.getType();
        int addedCount = 0;

        for (Uri uri : uris) {
            if (addedCount >= MAX_FILES_PER_SHARE) break;
            try {
                String mimeType = resolveMimeType(resolver, uri, fallbackType);
                if (!isSupportedMimeType(mimeType)) {
                    continue;
                }

                String filename = resolveDisplayName(resolver, uri, mimeType, addedCount);
                File destFile = new File(
                    incomingDir,
                    System.currentTimeMillis() + "_" + addedCount + "_" + filename
                );

                long copiedBytes = copyUriToFile(resolver, uri, destFile);
                if (copiedBytes <= 0 || copiedBytes > MAX_FILE_BYTES) {
                    //noinspection ResultOfMethodCallIgnored
                    destFile.delete();
                    continue;
                }

                synchronized (PENDING_SHARES) {
                    if (PENDING_SHARES.size() >= MAX_FILES_PER_SHARE) {
                        PendingShareItem oldest = PENDING_SHARES.remove(0);
                        //noinspection ResultOfMethodCallIgnored
                        oldest.cachedFile.delete();
                    }
                    PENDING_SHARES.add(new PendingShareItem(destFile, filename, mimeType, sharedText));
                }
                addedCount++;
            } catch (Exception ignored) {
                // Skip unreadable URI and continue processing remaining items
            }
        }

        if (addedCount > 0) {
            ReceiptVaultSharePlugin instance = activeInstance;
            if (instance != null) {
                Bridge bridge = instance.getBridge();
                if (bridge != null) {
                    bridge.triggerWindowJSEvent("receiptVaultShareReceived");
                }
            }
        }
    }

    @PluginMethod
    public void consumePendingShares(PluginCall call) {
        List<PendingShareItem> drained;
        synchronized (PENDING_SHARES) {
            drained = new ArrayList<>(PENDING_SHARES);
            PENDING_SHARES.clear();
        }

        JSArray filesArray = new JSArray();
        for (PendingShareItem item : drained) {
            try {
                if (!item.cachedFile.exists()) continue;
                byte[] bytes = readAllBytes(item.cachedFile);
                if (bytes.length > 0) {
                    JSObject fileObj = new JSObject();
                    fileObj.put("filename", item.filename);
                    fileObj.put("mimeType", item.mimeType);
                    fileObj.put("base64Data", Base64.encodeToString(bytes, Base64.NO_WRAP));
                    fileObj.put("sharedText", item.sharedText);
                    filesArray.put(fileObj);
                }
            } catch (Exception ignored) {
                // Ignore individual file read failure
            } finally {
                //noinspection ResultOfMethodCallIgnored
                item.cachedFile.delete();
            }
        }

        JSObject ret = new JSObject();
        ret.put("files", filesArray);
        call.resolve(ret);
    }

    @SuppressWarnings("deprecation")
    private static Uri getParcelableUri(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableExtra(key, Uri.class);
        }
        return intent.getParcelableExtra(key);
    }

    @SuppressWarnings("deprecation")
    private static ArrayList<Uri> getParcelableUriList(Intent intent, String key) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            return intent.getParcelableArrayListExtra(key, Uri.class);
        }
        return intent.getParcelableArrayListExtra(key);
    }

    private static String resolveMimeType(ContentResolver resolver, Uri uri, String fallbackType) {
        String type = resolver.getType(uri);
        if (type == null || type.isEmpty() || "*/*".equals(type)) {
            type = fallbackType;
        }
        if (type == null || type.isEmpty() || "*/*".equals(type)) {
            String ext = MimeTypeMap.getFileExtensionFromUrl(uri.toString());
            if (ext != null && !ext.isEmpty()) {
                type = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.toLowerCase(Locale.US));
            }
        }
        return type != null ? type.toLowerCase(Locale.US) : "image/jpeg";
    }

    private static boolean isSupportedMimeType(String mimeType) {
        if (mimeType == null) return false;
        return mimeType.startsWith("image/") || "application/pdf".equals(mimeType);
    }

    private static String resolveDisplayName(ContentResolver resolver, Uri uri, String mimeType, int index) {
        String rawName = null;
        try (Cursor cursor = resolver.query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (cursor != null && cursor.moveToFirst()) {
                int idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) {
                    rawName = cursor.getString(idx);
                }
            }
        } catch (Exception ignored) {
            // Fall back to generated name
        }

        String defaultExt = "application/pdf".equals(mimeType)
            ? ".pdf"
            : ("image/png".equals(mimeType) ? ".png" : ("image/webp".equals(mimeType) ? ".webp" : ".jpg"));

        if (rawName == null || rawName.trim().isEmpty()) {
            return "shared_receipt_" + (index + 1) + defaultExt;
        }

        String sanitized = rawName.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (sanitized.isEmpty()) {
            return "shared_receipt_" + (index + 1) + defaultExt;
        }
        if (!sanitized.contains(".")) {
            sanitized = sanitized + defaultExt;
        }
        return sanitized;
    }

    private static long copyUriToFile(ContentResolver resolver, Uri uri, File destFile) throws Exception {
        long total = 0L;
        try (InputStream in = resolver.openInputStream(uri);
             FileOutputStream out = new FileOutputStream(destFile)) {
            if (in == null) return 0L;
            byte[] buf = new byte[8192];
            int len;
            while ((len = in.read(buf)) != -1) {
                total += len;
                if (total > MAX_FILE_BYTES) {
                    return total;
                }
                out.write(buf, 0, len);
            }
            out.flush();
        }
        return total;
    }

    private static byte[] readAllBytes(File file) throws Exception {
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int len;
            while ((len = fis.read(buf)) != -1) {
                bos.write(buf, 0, len);
            }
            return bos.toByteArray();
        }
    }

    private static void cleanupStaleCache(Context context) {
        if (context == null) return;
        File incomingDir = new File(context.getCacheDir(), "incoming_shares");
        File[] files = incomingDir.listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - (24L * 60L * 60L * 1000L);
        for (File f : files) {
            if (f.lastModified() < cutoff) {
                //noinspection ResultOfMethodCallIgnored
                f.delete();
            }
        }
    }
}
