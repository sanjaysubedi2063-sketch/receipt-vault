package np.com.sanjaysubedi.vault;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(ReceiptVaultLockPlugin.class);
        registerPlugin(ReceiptVaultExportPlugin.class);
        registerPlugin(ReceiptVaultSharePlugin.class);
        registerPlugin(ReceiptVaultNotifyPlugin.class);
        super.onCreate(savedInstanceState);
        ReceiptVaultSharePlugin.ingestIntent(this, getIntent());
        EdgeToEdge.enable(this);
        CookieManager.getInstance().setAcceptCookie(true);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        ReceiptVaultSharePlugin.ingestIntent(this, intent);
    }

    @Override
    public void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    public void onStop() {
        super.onStop();
        CookieManager.getInstance().flush();
    }
}