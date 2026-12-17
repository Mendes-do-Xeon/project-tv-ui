package com.pctvbox.remote;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.view.KeyEvent;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;

public class MainActivity extends Activity {
    private static final String DEFAULT_URL = "http://192.168.100.35:3740/remote";
    private WebView webView;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("pctvbox", MODE_PRIVATE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0b0f19"));

        TextView ipBar = new TextView(this);
        ipBar.setText("⚙ Alterar IP do PC (toque aqui se não conectar)");
        ipBar.setTextColor(Color.parseColor("#94a3b8"));
        ipBar.setTextSize(12f);
        ipBar.setPadding(24, 18, 24, 12);
        ipBar.setBackgroundColor(Color.parseColor("#0b0f19"));
        ipBar.setOnClickListener(v -> showIpDialog());
        root.addView(ipBar);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0b0f19"));
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        webView.setWebViewClient(new WebViewClient());
        root.addView(webView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        webView.loadUrl(prefs.getString("url", DEFAULT_URL));
    }

    private void showIpDialog() {
        EditText input = new EditText(this);
        input.setText(prefs.getString("url", DEFAULT_URL));
        new AlertDialog.Builder(this)
            .setTitle("Endereço do PC TV Box")
            .setView(input)
            .setPositiveButton("Conectar", (d, w) -> {
                String url = input.getText().toString().trim();
                if (!url.startsWith("http")) url = "http://" + url;
                if (!url.endsWith("/remote")) url = url + "/remote";
                prefs.edit().putString("url", url).apply();
                webView.loadUrl(url);
            })
            .setNegativeButton("Cancelar", null)
            .show();
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode == KeyEvent.KEYCODE_VOLUME_UP) {
            webView.evaluateJavascript("window.send && window.send('vol_up')", null);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_VOLUME_DOWN) {
            webView.evaluateJavascript("window.send && window.send('vol_down')", null);
            return true;
        }
        if (keyCode == KeyEvent.KEYCODE_BACK) {
            webView.evaluateJavascript("window.send && window.send('back')", null);
            return true;
        }
        return super.onKeyDown(keyCode, event);
    }
}
