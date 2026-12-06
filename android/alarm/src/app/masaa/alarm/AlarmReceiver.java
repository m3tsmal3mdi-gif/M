package app.masaa.alarm;

import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

/** Fires the alarm, and ends a snooze from its notification. Not reachable from other apps. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        SharedPreferences p = Core.p(c);
        if (Core.FIRE.equals(a)) {
            long now = System.currentTimeMillis(), s = p.getLong("snoozeAt", 0);
            boolean fromSnooze = s > 0 && Math.abs(now - s) < 10 * 60000L;
            int round = fromSnooze ? p.getInt("round", 0) + 1 : 0;
            p.edit().putLong("snoozeAt", 0).putInt("round", round).commit();
            Core.schedule(c);
            c.startForegroundService(new Intent(c, RingService.class).setAction(Core.FIRE).putExtra("round", round));
        } else if (Core.STOP.equals(a)) {
            p.edit().putLong("snoozeAt", 0).putInt("round", 0).commit();
            Core.schedule(c);
            c.getSystemService(NotificationManager.class).cancel(Core.NOTE);
            Core.changed(c);
        }
    }
}
