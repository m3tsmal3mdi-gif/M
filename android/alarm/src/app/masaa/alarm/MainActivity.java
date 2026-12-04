package app.masaa.alarm;

import android.Manifest;
import android.app.Activity;
import android.app.NotificationManager;
import android.app.TimePickerDialog;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.res.AssetFileDescriptor;
import android.content.res.ColorStateList;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.media.MediaPlayer;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.SeekBar;
import android.widget.Switch;
import android.widget.TextView;
import android.widget.TimePicker;

/** The settings page, and the ringing screen while the alarm sounds. */
public class MainActivity extends Activity {
    /** The same colours as Masaa: white and navy by day, black and navy by night, gold for what matters. */
    private boolean dark;
    private int BG, SURF, SOFT, FRAME, LINE, INK, MUTE, NAVY, GOLD, GOLD_INK, GOLD_SOFT, HERO;
    private static final int ON_NAVY = 0xffffffff, ON_NAVY_MUTE = 0xffb7c0d6, HERO_GOLD = 0xfff5c24a;

    private void palette() {
        dark = (getResources().getConfiguration().uiMode & android.content.res.Configuration.UI_MODE_NIGHT_MASK)
                == android.content.res.Configuration.UI_MODE_NIGHT_YES;
        if (dark) {
            BG = 0xff000000; SURF = 0xff0a1224; SOFT = 0xff101a31; FRAME = 0xff22407f; LINE = 0xff1a2643;
            INK = 0xffeef1f8; MUTE = 0xff8d97b2; NAVY = 0xff1f3c86; GOLD = 0xfff5c24a; GOLD_INK = 0xfff5c24a;
            GOLD_SOFT = 0x1af5c24a; HERO = 0xff0f1d3d;
        } else {
            BG = 0xffffffff; SURF = 0xffffffff; SOFT = 0xfff1f4fa; FRAME = 0x6113244a; LINE = 0xffe3e8f1;
            INK = 0xff0d1830; MUTE = 0xff66708a; NAVY = 0xff13244a; GOLD = 0xffe8ae1f; GOLD_INK = 0xffa8790a;
            GOLD_SOFT = 0xfffff6dc; HERO = 0xff13244a;
        }
    }

