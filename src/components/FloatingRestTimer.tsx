import React, { useState, useEffect } from 'react';
import { Timer, SkipForward, Flame, Minus, Plus } from 'lucide-react';
import { formatDuration } from '../utils/fitnessUtils';
import { playRestTimerBeep } from '../utils/deviceHardware';
import { GlassCard } from '@/components/liquid-glass/glass-card';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
} from '@/components/liquid-glass/glass-button-group';

interface FloatingRestTimerProps {
  timerId: number;
  initialSeconds: number;
  exerciseName?: string;
  onSkip: () => void;
}

export const FloatingRestTimer: React.FC<FloatingRestTimerProps> = ({
  timerId,
  initialSeconds,
  exerciseName,
  onSkip,
}) => {
  const [totalSeconds, setTotalSeconds] = useState(initialSeconds);
  const [remainingSeconds, setRemainingSeconds] = useState(initialSeconds);

  useEffect(() => {
    setTotalSeconds(initialSeconds);
    setRemainingSeconds(initialSeconds);
  }, [timerId, initialSeconds]);

  useEffect(() => {
    if (remainingSeconds <= 0) return;
    const interval = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          playRestTimerBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timerId, remainingSeconds > 0]);

  const handleAdjustSeconds = (delta: number) => {
    setRemainingSeconds((prev) => Math.max(0, prev + delta));
    setTotalSeconds((prev) => Math.max(15, prev + delta));
  };

  const progress =
    totalSeconds > 0
      ? Math.max(0, Math.min(100, ((totalSeconds - remainingSeconds) / totalSeconds) * 100))
      : 100;
  const isFinished = remainingSeconds <= 0;

  return (
    <div
      className="fixed left-3 right-3 md:left-auto md:right-6 md:w-[400px] bottom-safe-float z-40"
      role="region"
      aria-label="组间休息计时器"
    >
      <GlassCard
        blur={12}
        tint={0.32}
        className={`relative overflow-hidden rounded-[28px] border shadow-[0_18px_48px_rgba(15,23,42,0.16)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.62)] ${
          isFinished
            ? 'border-amber-500/45 dark:border-amber-400/40'
            : 'border-white/60 dark:border-white/[0.14]'
        }`}
      >
        {/* Subtle bottom progress track */}
        <div className="absolute bottom-0 left-0 right-0 h-[3px] bg-slate-900/[0.08] dark:bg-white/[0.08]">
          <div
            className={`h-full transition-all duration-300 ease-linear ${
              isFinished
                ? 'bg-gradient-to-r from-amber-500 to-orange-500 dark:from-amber-400 dark:to-orange-400'
                : 'bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 dark:from-sky-400 dark:via-indigo-400 dark:to-violet-400'
            }`}
            style={{ width: `${progress}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2 px-3 py-2">
          {/* Left: Indicator + Countdown + Exercise */}
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 border ${
                isFinished
                  ? 'bg-amber-500/15 dark:bg-amber-400/20 border-amber-500/35 dark:border-amber-400/35 text-amber-600 dark:text-amber-300 animate-pulse'
                  : 'bg-sky-500/15 dark:bg-sky-400/15 border-sky-500/30 dark:border-sky-400/30 text-sky-600 dark:text-sky-300'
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
                    isFinished
                      ? 'text-amber-600 dark:text-amber-300'
                      : 'text-slate-900 dark:text-white'
                  }`}
                >
                  {formatDuration(remainingSeconds)}
                </span>
                <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400 truncate max-w-[96px] sm:max-w-[128px]">
                  {isFinished ? '开下一组' : exerciseName || '休息中'}
                </span>
              </div>
            </div>
          </div>

          {/* Right: 32px Liquid Glass Controls */}
          <div className="flex items-center gap-2 shrink-0">
            <GlassButtonGroup
              aria-label="调整休息时间"
              size="sm"
              material="clear"
            >
              <GlassButtonGroupItem
                aria-label="减少 15 秒"
                onClick={() => handleAdjustSeconds(-15)}
              >
                <Minus />
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem
                aria-label="增加 30 秒"
                onClick={() => handleAdjustSeconds(30)}
              >
                <Plus />
              </GlassButtonGroupItem>
            </GlassButtonGroup>

            <GlassButton
              size="sm"
              material="tinted"
              icon={<SkipForward />}
              onClick={onSkip}
              className={
                isFinished
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-sky-500 text-white'
              }
            >
              {isFinished ? '开始' : '跳过'}
            </GlassButton>
          </div>
        </div>
      </GlassCard>
    </div>
  );
};
