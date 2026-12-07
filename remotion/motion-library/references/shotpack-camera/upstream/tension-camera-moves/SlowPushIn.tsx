// Slow push-in pressure (slow-push-in) — studiobinder camera movements.
// Shot A (frames 0–120): dark background + white big number "10x", scale uses Easing.in(Easing.quad)
// pushing uniformly from 1.00 to 1.14 — nearly imperceptible for the first 2 seconds, clearly felt later; at the same time a radial
// vignette on all four corners deepens in sync (opacity 0→0.5), as a second source of pressure.
// At frame 120 there's a hard cut with no transition to shot B: a full-screen bright FakeDashboard(A) in true stillness for 30f —
// the dark→bright contrast is what makes the "cut" beat land.
import React from 'react';
import { useCurrentFrame, interpolate, Easing } from 'remotion';
import { G, FakeDashboard } from '../../_fixtures/Fixtures';

const CUT = 120; // hard cut frame

export const SlowPushIn: React.FC = () => {
  const frame = useCurrentFrame();

  // ---- Shot B: from frame 120, full-screen bright panel, completely still ----
  if (frame >= CUT) {
    return <FakeDashboard variant="A" />;
  }

  // ---- Shot A: 0–120f slow push-in ----
  // Uniformly accelerating push-in: Easing.in(quad) — barely noticeable early, clearly felt later
  const scale = interpolate(frame, [0, CUT], [1.0, 1.14], {
    easing: Easing.in(Easing.quad),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  // Vignette deepens in sync: the second source of pressure
  const vignette = interpolate(frame, [0, CUT], [0, 0.5], {
    easing: Easing.in(Easing.quad),
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        width: 1920,
        height: 1080,
        background: G.side,
        position: 'relative',
        overflow: 'hidden',
        fontFamily: 'Helvetica, Arial, sans-serif',
      }}
    >
      {/* The content layer being pushed in: scaled as a whole */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          transform: `scale(${scale})`,
          transformOrigin: '50% 50%',
        }}
      >
        <div
          style={{
            fontSize: 300,
            fontWeight: 800,
            color: '#ffffff',
            letterSpacing: -6,
            lineHeight: 1,
          }}
        >
          10x
        </div>
        <div
          style={{
            marginTop: 36,
            fontSize: 40,
            fontWeight: 500,
            color: '#b8b8b6',
            letterSpacing: 6,
          }}
        >
          FASTER THAN BASELINE
        </div>
      </div>

      {/* Vignette layer: radial gradient on the corners, deepening in sync with the push-in */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          opacity: vignette,
          background:
            'radial-gradient(ellipse 62% 55% at 50% 50%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.95) 100%)',
          pointerEvents: 'none',
        }}
      />
    </div>
  );
};