    /** Status and navigation bars take the page colour, with dark icons on the light page. */
    private void bars(int color, boolean lightIcons) {
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        View d = getWindow().getDecorView();
        int f = d.getSystemUiVisibility() & ~(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        if (lightIcons) f |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
        d.setSystemUiVisibility(f);
    }

    private Typeface sans, bold, brand;
    private FrameLayout root;
    private boolean showingRing;
    private MediaPlayer preview;
    private int previewing;
    private final Handler h = new Handler(Looper.getMainLooper());

    private final BroadcastReceiver changed = new BroadcastReceiver() {
        @Override public void onReceive(Context c, Intent i) {
            if (showingRing && !RingService.ringing) {
                showingRing = false;
                setLocked(false);
                if (isLocked()) { finish(); return; }
            }
            render();
        }
    };

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            if (!showingRing && nextIn != null) {
                long n = Core.next(MainActivity.this);
                if (n > 0) nextIn.setText(Core.in(n));
            }
            h.postDelayed(this, 30000);
        }
    };

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        sans = font("fonts/sans.otf", Typeface.DEFAULT);
        bold = font("fonts/sans-bold.otf", Typeface.DEFAULT_BOLD);
        brand = font("fonts/brand.ttf", bold);
        palette();
        root = new FrameLayout(this);
        root.setBackgroundColor(BG);
        root.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 1);
        }
        Core.schedule(this);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        render();
    }

    @Override
    protected void onResume() {
        super.onResume();
        IntentFilter f = new IntentFilter(Core.CHANGED);
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(changed, f, Context.RECEIVER_NOT_EXPORTED);
        else registerReceiver(changed, f);
        render();
        h.postDelayed(tick, 30000);
    }

    @Override
    protected void onPause() {
        super.onPause();
        unregisterReceiver(changed);
        h.removeCallbacks(tick);
        stopPreview();
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] perms, int[] res) { render(); }

    private Typeface font(String path, Typeface fallback) {
        try { return Typeface.createFromAsset(getAssets(), path); } catch (Exception e) { return fallback; }
    }

    private boolean isLocked() {
        android.app.KeyguardManager k = getSystemService(android.app.KeyguardManager.class);
        return k != null && k.isKeyguardLocked();
    }

    private void setLocked(boolean on) {
        setShowWhenLocked(on);
        setTurnScreenOn(on);
    }

    private TextView nextIn;
    private int scrollY;

    private void render() {
        if (root.getChildCount() > 0 && root.getChildAt(0) instanceof ScrollView) scrollY = root.getChildAt(0).getScrollY();
        nextIn = null;
        root.removeAllViews();
        boolean ring = RingService.ringing;
        root.setBackgroundColor(ring ? HERO : BG);
        bars(ring ? HERO : BG, !ring && !dark);
        if (ring) {
            showingRing = true;
            setLocked(true);
            stopPreview();
            ringView();
        } else {
            showingRing = false;
            setLocked(false);
            settingsView();
        }
    }

    // ---------------- ringing ----------------
    private void ringView() {
        LinearLayout col = new LinearLayout(this);
        col.setOrientation(LinearLayout.VERTICAL);
        col.setGravity(Gravity.CENTER);
        col.setPadding(dp(24), dp(24), dp(24), dp(40));
        root.addView(col, new FrameLayout.LayoutParams(-1, -1));

        col.addView(mark(), new LinearLayout.LayoutParams(-2, dp(120)));
        TextView clock = text(Core.clock(System.currentTimeMillis()), 64, ON_NAVY, bold);
        clock.setGravity(Gravity.CENTER);
        clock.setPadding(0, dp(28), 0, dp(4));
        col.addView(clock);
        TextView msg = text("حان وقت الاستيقاظ", 22, ON_NAVY_MUTE, sans);
        msg.setGravity(Gravity.CENTER);
        col.addView(msg);

        View gap = new View(this);
        col.addView(gap, new LinearLayout.LayoutParams(1, 0, 1f));

        TextView up = text("استيقظت", 24, 0xff13244a, bold);
        up.setGravity(Gravity.CENTER);
        up.setBackground(round(HERO_GOLD, 18));
        up.setPadding(0, dp(22), 0, dp(22));
        up.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { send(Core.STOP); }
        });
        col.addView(up, new LinearLayout.LayoutParams(-1, -2));

        TextView sn = text("غفوة " + Core.minutes(Core.snoozeMin(this)), 20, ON_NAVY, bold);
        sn.setGravity(Gravity.CENTER);
        GradientDrawable sg = round(0x14ffffff, 18);
        sg.setStroke(dp(1), 0x40ffffff);
        sn.setBackground(sg);
        sn.setPadding(0, dp(18), 0, dp(18));
        sn.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { send(Core.SNOOZE); }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(14);
        col.addView(sn, lp);
    }

    private void send(String action) {
        startService(new Intent(this, RingService.class).setAction(action));
    }

    // ---------------- settings ----------------
    private LinearLayout page;

    private void settingsView() {
        ScrollView sv = new ScrollView(this);
        sv.setFillViewport(true);
        page = new LinearLayout(this);
        page.setOrientation(LinearLayout.VERTICAL);
        page.setPadding(dp(16), dp(20), dp(16), dp(32));
        sv.addView(page);
        root.addView(sv, new FrameLayout.LayoutParams(-1, -1));
        final ScrollView fsv = sv;
        sv.post(new Runnable() { @Override public void run() { fsv.scrollTo(0, scrollY); } });

        LinearLayout hero = new LinearLayout(this);
        hero.setOrientation(LinearLayout.VERTICAL);
        hero.setPadding(dp(20), dp(18), dp(20), dp(20));
        hero.setBackground(round(HERO, 22));
        LinearLayout.LayoutParams ml = new LinearLayout.LayoutParams(-2, dp(56));
        ml.gravity = Gravity.START;
        ml.bottomMargin = dp(14);
        hero.addView(mark(), ml);
        long next = Core.next(this);
        boolean snoozing = Core.snoozeAt(this) > System.currentTimeMillis();
        hero.addView(text(snoozing ? "غفوة، ويعود المنبّه" : "المنبّه القادم", 14, ON_NAVY_MUTE, sans));
        TextView when = text(next < 0 ? "لا منبّه" : Core.when(next), 30, HERO_GOLD, bold);
        when.setPadding(0, dp(4), 0, dp(2));
        hero.addView(when);
        if (next > 0) { nextIn = text(Core.in(next), 15, ON_NAVY_MUTE, sans); hero.addView(nextIn); }
        page.addView(hero, top(-1, 0));
        View gap0 = new View(this);
        page.addView(gap0, new LinearLayout.LayoutParams(1, dp(14)));

        permissions();

        LinearLayout c = card();
        c.addView(heading("التشغيل"));
        if (snoozing) {
            TextView stop = button("استيقظت، أوقف الغفوة", true);
            stop.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) {
                    sendBroadcast(new Intent(MainActivity.this, AlarmReceiver.class).setAction(Core.STOP));
                }
            });
            c.addView(stop, top(-1, 4));
        }
        c.addView(toggle("المنبّه يعمل", Core.on(this), new Flip() {
            @Override public void set(boolean v) { Core.p(MainActivity.this).edit().putBoolean("on", v).apply(); saved(); }
        }));
        long reg = Core.nextRegular(this, System.currentTimeMillis(), false);
        if (Core.on(this) && reg > 0) {
            final boolean skipping = Core.skip(this) == reg;
            c.addView(toggle("تخطَّ المنبّه القادم فقط" + (skipping ? "" : "\n" + Core.when(reg)), skipping, new Flip() {
                @Override public void set(boolean v) {
                    long r = Core.nextRegular(MainActivity.this, System.currentTimeMillis(), false);
                    Core.p(MainActivity.this).edit().putLong("skip", v ? r : 0).apply();
                    saved();
                }
            }));
        }
        page.addView(c, top(-1, 0));

        // days
        c = card();
        c.addView(heading("الأيام"));
        for (final int dow : Core.ORDER) {
            LinearLayout row = row();
            TextView day = text(Core.DAY[dow], 17, Core.dayOn(this, dow) ? INK : MUTE, Core.dayOn(this, dow) ? bold : sans);
            row.addView(day, new LinearLayout.LayoutParams(0, -2, 1f));
            TextView t = text(Core.time(Core.dayTime(this, dow)), 18, Core.dayOn(this, dow) ? (dark ? GOLD : NAVY) : MUTE, bold);
            t.setPadding(dp(14), dp(6), dp(14), dp(6));
            GradientDrawable tg = round(SOFT, 11);
            tg.setStroke(dp(1), Core.dayOn(this, dow) ? FRAME : LINE);
            t.setBackground(tg);
            t.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { pickTime(dow); }
            });
            row.addView(t);
            Switch s = sw(Core.dayOn(this, dow));
            s.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                @Override public void onCheckedChanged(android.widget.CompoundButton b, boolean v) {
                    Core.p(MainActivity.this).edit().putBoolean("e" + dow, v).apply();
                    saved();
                }
            });
            LinearLayout.LayoutParams sl = new LinearLayout.LayoutParams(-2, -2);
            sl.setMarginStart(dp(10));
            row.addView(s, sl);
            c.addView(row);
        }
        TextView all = button("وقت واحد لكل الأيام", false);
        all.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) { pickTime(0); }
        });
        c.addView(all, top(-1, 10));
        page.addView(c, top(-1, 14));

        // sound
        c = card();
        c.addView(heading("الصوت"));
        final TextView volLabel = text("ارتفاع الصوت: " + Core.ar(String.valueOf(Core.vol(this))) + "٪", 16, INK, sans);
        c.addView(volLabel);
        SeekBar vol = new SeekBar(this);
        vol.setMax(70);
        vol.setProgress(Core.vol(this) - 30);
        vol.setProgressTintList(ColorStateList.valueOf(dark ? GOLD : NAVY));
        vol.setProgressBackgroundTintList(ColorStateList.valueOf(LINE));
        vol.setThumbTintList(ColorStateList.valueOf(GOLD));
        vol.setOnSeekBarChangeListener(new SeekBar.OnSeekBarChangeListener() {
            @Override public void onProgressChanged(SeekBar s, int v, boolean user) {
                volLabel.setText("ارتفاع الصوت: " + Core.ar(String.valueOf(v + 30)) + "٪");
            }
            @Override public void onStartTrackingTouch(SeekBar s) { }
            @Override public void onStopTrackingTouch(SeekBar s) {
                Core.p(MainActivity.this).edit().putInt("vol", s.getProgress() + 30).apply();
            }
        });
        c.addView(vol, top(-1, 6));
        c.addView(text("سرعة الكلام", 16, INK, sans), top(-1, 14));
        LinearLayout speeds = new LinearLayout(this);
        float cur = Core.speed(this);
        final float[] sp = {0.9f, 1f, 1.1f};
        final String[] spn = {"أبطأ", "عادية", "أسرع"};
        for (int k = 0; k < 3; k++) {
            final float val = sp[k];
            TextView b = button(spn[k], Math.abs(cur - val) < 0.01f);
            b.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { Core.p(MainActivity.this).edit().putFloat("speed", val).apply(); render(); }
            });
            LinearLayout.LayoutParams bl = new LinearLayout.LayoutParams(0, -2, 1f);
            if (k > 0) bl.setMarginStart(dp(8));
            speeds.addView(b, bl);
        }
        c.addView(speeds, top(-1, 8));
        c.addView(divider());
        c.addView(toggle("يبدأ منخفضًا ثم يعلو", Core.ramp(this), new Flip() {
            @Override public void set(boolean v) { Core.p(MainActivity.this).edit().putBoolean("ramp", v).apply(); }
        }));
        c.addView(toggle("اهتزاز", Core.vib(this), new Flip() {
            @Override public void set(boolean v) { Core.p(MainActivity.this).edit().putBoolean("vib", v).apply(); }
        }));
        page.addView(c, top(-1, 14));

        // repeat
        c = card();
        c.addView(heading("الغفوة والتكرار"));
        c.addView(stepper("يعود بعد", "snooze", 3, 1, 15, true));
        c.addView(stepper("يعيد الكلام نفسه", "reps", 3, 1, 10, false));
        c.addView(note("ثم ينتقل إلى كلام آخر حتى تضغط «استيقظت»."));
        page.addView(c, top(-1, 14));

        // clips
        c = card();
        c.addView(heading("التسجيلات"));
        c.addView(note("يعيد التسجيل كلما انتهى. إن شغّلت أكثر من واحد، يبدأ بالأول ثم تتناوب البقية مع كل غفوة."));
        String[] names = Core.clipNames(this);
        for (int k = 1; k <= Core.CLIPS; k++) {
            final int clip = k;
            LinearLayout row = row();
            TextView play = text(previewing == clip ? "■" : "▶", 15, previewing == clip ? ON_NAVY : (dark ? GOLD : NAVY), bold);
            play.setGravity(Gravity.CENTER);
            play.setBackground(round(previewing == clip ? NAVY : SOFT, 20));
            play.setOnClickListener(new View.OnClickListener() {
                @Override public void onClick(View v) { togglePreview(clip); }
            });
            row.addView(play, new LinearLayout.LayoutParams(dp(40), dp(40)));
            TextView n = text(Core.ar(String.valueOf(k)) + ". " + names[k - 1], 15, Core.clipOn(this, k) ? INK : MUTE, sans);
            n.setPadding(dp(12), 0, dp(8), 0);
            row.addView(n, new LinearLayout.LayoutParams(0, -2, 1f));
            Switch s = sw(Core.clipOn(this, k));
            s.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
                @Override public void onCheckedChanged(android.widget.CompoundButton b, boolean v) {
                    Core.p(MainActivity.this).edit().putBoolean("c" + clip, v).apply();
                    render();
                }
            });
            row.addView(s);
            c.addView(row);
        }
        page.addView(c, top(-1, 14));

        TextView test = button("جرّب المنبّه الآن", true);
        test.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                stopPreview();
                startForegroundService(new Intent(MainActivity.this, RingService.class).setAction(Core.FIRE).putExtra("round", 0));
            }
        });
        page.addView(test, top(-1, 18));
        page.addView(note("يرنّ في وقته والتطبيق مغلق، وحتى لو كان الهاتف صامتًا."), top(-1, 8));
    }

    private void saved() {
        Core.schedule(this);
        render();
    }

    private void pickTime(final int dow) {
        int m = Core.dayTime(this, dow == 0 ? Core.ORDER[0] : dow);
        new TimePickerDialog(this, dark ? android.R.style.Theme_Material_Dialog_Alert : android.R.style.Theme_Material_Light_Dialog_Alert, new TimePickerDialog.OnTimeSetListener() {
            @Override public void onTimeSet(TimePicker v, int hh, int mm) {
                android.content.SharedPreferences.Editor e = Core.p(MainActivity.this).edit();
                if (dow == 0) for (int d = 1; d <= 7; d++) e.putInt("d" + d, hh * 60 + mm);
                else e.putInt("d" + dow, hh * 60 + mm);
                e.putLong("skip", 0).apply();
                saved();
            }
        }, m / 60, m % 60, false).show();
    }

    private View stepper(String label, final String key, int def, final int min, final int max, final boolean isMinutes) {
        LinearLayout row = row();
        row.addView(text(label, 16, INK, sans), new LinearLayout.LayoutParams(0, -2, 1f));
        final int v = Core.p(this).getInt(key, def);
        TextView minus = text("−", 22, dark ? GOLD : NAVY, bold);
        TextView plus = text("+", 22, dark ? GOLD : NAVY, bold);
        TextView val = text(isMinutes ? Core.minutes(v) : Core.times(v), 17, INK, bold);
        val.setGravity(Gravity.CENTER);
        for (TextView b : new TextView[]{plus, minus}) {
            b.setGravity(Gravity.CENTER);
            GradientDrawable g = round(SOFT, 20);
            g.setStroke(dp(1), FRAME);
            b.setBackground(g);
        }
        plus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { Core.p(MainActivity.this).edit().putInt(key, Math.min(max, v + 1)).apply(); render(); }
        });
        minus.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View x) { Core.p(MainActivity.this).edit().putInt(key, Math.max(min, v - 1)).apply(); render(); }
        });
        row.addView(plus, new LinearLayout.LayoutParams(dp(40), dp(40)));
        row.addView(val, new LinearLayout.LayoutParams(dp(96), -2));
        row.addView(minus, new LinearLayout.LayoutParams(dp(40), dp(40)));
        return row;
    }

    // ---------------- permissions ----------------
    private void permissions() {
        LinearLayout c = card();
        boolean any = false;
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            any = true;
            c.addView(fix("اسمح بالإشعارات، ليظهر المنبّه وأزراره", new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName())));
        }
        if (Build.VERSION.SDK_INT >= 34 && !getSystemService(NotificationManager.class).canUseFullScreenIntent()) {
            any = true;
            c.addView(fix("اسمح بالظهور على شاشة القفل", new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                    Uri.parse("package:" + getPackageName()))));
        }
        PowerManager pm = getSystemService(PowerManager.class);
        if (pm != null && !pm.isIgnoringBatteryOptimizations(getPackageName())) {
            any = true;
            c.addView(fix("استثنِ المنبّه من توفير البطارية", new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                    Uri.parse("package:" + getPackageName()))));
        }
        if (any) {
            GradientDrawable g = round(GOLD_SOFT, 16);
            g.setStroke(dp(1), 0x66e8ae1f);
            c.setBackground(g);
            page.addView(c, top(-1, 0));
            View space = new View(this);
            page.addView(space, new LinearLayout.LayoutParams(1, dp(14)));
        }
    }

    private View fix(String label, final Intent i) {
        TextView t = text("⚠ " + label + "  ‹", 15, dark ? INK : 0xff0d1830, sans);
        t.setPadding(dp(4), dp(10), dp(4), dp(10));
        t.setOnClickListener(new View.OnClickListener() {
            @Override public void onClick(View v) {
                try { startActivity(i); }
                catch (Exception e) {
                    startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
                }
            }
        });
        return t;
    }

    // ---------------- preview ----------------
    private void togglePreview(int clip) {
        boolean same = previewing == clip;
        stopPreview();
        if (!same) {
            try {
                preview = new MediaPlayer();
                preview.setAudioAttributes(Core.ALARM);
                AssetFileDescriptor fd = getAssets().openFd("w" + clip + ".mp3");
                preview.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                fd.close();
                preview.prepare();
                float sp = Core.speed(this);
                if (sp != 1f) preview.setPlaybackParams(preview.getPlaybackParams().setSpeed(sp));
                preview.setOnCompletionListener(new MediaPlayer.OnCompletionListener() {
                    @Override public void onCompletion(MediaPlayer m) { stopPreview(); render(); }
                });
                preview.start();
                previewing = clip;
            } catch (Exception e) { stopPreview(); }
        }
        render();
    }

    private void stopPreview() {
        if (preview != null) {
            try { preview.stop(); } catch (Exception ignored) { }
            preview.release();
            preview = null;
        }
        previewing = 0;
    }

    // ---------------- little builders ----------------
    interface Flip { void set(boolean v); }

    private int dp(int v) { return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, getResources().getDisplayMetrics()); }

    private GradientDrawable round(int color, int r) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(r));
        return g;
    }

    private TextView text(String s, int sp, int color, Typeface tf) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTypeface(tf);
        t.setTextDirection(View.TEXT_DIRECTION_RTL);
        return t;
    }

    private View mark() {
        android.widget.ImageView v = new android.widget.ImageView(this);
        v.setImageResource(R.drawable.mark);
        v.setAdjustViewBounds(true);
        v.setScaleType(android.widget.ImageView.ScaleType.FIT_CENTER);
        return v;
    }

    /** A section title with the small gold diamond Masaa puts before its headings. */
    private TextView heading(String s) {
        android.text.SpannableString sp = new android.text.SpannableString("◆  " + s);
        sp.setSpan(new android.text.style.ForegroundColorSpan(GOLD), 0, 1, 0);
        sp.setSpan(new android.text.style.RelativeSizeSpan(0.55f), 0, 1, 0);
        TextView t = text("", 18, INK, bold);
        t.setText(sp);
        t.setPadding(0, 0, 0, dp(8));
        return t;
    }

    private TextView note(String s) {
        TextView t = text(s, 13, MUTE, sans);
        t.setPadding(0, dp(4), 0, dp(6));
        return t;
    }

    /** Filled is Masaa's navy primary button; the other is a framed one, like its secondary buttons. */
    private TextView button(String s, boolean filled) {
        TextView t = text(s, 16, filled ? ON_NAVY : INK, bold);
        t.setGravity(Gravity.CENTER);
        t.setPadding(dp(12), dp(12), dp(12), dp(12));
        GradientDrawable g = round(filled ? NAVY : SURF, 14);
        if (!filled) g.setStroke(dp(1), FRAME);
        t.setBackground(g);
        return t;
    }

    private LinearLayout card() {
        LinearLayout c = new LinearLayout(this);
        c.setOrientation(LinearLayout.VERTICAL);
        c.setPadding(dp(16), dp(16), dp(16), dp(14));
        GradientDrawable g = round(SURF, 18);
        g.setStroke(dp(1), FRAME);
        c.setBackground(g);
        return c;
    }

    private LinearLayout row() {
        LinearLayout r = new LinearLayout(this);
        r.setOrientation(LinearLayout.HORIZONTAL);
        r.setGravity(Gravity.CENTER_VERTICAL);
        r.setPadding(0, dp(6), 0, dp(6));
        return r;
    }

    private View divider() {
        View v = new View(this);
        v.setBackgroundColor(LINE);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, 1);
        lp.topMargin = dp(10);
        lp.bottomMargin = dp(4);
        v.setLayoutParams(lp);
        return v;
    }

    private Switch sw(boolean on) {
        Switch s = new Switch(this);
        s.setChecked(on);
        int[][] st = {{android.R.attr.state_checked}, {}};
        s.setThumbTintList(new ColorStateList(st, new int[]{dark ? GOLD : NAVY, dark ? 0xff8d97b2 : 0xffffffff}));
        s.setTrackTintList(new ColorStateList(st, new int[]{dark ? 0x80f5c24a : 0x6613244a, dark ? 0xff22407f : 0xffc9d0de}));
        return s;
    }

    private View toggle(String label, boolean on, final Flip f) {
        LinearLayout r = row();
        r.addView(text(label, 16, INK, sans), new LinearLayout.LayoutParams(0, -2, 1f));
        Switch s = sw(on);
        s.setOnCheckedChangeListener(new android.widget.CompoundButton.OnCheckedChangeListener() {
            @Override public void onCheckedChanged(android.widget.CompoundButton b, boolean v) { f.set(v); }
        });
        r.addView(s);
        return r;
    }

    private LinearLayout.LayoutParams top(int w, int margin) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(w, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(margin);
        return lp;
    }
}
