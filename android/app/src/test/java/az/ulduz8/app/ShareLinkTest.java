package az.ulduz8.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

/** Worker-in oxucu yönləndirməsi ilə eyni nəticə (.github/x-worker/worker.js, tests/x-worker.test.cjs). */
public class ShareLinkTest {
    @Test
    public void shareLinkOpensTheStoryDirectly() {
        assertEquals("https://8ulduz.az/?utm_source=android#/xeber/7623d028350c89a7?h=26112901",
                ShareLink.direct("https://www.8ulduz.az/7623d028350c89a7?h=26112901"));
        assertEquals("https://8ulduz.az/?utm_source=android#/xeber/7623d028350c89a7",
                ShareLink.direct("https://www.8ulduz.az/7623d028350c89a7"));
        assertEquals("https://8ulduz.az/?utm_source=android#/xeber/7623d028350c89a7?h=26112901",
                ShareLink.direct("https://www.8ulduz.az/7623d028350c89a7/?fbclid=x&h=26-11-29-01-99"));
    }

    @Test
    public void otherAddressesStayAsTheyAre() {
        String[] same = {
            "https://8ulduz.az/?utm_source=android",
            "https://8ulduz.az/#/xeber/7623d028350c89a7?h=26112901",
            "https://www.8ulduz.az/",
            "https://www.8ulduz.az/7623D028350C89A7",
            "https://www.8ulduz.az/7623d028350c89a7x",
            "https://www.8ulduz.az.evil.com/7623d028350c89a7",
            "http://www.8ulduz.az/7623d028350c89a7",
        };
        for (String url : same) assertEquals(url, ShareLink.direct(url));
        assertNull(ShareLink.direct(null));
    }
}
