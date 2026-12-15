import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, Calendar, BookOpen, Activity, Flame, CircleHelp } from 'lucide-react';
import { db, ensureDatabaseSeeded } from './db/database';
import { ActiveWorkoutTab } from './components/ActiveWorkoutTab';
import { RoutinesTab } from './components/RoutinesTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { ExerciseLibraryTab } from './components/ExerciseLibraryTab';
import { FloatingRestTimer } from './components/FloatingRestTimer';
import { GuideDialog } from './components/GuideDialog';
import { playRestTimerBeep } from './utils/deviceHardware';
import { GlassButton, GlassTabs, type GlassTabOption } from '@/components/liquid-glass';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';

type TabKey = 'workout' | 'routines' | 'library' | 'analytics';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('workout');
  const [dbReady, setDbReady] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  // Rest Timer State
  const [restTimerActive, setRestTimerActive] = useState(false);
  const [restTotalSec, setRestTotalSec] = useState(90);
  const [restRemainingSec, setRestRemainingSec] = useState(90);
  const [restExerciseName, setRestExerciseName] = useState<string>('');

  const activeSessions = useLiveQuery(
    () => db.workoutSessions.filter((s) => !s.isFinished).toArray(),
    []
  );
  const hasActiveWorkout = Boolean(activeSessions && activeSessions.length > 0);

  useEffect(() => {
    ensureDatabaseSeeded().then(() => setDbReady(true));
  }, []);

  useEffect(() => {
    if (!restTimerActive || restRemainingSec <= 0) return;
    const timer = setInterval(() => {
      setRestRemainingSec((prev) => {
        if (prev <= 1) {
          playRestTimerBeep();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [restTimerActive, restRemainingSec]);

  const handleStartRestTimer = useCallback(
    (seconds: number, exerciseName: string) => {
      setRestTotalSec(seconds);
      setRestRemainingSec(seconds);
      setRestExerciseName(exerciseName);
      setRestTimerActive(true);
    },
    []
  );

  const handleAdjustRestSeconds = useCallback((delta: number) => {
    setRestRemainingSec((prev) => Math.max(0, prev + delta));
    setRestTotalSec((prev) => Math.max(15, prev + delta));
  }, []);

  const handleSetRestPreset = useCallback((seconds: number) => {
    setRestTotalSec(seconds);
    setRestRemainingSec(seconds);
  }, []);

  const handleSkipRest = useCallback(() => {
    setRestTimerActive(false);
  }, []);

  const desktopTabOptions = useMemo<GlassTabOption<TabKey>[]>(
    () => [
      {
        value: 'workout',
        label: (
          <span className="inline-flex items-center gap-1.5">
            <span>训练</span>
            {hasActiveWorkout && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            )}
          </span>
        ),
        icon: <Dumbbell className="w-4 h-4" />,
      },
      {
        value: 'routines',
        label: '计划',
        icon: <Calendar className="w-4 h-4" />,
      },
      {
        value: 'library',
        label: '动作库',
        icon: <BookOpen className="w-4 h-4" />,
      },
      {
        value: 'analytics',
        label: '记录与趋势',
        icon: <Activity className="w-4 h-4" />,
      },
    ],
    [hasActiveWorkout]
  );

  const mobileTabOptions = useMemo<GlassTabOption<TabKey>[]>(
    () => [
      {
        value: 'workout',
        label: (
          <span className="inline-flex items-center gap-1">
            <span>训练</span>
            {hasActiveWorkout && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-400 animate-pulse" />
            )}
          </span>
        ),
        icon: <Dumbbell className="w-4 h-4" />,
        'aria-label': '训练',
      },
      {
        value: 'routines',
        label: '计划',
        icon: <Calendar className="w-4 h-4" />,
        'aria-label': '计划',
      },
      {
        value: 'library',
        label: '动作',
        icon: <BookOpen className="w-4 h-4" />,
        'aria-label': '动作库',
      },
      {
        value: 'analytics',
        label: '记录',
        icon: <Activity className="w-4 h-4" />,
        'aria-label': '记录与趋势',
      },
    ],
    [hasActiveWorkout]
  );

  if (!dbReady) {
    return (
      <div className="min-h-dvh aurora-canvas text-zinc-100 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400/25 via-indigo-400/20 to-violet-500/25 border border-white/15 text-sky-300 flex items-center justify-center shadow-[0_0_32px_rgba(56,189,248,0.22)]">
          <Dumbbell className="w-5 h-5 animate-pulse" />
        </div>
        <div className="text-xs font-medium tracking-wide text-zinc-400">
          正在加载本地训练数据...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh aurora-canvas text-zinc-100 flex flex-col">
      <GlassToaster side="top" align="center" />

      {/* Apple Liquid Glass Top Bar */}
      <header className="sticky top-0 z-30 bg-[#090c14]/65 backdrop-blur-2xl border-b border-white/[0.08] pt-safe">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 md:w-9 md:h-9 rounded-[12px] bg-gradient-to-br from-sky-400 via-indigo-400 to-violet-500 text-slate-950 flex items-center justify-center shadow-[0_6px_20px_rgba(56,189,248,0.3)]">
              <Dumbbell className="w-4 h-4 stroke-[2.4]" />
            </div>
            <div className="leading-tight">
              <span className="text-[15px] md:text-base font-bold tracking-tight text-white block">
                铁馆日志
              </span>
              <span className="hidden sm:block text-[10px] font-medium tracking-wider text-zinc-400 uppercase">
                Liquid Glass
              </span>
            </div>
          </div>

          {/* Desktop / iPad 4-Tab Liquid Glass Segmented Navigation */}
          <nav aria-label="主导航" className="hidden md:flex items-center">
            <GlassTabs
              aria-label="主导航"
              size="md"
              value={activeTab}
              onValueChange={setActiveTab}
              options={desktopTabOptions}
              highlightClassName="bg-white/18 dark:bg-white/[0.16]"
              className="border border-white/[0.1] bg-white/[0.06] dark:bg-white/[0.06]"
            />
          </nav>

          {/* Right Actions: Return to Workout (Mobile) + Guide (?) */}
          <div className="flex items-center gap-2 shrink-0">
            {hasActiveWorkout && activeTab !== 'workout' && (
              <GlassButton
                size="sm"
                material="tinted"
                className="md:hidden bg-sky-500/80 text-white"
                icon={<Flame />}
                onClick={() => setActiveTab('workout')}
              >
                返回训练
              </GlassButton>
            )}
            <GlassButton
              size="md"
              material="clear"
              className="w-10 !px-0"
              icon={<CircleHelp />}
              aria-label="使用说明"
              onClick={() => setGuideOpen(true)}
            />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-3.5 md:pt-6 pb-tabbar-safe">
        {activeTab === 'workout' && (
          <ActiveWorkoutTab
            onStartRestTimer={handleStartRestTimer}
            onNavigateToRoutines={() => setActiveTab('routines')}
          />
        )}
        {activeTab === 'routines' && (
          <RoutinesTab onWorkoutStarted={() => setActiveTab('workout')} />
        )}
        {activeTab === 'library' && <ExerciseLibraryTab />}
        {activeTab === 'analytics' && <AnalyticsTab />}
      </main>

      {/* Dynamic Island Liquid Glass Floating Rest Timer */}
      <FloatingRestTimer
        remainingSeconds={restRemainingSec}
        totalSeconds={restTotalSec}
        isActive={restTimerActive}
        exerciseName={restExerciseName}
        onAdjustSeconds={handleAdjustRestSeconds}
        onSetPreset={handleSetRestPreset}
        onSkip={handleSkipRest}
      />

      {/* iPhone Floating Liquid Glass 4-Tab Dock */}
      <nav
        aria-label="底部导航"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 flex justify-center px-3 pb-safe pt-2 pointer-events-none"
      >
        <div className="pointer-events-auto shadow-[0_14px_38px_rgba(0,0,0,0.6)] rounded-full">
          <GlassTabs
            aria-label="底部导航"
            size="md"
            value={activeTab}
            onValueChange={setActiveTab}
            options={mobileTabOptions}
            highlightClassName="bg-white/20 dark:bg-white/[0.18]"
            className="border border-white/[0.14] bg-[#0e121d]/80 dark:bg-[#0e121d]/80 backdrop-blur-2xl"
          />
        </div>
      </nav>

      {/* Guide Dialog (?) */}
      <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
    </div>
  );
};

export default App;
