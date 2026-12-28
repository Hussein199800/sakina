package com.altaweel.sakina;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** يُظهر الفقاعة عند حلول الموعد، ويعيد الجدولة بعد إعادة تشغيل الهاتف أو تحديث التطبيق */
public class OverlayReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        String action = intent == null ? null : intent.getAction();
        if (OverlayScheduler.ACTION_SHOW.equals(action)) {
            // الفقاعة أُوقفت أو حُذفت البيانات بعد جدولة هذا الموعد
            if (intent.getBooleanExtra(OverlayScheduler.EXTRA_SNOOZE, false)) OverlayScheduler.clearSnooze(context);
            if (!OverlayScheduler.enabled(context)) return;
            if (OverlayScheduler.inQuiet(context, System.currentTimeMillis())) return;
            BubbleView.show(context,
                intent.getStringExtra(OverlayScheduler.EXTRA_TITLE),
                intent.getStringExtra(OverlayScheduler.EXTRA_BODY),
                intent.getStringExtra(OverlayScheduler.EXTRA_ROUTE));
        } else if (PhraseCard.ACTION_PHRASE.equals(action)) {
            PhraseCard.onAlarm(context, intent.getLongExtra(PhraseCard.EXTRA_AT, 0));
        } else if (PhraseCard.ACTION_WAIT.equals(action)) {
            PhraseCard.checkWaiting(context);
        } else if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
            || Intent.ACTION_TIME_CHANGED.equals(action) || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
            OverlayScheduler.restore(context);
            PhraseCard.scheduleNext(context);
        }
    }
}
