package com.altaweel.sakina;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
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
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.util.Calendar;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * العبارات الدورية: بطاقة مربعة صامتة تظهر ثوانيَ فوق التطبيقات ثم تختفي وحدها.
 * منبّه واحد فقط في كل وقت، لا يوقظ الهاتف، ويجدول الذي بعده. لا تظهر والشاشة مطفأة أو مقفلة،
 * ولا في ساعات الهدوء، ولا قرب وقت الصلاة، ولا فوق فقاعة ورد ظاهرة، ولا يُعوَّض ما فات.
 */
public final class PhraseCard {
    static final String ACTION_PHRASE = "com.altaweel.sakina.SHOW_PHRASE";
    static final String KEY_CONFIG = "phrases";
    static final String KEY_INDEX = "phraseIndex";
    static final String KEY_NEXT = "phraseNext";
    static final String EXTRA_AT = "at";
    private static final int ALARM_ID = 6998;
    static final long SHOW_MS = 5_000;
    /** تأخر أكبر من هذا يعني أن الهاتف كان نائماً: تُتخطى العبارة ولا تظهر متأخرة */
    static final long MAX_LATE_MS = 12 * 60_000;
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
        if (cfg == null || !cfg.optBoolean("on", false)) hide(c);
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

    /** حلّ موعد عبارة: تُجدول التالية أولاً، ثم تُعرض هذه إن كان الوقت مناسباً */
    static void onAlarm(Context c, long at) {
        scheduleNext(c);
        JSONObject cfg = config(c);
        if (!cfg.optBoolean("on", false) || !BubbleView.canShow(c)) return;
        long now = System.currentTimeMillis();
        if (at > 0 && now - at > MAX_LATE_MS) return;
        PowerManager pm = (PowerManager) c.getSystemService(Context.POWER_SERVICE);
        if (pm == null || !pm.isInteractive()) return;
        KeyguardManager km = (KeyguardManager) c.getSystemService(Context.KEYGUARD_SERVICE);
        if (km != null && km.isKeyguardLocked()) return;
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(now);
        JSONObject q = cfg.optJSONObject("quiet");
        if (q != null && quietAt(cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE), q.optBoolean("on", false), q.optInt("from", 0), q.optInt("to", 0))) return;
        if (OverlayScheduler.inQuiet(c, now)) return;
        if (nearPrayer(c.getSharedPreferences(SakinaWidgetProvider.PREFS, Context.MODE_PRIVATE).getString(SakinaWidgetProvider.KEY_DATA, null), now)) return;
        JSONArray list = cfg.optJSONArray("list");
        if (list == null || list.length() == 0) return;
        int i = prefs(c).getInt(KEY_INDEX, 0) % list.length();
        JSONObject p = list.optJSONObject(i);
        if (p == null) return;
        prefs(c).edit().putInt(KEY_INDEX, (i + 1) % list.length()).apply();
        show(c, p.optString("t"), p.optString("s"), cfg);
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
        int side = dp(app, Math.max(120, Math.min(280, style.optInt("side", 150))));
        int ink = color(style, "ink", "#FFFFFF");
        int accent = color(style, "accent", "#D4A373");

        final FrameLayout root = new FrameLayout(app);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        GradientDrawable bg = new GradientDrawable();
        bg.setCornerRadius(dp(app, 24));
        bg.setColor(color(style, "bg", "#1F5E43"));
        bg.setStroke(dp(app, 1), accent);
        root.setBackground(bg);
        root.setElevation(dp(app, 8));
        root.setMinimumWidth(side);
        root.setMinimumHeight(side);

        LinearLayout col = new LinearLayout(app);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setPadding(dp(app, 10), dp(app, 26), dp(app, 10), dp(app, 12));
        TextView t = new TextView(app);
        t.setText(text);
        t.setTextColor(ink);
        t.setTextSize(TypedValue.COMPLEX_UNIT_SP, Math.max(14, Math.min(34, style.optInt("sp", 17))));
        t.setTypeface(Typeface.SERIF, Typeface.BOLD);
        t.setGravity(Gravity.CENTER);
        t.setTextDirection(View.TEXT_DIRECTION_RTL);
        t.setLineSpacing(0, 1.25f);
        col.addView(t);
        if (source != null && !source.isEmpty()) {
            TextView s = new TextView(app);
            s.setText(source);
            s.setTextColor(accent);
            s.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
            s.setGravity(Gravity.CENTER);
            s.setPadding(0, dp(app, 8), 0, 0);
            col.addView(s);
        }
        root.addView(col, new FrameLayout.LayoutParams(side, FrameLayout.LayoutParams.WRAP_CONTENT, Gravity.CENTER));

        TextView close = new TextView(app);
        close.setText("✕");
        close.setTextColor(ink);
        close.setTextSize(TypedValue.COMPLEX_UNIT_SP, 13);
        // العلامة في الزاوية، ومساحة اللمس ٤٤ كاملة
        close.setGravity(Gravity.TOP | Gravity.LEFT);
        close.setPadding(dp(app, 12), dp(app, 5), 0, 0);
        close.setContentDescription("إغلاق");
        close.setOnClickListener(v -> dismiss(app));
        root.addView(close, new FrameLayout.LayoutParams(dp(app, 44), dp(app, 44), Gravity.TOP | Gravity.LEFT));

        WindowManager.LayoutParams lp = new WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT);
        String pos = style.optString("pos", "top");
        lp.gravity = Gravity.CENTER_HORIZONTAL | ("center".equals(pos) ? Gravity.CENTER_VERTICAL : "bottom".equals(pos) ? Gravity.BOTTOM : Gravity.TOP);
        lp.y = "center".equals(pos) ? 0 : dp(app, 72);
        try { wm.addView(root, lp); } catch (Exception e) { return; }
        current = root;
        root.setAlpha(0f);
        root.animate().alpha(1f).setDuration(220).start();
        dismissTask = () -> dismiss(app);
        Ui.MAIN.postDelayed(dismissTask, SHOW_MS);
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
