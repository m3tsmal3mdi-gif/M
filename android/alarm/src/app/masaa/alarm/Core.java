package app.masaa.alarm;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;

/** Settings, scheduling and the shared notification pieces. */
final class Core {
    static final String FIRE = "app.masaa.alarm.FIRE";
    static final String SNOOZE = "app.masaa.alarm.SNOOZE";
    static final String STOP = "app.masaa.alarm.STOP";
    static final String CHANGED = "app.masaa.alarm.CHANGED";
    static final int CLIPS = 9;
    static final int NOTE = 7;
    static final String CHANNEL = "ring";
    static final int IMM = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
    static final AudioAttributes ALARM = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();

    private Core() {}

    static SharedPreferences p(Context c) { return c.getSharedPreferences("alarm", Context.MODE_PRIVATE); }
    static boolean on(Context c) { return p(c).getBoolean("on", true); }
    static boolean dayOn(Context c, int dow) { return p(c).getBoolean("e" + dow, true); }
    static int dayTime(Context c, int dow) { return p(c).getInt("d" + dow, 5 * 60 + 15); }
    static int snoozeMin(Context c) { return p(c).getInt("snooze", 3); }
    static int vol(Context c) { return p(c).getInt("vol", 100); }
    static int reps(Context c) { return p(c).getInt("reps", 3); }
    static float speed(Context c) { return p(c).getFloat("speed", 1f); }
    static boolean ramp(Context c) { return p(c).getBoolean("ramp", false); }
    static boolean vib(Context c) { return p(c).getBoolean("vib", true); }
    /** Only the long talk plays unless he turns others on. */
    static boolean clipOn(Context c, int i) { return p(c).getBoolean("c" + i, i == 1); }
    static long snoozeAt(Context c) { return p(c).getLong("snoozeAt", 0); }
    static long skip(Context c) { return p(c).getLong("skip", 0); }

    /** The next regular alarm after `now`, or -1 when none is set. */
    static long nextRegular(Context c, long now, boolean honourSkip) {
        if (!on(c)) return -1;
        long skip = honourSkip ? skip(c) : 0;
        for (int d = 0; d <= 8; d++) {
            Calendar x = Calendar.getInstance();
            x.setTimeInMillis(now);
            x.add(Calendar.DAY_OF_YEAR, d);
            int dow = x.get(Calendar.DAY_OF_WEEK);
            if (!dayOn(c, dow)) continue;
            int m = dayTime(c, dow);
            x.set(Calendar.HOUR_OF_DAY, m / 60);
            x.set(Calendar.MINUTE, m % 60);
            x.set(Calendar.SECOND, 0);
            x.set(Calendar.MILLISECOND, 0);
            long t = x.getTimeInMillis();
            if (t <= now + 1000 || t == skip) continue;
            return t;
        }
        return -1;
    }

    /** When it rings next: a pending snooze first, otherwise the next regular alarm. */
    static long next(Context c) {
        long now = System.currentTimeMillis(), s = snoozeAt(c);
        return s > now ? s : nextRegular(c, now, true);
    }

    static PendingIntent firePI(Context c) {
        return PendingIntent.getBroadcast(c, 1, new Intent(c, AlarmReceiver.class).setAction(FIRE), IMM);
    }

