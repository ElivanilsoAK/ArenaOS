import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { normalizeStudioSportId } from '../../lib/athleteStudioService';

export interface ScoreActionEvent {
  id: number;
  side: 'A' | 'B';
  kind: 'point' | 'period' | 'match';
}

interface SportActionFXProps {
  sportId: string;
  event: ScoreActionEvent | null;
}

/**
 * GPU-accelerated (transform + opacity only) sport-reactive broadcast animations
 * triggered automatically whenever a point, set/frame, or goal is scored.
 * Strict 8-token Kinetic Editorial Sport palette (#0D0D0F, #171619, #2A282D,
 * #FF4D2A, #F4EFE6, #D9A773, #E11D48, #8E8985).
 */
export function SportActionFX({ sportId, event }: SportActionFXProps) {
  const prefersReducedMotion = useReducedMotion();
  const normalizedSport = normalizeStudioSportId(sportId);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden rounded-3xl"
    >
      <AnimatePresence>
        {event && (
          <motion.div
            key={event.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-0 overflow-hidden"
          >
            {prefersReducedMotion ? (
              <ReducedMotionScoreFlash event={event} sport={normalizedSport} />
            ) : normalizedSport === 'billiards' ? (
              <BilliardsActionFX event={event} />
            ) : normalizedSport === 'eafc' ? (
              <EaFcGoalActionFX event={event} />
            ) : (
              <TableTennisActionFX event={event} />
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function ReducedMotionScoreFlash({
  event,
  sport,
}: {
  event: ScoreActionEvent;
  sport: 'table_tennis' | 'billiards' | 'eafc';
}) {
  const isLeft = event.side === 'A';
  const accent = isLeft ? '#FF4D2A' : '#D9A773';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: [0, 0.32, 0] }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className="absolute inset-0 flex items-center justify-center"
      style={{
        background: isLeft
          ? 'radial-gradient(circle at 26% 52%, rgba(255,77,42,0.28), transparent 58%)'
          : 'radial-gradient(circle at 74% 52%, rgba(217,167,115,0.28), transparent 58%)',
      }}
    >
      {sport === 'eafc' && (
        <span
          className="font-editorial text-4xl sm:text-6xl font-extrabold italic tracking-tight px-6 py-2 rounded-2xl bg-[#0D0D0F]/85 border"
          style={{ color: accent, borderColor: accent }}
        >
          GOL!
        </span>
      )}
    </motion.div>
  );
}

/**
 * TÊNIS DE MESA:
 * Stylized racket appears on the scorer's side and strikes a glowing #FF4D2A ball
 * across the scoreboard with kinetic trail and center-score impact flash.
 */
function TableTennisActionFX({ event }: { event: ScoreActionEvent }) {
  const fromLeft = event.side === 'A';
  const dir = fromLeft ? 1 : -1;

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {/* Subtle directional arena flash */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.24, 0] }}
        transition={{ duration: 0.55, ease: 'easeOut' }}
        className="absolute inset-0"
        style={{
          background: fromLeft
            ? 'linear-gradient(90deg, rgba(255,77,42,0.22) 0%, transparent 55%)'
            : 'linear-gradient(270deg, rgba(217,167,115,0.22) 0%, transparent 55%)',
        }}
      />

      {/* Stylized Table Tennis Racket swinging on scorer's flank */}
      <motion.div
        initial={{
          opacity: 0,
          x: fromLeft ? '-38vw' : '38vw',
          y: 18,
          rotate: fromLeft ? -38 : 38,
          scale: 0.78,
        }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [
            fromLeft ? '-34vw' : '34vw',
            fromLeft ? '-22vw' : '22vw',
            fromLeft ? '-25vw' : '25vw',
          ],
          y: [16, -6, 6],
          rotate: [fromLeft ? -34 : 34, fromLeft ? 18 : -18, fromLeft ? 6 : -6],
          scale: [0.82, 1.06, 0.94],
        }}
        transition={{ duration: 0.62, times: [0, 0.36, 0.78, 1], ease: [0.16, 1, 0.3, 1] }}
        className="absolute will-change-transform"
      >
        <svg
          width="74"
          height="92"
          viewBox="0 0 74 92"
          fill="none"
          className="w-14 h-16 sm:w-[74px] sm:h-[92px] drop-shadow-[0_0_18px_rgba(255,77,42,0.45)]"
        >
          {/* Wooden handle */}
          <rect
            x="31"
            y="58"
            width="12"
            height="30"
            rx="5"
            fill="#D9A773"
            stroke="#0D0D0F"
            strokeWidth="2"
          />
          <rect x="34" y="62" width="3" height="22" rx="1.5" fill="#171619" opacity="0.45" />
          {/* Blade rubber */}
          <ellipse
            cx="37"
            cy="34"
            rx="27"
            ry="29"
            fill={fromLeft ? '#FF4D2A' : '#171619'}
            stroke="#F4EFE6"
            strokeWidth="2.5"
          />
          <ellipse
            cx="37"
            cy="34"
            rx="21"
            ry="23"
            fill="none"
            stroke={fromLeft ? '#F4EFE6' : '#D9A773'}
            strokeWidth="1.2"
            strokeOpacity="0.45"
          />
          {/* Edge tape */}
          <path
            d="M20 57 Q37 64 54 57"
            stroke="#D9A773"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </svg>
      </motion.div>

      {/* Kinetic Luminous Trail sweeping across scoreboard */}
      <motion.div
        initial={{ opacity: 0, scaleX: 0.1, x: `${-26 * dir}%` }}
        animate={{
          opacity: [0, 0.9, 0.65, 0],
          scaleX: [0.12, 1.05, 0.6],
          x: [`${-24 * dir}%`, `${4 * dir}%`, `${30 * dir}%`],
        }}
        transition={{ duration: 0.66, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="absolute w-40 sm:w-72 h-2 rounded-full origin-center will-change-transform"
        style={{
          background: fromLeft
            ? 'linear-gradient(90deg, transparent 0%, rgba(217,167,115,0.45) 45%, #FF4D2A 100%)'
            : 'linear-gradient(270deg, transparent 0%, rgba(217,167,115,0.45) 45%, #FF4D2A 100%)',
        }}
      />

      {/* Glowing Table Tennis Ball flying across arc */}
      <motion.div
        initial={{
          opacity: 0,
          x: fromLeft ? '-24vw' : '24vw',
          y: 12,
          scale: 0.7,
        }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [
            fromLeft ? '-22vw' : '22vw',
            '0vw',
            fromLeft ? '28vw' : '-28vw',
          ],
          y: [10, -28, 8],
          scale: [0.85, 1.25, 0.9],
        }}
        transition={{ duration: 0.7, delay: 0.07, ease: [0.22, 1, 0.36, 1] }}
        className="absolute w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#FF4D2A] border border-[#F4EFE6] shadow-[0_0_24px_#FF4D2A] will-change-transform"
      />

      {/* Center Scoreboard Impact Ring */}
      <motion.div
        initial={{ opacity: 0, scale: 0.35 }}
        animate={{ opacity: [0, 0.75, 0], scale: [0.35, 1.85, 2.25] }}
        transition={{ duration: 0.58, delay: 0.16, ease: 'easeOut' }}
        className="absolute w-24 h-24 sm:w-32 sm:h-32 rounded-full border-2 border-[#FF4D2A] will-change-transform"
      />
    </div>
  );
}

/**
 * SINUCA / BILHAR:
 * Stylized cue stick strikes a luminous #F4EFE6 cue ball across the stage with a crisp
 * white trail and metallic #D9A773 impact ring on point / frame closure.
 */
function BilliardsActionFX({ event }: { event: ScoreActionEvent }) {
  const fromLeft = event.side === 'A';
  const dir = fromLeft ? 1 : -1;

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {/* Subtle warm bronze arena pulse */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: [0, 0.22, 0] }}
        transition={{ duration: 0.65, ease: 'easeOut' }}
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 50%, rgba(217,167,115,0.22), transparent 60%)',
        }}
      />

      {/* Stylized Cue Stick pullback & crisp strike */}
      <motion.div
        initial={{
          opacity: 0,
          x: fromLeft ? '-44vw' : '44vw',
        }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [
            fromLeft ? '-42vw' : '42vw',
            fromLeft ? '-46vw' : '46vw',
            fromLeft ? '-24vw' : '24vw',
            fromLeft ? '-30vw' : '30vw',
          ],
        }}
        transition={{
          duration: 0.68,
          times: [0, 0.22, 0.52, 1],
          ease: [0.16, 1, 0.3, 1],
        }}
        className="absolute will-change-transform"
        style={{ transformOrigin: 'center' }}
      >
        <svg
          width="170"
          height="16"
          viewBox="0 0 170 16"
          fill="none"
          className={`w-28 sm:w-44 h-4 drop-shadow-[0_0_12px_rgba(217,167,115,0.45)] ${
            fromLeft ? '' : 'scale-x-[-1]'
          }`}
        >
          {/* Obsidian butt wrap */}
          <rect x="2" y="4" width="52" height="8" rx="3" fill="#171619" stroke="#2A282D" />
          {/* Bronze inlay ring */}
          <rect x="52" y="4.5" width="7" height="7" fill="#D9A773" />
          {/* Tapered maple/bronze shaft */}
          <polygon points="59,4.5 156,6 156,10 59,11.5" fill="#D9A773" />
          {/* Alabaster ferrule */}
          <rect x="156" y="6" width="8" height="4" fill="#F4EFE6" />
          {/* Kinetic tip */}
          <rect x="164" y="6.2" width="4" height="3.6" rx="1" fill="#FF4D2A" />
        </svg>
      </motion.div>

      {/* Luminous Alabaster Cue Ball Trail */}
      <motion.div
        initial={{ opacity: 0, scaleX: 0.08, x: `${-20 * dir}%` }}
        animate={{
          opacity: [0, 0.85, 0],
          scaleX: [0.08, 1.15, 0.7],
          x: [`${-18 * dir}%`, `${6 * dir}%`, `${28 * dir}%`],
        }}
        transition={{ duration: 0.62, delay: 0.2, ease: 'easeOut' }}
        className="absolute w-44 sm:w-80 h-1.5 rounded-full will-change-transform"
        style={{
          background: fromLeft
            ? 'linear-gradient(90deg, transparent 0%, rgba(244,239,230,0.45) 45%, #F4EFE6 100%)'
            : 'linear-gradient(270deg, transparent 0%, rgba(244,239,230,0.45) 45%, #F4EFE6 100%)',
        }}
      />

      {/* Luminous Cue Ball (#F4EFE6) */}
      <motion.div
        initial={{ opacity: 0, x: fromLeft ? '-18vw' : '18vw', scale: 0.9 }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [fromLeft ? '-16vw' : '16vw', '0vw', fromLeft ? '26vw' : '-26vw'],
          scale: [0.95, 1.15, 0.95],
        }}
        transition={{ duration: 0.65, delay: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="absolute w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-[#F4EFE6] border border-[#D9A773] shadow-[0_0_20px_rgba(244,239,230,0.9)] will-change-transform"
      />

      {/* Bronze (#D9A773) Impact Burst at Center */}
      <motion.div
        initial={{ opacity: 0, scale: 0.3 }}
        animate={{ opacity: [0, 0.9, 0], scale: [0.3, 1.65, 2.3] }}
        transition={{ duration: 0.62, delay: 0.3, ease: 'easeOut' }}
        className="absolute w-20 h-20 sm:w-28 sm:h-28 rounded-full border-2 border-[#D9A773] will-change-transform"
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.2 }}
        animate={{ opacity: [0, 0.55, 0], scale: [0.2, 2.4, 3.1] }}
        transition={{ duration: 0.68, delay: 0.33, ease: 'easeOut' }}
        className="absolute w-20 h-20 sm:w-28 sm:h-28 rounded-full border border-[#F4EFE6]/60 will-change-transform"
      />
    </div>
  );
}

