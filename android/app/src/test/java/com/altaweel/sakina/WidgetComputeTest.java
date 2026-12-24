package com.altaweel.sakina;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.TimeZone;
import org.junit.Test;

/** حساب ما يعرضه الويدجت من المواقيت المحفوظة */
public class WidgetComputeTest {
    private static final String DATA = "{\"city\":\"دمشق\",\"tz\":\"Asia/Damascus\",\"arab\":false,\"items\":["
        + "{\"k\":\"dhuhr\",\"name\":\"الظهر\",\"at\":1000,\"wird\":\"morning\",\"wirdLabel\":\"أذكار الصباح\"},"
        + "{\"k\":\"asr\",\"name\":\"العصر\",\"at\":2000,\"wird\":\"evening\",\"wirdLabel\":\"أذكار المساء\"},"
        + "{\"k\":\"maghrib\",\"name\":\"المغرب\",\"at\":3000,\"wird\":\"evening\",\"wirdLabel\":\"أذكار المساء\"}]}";

    @Test
    public void nextPrayerAndWirdFollowTheClock() {
        SakinaWidgetProvider.Shown v = SakinaWidgetProvider.compute(DATA, 1500);
        assertTrue(v.available);
        assertEquals("العصر", v.prayer);
        assertEquals(2000, v.nextAt);
        assertEquals("morning", v.wird);
        assertEquals("دمشق", v.city);
        v = SakinaWidgetProvider.compute(DATA, 2500);
        assertEquals("المغرب", v.prayer);
        assertEquals("evening", v.wird);
    }

    @Test
    public void unavailableWhenNoFutureTimesOrBadData() {
        assertFalse(SakinaWidgetProvider.compute(DATA, 9000).available);
        assertFalse(SakinaWidgetProvider.compute("not json", 0).available);
        assertFalse(SakinaWidgetProvider.compute(null, 0).available);
    }

    @Test
    public void wideRowShowsTheNextPrayersDayAndDashForMissing() {
        String two = "{\"tz\":\"UTC\",\"arab\":false,\"items\":["
            + "{\"k\":\"fajr\",\"d\":\"1970-01-01\",\"at\":18000000},"
            + "{\"k\":\"dhuhr\",\"d\":\"1970-01-01\",\"at\":43200000},"
            + "{\"k\":\"fajr\",\"d\":\"1970-01-02\",\"at\":104460000}]}";
        SakinaWidgetProvider.Shown v = SakinaWidgetProvider.compute(two, 20000000);
        assertEquals("dhuhr", v.nextKey);
        assertEquals("5:00 ص", v.times[0]);
        assertEquals("12:00 م", v.times[1]);
        assertEquals("—", v.times[2]);
        // بعد آخر صلاة اليوم يظهر صف الغد
        v = SakinaWidgetProvider.compute(two, 50000000);
        assertEquals("fajr", v.nextKey);
        assertEquals("5:01 ص", v.times[0]);
        assertEquals("—", v.times[1]);
        // لا بيانات: كل الخانات شرطة
        for (String t : SakinaWidgetProvider.compute(null, 0).times) assertEquals("—", t);
    }

    @Test
    public void clockUses12hAndDigits() {
        TimeZone utc = TimeZone.getTimeZone("UTC");
        assertEquals("1:05 م", SakinaWidgetProvider.clock(13 * 3600_000L + 5 * 60_000L, utc, false));
        assertEquals("١٢:٠٠ ص", SakinaWidgetProvider.clock(0, utc, true));
    }
}
