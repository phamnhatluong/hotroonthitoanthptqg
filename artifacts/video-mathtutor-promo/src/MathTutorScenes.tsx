import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';

export const PALETTE = {
  bg: '#0B0D12',
  navy: '#101B35',
  blue: '#4285F4',
  cyan: '#22D3EE',
  white: '#FFFFFF',
  muted: '#CBD5E1',
  border: 'rgba(66, 133, 244, 0.28)',
};

const FONT_FAMILY = '"Be Vietnam Pro", system-ui, -apple-system, sans-serif';

const FLOATING_FORMULAS = [
  {text: '∫ f(x)dx', x: 8, y: 16, size: 30, speed: 0.22},
  {text: "f'(x) = 0", x: 76, y: 14, size: 28, speed: 0.18},
  {text: 'lim x→∞', x: 10, y: 74, size: 26, speed: 0.2},
  {text: 'Δ = b² − 4ac', x: 70, y: 78, size: 26, speed: 0.16},
  {text: '∑ n=1', x: 82, y: 46, size: 28, speed: 0.24},
  {text: 'π', x: 6, y: 44, size: 38, speed: 0.15},
];

const PARTICLES = Array.from({length: 18}, (_, i) => ({
  x: (i * 59 + 11) % 94 + 3,
  y: (i * 37 + 7) % 86 + 6,
  size: (i % 3) + 2,
  phase: i * 0.7,
}));

export const CinematicBackdrop: React.FC<{
  glowX?: number;
  glowY?: number;
  showFormulas?: boolean;
}> = ({glowX = 50, glowY = 34, showFormulas = true}) => {
  const frame = useCurrentFrame();
  const drift = Math.sin(frame * 0.025) * 18;
  const gridOffset = (frame * 1.4) % 72;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: PALETTE.bg,
        overflow: 'hidden',
        fontFamily: FONT_FAMILY,
      }}
    >
      {/* Volumetric radial lighting */}
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${glowX}% ${glowY}%, rgba(66, 133, 244, 0.28) 0%, rgba(16, 27, 53, 0.55) 38%, rgba(11, 13, 18, 0.96) 78%)`,
        }}
      />
      <AbsoluteFill
        style={{
          background: `radial-gradient(circle at ${100 - glowX}% ${Math.min(82, glowY + 34)}%, rgba(34, 211, 238, 0.14) 0%, transparent 45%)`,
        }}
      />

      {/* Subtle 3D mathematical perspective grid */}
      <div
        style={{
          position: 'absolute',
          left: -180,
          right: -180,
          bottom: -140,
          height: 820,
          transform: 'perspective(680px) rotateX(62deg)',
          transformOrigin: 'center bottom',
          opacity: 0.22,
          backgroundImage: `linear-gradient(to right, rgba(66, 133, 244, 0.35) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 211, 238, 0.28) 1px, transparent 1px)`,
          backgroundSize: '72px 72px',
          backgroundPosition: `0px ${gridOffset}px`,
          maskImage: 'linear-gradient(to top, rgba(0,0,0,0.9), transparent 85%)',
          WebkitMaskImage: 'linear-gradient(to top, rgba(0,0,0,0.9), transparent 85%)',
        }}
      />

      {/* Moving light particles */}
      {PARTICLES.map((p, idx) => {
        const yShift = ((frame * (0.35 + (idx % 4) * 0.12) + p.phase * 40) % 120) - 60;
        const opacity = 0.18 + 0.22 * (0.5 + 0.5 * Math.sin(frame * 0.05 + p.phase));
        return (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${p.x}%`,
              top: `${p.y}%`,
              width: p.size * 2,
              height: p.size * 2,
              borderRadius: '50%',
              backgroundColor: idx % 3 === 0 ? PALETTE.cyan : PALETTE.blue,
              boxShadow: `0 0 ${p.size * 6}px ${idx % 3 === 0 ? PALETTE.cyan : PALETTE.blue}`,
              opacity,
              transform: `translateY(${-yShift}px)`,
            }}
          />
        );
      })}

      {/* Floating mathematical formulas in depth */}
      {showFormulas &&
        FLOATING_FORMULAS.map((item, idx) => (
          <div
            key={idx}
            style={{
              position: 'absolute',
              left: `${item.x}%`,
              top: `${item.y}%`,
              fontSize: item.size,
              fontWeight: 600,
              letterSpacing: '0.03em',
              color: idx % 2 === 0 ? 'rgba(34, 211, 238, 0.16)' : 'rgba(147, 197, 253, 0.14)',
              transform: `translateY(${Math.sin(frame * 0.03 * (idx + 1) * item.speed) * 16 + drift * 0.25}px)`,
              userSelect: 'none',
            }}
          >
            {item.text}
          </div>
        ))}
    </AbsoluteFill>
  );
};

