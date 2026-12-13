package np.com.sanjaysubedi.vault;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;

@CapacitorPlugin(name = "ReceiptVaultExport")
public class ReceiptVaultExportPlugin extends Plugin {

    @PluginMethod
    public void saveAndShareFile(PluginCall call) {
        String filename = call.getString("filename");
        String base64Data = call.getString("base64Data");
        String mimeType = call.getString("mimeType", "application/octet-stream");
        boolean shareSheet = Boolean.TRUE.equals(call.getBoolean("shareSheet", true));

        if (filename == null || filename.trim().isEmpty() || base64Data == null || base64Data.isEmpty()) {
            call.reject("Missing filename or file data", "1");
            return;
        }

        String safeName = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (safeName.isEmpty()) {
            safeName = "receiptvault_export.bin";
        }

        byte[] bytes;
        try {
            bytes = Base64.decode(base64Data, Base64.DEFAULT);
        } catch (IllegalArgumentException e) {
            call.reject("Invalid base64 payload", "2");
            return;
        }

        Activity activity = getActivity();
        if (activity == null) {
            call.reject("Activity unavailable", "3");
            return;
        }

        try {
            // 1. Write to cache/exports for instant FileProvider sharing
            File exportsDir = new File(activity.getCacheDir(), "exports");
            if (!exportsDir.exists() && !exportsDir.mkdirs()) {
                call.reject("Could not create export cache folder", "4");
                return;
            }
            File sharedFile = new File(exportsDir, safeName);
            try (FileOutputStream fos = new FileOutputStream(sharedFile)) {
                fos.write(bytes);
                fos.flush();
            }

            // 2. Also save to public Downloads so users can find it in Files/Downloads
            String savedLocation = sharedFile.getAbsolutePath();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ContentResolver resolver = activity.getContentResolver();
                ContentValues values = new ContentValues();
                values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
                values.put(MediaStore.Downloads.MIME_TYPE, mimeType);
                values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/ReceiptVault");
                values.put(MediaStore.Downloads.IS_PENDING, 1);

                Uri downloadUri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                if (downloadUri != null) {
                    try (OutputStream out = resolver.openOutputStream(downloadUri)) {
                        if (out != null) {
                            out.write(bytes);
                            out.flush();
                        }
                    }
                    values.clear();
                    values.put(MediaStore.Downloads.IS_PENDING, 0);
                    resolver.update(downloadUri, values, null, null);
                    savedLocation = "Downloads/ReceiptVault/" + safeName;
                }
            } else {
                File dlDir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS);
                File vaultDlDir = new File(dlDir, "ReceiptVault");
                if (vaultDlDir.exists() || vaultDlDir.mkdirs()) {
                    File dlFile = new File(vaultDlDir, safeName);
                    try (FileOutputStream fos = new FileOutputStream(dlFile)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    savedLocation = dlFile.getAbsolutePath();
                }
            }

            if (shareSheet) {
                String authority = activity.getPackageName() + ".fileprovider";
                Uri contentUri = FileProvider.getUriForFile(activity, authority, sharedFile);
                Intent shareIntent = new Intent(Intent.ACTION_SEND);
                shareIntent.setType(mimeType);
                shareIntent.putExtra(Intent.EXTRA_STREAM, contentUri);
                shareIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                Intent chooser = Intent.createChooser(shareIntent, "Share " + safeName);
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                activity.startActivity(chooser);
            }

            JSObject ret = new JSObject();
            ret.put("savedLocation", savedLocation);
            ret.put("filename", safeName);
            call.resolve(ret);
        } catch (IOException e) {
            call.reject("Failed writing export file: " + e.getMessage(), "5");
        } catch (Exception e) {
            call.reject("Export failed: " + e.getMessage(), "6");
        }
    }
}
