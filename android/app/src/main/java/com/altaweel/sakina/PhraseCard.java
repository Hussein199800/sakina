package com.altaweel.sakina;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.Insets;
import android.graphics.Point;
import android.graphics.Rect;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Calendar;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * العبارات الدورية: بطاقة مربعة صامتة تظهر ثوانيَ فوق التطبيقات ثم تختفي وحدها.
 * منبّه واحد للموعد لا يوقظ الهاتف، ويجدول الذي بعده. إن حان الموعد والشاشة مطفأة أو مقفلة انتظرت عبارة
 * واحدة (مهما تعددت المواعيد) وظهرت عند فتح القفل. ولا تظهر في ساعات الهدوء ولا قرب وقت الصلاة ولا فوق فقاعة ورد.
 */
public final class PhraseCard {
    static final String ACTION_PHRASE = "com.altaweel.sakina.SHOW_PHRASE";
    static final String KEY_CONFIG = "phrases";
    static final String KEY_INDEX = "phraseIndex";
    static final String KEY_NEXT = "phraseNext";
    static final String EXTRA_AT = "at";
    private static final int ALARM_ID = 6998;
    static final long SHOW_MS = 5_000;
    static final String ACTION_WAIT = "com.altaweel.sakina.WAIT_UNLOCK";
    static final String KEY_WAITING = "phraseWaiting";
    static final String KEY_SHOWN = "phraseShownAt";
    private static final int WAIT_ID = 6997;
    private static BroadcastReceiver unlock;
    static final long BEFORE_PRAYER_MS = 5 * 60_000;
    static final long AFTER_PRAYER_MS = 25 * 60_000;

    /** يُنشأ عند أول عرض فقط، فتُختبر القواعد الزمنية دون أندرويد */
    private static final class Ui { static final Handler MAIN = new Handler(Looper.getMainLooper()); }
    private static View current;
    private static Runnable dismissTask;

    private PhraseCard() {}

    private static SharedPreferences prefs(Context c) {
        return c.getSharedPreferences(OverlayScheduler.PREFS, Context.MODE_PRIVATE);
    }