const BrowserMockup: React.FC<{
  src: string;
  label: string;
  scale?: number;
  translateY?: number;
  opacity?: number;
}> = ({src, label, scale = 1, translateY = 0, opacity = 1}) => (
  <div
    style={{
      width: 940,
      borderRadius: 28,
      overflow: 'hidden',
      backgroundColor: '#0F172A',
      border: `1.5px solid ${PALETTE.border}`,
      boxShadow:
        '0 32px 84px rgba(0, 0, 0, 0.68), 0 0 42px rgba(66, 133, 244, 0.18)',
      transform: `translateY(${translateY}px) scale(${scale})`,
      opacity,
    }}
  >
    <div
      style={{
        height: 46,
        padding: '0 20px',
        backgroundColor: '#101B35',
        borderBottom: '1px solid rgba(148, 163, 184, 0.16)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <div style={{display: 'flex', gap: 9}}>
        <span style={{width: 11, height: 11, borderRadius: '50%', backgroundColor: '#475569'}} />
        <span style={{width: 11, height: 11, borderRadius: '50%', backgroundColor: '#475569'}} />
        <span style={{width: 11, height: 11, borderRadius: '50%', backgroundColor: '#475569'}} />
      </div>
      <div
        style={{
          fontSize: 18,
          fontWeight: 600,
          color: PALETTE.muted,
          letterSpacing: '0.02em',
        }}
      >
        mathtutor-thptnd.vercel.app · {label}
      </div>
      <div style={{width: 48}} />
    </div>
    <Img
      src={staticFile(src)}
      style={{
        width: '100%',
        height: 588,
        objectFit: 'cover',
        objectPosition: 'top left',
        display: 'block',
      }}
    />
  </div>
);

/**
 * SCENE 02 – THE TRANSFORMATION (11.4–21.5s, 303 frames)
 * Reveals the official new circular MathTutor avatar (avt.png) + real Home dashboard (#/).
 */
export const TransformationScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logoPop = spring({frame, fps, config: {damping: 15, stiffness: 110}});
  const cardIn = spring({frame: Math.max(0, frame - 24), fps, config: {damping: 16, stiffness: 90}});
  const quoteOpacity = interpolate(frame, [52, 76], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
  const slowZoom = interpolate(frame, [0, 303], [0.97, 1.02]);

  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY}}>
      <CinematicBackdrop glowX={50} glowY={26} />
      <AbsoluteFill
        style={{
          padding: '160px 64px 310px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Official New Website Avatar + Brand Name */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 18,
            transform: `scale(${interpolate(logoPop, [0, 1], [0.82, 1])})`,
            opacity: logoPop,
          }}
        >
          <div
            style={{
              width: 148,
              height: 148,
              borderRadius: '50%',
              padding: 6,
              background: 'linear-gradient(135deg, rgba(34,211,238,0.65), rgba(66,133,244,0.65))',
              boxShadow: '0 0 48px rgba(34, 211, 238, 0.32)',
            }}
          >
            <Img
              src={staticFile('mathtutor-promo/avt.png')}
              style={{
                width: '100%',
                height: '100%',
                borderRadius: '50%',
                display: 'block',
                objectFit: 'cover',
              }}
            />
          </div>
          <div style={{textAlign: 'center'}}>
            <div
              style={{
                fontSize: 58,
                fontWeight: 800,
                color: PALETTE.white,
                letterSpacing: '-0.02em',
                lineHeight: 1.12,
              }}
            >
              MathTutor
            </div>
            <div
              style={{
                marginTop: 10,
                fontSize: 32,
                fontWeight: 600,
                color: PALETTE.cyan,
                letterSpacing: '0.01em',
              }}
            >
              Học Toán từ con số 0
            </div>
          </div>
        </div>

        {/* Real Dark-Mode Website Home Screen */}
        <BrowserMockup
          src="mathtutor-promo/ui/01-home.png"
          label="Trang chủ"
          scale={interpolate(cardIn, [0, 1], [0.92, slowZoom])}
          translateY={interpolate(cardIn, [0, 1], [70, 0])}
          opacity={cardIn}
        />

        {/* Core Message */}
        <div
          style={{
            maxWidth: 880,
            textAlign: 'center',
            fontSize: 30,
            fontWeight: 600,
            lineHeight: 1.4,
            color: PALETTE.white,
            opacity: quoteOpacity,
            padding: '18px 28px',
            borderRadius: 18,
            backgroundColor: 'rgba(16, 27, 53, 0.72)',
            border: `1px solid ${PALETTE.border}`,
          }}
        >
          “Không chỉ học để giải một bài toán, mà học để thực sự hiểu Toán.”
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const FEATURE_BEATS = [
  {
    badge: 'BƯỚC 1 · HỌC THEO CHƯƠNG',
    title: 'Học bài bản từ nền tảng đến lớp 12.',
    detail: '26 bài học · Lọc theo trạng thái · Ưu tiên bài Mất gốc v2',
    ui: 'mathtutor-promo/ui/02-learn.png',
    route: 'Học theo chương',
  },
  {
    badge: 'BƯỚC 2 · LUYỆN TẬP THEO DẠNG',
    title: 'Chọn đúng dạng, đúng mức độ.',
    detail: 'Mỗi câu hỏi kèm lời giải chi tiết 7 bước dễ hiểu',
    ui: 'mathtutor-promo/ui/03-practice.png',
    route: 'Luyện tập theo dạng toán',
  },
  {
    badge: 'BƯỚC 3 · ĐỀ THI CHUẨN 3 PHẦN',
    title: 'Làm quen cấu trúc thi thật 90 phút.',
    detail: '12 Trắc nghiệm + 4 Đúng/Sai + 6 Trả lời ngắn & Đề THPT Nguyễn Du',
    ui: 'mathtutor-promo/ui/04-exams.png',
    route: 'Danh sách đề thi',
  },
  {
    badge: 'BƯỚC 4 · GIA SƯ AI',
    title: 'Gỡ rối ngay khi gặp bài khó.',
    detail: 'Nhập đề hoặc đính kèm ảnh · Gợi ý từng bước từ con số 0 & phân tích lỗi sai',
    ui: 'mathtutor-promo/ui/05-tutor.png',
    route: 'Gia sư AI',
  },
];

/**
 * SCENE 03 – LEARN SMARTER (21.5–68.03s, 1396 frames -> 349 frames / ~11.63s per guided step)
 */
export const LearnSmarterScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const beatDuration = 349;
  const activeIdx = Math.min(FEATURE_BEATS.length - 1, Math.floor(frame / beatDuration));
  const localFrame = frame - activeIdx * beatDuration;
  const beat = FEATURE_BEATS[activeIdx];

  const enter = spring({frame: localFrame, fps, config: {damping: 16, stiffness: 120}});
  const panScale = interpolate(localFrame, [0, beatDuration], [0.98, 1.03]);

  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY}}>
      <CinematicBackdrop glowX={activeIdx % 2 === 0 ? 30 : 70} glowY={38} />
      <AbsoluteFill
        style={{
          padding: '155px 64px 310px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Top Progress Pills */}
        <div style={{display: 'flex', gap: 14, width: 940}}>
          {FEATURE_BEATS.map((item, idx) => (
            <div
              key={item.badge}
              style={{
                flex: 1,
                height: 8,
                borderRadius: 999,
                backgroundColor:
                  idx < activeIdx
                    ? PALETTE.cyan
                    : idx === activeIdx
                      ? PALETTE.blue
                      : 'rgba(148, 163, 184, 0.22)',
                boxShadow: idx === activeIdx ? '0 0 16px rgba(66, 133, 244, 0.65)' : 'none',
              }}
            />
          ))}
        </div>

        {/* Dynamic Feature Copy */}
        <div
          style={{
            width: 940,
            transform: `translateY(${interpolate(enter, [0, 1], [28, 0])}px)`,
            opacity: enter,
          }}
        >
          <div
            style={{
              display: 'inline-block',
              padding: '8px 18px',
              borderRadius: 999,
              backgroundColor: 'rgba(66, 133, 244, 0.18)',
              border: '1px solid rgba(34, 211, 238, 0.35)',
              color: PALETTE.cyan,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '0.06em',
            }}
          >
            {beat.badge}
          </div>
          <div
            style={{
              marginTop: 18,
              fontSize: 56,
              fontWeight: 800,
              color: PALETTE.white,
              lineHeight: 1.15,
            }}
          >
            {beat.title}
          </div>
          <div
            style={{
              marginTop: 14,
              fontSize: 28,
              fontWeight: 500,
              color: PALETTE.muted,
              lineHeight: 1.4,
            }}
          >
            {beat.detail}
          </div>
        </div>

        {/* Authentic Website Interface Screenshot */}
        <BrowserMockup
          src={beat.ui}
          label={beat.route}
          scale={interpolate(enter, [0, 1], [0.94, panScale])}
          translateY={interpolate(enter, [0, 1], [42, 0])}
          opacity={enter}
        />

        {/* Feature Checklist Strip */}
        <div
          style={{
            width: 940,
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 14,
          }}
        >
          {[
            'Học theo chương',
            'Luyện tập theo dạng',
            'Đề thi chuẩn 3 dạng thức',
            'Gia sư AI từng bước',
          ].map((label, idx) => {
            const active = idx === activeIdx;
            return (
              <div
                key={label}
                style={{
                  padding: '16px 22px',
                  borderRadius: 16,
                  backgroundColor: active ? 'rgba(66, 133, 244, 0.22)' : 'rgba(16, 27, 53, 0.62)',
                  border: active
                    ? '1.5px solid rgba(34, 211, 238, 0.7)'
                    : '1px solid rgba(148, 163, 184, 0.16)',
                  color: active ? PALETTE.white : PALETTE.muted,
                  fontSize: 24,
                  fontWeight: active ? 700 : 500,
                }}
              >
                {active ? '▸ ' : '• '}
                {label}
              </div>
            );
          })}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const MASTER_BEATS = [
  {
    tag: 'BƯỚC 5 · MÁY TÍNH CASIO',
    heading: 'Chọn fx-580VN X / fx-880BTG và lọc theo dạng bài',
    ui: 'mathtutor-promo/ui/06-casio.png',
    route: 'Máy tính Casio',
  },
  {
    tag: 'BƯỚC 6 · MÔ PHỎNG CASIO TƯƠNG TÁC',
    heading: 'Nhập biểu thức trực tiếp & đổi dạng S⇔D ngay trên web',
    ui: 'mathtutor-promo/ui/07-casio-sim.png',
    route: 'Mô phỏng máy tính Casio fx',
  },
  {
    tag: 'BƯỚC 7 · THỐNG KÊ HỌC TẬP',
    heading: 'Theo dõi độ chính xác, lịch sử điểm & dạng hay sai',
    ui: 'mathtutor-promo/ui/08-stats.png',
    route: 'Thống kê học tập',
  },
  {
    tag: 'BƯỚC 8 · PHÒNG LUYỆN KHẮC PHỤC 10X',
    heading: 'Gom lỗ hổng tự động · Luyện đủ 10 câu đúng để xóa sạch',
    ui: 'mathtutor-promo/ui/09-remedial.png',
    route: 'Phòng Luyện Khắc Phục 10x',
  },
];

/**
 * SCENE 04 – MASTER YOUR KNOWLEDGE (68.03–106.43s, 1152 frames -> 288 frames / 9.6s per guided step)
 */
export const MasterKnowledgeScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const beatDuration = 288;
  const activeIdx = Math.min(MASTER_BEATS.length - 1, Math.floor(frame / beatDuration));
  const localFrame = frame - activeIdx * beatDuration;
  const beat = MASTER_BEATS[activeIdx];
  const enter = spring({frame: localFrame, fps, config: {damping: 15, stiffness: 105}});

  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY}}>
      <CinematicBackdrop glowX={65} glowY={30} />
      <AbsoluteFill
        style={{
          padding: '155px 64px 310px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        {/* Header */}
        <div
          style={{
            width: 940,
            transform: `translateY(${interpolate(enter, [0, 1], [24, 0])}px)`,
            opacity: enter,
          }}
        >
          <div
            style={{
              fontSize: 23,
              fontWeight: 700,
              color: PALETTE.cyan,
              letterSpacing: '0.08em',
            }}
          >
            {beat.tag}
          </div>
          <div
            style={{
              marginTop: 12,
              fontSize: 48,
              fontWeight: 800,
              color: PALETTE.white,
              lineHeight: 1.18,
            }}
          >
            {beat.heading}
          </div>
        </div>

        {/* Real UI Showcase */}
        <BrowserMockup
          src={beat.ui}
          label={beat.route}
          scale={interpolate(enter, [0, 1], [0.95, 1.01])}
          translateY={interpolate(enter, [0, 1], [36, 0])}
          opacity={enter}
        />

        {/* 4-Step Tool & Analytics Strip + Pillar Message */}
        <div style={{width: 940, display: 'flex', flexDirection: 'column', gap: 18}}>
          <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14}}>
            {[
              {k: '05. Chuyên đề Casio', v: 'fx-580VN X & fx-880BTG'},
              {k: '06. Mô phỏng Casio', v: 'Bấm phím & đổi S⇔D'},
              {k: '07. Thống kê học tập', v: 'Độ chính xác & lỗi sai'},
              {k: '08. Khắc phục 10x', v: '10 câu đúng xóa lỗ hổng'},
            ].map((pill, idx) => (
              <div
                key={pill.k}
                style={{
                  padding: '16px 20px',
                  borderRadius: 18,
                  backgroundColor:
                    idx === activeIdx ? 'rgba(66, 133, 244, 0.24)' : 'rgba(16, 27, 53, 0.7)',
                  border:
                    idx === activeIdx
                      ? '1.5px solid rgba(34, 211, 238, 0.72)'
                      : `1px solid ${PALETTE.border}`,
                }}
              >
                <div style={{fontSize: 21, fontWeight: 700, color: PALETTE.white}}>{pill.k}</div>
                <div style={{marginTop: 4, fontSize: 18, color: PALETTE.cyan}}>{pill.v}</div>
              </div>
            ))}
          </div>
          <div
            style={{
              textAlign: 'center',
              fontSize: 27,
              fontWeight: 700,
              color: PALETTE.white,
              letterSpacing: '0.01em',
            }}
          >
            Hiểu kiến thức – Làm chủ công cụ – Nhận diện lỗ hổng.
          </div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const JOURNEY_STEPS = [
  {num: '01', title: 'Khám phá kiến thức', desc: 'Học bài bản theo từng chương từ gốc'},
  {num: '02', title: 'Luyện tập', desc: 'Thực hành phân dạng có lời giải từng bước'},
  {num: '03', title: 'Đánh giá', desc: 'Thi thử chuẩn cấu trúc & đo Tỷ lệ Hoàn hảo'},
  {num: '04', title: 'Cải thiện', desc: 'Xóa lỗ hổng 10x và thăng tiến Lộ trình 6 bậc'},
];

