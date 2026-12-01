import React, {useEffect, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing} from 'remotion';
import {LINES, FINAL, LINE_END_PAD, MG, MG_GROUPS} from './data';

const GOLD = '#F2C46D';
const GOLD_SOFT = '#F6D99B';
const SANS = 'ThmSans';
const SERIF = 'ThmSerif';

const fontCss = `
@font-face{font-family:${SANS};font-weight:700;src:url(${staticFile('fonts/thmanyahsans-Bold.woff2')}) format('woff2');}
@font-face{font-family:${SANS};font-weight:900;src:url(${staticFile('fonts/thmanyahsans-Black.woff2')}) format('woff2');}
@font-face{font-family:${SANS};font-weight:500;src:url(${staticFile('fonts/thmanyahsans-Medium.woff2')}) format('woff2');}
@font-face{font-family:${SERIF};font-weight:700;src:url(${staticFile('fonts/thmanyahserifdisplay-Bold.woff2')}) format('woff2');}
@font-face{font-family:${SERIF};font-weight:900;src:url(${staticFile('fonts/thmanyahserifdisplay-Black.woff2')}) format('woff2');}
`;

const useFonts = () => {
  const [h] = useState(() => delayRender('fonts'));
  useEffect(() => {
    Promise.all([
      document.fonts.load(`700 40px ${SANS}`, 'ع'),
      document.fonts.load(`900 40px ${SANS}`, 'ع'),
      document.fonts.load(`500 40px ${SANS}`, 'ع'),
      document.fonts.load(`700 40px ${SERIF}`, 'ع'),
      document.fonts.load(`900 40px ${SERIF}`, 'ع'),
    ]).then(() => continueRender(h));
  }, [h]);
};