/**
 * EA FC / FIFA:
 * Concentric shockwave rings + cinematic "GOL!" editorial ribbon slicing across the stage
 * in #FF4D2A and #D9A773.
 */
function EaFcGoalActionFX({ event }: { event: ScoreActionEvent }) {
  const fromLeft = event.side === 'A';

  return (
    <div className="absolute inset-0 flex items-center justify-center">
      {/* Concentric Shockwave Ring 1 (#FF4D2A) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.25 }}
        animate={{ opacity: [0, 0.85, 0], scale: [0.25, 2.6, 3.6] }}
        transition={{ duration: 0.95, ease: [0.16, 1, 0.3, 1] }}
        className="absolute w-28 h-28 sm:w-40 sm:h-40 rounded-full border-[3px] border-[#FF4D2A] will-change-transform"
      />

      {/* Concentric Shockwave Ring 2 (#D9A773) */}
      <motion.div
        initial={{ opacity: 0, scale: 0.2 }}
        animate={{ opacity: [0, 0.75, 0], scale: [0.2, 2.2, 3.2] }}
        transition={{ duration: 1.0, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
        className="absolute w-28 h-28 sm:w-40 sm:h-40 rounded-full border-2 border-[#D9A773] will-change-transform"
      />

      {/* Cinematic Diagonal Speed Ribbon */}
      <motion.div
        initial={{
          opacity: 0,
          x: fromLeft ? '-70%' : '70%',
          skewX: -14,
        }}
        animate={{
          opacity: [0, 1, 1, 0],
          x: [fromLeft ? '-65%' : '65%', '0%', '0%', fromLeft ? '65%' : '-65%'],
        }}
        transition={{
          duration: 1.2,
          times: [0, 0.22, 0.76, 1],
          ease: [0.16, 1, 0.3, 1],
        }}
        className="relative w-full max-w-2xl mx-4 py-3 sm:py-4 px-6 border-y-2 border-[#D9A773] bg-[#0D0D0F]/92 shadow-[0_0_48px_rgba(255,77,42,0.35)] flex items-center justify-center gap-4 will-change-transform"
      >
        <div
          className="h-1 flex-1 rounded-full"
          style={{
            background: 'linear-gradient(90deg, transparent 0%, #FF4D2A 100%)',
          }}
        />
        <motion.span
          initial={{ scale: 0.7 }}
          animate={{ scale: [0.75, 1.12, 1] }}
          transition={{ duration: 0.42, ease: [0.16, 1, 0.3, 1] }}
          className="font-editorial font-extrabold italic tracking-tight text-transparent bg-clip-text leading-none select-none will-change-transform"
          style={{
            fontSize: 'clamp(2.4rem, 7vw, 4.75rem)',
            backgroundImage: 'linear-gradient(135deg, #FF4D2A 0%, #F4EFE6 50%, #D9A773 100%)',
          }}
        >
          GOL!
        </motion.span>
        <div
          className="h-1 flex-1 rounded-full"
          style={{
            background: 'linear-gradient(270deg, transparent 0%, #D9A773 100%)',
          }}
        />
      </motion.div>
    </div>
  );
}
