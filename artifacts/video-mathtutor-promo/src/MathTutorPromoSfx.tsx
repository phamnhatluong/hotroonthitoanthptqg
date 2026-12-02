import React from 'react';
import {Audio, Sequence, staticFile} from 'remotion';
import {TransitionSeries} from '@remotion/transitions';
import {
  addTransitionHandles,
  FreeStyleSfxLayout,
  freeStyleTransition,
  PexelsHookScene,
  TRANSITION_SFX,
} from './templates/creative/pexels-hook';
import specData from '../videos/mathtutor-promo-sfx/spec.json';
import {
  BrandEndingScene,
  LearnSmarterScene,
  LearningJourneyScene,
  MasterKnowledgeScene,
  TransformationScene,
} from './MathTutorScenes';

const spec = specData as any;

type SfxName = 'whoosh' | 'whip' | 'pageTurn';

const SCENE_ENTRY_SFX: Array<{name: SfxName; frame: number; volume: number}> = spec.scenes.map(
  (scene: any) => ({
    name: scene.entrySfx.name as SfxName,
    frame: scene.startFrame,
    volume: scene.entrySfx.volume,
  }),
);

/**
 * Variant 2: creative/pexels-hook-dark-sfx (background music + restrained scene-entry SFX).
 * Follows docs/templates/creative/pexels-hook.md strictly:
 * - Uses FreeStyleSfxLayout with spec.video.bgMusic
 * - Renders exactly one transition entrySfx per scene (whoosh | whip | pageTurn), capped at 0.25
 * - Remote Pexels MP4 stays remote in spec.scenes[0].backgroundVideo
 * - Transition durations compensated via addTransitionHandles()
 */
export const MathTutorPromoSfx: React.FC = () => {
  const slug = spec.slug;
  const durations = addTransitionHandles(
    spec.scenes.map((s: any) => s.durationFrames),
    spec.scenes.slice(0, -1).map((s: any) => s.transitionToNext?.durationFrames ?? 0),
  );

  const hookScene = spec.scenes[0];

  return (
    <FreeStyleSfxLayout
      slug={slug}
      background={spec.creativeDirection.palette.background}
      subtitleAccent={spec.creativeDirection.subtitleAccent}
      bgMusic={spec.video?.bgMusic}
    >
      <Audio src={staticFile(`${slug}/voice.mp3`)} />

      {SCENE_ENTRY_SFX.map((event) => (
        <Sequence
          key={`${event.name}-${event.frame}`}
          from={event.frame}
          durationInFrames={90}
        >
          <Audio
            src={TRANSITION_SFX[event.name]}
            volume={Math.min(event.volume, 0.25)}
          />
        </Sequence>
      ))}

      <TransitionSeries>
        {/* Scene 01 – The Problem (0–7s) */}
        <TransitionSeries.Sequence durationInFrames={durations[0]}>
          <PexelsHookScene
            mode={spec.creativeDirection.mode}
            backgroundVideo={hookScene.backgroundVideo}
            eyebrow="MATHTUTOR · HỌC TOÁN THPT"
            headline="Bạn đang gặp khó khăn với môn Toán?"
            lead="Quá nhiều kiến thức cần ghi nhớ? Không biết mình đang yếu ở đâu?"
            tags={['Học theo chương', 'Đề chuẩn THPT', 'Casio & AI']}
            accent={spec.creativeDirection.palette.accent}
            accent2={spec.creativeDirection.palette.accent2}
          />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          {...freeStyleTransition(spec.scenes[0].transitionToNext)}
        />

        {/* Scene 02 – The Transformation (7–15s) */}
        <TransitionSeries.Sequence durationInFrames={durations[1]}>
          <TransformationScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          {...freeStyleTransition(spec.scenes[1].transitionToNext)}
        />

        {/* Scene 03 – Learn Smarter / Guided Steps 1–4 (15–41s) */}
        <TransitionSeries.Sequence durationInFrames={durations[2]}>
          <LearnSmarterScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          {...freeStyleTransition(spec.scenes[2].transitionToNext)}
        />

        {/* Scene 04 – Master Your Knowledge / Guided Steps 5–8 (41–65s) */}
        <TransitionSeries.Sequence durationInFrames={durations[3]}>
          <MasterKnowledgeScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          {...freeStyleTransition(spec.scenes[3].transitionToNext)}
        />

        {/* Scene 05 – Your Learning Journey (65–79s) */}
        <TransitionSeries.Sequence durationInFrames={durations[4]}>
          <LearningJourneyScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          {...freeStyleTransition(spec.scenes[4].transitionToNext)}
        />

        {/* Scene 06 – Brand Ending (79–90s) */}
        <TransitionSeries.Sequence durationInFrames={durations[5]}>
          <BrandEndingScene />
        </TransitionSeries.Sequence>
      </TransitionSeries>
    </FreeStyleSfxLayout>
  );
};
