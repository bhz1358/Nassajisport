package com.nassajisport.app;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;
import android.os.SystemClock;
import android.util.AttributeSet;
import android.view.MotionEvent;
import android.view.View;

/**
 * The opening screen: the club's logo in a golden ring that fills as the first page loads, the
 * percentage and «در حال بارگذاری هستیم». It fades out the moment the page is drawn, so it never
 * makes the app open later than without it.
 */
public class LoadingView extends View {
    private final Paint back = new Paint();
    private final Paint glow = new Paint();
    private final Paint track = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint arc = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint ball = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint image = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final Paint number = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint text = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF ring = new RectF();
    private final RectF logoBox = new RectF();
    private final Bitmap logo;
    private final String words;
    private final float dp;

    private float shown;
    private float target;
    private long last;
    private boolean done;

    public LoadingView(Context c, AttributeSet a) {
        super(c, a);
        dp = getResources().getDisplayMetrics().density;
        logo = BitmapFactory.decodeResource(getResources(), R.drawable.logo);
        words = c.getString(R.string.loading);
        track.setStyle(Paint.Style.STROKE);
        track.setStrokeWidth(7 * dp);
        track.setColor(0x26FFFFFF);
        arc.setStyle(Paint.Style.STROKE);
        arc.setStrokeWidth(7 * dp);
        arc.setStrokeCap(Paint.Cap.ROUND);
        ball.setColor(Color.WHITE);
        number.setColor(Color.WHITE);
        number.setTextAlign(Paint.Align.CENTER);
        number.setTextSize(38 * dp);
        number.setTypeface(Typeface.create(Typeface.DEFAULT, Typeface.BOLD));
        text.setColor(Color.parseColor("#f3e6d0"));
        text.setTextAlign(Paint.Align.CENTER);
        text.setTextSize(17 * dp);
        setContentDescription(words);
    }

    /** How much of the page has loaded, from the WebView (0–100). */
    void setTarget(int percent) {
        if (!done) target = Math.max(target, Math.min(percent, 99));
    }

    /** The page is on screen: run to 100 and fade away. */
    void finish() {
        if (done) return;
        done = true;
        target = 100;
        invalidate();
        animate().alpha(0f).setStartDelay(180).setDuration(220).withEndAction(() -> {
            setVisibility(GONE);
            if (logo != null) logo.recycle();
        });
    }

    @Override
    protected void onSizeChanged(int w, int h, int ow, int oh) {
        if (w == 0 || h == 0) return;
        back.setShader(new LinearGradient(0, 0, w * 0.2f, h, new int[]{0xFF57111E, 0xFF1A060A, 0xFF0B0B0D}, new float[]{0f, 0.65f, 1f}, Shader.TileMode.CLAMP));
        float r = Math.min(86 * dp, Math.min(w, h) * 0.26f);
        float cx = w / 2f, cy = h * 0.42f;
        glow.setShader(new RadialGradient(cx, cy, r * 2.6f, 0x668E1B2E, 0x008E1B2E, Shader.TileMode.CLAMP));
        ring.set(cx - r, cy - r, cx + r, cy + r);
        float l = r * 0.74f;
        logoBox.set(cx - l, cy - l, cx + l, cy + l);
        arc.setShader(new LinearGradient(cx - r, cy - r, cx + r, cy + r, 0xFFF1DCA6, 0xFFC9A45C, Shader.TileMode.CLAMP));
    }

    @Override
    protected void onDraw(Canvas c) {
        long now = SystemClock.uptimeMillis();
        float dt = last == 0 ? 0 : Math.min(64, now - last) / 1000f;
        last = now;
        // Glides to the real figure; between two of them it creeps on, so it never looks stuck.
        if (!done && target < 92) target += dt * (target < 60 ? 6 : 1.5f);
        shown += (target - shown) * Math.min(1f, dt * (done ? 22 : 7));
        if (done && target - shown < 0.6f) shown = target;

        int w = getWidth(), h = getHeight();
        c.drawRect(0, 0, w, h, back);
        c.drawRect(0, 0, w, h, glow);
        c.drawOval(ring, track);
        float sweep = 360f * shown / 100f;
        c.drawArc(ring, -90, sweep, false, arc);
        double end = Math.toRadians(sweep - 90);
        float r = ring.width() / 2;
        c.drawCircle(ring.centerX() + (float) Math.cos(end) * r, ring.centerY() + (float) Math.sin(end) * r, 7 * dp, ball);
        if (logo != null && !logo.isRecycled()) c.drawBitmap(logo, null, logoBox, image);
        c.drawText(percent(Math.round(shown)), w / 2f, ring.bottom + 66 * dp, number);
        c.drawText(words, w / 2f, ring.bottom + 102 * dp, text);
        postInvalidateOnAnimation();
    }

    /** ۴۲٪ */
    private static String percent(int n) {
        StringBuilder s = new StringBuilder();
        for (char d : String.valueOf(n).toCharArray()) s.append((char) (d - '0' + '۰'));
        return s.append('٪').toString();
    }

    /** Taps don't reach the page underneath before it is there. */
    @Override
    public boolean onTouchEvent(MotionEvent e) {
        return !done;
    }
}