/**
 * SCENE 05 – YOUR LEARNING JOURNEY (106.43–125.67s, 577 frames)
 */
export const LearningJourneyScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const progress = interpolate(frame, [20, 480], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const cardIn = spring({frame: Math.max(0, frame - 30), fps, config: {damping: 16, stiffness: 90}});

  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY}}>
      <CinematicBackdrop glowX={48} glowY={32} />
      <AbsoluteFill
        style={{
          padding: '150px 64px 310px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{width: 940}}>
          <div style={{fontSize: 23, fontWeight: 700, color: PALETTE.cyan, letterSpacing: '0.08em'}}>
            HÀNH TRÌNH CHINH PHỤC TOÁN HỌC
          </div>
          <div style={{marginTop: 10, fontSize: 52, fontWeight: 800, color: PALETTE.white, lineHeight: 1.16}}>
            Rõ ràng và chủ động qua từng giai đoạn
          </div>
        </div>

        {/* 4-Stage Animated Vertical Progress Path */}
        <div style={{width: 940, position: 'relative', display: 'flex', flexDirection: 'column', gap: 16}}>
          <div
            style={{
              position: 'absolute',
              left: 34,
              top: 28,
              bottom: 28,
              width: 4,
              backgroundColor: 'rgba(148, 163, 184, 0.22)',
              borderRadius: 99,
            }}
          >
            <div
              style={{
                width: '100%',
                height: `${progress * 100}%`,
                background: `linear-gradient(to bottom, ${PALETTE.cyan}, ${PALETTE.blue})`,
                boxShadow: '0 0 18px rgba(34, 211, 238, 0.65)',
                borderRadius: 99,
              }}
            />
          </div>

          {JOURNEY_STEPS.map((step, idx) => {
            const revealAt = idx * 62 + 12;
            const s = spring({
              frame: Math.max(0, frame - revealAt),
              fps,
              config: {damping: 15, stiffness: 110},
            });
            const lit = frame >= revealAt;

            return (
              <div
                key={step.num}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 24,
                  padding: '20px 26px',
                  borderRadius: 20,
                  backgroundColor: lit ? 'rgba(16, 27, 53, 0.86)' : 'rgba(16, 27, 53, 0.35)',
                  border: lit
                    ? '1.5px solid rgba(34, 211, 238, 0.55)'
                    : '1px solid rgba(148, 163, 184, 0.14)',
                  transform: `translateX(${interpolate(s, [0, 1], [38, 0])}px)`,
                  opacity: interpolate(s, [0, 1], [0.25, 1]),
                }}
              >
                <div
                  style={{
                    width: 52,
                    height: 52,
                    borderRadius: '50%',
                    flexShrink: 0,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    background: lit
                      ? `linear-gradient(135deg, ${PALETTE.blue}, ${PALETTE.cyan})`
                      : '#1E293B',
                    color: PALETTE.white,
                    fontSize: 22,
                    fontWeight: 800,
                    boxShadow: lit ? '0 0 22px rgba(66, 133, 244, 0.55)' : 'none',
                  }}
                >
                  {step.num}
                </div>
                <div>
                  <div style={{fontSize: 30, fontWeight: 700, color: PALETTE.white}}>{step.title}</div>
                  <div style={{marginTop: 4, fontSize: 22, color: PALETTE.muted}}>{step.desc}</div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Real 6-Tier Roadmap Preview */}
        <div
          style={{
            width: 940,
            borderRadius: 24,
            overflow: 'hidden',
            border: `1.5px solid ${PALETTE.border}`,
            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.55)',
            transform: `translateY(${interpolate(cardIn, [0, 1], [32, 0])}px)`,
            opacity: cardIn,
          }}
        >
          <Img
            src={staticFile('mathtutor-promo/ui/10-roadmap.png')}
            style={{
              width: '100%',
              height: 400,
              objectFit: 'cover',
              objectPosition: 'center 26%',
              display: 'block',
            }}
          />
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * SCENE 06 – BRAND ENDING (125.67–134.0s, 250 frames)
 * Features the official new website avatar (avt.png), real Home preview backdrop, and decisive CTA.
 */
export const BrandEndingScene: React.FC = () => {
  const frame = useCurrentFrame();
  const {fps} = useVideoConfig();

  const logoIn = spring({frame, fps, config: {damping: 14, stiffness: 95}});
  const textIn = spring({frame: Math.max(0, frame - 18), fps, config: {damping: 16, stiffness: 95}});
  const ctaIn = spring({frame: Math.max(0, frame - 42), fps, config: {damping: 16, stiffness: 100}});
  const pulse = 1 + Math.sin(frame * 0.08) * 0.025;

  return (
    <AbsoluteFill style={{fontFamily: FONT_FAMILY}}>
      <CinematicBackdrop glowX={50} glowY={40} />

      {/* Subtle recessed real website background */}
      <AbsoluteFill style={{opacity: 0.16, filter: 'blur(3px)'}}>
        <Img
          src={staticFile('mathtutor-promo/ui/01-home.png')}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transform: `scale(${interpolate(frame, [0, 250], [1.06, 1.12])})`,
          }}
        />
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(16, 27, 53, 0.45) 0%, rgba(11, 13, 18, 0.92) 72%)',
        }}
      />

      <AbsoluteFill
        style={{
          padding: '220px 72px 320px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 38,
          textAlign: 'center',
        }}
      >
        {/* Official New Circular Avatar with Halo Animation */}
        <div
          style={{
            width: 248,
            height: 248,
            borderRadius: '50%',
            padding: 8,
            background: `linear-gradient(135deg, ${PALETTE.cyan}, ${PALETTE.blue})`,
            boxShadow:
              '0 0 72px rgba(34, 211, 238, 0.38), 0 0 120px rgba(66, 133, 244, 0.25)',
            transform: `scale(${interpolate(logoIn, [0, 1], [0.72, 1]) * pulse})`,
            opacity: logoIn,
          }}
        >
          <Img
            src={staticFile('mathtutor-promo/avt.png')}
            style={{
              width: '100%',
              height: '100%',
              borderRadius: '50%',
              display: 'block',
              objectFit: 'cover',
            }}
          />
        </div>

        {/* Brand Typography */}
        <div
          style={{
            transform: `translateY(${interpolate(textIn, [0, 1], [32, 0])}px)`,
            opacity: textIn,
          }}
        >
          <div
            style={{
              fontSize: 66,
              fontWeight: 800,
              color: PALETTE.white,
              letterSpacing: '0.02em',
              lineHeight: 1.12,
            }}
          >
            MATH TUTOR THPTND
          </div>
          <div
            style={{
              marginTop: 18,
              fontSize: 38,
              fontWeight: 700,
              color: PALETTE.cyan,
            }}
          >
            Học Toán từ con số 0
          </div>
          <div
            style={{
              marginTop: 22,
              maxWidth: 820,
              fontSize: 32,
              fontWeight: 500,
              color: PALETTE.muted,
              lineHeight: 1.45,
            }}
          >
            Biến việc học Toán thành hành trình chinh phục.
          </div>
        </div>

        {/* Website CTA Pill */}
        <div
          style={{
            marginTop: 12,
            padding: '22px 42px',
            borderRadius: 999,
            background: `linear-gradient(135deg, rgba(66, 133, 244, 0.28), rgba(34, 211, 238, 0.22))`,
            border: '2px solid rgba(34, 211, 238, 0.72)',
            boxShadow: '0 16px 48px rgba(66, 133, 244, 0.3)',
            color: PALETTE.white,
            fontSize: 30,
            fontWeight: 700,
            letterSpacing: '0.01em',
            transform: `translateY(${interpolate(ctaIn, [0, 1], [24, 0])}px)`,
            opacity: ctaIn,
          }}
        >
          https://mathtutor-thptnd.vercel.app/
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
