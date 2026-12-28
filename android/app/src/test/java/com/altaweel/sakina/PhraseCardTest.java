package com.altaweel.sakina;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertTrue;

import java.util.TimeZone;
import org.junit.Test;

/** قواعد ظهور العبارات الدورية واستعادة مواعيد الفقاعة */
public class PhraseCardTest {
    private static final TimeZone UTC = TimeZone.getTimeZone("UTC");
    private static final long MIN = 60_000L;

    @Test
    public void nextSlotIsAlwaysInTheFutureAndAligned() {
        assertEquals(15 * MIN, PhraseCard.nextSlot(0, 15, UTC));
        assertEquals(15 * MIN, PhraseCard.nextSlot(14 * MIN + 59_000, 15, UTC));
        assertEquals(30 * MIN, PhraseCard.nextSlot(15 * MIN, 15, UTC));
        assertEquals(24 * 60 * MIN, PhraseCard.nextSlot(23 * 60 * MIN + 30 * MIN, 60, UTC));
        // كل درجات الشريط تقسم اليوم: لا موعدان متقاربان حول منتصف الليل
        for (int e : new int[] {5, 10, 15, 20, 30, 40, 45, 60, 90, 120, 180, 240}) {
            assertEquals(24 * 60 * MIN, PhraseCard.nextSlot((24 * 60 - e) * MIN, e, UTC));
        }
        // منطقة بنصف ساعة: المحاذاة على الساعة المحلية
        TimeZone india = TimeZone.getTimeZone("Asia/Kolkata");
        assertEquals(30 * MIN, PhraseCard.nextSlot(0, 60, india));
    }

    @Test
    public void lateCardIsNotFollowedByAnother() {
        long now = 1_000 * MIN;
        assertTrue(PhraseCard.tooSoon(now - MIN, now, 15));
        assertFalse(PhraseCard.tooSoon(now - 8 * MIN, now, 15));
        assertFalse(PhraseCard.tooSoon(0, now, 15));
        // تغيّرت ساعة الهاتف إلى الوراء: لا تتوقف العبارات
        assertFalse(PhraseCard.tooSoon(now + 60 * MIN, now, 15));
    }

    @Test
    public void positionStaysOnScreen() {
        assertEquals(0, PhraseCard.offset(1000, 200, 0));
        assertEquals(400, PhraseCard.offset(1000, 200, 50));
        assertEquals(800, PhraseCard.offset(1000, 200, 140));
        assertEquals(0, PhraseCard.offset(100, 200, 50));
    }

    @Test
    public void quietHoursMayCrossMidnight() {
        assertTrue(PhraseCard.quietAt(23 * 60, true, 22 * 60, 7 * 60));
        assertTrue(PhraseCard.quietAt(60, true, 22 * 60, 7 * 60));
        assertFalse(PhraseCard.quietAt(7 * 60, true, 22 * 60, 7 * 60));
        assertFalse(PhraseCard.quietAt(23 * 60, false, 22 * 60, 7 * 60));
        assertTrue(PhraseCard.quietAt(13 * 60, true, 12 * 60, 14 * 60));
        assertFalse(PhraseCard.quietAt(13 * 60, true, 8 * 60, 8 * 60));
    }

    @Test
    public void skippedAroundPrayerTime() {
        long at = 1_000 * MIN;
        String json = "{\"items\":[{\"k\":\"asr\",\"at\":" + at + "}]}";
        assertTrue(PhraseCard.nearPrayer(json, at - 4 * MIN));
        assertTrue(PhraseCard.nearPrayer(json, at + 20 * MIN));
        assertFalse(PhraseCard.nearPrayer(json, at - 6 * MIN));
        assertFalse(PhraseCard.nearPrayer(json, at + 26 * MIN));
        assertFalse(PhraseCard.nearPrayer(null, at));
    }

    @Test
    public void snoozeSurvivesRebootWithinAnHour() {
        long now = 10_000_000L;
        assertEquals(now + 5, OverlayScheduler.snoozeAfterBoot(now + 5, now));
        assertEquals(now + MIN, OverlayScheduler.snoozeAfterBoot(now - 10 * MIN, now));
        assertEquals(0, OverlayScheduler.snoozeAfterBoot(now - 61 * MIN, now));
    }

    @Test
    public void overlayTimeFollowsTheCurrentZone() {
        long utc = OverlayScheduler.localTime("2026-12-24T06:30", UTC, 0);
        long damascus = OverlayScheduler.localTime("2026-12-24T06:30", TimeZone.getTimeZone("GMT+3"), 0);
        assertEquals(3 * 3_600_000L, utc - damascus);
        assertEquals(77, OverlayScheduler.localTime("", UTC, 77));
    }
}
