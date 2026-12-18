package com.pctvbox.remote;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.KeyEvent;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.InterfaceAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.LinkedHashSet;
import java.util.Set;

public class MainActivity extends Activity {
    private static final int TV_PORT = 3740;
    private static final int UDP_PORT = 3741;
    private static final int REQ_VOICE = 1001;
    private WebView webView;
    private TextView statusBar;
    private SharedPreferences prefs;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = getSharedPreferences("pctvbox", MODE_PRIVATE);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0c0c0f"));

        LinearLayout header = new LinearLayout(this);
        header.setOrientation(LinearLayout.HORIZONTAL);
        header.setBackgroundColor(Color.parseColor("#11131a"));
        header.setPadding(24, 18, 24, 14);
        header.setGravity(Gravity.CENTER_VERTICAL);

        statusBar = new TextView(this);
        statusBar.setText("🔍 Procurando PC na rede...");
        statusBar.setTextColor(Color.parseColor("#cbd5e1"));
        statusBar.setTextSize(12.5f);
        LinearLayout.LayoutParams sp = new LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        header.addView(statusBar, sp);

        TextView retryBtn = new TextView(this);
        retryBtn.setText("🔄 Reconectar");
        retryBtn.setTextColor(Color.parseColor("#60a5fa"));
        retryBtn.setTextSize(12.5f);
        retryBtn.setPadding(16, 4, 16, 4);
        retryBtn.setOnClickListener(v -> autoDiscoverAndConnect());
        header.addView(retryBtn);

        TextView ipBtn = new TextView(this);
        ipBtn.setText("⚙ IP");
        ipBtn.setTextColor(Color.parseColor("#94a3b8"));
        ipBtn.setTextSize(12.5f);
        ipBtn.setPadding(12, 4, 4, 4);
        ipBtn.setOnClickListener(v -> showIpDialog());
        header.addView(ipBtn);

        root.addView(header);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0c0c0f"));
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        webView.addJavascriptInterface(new VoiceBridge(), "AndroidBridge");
        webView.setWebViewClient(new WebViewClient());
        root.addView(webView, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.MATCH_PARENT,
            LinearLayout.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        autoDiscoverAndConnect();
    }

    private boolean isServerReachable(String baseUrl) {
        try {
            URL u = new URL(baseUrl + "/api/info");
            HttpURLConnection conn = (HttpURLConnection) u.openConnection();
            conn.setConnectTimeout(900);
            conn.setReadTimeout(900);
            conn.setRequestMethod("GET");
            int code = conn.getResponseCode();
            conn.disconnect();
            return code == 200;
        } catch (Exception e) {
            return false;
        }
    }

    private String discoverViaUdp() {
        DatagramSocket socket = null;
        try {
            socket = new DatagramSocket();
            socket.setBroadcast(true);
            socket.setSoTimeout(1200);
            byte[] sendData = "PROJECT_TV_DISCOVER".getBytes("UTF-8");

            Set<InetAddress> targets = new LinkedHashSet<>();
            targets.add(InetAddress.getByName("255.255.255.255"));
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            while (ifaces != null && ifaces.hasMoreElements()) {
                NetworkInterface ni = ifaces.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    if (ia.getBroadcast() != null) targets.add(ia.getBroadcast());
                }
            }
            for (InetAddress addr : targets) {
                try {
                    socket.send(new DatagramPacket(sendData, sendData.length, addr, UDP_PORT));
                } catch (Exception ignored) {}
            }

            byte[] buf = new byte[128];
            DatagramPacket resp = new DatagramPacket(buf, buf.length);
            socket.receive(resp);
            String body = new String(resp.getData(), 0, resp.getLength(), "UTF-8").trim();
            if (body.startsWith("PROJECT_TV_HERE:")) {
                String port = body.substring("PROJECT_TV_HERE:".length()).trim();
                return "http://" + resp.getAddress().getHostAddress() + ":" + port;
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) socket.close();
        }
        return null;
    }

    private void autoDiscoverAndConnect() {
        runOnUiThread(() -> statusBar.setText("🔍 Procurando Project TV UI..."));
        new Thread(() -> {
            String found = null;

            // 1. Try UDP auto-discovery across Wi-Fi & USB tethering
            String udpBase = discoverViaUdp();
            if (udpBase != null && isServerReachable(udpBase)) {
                found = udpBase;
            }

            // 2. Fallback candidates (saved IP, USB tether IP, Wi-Fi IP, ADB localhost)
            if (found == null) {
                Set<String> candidates = new LinkedHashSet<>();
                String saved = prefs.getString("base_url", "");
                if (!saved.isEmpty()) candidates.add(saved);
                candidates.add("http://10.214.102.171:" + TV_PORT);
                candidates.add("http://192.168.100.35:" + TV_PORT);
                candidates.add("http://127.0.0.1:" + TV_PORT);

                for (String base : candidates) {
                    if (isServerReachable(base)) {
                        found = base;
                        break;
                    }
                }
            }

            final String finalBase = found;
            runOnUiThread(() -> {
                if (finalBase != null) {
                    prefs.edit().putString("base_url", finalBase).apply();
                    statusBar.setText("🟢 " + finalBase.replace("http://", ""));
                    webView.loadUrl(finalBase + "/remote");
                } else {
                    statusBar.setText("🔴 PC não encontrado — toque em Reconectar");
                    webView.loadDataWithBaseURL(null,
                        "<html><body style='background:#0c0c0f;color:#e8eaed;font-family:sans-serif;padding:40px 24px;text-align:center'>"
                        + "<h2 style='margin-bottom:12px'>PC não encontrado</h2>"
                        + "<p style='color:#9aa0a6;line-height:1.5'>Verifique se o <b>Project TV UI</b> está aberto no PC e se ambos estão na mesma rede Wi-Fi ou cabo USB.</p>"
                        + "<p style='color:#60a5fa;margin-top:20px'>Toque em <b>🔄 Reconectar</b> ou <b>⚙ IP</b> acima.</p>"
                        + "</body></html>", "text/html", "UTF-8", null);
                }
            });
        }).start();
    }

    public class VoiceBridge {
        @JavascriptInterface
        public void startVoice() {
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                    intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR");
                    intent.putExtra(RecognizerIntent.EXTRA_PROMPT, "Fale o comando para a TV...");
                    startActivityForResult(intent, REQ_VOICE);
                } catch (Exception ignored) {}
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_VOICE && resultCode == RESULT_OK && data != null) {
            ArrayList<String> matches = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (matches != null && !matches.isEmpty()) {
                String spoken = matches.get(0).replace("\\", "\\\\").replace("'", "\\'");
                webView.evaluateJavascript("window.onNativeVoice && window.onNativeVoice('" + spoken + "')", null);
            }
        }
    }

    private void showIpDialog() {
        EditText input = new EditText(this);
        input.setText(prefs.getString("base_url", "http://10.214.102.171:" + TV_PORT));
        new AlertDialog.Builder(this)
            .setTitle("IP do Project TV UI")
            .setView(input)
            .setPositiveButton("Conectar", (d, w) -> {
                String raw = input.getText().toString().trim().replaceAll("/remote$", "").replaceAll("/$", "");
                if (!raw.startsWith("http")) raw = "http://" + raw;
                if (!raw.matches(".*:\\d+$")) raw = raw + ":" + TV_PORT;
                prefs.edit().putString("base_url", raw).apply();
                statusBar.setText("🟢 " + raw.replace("http://", ""));
                webView.loadUrl(raw + "/remote");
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
