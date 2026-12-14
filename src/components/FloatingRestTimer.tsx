import React from 'react';
import { Timer, SkipForward, Flame } from 'lucide-react';
import { formatDuration } from '../utils/fitnessUtils';

interface FloatingRestTimerProps {
  remainingSeconds: number;
  totalSeconds: number;
  isActive: boolean;
  exerciseName?: string;
  onAdjustSeconds: (delta: number) => void;
  onSetPreset: (seconds: number) => void;
  onSkip: () => void;
}

export const FloatingRestTimer: React.FC<FloatingRestTimerProps> = ({
  remainingSeconds,
  totalSeconds,
  isActive,
  exerciseName,
  onAdjustSeconds,
  onSkip,
}) => {
  if (!isActive) return null;

  const progress =
    totalSeconds > 0
      ? Math.max(0, Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
      : 100;
  const isFinished = remainingSeconds <= 0;

  return (
    <div
      className="fixed left-3 right-3 md:left-auto md:right-6 md:w-[376px] bottom-safe-float z-40"
      role="region"
      aria-label="组间休息计时器"
    >
      <div
        className={`relative overflow-hidden rounded-full backdrop-blur-2xl shadow-[0_12px_40px_rgba(0,0,0,0.65)] border transition-colors ${
          isFinished
            ? 'bg-[#1a150b]/92 border-amber-400/40'
            : 'bg-[#101622]/92 border-white/[0.12]'
        }`}
      >
        {/* Subtle bottom progress track */}
        <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-white/[0.06]">
          <div
            className={`h-full transition-all duration-300 ease-linear ${
              isFinished ? 'bg-amber-400' : 'bg-emerald-400'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pl-2.5 pr-2 py-1.5">
          {/* Left: Indicator + Countdown + Exercise */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                isFinished
                  ? 'bg-amber-400/20 text-amber-300 animate-pulse'
                  : 'bg-emerald-500/15 text-emerald-400'
              }`}
            >
              {isFinished ? (
                <Flame className="w-[18px] h-[18px]" />
              ) : (
                <Timer className="w-[18px] h-[18px]" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-baseline gap-1.5">
                <span
                  className={`text-[19px] font-bold tabular-nums tracking-tight leading-none ${
                    isFinished ? 'text-amber-300' : 'text-white'
                  }`}
                >
                  {formatDuration(remainingSeconds)}
                </span>
                <span className="text-[11px] font-medium text-slate-400 truncate max-w-[92px] sm:max-w-[120px]">
                  {isFinished ? '开下一组' : exerciseName || '休息中'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: Thumb-friendly compact pill controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onAdjustSeconds(-15)}
              className="h-9 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] active:scale-95 text-slate-200 text-xs font-semibold tabular-nums transition cursor-pointer"
              aria-label="减少 15 秒"
            >
              -15s
            </button>
            <button
              type="button"
              onClick={() => onAdjustSeconds(30)}
              className="h-9 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] active:scale-95 text-slate-200 text-xs font-semibold tabular-nums transition cursor-pointer"
              aria-label="增加 30 秒"
            >
              +30s
            </button>
            <button
              type="button"
              onClick={onSkip}
              className={`h-9 px-3 rounded-full font-bold text-xs flex items-center gap-1 active:scale-95 transition cursor-pointer ${
                isFinished
                  ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                  : 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
              }`}
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>{isFinished ? '好' : '跳过'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
