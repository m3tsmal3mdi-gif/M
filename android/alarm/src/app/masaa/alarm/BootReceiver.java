package app.masaa.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Puts the alarm back after a restart, an update or a clock change. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Core.schedule(c);
    }
}