    static JSONObject config(Context c) {
        try { return new JSONObject(prefs(c).getString(KEY_CONFIG, "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    /** يحفظ إعداد العبارات ويجدول التالية، أو يلغيها إن أُوقفت */
    static void configure(Context c, JSONObject cfg) {
        prefs(c).edit().putString(KEY_CONFIG, cfg == null ? "{}" : cfg.toString()).apply();
        scheduleNext(c);
        if (cfg == null || !cfg.optBoolean("on", false)) { stopWaiting(c); hide(c); }
    }

    /** الموعد التالي: بداية الفترة القادمة بالساعة المحلية (مثلاً ٩:٠٠ ثم ٩:١٥) */
    static long nextSlot(long now, int everyMin, TimeZone tz) {
        Calendar cal = Calendar.getInstance(tz);
        cal.setTimeInMillis(now);
        int m = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        int add = everyMin - m % everyMin;
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis() + add * 60_000L;
    }

    /** هل الدقيقة m داخل ساعات الهدوء؟ (تمتد عبر منتصف الليل إذا كانت البداية بعد النهاية) */
    static boolean quietAt(int m, boolean on, int from, int to) {
        if (!on || from == to) return false;
        return from < to ? m >= from && m < to : m >= from || m < to;
    }

    static boolean nearPrayer(String widgetJson, long now) {
        try {
            JSONArray items = new JSONObject(widgetJson == null ? "{}" : widgetJson).optJSONArray("items");
            for (int i = 0; items != null && i < items.length(); i++) {
                long at = items.getJSONObject(i).optLong("at", 0);
                if (now >= at - BEFORE_PRAYER_MS && now <= at + AFTER_PRAYER_MS) return true;
            }
        } catch (Exception ignored) { }
        return false;
    }

    static void scheduleNext(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        am.cancel(intent(c, 0));
        JSONObject cfg = config(c);
        JSONArray list = cfg.optJSONArray("list");
        if (!cfg.optBoolean("on", false) || list == null || list.length() == 0) {
            prefs(c).edit().remove(KEY_NEXT).apply();
            return;
        }
        int every = Math.max(5, Math.min(240, cfg.optInt("every", 60)));
        long at = nextSlot(System.currentTimeMillis(), every, TimeZone.getDefault());
        PendingIntent pi = intent(c, at);
        // RTC دون WAKEUP: لا يوقظ الهاتف من أجل عبارة
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, at, pi);
            else am.setWindow(AlarmManager.RTC, at, 10 * 60_000, pi);
        } catch (SecurityException e) {
            am.setWindow(AlarmManager.RTC, at, 10 * 60_000, pi);
        }
        prefs(c).edit().putLong(KEY_NEXT, at).apply();
    }

    private static PendingIntent intent(Context c, long at) {
        Intent i = new Intent(c, OverlayReceiver.class);
        i.setAction(ACTION_PHRASE);
        i.putExtra(EXTRA_AT, at);
        return PendingIntent.getBroadcast(c, ALARM_ID, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** بعد عبارة ظهرت متأخرة عند فتح القفل، لا يأتي موعد قريب بعبارة ثانية ملاصقة لها */
    static boolean tooSoon(long shownAt, long now, int everyMin) {
        return shownAt > 0 && now >= shownAt && now - shownAt < everyMin * 30_000L;
    }

    /** حلّ موعد عبارة: تُجدول التالية أولاً، ثم تُعرض هذه، أو تنتظر فتح القفل */
    static void onAlarm(Context c, long at) {
        scheduleNext(c);
        JSONObject cfg = config(c);
        if (!cfg.optBoolean("on", false) || !BubbleView.canShow(c)) return;
        long now = System.currentTimeMillis();
        // موعد وقع في ساعات الهدوء لا ينتظر، ولو وصل المنبّه بعدها لأن الهاتف كان نائماً
        if (blocked(c, cfg, at > 0 ? at : now)) return;
        if (tooSoon(prefs(c).getLong(KEY_SHOWN, 0), now, cfg.optInt("every", 60))) return;
        if (isOpen(c)) showNext(c, cfg, now);
        else waitForUnlock(c);
    }

    private static boolean isOpen(Context c) {
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
        return pm != null && pm.isInteractive() && (km == null || !km.isKeyguardLocked());
    }

    private static boolean blocked(Context c, JSONObject cfg, long when) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(when);
        JSONObject q = cfg.optJSONObject("quiet");
        if (q != null && quietAt(cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE), q.optBoolean("on", false), q.optInt("from", 0), q.optInt("to", 0))) return true;
        if (OverlayScheduler.inQuiet(c, when)) return true;
        return nearPrayer(c.getSharedPreferences(SakinaWidgetProvider.PREFS, Context.MODE_PRIVATE).getString(SakinaWidgetProvider.KEY_DATA, null), when);
    }

    private static void showNext(Context c, JSONObject cfg, long now) {
        stopWaiting(c);
        if (blocked(c, cfg, now)) return;
        JSONArray list = cfg.optJSONArray("list");
        if (list == null || list.length() == 0) return;
        int i = prefs(c).getInt(KEY_INDEX, 0) % list.length();
        JSONObject p = list.optJSONObject(i);
        if (p == null) return;
        prefs(c).edit().putInt(KEY_INDEX, (i + 1) % list.length()).putLong(KEY_SHOWN, now).apply();
        try { cfg.put("ms", p.optLong("ms", SHOW_MS)); cfg.put("w", p.optInt("w", 0)); } catch (Exception ignored) { }
        show(c, p.optString("t"), p.optString("s"), cfg);
    }

    /**
     * أندرويد لا يوصل «فُتح القفل» إلى تطبيق مغلق، فنجمع طريقتين: مستقبِل ما دامت العملية حية (فوري)،
     * ومنبّه لا يوقظ الهاتف: يصل عند إضاءة الشاشة، ثم يعيد الفحص كل ٥ ثوانٍ حتى يُفتح القفل.
     */
    private static void waitForUnlock(Context ctx) {
        Context c = ctx.getApplicationContext();
        prefs(c).edit().putBoolean(KEY_WAITING, true).apply();
        if (unlock == null) {
            unlock = new BroadcastReceiver() {
                @Override
                public void onReceive(Context context, Intent intent) { checkWaiting(context); }
            };
            IntentFilter f = new IntentFilter(Intent.ACTION_USER_PRESENT);
            if (Build.VERSION.SDK_INT >= 33) c.registerReceiver(unlock, f, Context.RECEIVER_NOT_EXPORTED);
            else c.registerReceiver(unlock, f);
        }
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        long at = System.currentTimeMillis() + (pm != null && pm.isInteractive() ? 5_000 : 60_000);
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = waitIntent(c);
        try {
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExact(AlarmManager.RTC, at, pi);
            else am.set(AlarmManager.RTC, at, pi);
        } catch (SecurityException e) {
            am.set(AlarmManager.RTC, at, pi);
        }
    }

    static void checkWaiting(Context c) {
        if (!prefs(c).getBoolean(KEY_WAITING, false)) { stopWaiting(c); return; }
        JSONObject cfg = config(c);
        long now = System.currentTimeMillis();
        if (!cfg.optBoolean("on", false) || !BubbleView.canShow(c) || blocked(c, cfg, now)) { stopWaiting(c); return; }
        if (isOpen(c)) showNext(c, cfg, now);
        else waitForUnlock(c);
    }

    private static void stopWaiting(Context ctx) {
        Context c = ctx.getApplicationContext();
        prefs(c).edit().remove(KEY_WAITING).apply();
        if (unlock != null) {
            try { c.unregisterReceiver(unlock); } catch (Exception ignored) { }
            unlock = null;
        }
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am != null) am.cancel(waitIntent(c));
    }

    private static PendingIntent waitIntent(Context c) {
        Intent i = new Intent(c, OverlayReceiver.class);
        i.setAction(ACTION_WAIT);
        return PendingIntent.getBroadcast(c, WAIT_ID, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void show(Context ctx, final String text, final String source, final JSONObject style) {
        final Context app = ctx.getApplicationContext();
        Ui.MAIN.post(() -> showOnMain(app, text, source, style));
    }

    static void hide(Context ctx) {
        final Context app = ctx.getApplicationContext();
        Ui.MAIN.post(() -> dismiss(app));
    }

    private static int dp(Context c, float v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics());
    }

    private static int color(JSONObject o, String key, String def) {
        try { return Color.parseColor(o.optString(key, def)); } catch (Exception e) { return Color.parseColor(def); }
    }

    private static void showOnMain(final Context app, String text, String source, JSONObject style) {
        // فقاعة الورد أهم: لا تُغلق ولا تُغطّى
        if (!BubbleView.canShow(app) || BubbleView.isShowing() || text == null || text.isEmpty()) return;
        WindowManager wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
        if (wm == null) return;
        dismiss(app);
        int side = Math.max(120, Math.min(300, style.optInt("side", 150)));
        int wide = Math.max(side, Math.min(320, style.optInt("w", side)));
        int alpha = Math.max(50, Math.min(100, style.optInt("alpha", 100)));
        int ink = color(style, "ink", "#FFFFFF");
        int accent = color(style, "accent", "#D4A373");
        int back = color(style, "bg", "#1F5E43");
        String shape = style.optString("shape", "square");
        int[] screen = usable(wm);

        LinearLayout col = new LinearLayout(app);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        TextView t = new TextView(app);
        t.setText(text);
        t.setTextColor(ink);
        t.setTypeface(Typeface.SERIF, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setTextDirection(View.TEXT_DIRECTION_RTL);
        t.setLineSpacing(0, 1.25f);
        // الخلفية الشفافة: ظل بلونها حول الحروف حتى تبقى مقروءة فوق أي تطبيق
        if (alpha < 100) t.setShadowLayer(dp(app, 3), 0, 0, back);
        col.addView(t);
        if (source != null && !source.isEmpty()) {
            TextView s = new TextView(app);
            s.setText(source);
            s.setTextColor(accent);
            s.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            s.setGravity(Gravity.CENTER);
            s.setPadding(0, dp(app, 6), 0, 0);
            if (alpha < 100) s.setShadowLayer(dp(app, 3), 0, 0, back);
            col.addView(s);
        }

        // الدائرة تكبر حتى تحتوي النص، فإن لم يتسع صارت البطاقة مربعة
        int size = Math.max(14, Math.min(34, style.optInt("sp", 17)));
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, size);
        int w = dp(app, wide);
        int minH = 0;
        if ("circle".equals(shape)) {
            int d = side;
            while (d <= 300 && heightAt(col, (int) (dp(app, d) * 0.72f)) > dp(app, d) * 0.76f) d += 10;
            if (d > 300) { shape = "square"; w = Math.max(w, dp(app, 210)); } else { w = dp(app, d); minH = w; int pad = (int) (w * 0.14f); col.setPadding(pad, 0, pad, 0); }
        }
        if ("square".equals(shape)) { minH = dp(app, side); col.setPadding(dp(app, 10), dp(app, 26), dp(app, 10), dp(app, 12)); }
        else if ("wide".equals(shape)) col.setPadding(dp(app, 34), dp(app, 14), dp(app, 16), dp(app, 14));
        else if ("pill".equals(shape)) col.setPadding(dp(app, 38), dp(app, 12), dp(app, 24), dp(app, 12));
        w = Math.min(w, screen[0]);
        while (size > 12 && heightAt(col, w) > screen[1] * 0.9f) t.setTextSize(TypedValue.COMPLEX_UNIT_SP, --size);
        int h = Math.max(minH, heightAt(col, w));

        final FrameLayout root = new FrameLayout(app);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius("circle".equals(shape) ? w / 2f : dp(app, "pill".equals(shape) ? 34 : 24));
        bg.setColor(Color.argb(Math.round(alpha * 2.55f), Color.red(back), Color.green(back), Color.blue(back)));
        bg.setStroke(dp(app, 1), accent);
        root.setBackground(bg);
        // ظل الارتفاع يظهر خلف الخلفية الشفافة فيعكّرها
        if (alpha == 100) root.setElevation(dp(app, 8));
        root.addView(col, new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        TextView close = new TextView(app);
        close.setText("✕");
        close.setTextColor(ink);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        close.setContentDescription("إغلاق");
        close.setOnClickListener(v -> dismiss(app));
        // مساحة اللمس ٤٤ كاملة، والعلامة حيث لا تزاحم النص
        boolean circle = "circle".equals(shape);
        boolean square = "square".equals(shape);
        close.setGravity(circle ? Gravity.TOP | Gravity.CENTER_HORIZONTAL : square ? Gravity.TOP | Gravity.LEFT : Gravity.CENTER);
        if (circle) close.setPadding(0, dp(app, 4), 0, 0);
        if (square) close.setPadding(dp(app, 12), dp(app, 5), 0, 0);
        root.addView(close, new FrameLayout.LayoutParams(dp(app, 44), dp(app, 44), circle ? Gravity.TOP | Gravity.CENTER_HORIZONTAL : square ? Gravity.TOP | Gravity.LEFT : Gravity.CENTER_VERTICAL | Gravity.LEFT));

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            w, h,
            Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        // الموضع نسبة من المساحة الحرة، فيصح على كل مقاس شاشة
        lp.gravity = Gravity.TOP | Gravity.LEFT;
        lp.x = offset(screen[0], w, style.optInt("x", 50));
        lp.y = offset(screen[1], h, style.optInt("y", 6));
        try { wm.addView(root, lp); } catch (Exception e) { return; }
        current = root;
        root.setAlpha(0f);
        root.animate().alpha(1f).setDuration(220).start();
        dismissTask = () -> dismiss(app);
        Ui.MAIN.postDelayed(dismissTask, Math.max(3_000, Math.min(60_000, style.optLong("ms", SHOW_MS))));
    }

    static int offset(int space, int size, int percent) {
        return Math.max(0, space - size) * Math.max(0, Math.min(100, percent)) / 100;
    }

    private static int heightAt(View v, int width) {
        v.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
        return v.getMeasuredHeight();
    }

    /** مساحة الشاشة بين شريطي النظام، وهي ما تُحسب منه إحداثيات النافذة */
    @SuppressWarnings("deprecation")
    private static int[] usable(WindowManager wm) {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowMetrics m = wm.getMaximumWindowMetrics();
            Rect b = m.getBounds();
            Insets in = m.getWindowInsets().getInsetsIgnoringVisibility(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            return new int[] {b.width() - in.left - in.right, b.height() - in.top - in.bottom};
        }
        Point p = new Point();
        wm.getDefaultDisplay().getSize(p);
        return new int[] {p.x, p.y};
    }

    static void dismiss(Context app) {
        if (dismissTask != null) Ui.MAIN.removeCallbacks(dismissTask);
        dismissTask = null;
        if (current == null) return;
        WindowManager wm = (WindowManager) app.getSystemService(Context.WINDOW_SERVICE);
        try { if (wm != null) wm.removeView(current); } catch (Exception ignored) { }
        current = null;
    }
}
