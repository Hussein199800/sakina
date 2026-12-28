package com.altaweel.sakina;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** جسر الفقاعة العائمة بين واجهة التطبيق وأندرويد */
@CapacitorPlugin(name = "SakinaOverlay")
public class SakinaOverlayPlugin extends Plugin {

    @PluginMethod
    public void status(PluginCall call) {
        JSObject r = new JSObject();
        r.put("supported", true);
        r.put("granted", BubbleView.canShow(getContext()));
        call.resolve(r);
    }

    /** يفتح صفحة إذن «الظهور فوق التطبيقات الأخرى» لهذا التطبيق */
    @PluginMethod
    public void openSettings(PluginCall call) {
        try {
            Intent i = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + getContext().getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(i);
            call.resolve();
        } catch (Exception e) {
            call.reject("تعذّر فتح الإعدادات");
        }
    }

    @PluginMethod
    public void schedule(PluginCall call) {
        JSArray items = call.getArray("items", new JSArray());
        JSArray snooze = call.getArray("snooze", null);
        JSObject quiet = call.getObject("quiet", null);
        OverlayScheduler.config(getContext(), snooze == null ? null : snooze.toString(), quiet == null ? null : quiet.toString(), !"latn".equals(call.getString("digits", "arab")));
        OverlayScheduler.setEnabled(getContext(), call.getBoolean("enabled", true));
        JSObject r = new JSObject();
        r.put("count", OverlayScheduler.schedule(getContext(), items.toString()));
        call.resolve(r);
    }

    /** إعداد العبارات الدورية: {on, every, list:[{t, s, ms, w}], quiet, bg, ink, accent, sp, side, shape, alpha, x, y} */
    @PluginMethod
    public void phrases(PluginCall call) {
        PhraseCard.configure(getContext(), call.getData());
        call.resolve();
    }

    @PluginMethod
    public void phraseNow(PluginCall call) {
        if (!BubbleView.canShow(getContext())) { call.reject("لا يوجد إذن الظهور فوق التطبيقات"); return; }
        PhraseCard.show(getContext(), call.getString("t", ""), call.getString("s", ""), call.getData());
        call.resolve();
    }

    /** ما يسمح به النظام فعلاً وما جُدول، لصفحة «حالة التنبيهات» */
    @PluginMethod
    public void diagnostics(PluginCall call) {
        Context ctx = getContext();
        JSObject r = new JSObject();
        r.put("overlay", BubbleView.canShow(ctx));
        r.put("nextOverlay", OverlayScheduler.enabled(ctx) ? OverlayScheduler.nextAt(ctx) : 0);
        r.put("nextPhrase", ctx.getSharedPreferences(OverlayScheduler.PREFS, Context.MODE_PRIVATE).getLong(PhraseCard.KEY_NEXT, 0));
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        r.put("notifications", nm == null || nm.areNotificationsEnabled());
        boolean channel = true;
        if (Build.VERSION.SDK_INT >= 26 && nm != null) {
            NotificationChannel c = nm.getNotificationChannel("sakina");
            channel = c == null || c.getImportance() != NotificationManager.IMPORTANCE_NONE;
        }
        r.put("channel", channel);
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        r.put("exact", Build.VERSION.SDK_INT < 31 || (am != null && am.canScheduleExactAlarms()));
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        r.put("batteryFree", pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName()));
        r.put("powerSave", pm != null && pm.isPowerSaveMode());
        call.resolve(r);
    }

    /** يفتح صفحة إعداد النظام المناسبة؛ وإن لم تتوفر فصفحة معلومات التطبيق */
    @PluginMethod
    public void openScreen(PluginCall call) {
        String pkg = getContext().getPackageName();
        Intent details = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + pkg));
        Intent i = details;
        String s = call.getString("screen", "app");
        if ("notifications".equals(s) && Build.VERSION.SDK_INT >= 26) i = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
        else if ("battery".equals(s)) i = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
        else if ("exact".equals(s) && Build.VERSION.SDK_INT >= 31) i = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + pkg));
        for (Intent x : new Intent[] { i, details }) {
            try {
                x.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(x);
                call.resolve();
                return;
            } catch (Exception ignored) { }
        }
        call.reject("تعذّر فتح الإعدادات");
    }

    @PluginMethod
    public void showNow(PluginCall call) {
        if (!BubbleView.canShow(getContext())) {
            call.reject("لا يوجد إذن الظهور فوق التطبيقات");
            return;
        }
        BubbleView.show(getContext(), call.getString("title", "سكينة"), call.getString("body", ""), call.getString("route", "/home"));
        call.resolve();
    }
}