const Word: React.FC<{text: string; start: number; next: number; emph?: number; size: number; family?: string; weight?: number}> = ({text, start, next, emph, size, family = SANS, weight = 700}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const local = frame - start * fps;
  const s = spring({frame: local, fps, config: {damping: 14, stiffness: 180, mass: 0.6}});
  const appear = interpolate(local, [0, 5], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const active = t >= start && t < next;
  const color = active ? GOLD : emph && t >= start ? GOLD_SOFT : '#FFFFFF';
  const blur = interpolate(local, [0, 6], [8, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const activeScale = active ? 1.07 : 1;
  return (
    <span
      style={{
        display: 'inline-block',
        margin: `0 ${size * 0.13}px`,
        fontFamily: family,
        fontWeight: weight,
        fontSize: size,
        lineHeight: 1.45,
        color,
        opacity: appear,
        filter: `blur(${blur}px)`,
        transform: `translateY(${(1 - s) * 26}px) scale(${(0.86 + 0.14 * s) * activeScale})`,
        textShadow: '0 4px 22px rgba(0,0,0,0.65), 0 2px 4px rgba(0,0,0,0.5)',
        transition: 'none',
      }}
    >
      {text}
    </span>
  );
};

const Captions: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  if ((t >= MG.start - 0.05 && t < MG.end) || t >= FINAL[0][1]) return null;
  let idx = -1;
  for (let i = 0; i < LINES.length; i++) if (LINES[i][0][1] - 0.05 <= t) idx = i;
  if (idx < 0) return null;
  const line = LINES[idx];
  const nextLineStart = idx + 1 < LINES.length ? LINES[idx + 1][0][1] : FINAL[0][1];
  const last = line[line.length - 1][1];
  const lineEnd = Math.min(nextLineStart, last + 0.45 + LINE_END_PAD);
  if (t >= lineEnd) return null;
  const outF = interpolate(t, [lineEnd - 0.12, lineEnd], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const inBg = interpolate(t, [line[0][1] - 0.05, line[0][1] + 0.2], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <AbsoluteFill style={{opacity: outF}}>
      <div
        style={{
          position: 'absolute', left: 0, right: 0, top: 1140, height: 420,
          background: 'radial-gradient(ellipse 62% 46% at 50% 50%, rgba(0,0,0,0.42), rgba(0,0,0,0) 72%)',
          opacity: inBg,
        }}
      />
      <div style={{position: 'absolute', left: 70, right: 70, top: 1350, transform: 'translateY(-50%)', textAlign: 'center', direction: 'rtl'}}>
        {line.map(([w, s, e], i) => (
          <Word key={i} text={w} start={s} next={i + 1 < line.length ? line[i + 1][1] : last + 0.45} emph={e} size={74} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Diamond: React.FC<{size: number; color: string}> = ({size, color}) => (
  <div style={{width: size, height: size, background: color, transform: 'rotate(45deg)', boxShadow: `0 0 12px ${color}`}} />
);

const Label: React.FC<{text: string; from: number; to: number; top: number}> = ({text, from, to, top}) => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  if (t < from || t > to) return null;
  const local = (t - from) * fps;
  const s = spring({frame: local, fps, config: {damping: 16, stiffness: 120}});
  const line = interpolate(local, [4, 22], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  const out = interpolate(t, [to - 0.35, to], [1, 0], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  return (
    <div style={{position: 'absolute', left: 0, right: 0, top, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 22, opacity: out * Math.min(1, s * 1.4)}}>
      <div style={{width: 150 * line, height: 2, background: `linear-gradient(90deg, rgba(242,196,109,0), ${GOLD})`}} />
      <Diamond size={10} color={GOLD} />
      <div
        style={{
          fontFamily: SERIF, fontWeight: 700, fontSize: 52, color: '#fff', direction: 'rtl',
          padding: '10px 34px 16px', border: `2px solid ${GOLD}`, borderRadius: 999,
          background: 'rgba(10,10,10,0.45)', backdropFilter: 'blur(6px)',
          transform: `translateY(${(1 - s) * -24}px) scale(${0.9 + 0.1 * s})`,
          textShadow: '0 3px 14px rgba(0,0,0,0.6)',
        }}
      >
        {text}
      </div>
      <Diamond size={10} color={GOLD} />
      <div style={{width: 150 * line, height: 2, background: `linear-gradient(270deg, rgba(242,196,109,0), ${GOLD})`}} />
    </div>
  );
};

const Star: React.FC<{size: number; rot: number; opacity: number; stroke?: number}> = ({size, rot, opacity, stroke = 1.5}) => (
  <svg width={size} height={size} viewBox="-100 -100 200 200" style={{position: 'absolute', left: '50%', top: '50%', marginLeft: -size / 2, marginTop: -size / 2, opacity, transform: `rotate(${rot}deg)`}}>
    <rect x={-70} y={-70} width={140} height={140} fill="none" stroke={GOLD} strokeWidth={stroke} />
    <rect x={-70} y={-70} width={140} height={140} fill="none" stroke={GOLD} strokeWidth={stroke} transform="rotate(45)" />
    <circle r={52} fill="none" stroke={GOLD} strokeWidth={stroke * 0.7} />
    <circle r={99} fill="none" stroke={GOLD} strokeWidth={stroke * 0.5} strokeDasharray="2 6" />
  </svg>
);

const rand = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

const MotionSection: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  if (t < MG.start || t >= MG.end) return null;
  const local = (t - MG.start) * fps;
  const fadeIn = interpolate(t, [MG.start, MG.start + 0.35], [0, 1], {extrapolateRight: 'clamp'});
  const fadeOut = interpolate(t, [MG.end - 0.35, MG.end], [1, 0], {extrapolateLeft: 'clamp'});
  const op = Math.min(fadeIn, fadeOut);
  const titleS = spring({frame: local - 3, fps, config: {damping: 18, stiffness: 90}});
  const labelS = spring({frame: local, fps, config: {damping: 18, stiffness: 120}});
  const underline = interpolate(local, [14, 40], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.inOut(Easing.cubic)});

  let gi = 0;
  for (let i = 0; i < MG_GROUPS.length; i++) if (MG_GROUPS[i].t <= t) gi = i;

  return (
    <AbsoluteFill style={{background: '#070707', opacity: op}}>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 70% 45% at 50% 48%, rgba(120,70,40,0.35), rgba(0,0,0,0) 70%)'}} />
      <AbsoluteFill style={{top: 120}}>
        <Star size={1500} rot={local * 0.12} opacity={0.08} />
        <Star size={980} rot={-local * 0.2 + 22.5} opacity={0.11} />
        <Star size={520} rot={local * 0.3} opacity={0.07} stroke={2} />
      </AbsoluteFill>
      {new Array(36).fill(0).map((_, i) => {
        const x = rand(i) * 1080;
        const y0 = rand(i + 99) * 1833;
        const sp = 0.4 + rand(i + 7) * 1.2;
        const y = ((y0 - local * sp) % 1833 + 1833) % 1833;
        const sz = 2 + rand(i + 3) * 4;
        return <div key={i} style={{position: 'absolute', left: x, top: y, width: sz, height: sz, borderRadius: 99, background: GOLD, opacity: 0.15 + rand(i + 5) * 0.35, boxShadow: `0 0 ${sz * 3}px ${GOLD}`}} />;
      })}

      {/* header */}
      <div style={{position: 'absolute', top: 300, left: 0, right: 0, textAlign: 'center', direction: 'rtl', opacity: labelS}}>
        <span style={{fontFamily: SANS, fontWeight: 700, fontSize: 40, color: GOLD, letterSpacing: 0, padding: '8px 30px 12px', border: `1.5px solid rgba(242,196,109,0.7)`, borderRadius: 999}}>
          العلامة الأولى
        </span>
      </div>
      <div style={{position: 'absolute', top: 410, left: 0, right: 0, textAlign: 'center', direction: 'rtl'}}>
        <div style={{fontFamily: SERIF, fontWeight: 900, fontSize: 128, color: '#fff', lineHeight: 1.3, opacity: titleS, transform: `translateY(${(1 - titleS) * 40}px)`, textShadow: '0 6px 40px rgba(242,196,109,0.25)'}}>
          أن تلد الأمة <span style={{color: GOLD}}>ربّتها</span>
        </div>
        <div style={{margin: '18px auto 0', width: 560 * underline, height: 3, background: `linear-gradient(90deg, rgba(242,196,109,0), ${GOLD}, rgba(242,196,109,0))`}} />
      </div>

      {/* kinetic groups */}
      {MG_GROUPS.map((g, i) => {
        const end = i + 1 < MG_GROUPS.length ? MG_GROUPS[i + 1].t : MG.end + 1;
        if (t < g.t - 0.02 || t > end + 0.4) return null;
        const outP = interpolate(t, [end, end + 0.3], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
        const gl = (t - g.t) * fps;
        const n = g.words.length;
        return (
          <div key={i} style={{position: 'absolute', top: 1060, left: 60, right: 60, transform: `translateY(calc(-50% - ${outP * 90}px))`, opacity: 1 - outP, textAlign: 'center', direction: 'rtl'}}>
            {g.words.map(([w, e], j) => {
              const d = j * 3;
              const s = spring({frame: gl - d, fps, config: {damping: 13, stiffness: 160, mass: 0.7}});
              const ul = interpolate(gl - d, [6, 20], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
              return (
                <span key={j} style={{display: 'inline-block', position: 'relative', margin: '0 14px', fontFamily: e ? SERIF : SANS, fontWeight: e ? 900 : 700, fontSize: e ? 118 : n > 4 ? 82 : 96, color: e ? GOLD : '#fff', opacity: Math.min(1, s * 1.3), transform: `translateY(${(1 - s) * 50}px) scale(${0.7 + 0.3 * s})`, filter: `blur(${(1 - Math.min(1, s)) * 10}px)`, lineHeight: 1.5, textShadow: e ? '0 0 40px rgba(242,196,109,0.45)' : '0 4px 24px rgba(0,0,0,0.6)'}}>
                  {w}
                  {e ? <span style={{position: 'absolute', left: 0, right: 0, bottom: 14, margin: '0 auto', height: 5, width: `${ul * 100}%`, background: GOLD, borderRadius: 4}} /> : null}
                </span>
              );
            })}
          </div>
        );
      })}

      {/* progress dots */}
      <div style={{position: 'absolute', top: 1500, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 16, direction: 'rtl'}}>
        {MG_GROUPS.map((_, i) => (
          <div key={i} style={{width: i === gi ? 38 : 10, height: 10, borderRadius: 10, background: i <= gi ? GOLD : 'rgba(255,255,255,0.25)'}} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

const Final: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = frame / fps;
  const st = FINAL[0][1];
  if (t < st - 0.1) return null;
  const v = interpolate(t, [st - 0.1, st + 0.6], [0, 1], {extrapolateRight: 'clamp'});
  const lastStart = FINAL[FINAL.length - 1][1];
  const pulse = t > lastStart + 0.6 ? 0.5 + 0.5 * Math.sin((t - lastStart) * 3) : 0;
  const ornament = interpolate(t, [lastStart + 0.5, lastStart + 1.2], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic)});
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{opacity: v, background: 'linear-gradient(180deg, rgba(0,0,0,0) 35%, rgba(0,0,0,0.55) 62%, rgba(0,0,0,0.75) 100%)'}} />
      <div style={{position: 'absolute', left: 50, right: 50, top: 1330, transform: 'translateY(-50%)', textAlign: 'center', direction: 'rtl'}}>
        <div>
          {FINAL.slice(0, 3).map(([w, s, e], i) => (
            <Word key={i} text={w} start={s} next={FINAL[i + 1][1]} emph={e} size={96} family={SERIF} weight={900} />
          ))}
        </div>
        <div style={{textShadow: `0 0 ${30 + pulse * 30}px rgba(242,196,109,${0.3 + pulse * 0.3})`}}>
          {FINAL.slice(3).map(([w, s, e], i) => (
            <Word key={i} text={w} start={s} next={i === 0 ? FINAL[4][1] : 99} emph={e} size={132} family={SERIF} weight={900} />
          ))}
        </div>
        <div style={{display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 18, marginTop: 10, opacity: ornament}}>
          <div style={{width: 200 * ornament, height: 2, background: `linear-gradient(90deg, rgba(242,196,109,0), ${GOLD})`}} />
          <Diamond size={12} color={GOLD} />
          <div style={{width: 200 * ornament, height: 2, background: `linear-gradient(270deg, rgba(242,196,109,0), ${GOLD})`}} />
        </div>
      </div>
    </AbsoluteFill>
  );
};

export const Main: React.FC = () => {
  useFonts();
  return (
    <AbsoluteFill style={{backgroundColor: 'transparent'}}>
      <style>{fontCss}</style>
      <Captions />
      <Label text="حديث جبريل عليه السلام" from={16.3} to={21.55} top={250} />
      <Label text="العلامة الأولى" from={21.62} to={25.65} top={250} />
      <Label text="العلامة الثانية" from={35.6} to={43.0} top={250} />
      <MotionSection />
      <Final />
    </AbsoluteFill>
  );
};