    static PendingIntent showPI(Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 2, i, IMM);
    }

    static PendingIntent ringPI(Context c) {
        Intent i = new Intent(c, MainActivity.class).putExtra("ring", true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION);
        return PendingIntent.getActivity(c, 3, i, IMM);
    }

    static PendingIntent servicePI(Context c, String action, int code) {
        return PendingIntent.getService(c, code, new Intent(c, RingService.class).setAction(action), IMM);
    }

    /** Puts the next alarm in the system alarm clock (it shows in the status bar and survives sleep). */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        long now = System.currentTimeMillis();
        if (skip(c) > 0 && skip(c) < now) p(c).edit().putLong("skip", 0).apply();
        long t = next(c);
        PendingIntent fire = firePI(c);
        if (t < 0) { am.cancel(fire); return; }
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(t, showPI(c)), fire);
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, fire);
        }
    }

    static void changed(Context c) {
        c.sendBroadcast(new Intent(CHANGED).setPackage(c.getPackageName()));
    }

    /** Which recording plays in a given round: the first one opens the morning, the rest take turns. */
    static int clipFor(Context c, int r) {
        List<Integer> on = new ArrayList<Integer>();
        for (int i = 1; i <= CLIPS; i++) if (clipOn(c, i)) on.add(i);
        if (on.isEmpty()) for (int i = 1; i <= CLIPS; i++) on.add(i);
        int n = on.size();
        if (n == 1) return on.get(0);
        if (on.get(0) == 1) return r == 0 ? 1 : on.get(1 + (r - 1) % (n - 1));
        return on.get(r % n);
    }

    static String[] clipNames(Context c) {
        String[] out = new String[CLIPS];
        for (int i = 0; i < CLIPS; i++) out[i] = "المقطع " + ar(String.valueOf(i + 1));
        try {
            BufferedReader r = new BufferedReader(new InputStreamReader(c.getAssets().open("clips.txt"), "UTF-8"));
            String line;
            int i = 0;
            while ((line = r.readLine()) != null && i < CLIPS) if (line.trim().length() > 0) out[i++] = line.trim();
            r.close();
        } catch (Exception ignored) { }
        return out;
    }

    static void channel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm.getNotificationChannel(CHANNEL) != null) return;
        NotificationChannel ch = new NotificationChannel(CHANNEL, "المنبّه", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);
        ch.enableVibration(false);
        ch.setBypassDnd(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        nm.createNotificationChannel(ch);
    }

    static Notification ringNote(Context c) {
        channel(c);
        Notification.Action snooze = new Notification.Action.Builder(null,
                "غفوة " + minutes(snoozeMin(c)), servicePI(c, SNOOZE, 4)).build();
        Notification.Action stop = new Notification.Action.Builder(null, "استيقظت", servicePI(c, STOP, 5)).build();
        return new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.stat)
                .setColor(0xffe8ae1f)
                .setContentTitle("حان وقت الاستيقاظ")
                .setContentText("اضغط «استيقظت» لإيقاف المنبّه")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setShowWhen(false)
                .setFullScreenIntent(ringPI(c), true)
                .setContentIntent(ringPI(c))
                .addAction(snooze)
                .addAction(stop)
                .build();
    }

    static Notification snoozeNote(Context c, long at) {
        channel(c);
        PendingIntent stop = PendingIntent.getBroadcast(c, 6,
                new Intent(c, AlarmReceiver.class).setAction(STOP), IMM);
        return new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.stat)
                .setColor(0xffe8ae1f)
                .setContentTitle("غفوة حتى " + clock(at))
                .setContentText("سيعود المنبّه بكلام جديد")
                .setCategory(Notification.CATEGORY_ALARM)
                .setVisibility(Notification.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(showPI(c))
                .addAction(new Notification.Action.Builder(null, "استيقظت", stop).build())
                .build();
    }

    // ---------- Arabic text ----------
    static final String[] DAY = {"", "الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"};
    /** Saturday first, as the Arabic week runs. */
    static final int[] ORDER = {7, 1, 2, 3, 4, 5, 6};

    static String ar(String s) {
        StringBuilder b = new StringBuilder(s.length());
        for (char ch : s.toCharArray()) b.append(ch >= '0' && ch <= '9' ? (char) ('٠' + ch - '0') : ch);
        return b.toString();
    }

    static String time(int m) {
        int h = m / 60, mm = m % 60, h12 = h % 12 == 0 ? 12 : h % 12;
        return ar(h12 + ":" + (mm < 10 ? "0" : "") + mm) + (h < 12 ? " ص" : " م");
    }

    static String clock(long t) {
        Calendar k = Calendar.getInstance();
        k.setTimeInMillis(t);
        return time(k.get(Calendar.HOUR_OF_DAY) * 60 + k.get(Calendar.MINUTE));
    }

    static String when(long t) {
        Calendar k = Calendar.getInstance(), now = Calendar.getInstance();
        k.setTimeInMillis(t);
        int d = k.get(Calendar.DAY_OF_YEAR) - now.get(Calendar.DAY_OF_YEAR);
        if (k.get(Calendar.YEAR) != now.get(Calendar.YEAR)) d = d < 0 ? d + now.getActualMaximum(Calendar.DAY_OF_YEAR) : d;
        String day = d == 0 ? "اليوم" : d == 1 ? "غدًا" : DAY[k.get(Calendar.DAY_OF_WEEK)];
        return day + " " + clock(t);
    }

    static String count(int n, String one, String two, String few, String many) {
        if (n == 1) return one;
        if (n == 2) return two;
        return ar(String.valueOf(n)) + " " + (n <= 10 ? few : many);
    }

    static String minutes(int n) { return count(n, "دقيقة", "دقيقتين", "دقائق", "دقيقة"); }
    static String hours(int n) { return count(n, "ساعة", "ساعتين", "ساعات", "ساعة"); }
    static String times(int n) { return count(n, "مرة", "مرتين", "مرات", "مرة"); }

    static String in(long t) {
        long mins = Math.max(1, (t - System.currentTimeMillis() + 59999) / 60000);
        int h = (int) (mins / 60), m = (int) (mins % 60);
        if (h == 0) return "بعد " + minutes(m);
        if (m == 0) return "بعد " + hours(h);
        return "بعد " + hours(h) + " و" + minutes(m);
    }
}
