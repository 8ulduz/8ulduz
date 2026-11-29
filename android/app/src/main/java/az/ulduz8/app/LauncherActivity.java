package az.ulduz8.app;

import android.net.Uri;

/**
 * Kitabxananın LauncherActivity-si, bir fərqlə: paylaşım keçidi (www.8ulduz.az/&lt;id&gt;) yönləndirməsiz,
 * birbaşa saytın xəbər ünvanı ilə açılır (ShareLink). Manifestdə komponentin adı dəyişmir: ana ekrandakı ikon və
 * qısa yollar köhnə ad ({@code com.google.androidbrowserhelper.trusted.LauncherActivity}) ilə activity-alias-dır.
 */
public class LauncherActivity extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    @Override
    protected Uri getLaunchingUrl() {
        Uri url = super.getLaunchingUrl(); // kitabxananın yoxlamasından keçmiş ünvan
        String direct = ShareLink.direct(url.toString());
        return direct.equals(url.toString()) ? url : Uri.parse(direct);
    }
}
