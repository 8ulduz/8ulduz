package az.ulduz8.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Saytın paylaşım keçidi {@code https://www.8ulduz.az/<id>?h=<yymmddhh>} (assets/app.js {@code shareUrl}).
 * Brauzerdə onu Worker (.github/x-worker/worker.js) 302 ilə {@code https://8ulduz.az/#/xeber/<id>?h=…}-ə keçirir.
 * Tətbiq həmin ünvanı özü qurur: yönləndirmə, www hostuna ayrıca DNS/TLS bağlantısı və Custom Tab ünvan sətri olmur.
 * Qayda Worker-inkinin eynisidir (ID, h: yalnız rəqəmlər, ən çox 8).
 */
final class ShareLink {
    private static final String SITE = "https://8ulduz.az/?utm_source=android";
    private static final Pattern SHARE =
            Pattern.compile("^https://www\\.8ulduz\\.az/([0-9a-f]{16})/?(?:\\?([^#]*))?(?:#.*)?$");

    private ShareLink() {}

    /** Paylaşım keçidi deyilsə ünvan olduğu kimi qayıdır. */
    static String direct(String url) {
        if (url == null) return null;
        Matcher m = SHARE.matcher(url);
        if (!m.matches()) return url;
        String hour = "";
        String query = m.group(2);
        if (query != null) {
            for (String pair : query.split("&")) {
                if (pair.startsWith("h=")) {
                    hour = pair.substring(2).replaceAll("\\D", "");
                    if (hour.length() > 8) hour = hour.substring(0, 8);
                    break;
                }
            }
        }
        return SITE + "#/xeber/" + m.group(1) + (hour.isEmpty() ? "" : "?h=" + hour);
    }
}
