package app.masaa.alarm;

import android.app.NotificationManager;
import android.app.Service;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

/** Plays the wake-up recordings on the alarm sound, over and over, until snooze or «استيقظت». */
public class RingService extends Service {
    /** True while it is sounding; the screen reads it to show the ringing view. */
    static volatile boolean ringing;

    private static final long AUTO_SNOOZE = 15 * 60000L;
    private static final int MAX_ROUNDS = 30;

    private final Handler h = new Handler(Looper.getMainLooper());
    private MediaPlayer mp;
    private Vibrator vb;
    private AudioManager am;
    private AudioFocusRequest focus;
    private int oldVol = -1;
    private int round, step, plays;
    private float level = 1f;

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (Core.SNOOZE.equals(a)) { snooze(); return START_NOT_STICKY; }
        if (Core.STOP.equals(a)) { stopAll(); return START_NOT_STICKY; }
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(Core.NOTE, Core.ringNote(this), ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(Core.NOTE, Core.ringNote(this));
        }
        if (ringing) stopSound();
        round = i == null ? 0 : i.getIntExtra("round", 0);
        begin();
        return START_NOT_STICKY;
    }

    private void begin() {
        ringing = true;
        step = 0;
        plays = 0;
        am = getSystemService(AudioManager.class);
        try {
            oldVol = am.getStreamVolume(AudioManager.STREAM_ALARM);
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
            am.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, Math.round(max * Core.vol(this) / 100f)), 0);
        } catch (Exception e) { oldVol = -1; }
        focus = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT).setAudioAttributes(Core.ALARM).build();
        am.requestAudioFocus(focus);
        if (Core.vib(this)) {
            vb = getSystemService(Vibrator.class);
            if (vb != null && vb.hasVibrator()) vb.vibrate(VibrationEffect.createWaveform(new long[]{0, 800, 700}, 0), Core.ALARM);
        }
        level = Core.ramp(this) ? 0.25f : 1f;
        if (level < 1f) h.post(rampUp);
        play();
        h.postDelayed(autoSnooze, AUTO_SNOOZE);
        Core.changed(this);
    }

    private final Runnable rampUp = new Runnable() {
        @Override public void run() {
            level = Math.min(1f, level + 0.05f);
            if (mp != null) try { mp.setVolume(level, level); } catch (Exception ignored) { }
            if (level < 1f) h.postDelayed(this, 1000);
        }
    };

    private final Runnable autoSnooze = new Runnable() {
        @Override public void run() { snooze(); }
    };

    private final Runnable again = new Runnable() {
        @Override public void run() { play(); }
    };

    private void play() {
        release();
        int clip = Core.clipFor(this, round + step);
        mp = new MediaPlayer();
        try {
            mp.setAudioAttributes(Core.ALARM);
            AssetFileDescriptor fd = getAssets().openFd("w" + clip + ".mp3");
            mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
            fd.close();
            mp.setWakeMode(this, PowerManager.PARTIAL_WAKE_LOCK);
            mp.prepare();
            mp.setVolume(level, level);
            float sp = Core.speed(this);
            if (sp != 1f) mp.setPlaybackParams(mp.getPlaybackParams().setSpeed(sp));
            mp.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                @Override public void onCompletion(MediaPlayer m) {
                    if (++plays >= Core.reps(RingService.this)) { plays = 0; step++; }
                    h.postDelayed(again, 1200);
                }
            });
            mp.start();
        } catch (Exception e) {
            fallback();
        }
    }

    /** If a recording cannot play, the phone's own alarm tone still wakes him. */
    private void fallback() {
        release();
        try {
            mp = new MediaPlayer();
            mp.setAudioAttributes(Core.ALARM);
            mp.setDataSource(this, RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM));
            mp.setLooping(true);
            mp.prepare();
            mp.start();
        } catch (Exception ignored) { }
    }

    private void release() {
        if (mp != null) {
            try { mp.stop(); } catch (Exception ignored) { }
            mp.release();
            mp = null;
        }
    }

    private void stopSound() {
        h.removeCallbacksAndMessages(null);
        release();
        if (vb != null) { vb.cancel(); vb = null; }
        if (am != null) {
            if (oldVol >= 0) try { am.setStreamVolume(AudioManager.STREAM_ALARM, oldVol, 0); } catch (Exception ignored) { }
            if (focus != null) am.abandonAudioFocusRequest(focus);
        }
        oldVol = -1;
        ringing = false;
    }

    private void snooze() {
        boolean was = ringing;
        stopSound();
        int r = round + step;
        if (!was || r + 1 >= MAX_ROUNDS) { stopAll(); return; }
        long at = System.currentTimeMillis() + Core.snoozeMin(this) * 60000L;
        Core.p(this).edit().putLong("snoozeAt", at).putInt("round", r).commit();
        Core.schedule(this);
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).notify(Core.NOTE, Core.snoozeNote(this, at));
        Core.changed(this);
        stopSelf();
    }

    private void stopAll() {
        stopSound();
        Core.p(this).edit().putLong("snoozeAt", 0).putInt("round", 0).commit();
        Core.schedule(this);
        stopForeground(STOP_FOREGROUND_REMOVE);
        getSystemService(NotificationManager.class).cancel(Core.NOTE);
        Core.changed(this);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        stopSound();
        super.onDestroy();
    }
}
