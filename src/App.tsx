import React, { useState, useEffect, useCallback, useMemo, Suspense, lazy } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, Calendar, BookOpen, Activity, Flame, CircleHelp, Sun, Moon } from 'lucide-react';
import { db, ensureDatabaseSeeded, isDatabaseLikelySeeded } from './db/database';
import { ActiveWorkoutTab } from './components/ActiveWorkoutTab';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassTabs, type GlassTabOption } from '@/components/liquid-glass/glass-tabs';
import { GlassToaster } from '@/components/liquid-glass/glass-toast';
import { useTheme } from './utils/theme';
import { useIsDesktop } from './utils/useMediaQuery';

const RoutinesTab = lazy(() =>
  import('./components/RoutinesTab').then((m) => ({ default: m.RoutinesTab }))
);
const ExerciseLibraryTab = lazy(() =>
  import('./components/ExerciseLibraryTab').then((m) => ({ default: m.ExerciseLibraryTab }))
);
const AnalyticsTab = lazy(() =>
  import('./components/AnalyticsTab').then((m) => ({ default: m.AnalyticsTab }))
);
const FloatingRestTimer = lazy(() =>
  import('./components/FloatingRestTimer').then((m) => ({ default: m.FloatingRestTimer }))
);
const GuideDialog = lazy(() =>
  import('./components/GuideDialog').then((m) => ({ default: m.GuideDialog }))
);

type TabKey = 'workout' | 'routines' | 'library' | 'analytics';

interface RestTimerState {
  id: number;
  totalSeconds: number;
  exerciseName: string;
}

const TabFallback: React.FC = () => (
  <div className="max-w-4xl mx-auto py-8 flex items-center justify-center">
    <div className="h-8 w-8 rounded-full border-2 border-sky-500/30 border-t-sky-500 animate-spin" />
  </div>
);

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('workout');
  const [dbReady, setDbReady] = useState(() => isDatabaseLikelySeeded());
  const [guideOpen, setGuideOpen] = useState(false);
  const [restTimer, setRestTimer] = useState<RestTimerState | null>(null);

  const { isDark, toggleTheme } = useTheme();
  const isDesktop = useIsDesktop();

  const activeSessions = useLiveQuery(
    () => db.workoutSessions.filter((s) => !s.isFinished).toArray(),
    []
  );
  const hasActiveWorkout = Boolean(activeSessions && activeSessions.length > 0);

  useEffect(() => {
    ensureDatabaseSeeded().then(() => setDbReady(true));
  }, []);

  // Warm up lightweight secondary tabs after initial render is idle
  useEffect(() => {
    if (!dbReady) return;
    const timer = window.setTimeout(() => {
      void import('./components/RoutinesTab');
      void import('./components/ExerciseLibraryTab');
    }, 1500);
    return () => clearTimeout(timer);
  }, [dbReady]);

  const handleStartRestTimer = useCallback((seconds: number, exerciseName: string) => {
    setRestTimer({
      id: Date.now(),
      totalSeconds: seconds,
      exerciseName,
    });
  }, []);

  const handleSkipRest = useCallback(() => {
    setRestTimer(null);
  }, []);

  const desktopTabOptions = useMemo<GlassTabOption<TabKey>[]>(
    () => [
      {
        value: 'workout',
        label: (
          <span className="inline-flex items-center gap-1.5">
            <span>训练</span>
            {hasActiveWorkout && (
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-sky-400 animate-pulse" />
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
              <span className="w-1.5 h-1.5 rounded-full bg-sky-500 dark:bg-sky-400 animate-pulse" />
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
      <div className="min-h-dvh aurora-canvas text-slate-900 dark:text-zinc-100 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400/25 via-indigo-400/20 to-violet-500/25 border border-slate-900/10 dark:border-white/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shadow-[0_0_32px_rgba(56,189,248,0.22)]">
          <Dumbbell className="w-5 h-5 animate-pulse" />
        </div>
        <div className="text-xs font-medium tracking-wide text-slate-500 dark:text-zinc-400">
          正在初始化本地训练库...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh aurora-canvas text-slate-900 dark:text-zinc-100 flex flex-col">
      <GlassToaster side="top" align="center" />

      {/* Apple Liquid Glass Top Bar */}
      <header className="sticky top-0 z-30 bg-white/35 dark:bg-[#090c14]/32 backdrop-blur-2xl border-b border-slate-900/[0.08] dark:border-white/[0.08] pt-safe">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-14 md:h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="w-8 h-8 md:w-9 md:h-9 rounded-[12px] bg-gradient-to-br from-sky-400 via-indigo-400 to-violet-500 text-white flex items-center justify-center shadow-[0_6px_20px_rgba(56,189,248,0.28)]">
              <Dumbbell className="w-4 h-4 stroke-[2.4]" />
            </div>
            <div className="leading-tight">
              <span className="text-[15px] md:text-base font-bold tracking-tight text-slate-900 dark:text-white block">
                铁馆日志
              </span>
              <span className="hidden sm:block text-[10px] font-medium tracking-wider text-slate-500 dark:text-zinc-400 uppercase">
                Liquid Glass
              </span>
            </div>
          </div>

          {/* Desktop / iPad 4-Tab Liquid Glass Segmented Navigation */}
          {isDesktop && (
            <nav aria-label="主导航" className="flex items-center">
              <GlassTabs
                aria-label="主导航"
                size="md"
                value={activeTab}
                onValueChange={setActiveTab}
                options={desktopTabOptions}
                highlightClassName="bg-white/75 dark:bg-white/[0.16] shadow-xs dark:shadow-none"
                className="border border-slate-900/[0.08] dark:border-white/[0.1] bg-slate-900/[0.04] dark:bg-white/[0.05]"
              />
            </nav>
          )}

          {/* Right Actions: Return to Workout (Mobile) + Theme Toggle + Guide (?) */}
          <div className="flex items-center gap-2 shrink-0">
            {!isDesktop && hasActiveWorkout && activeTab !== 'workout' && (
              <GlassButton
                size="sm"
                material="tinted"
                className="bg-sky-500/85 text-white"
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
              icon={isDark ? <Sun /> : <Moon />}
              aria-label={isDark ? '切换到浅色模式' : '切换到深色模式'}
              title={isDark ? '切换到浅色模式' : '切换到深色模式'}
              onClick={toggleTheme}
            />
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
          <Suspense fallback={<TabFallback />}>
            <RoutinesTab onWorkoutStarted={() => setActiveTab('workout')} />
          </Suspense>
        )}
        {activeTab === 'library' && (
          <Suspense fallback={<TabFallback />}>
            <ExerciseLibraryTab />
          </Suspense>
        )}
        {activeTab === 'analytics' && (
          <Suspense fallback={<TabFallback />}>
            <AnalyticsTab />
          </Suspense>
        )}
      </main>

      {/* Dynamic Island Liquid Glass Floating Rest Timer */}
      {restTimer && (
        <Suspense fallback={null}>
          <FloatingRestTimer
            timerId={restTimer.id}
            initialSeconds={restTimer.totalSeconds}
            exerciseName={restTimer.exerciseName}
            onSkip={handleSkipRest}
          />
        </Suspense>
      )}

      {/* iPhone Floating Liquid Glass 4-Tab Dock */}
      {!isDesktop && (
        <nav
          aria-label="底部导航"
          className="fixed bottom-0 left-0 right-0 z-30 flex justify-center px-3 pb-safe pt-2 pointer-events-none"
        >
          <div className="pointer-events-auto shadow-[0_14px_38px_rgba(15,23,42,0.14)] dark:shadow-[0_14px_38px_rgba(0,0,0,0.6)] rounded-full">
            <GlassTabs
              aria-label="底部导航"
              size="md"
              value={activeTab}
              onValueChange={setActiveTab}
              options={mobileTabOptions}
              highlightClassName="bg-white/75 dark:bg-white/[0.18] shadow-xs dark:shadow-none"
              className="border border-white/60 dark:border-white/[0.14] bg-white/38 dark:bg-[#0e121d]/38 backdrop-blur-2xl"
            />
          </div>
        </nav>
      )}

      {/* Guide Dialog (?) */}
      {guideOpen && (
        <Suspense fallback={null}>
          <GuideDialog open={guideOpen} onOpenChange={setGuideOpen} />
        </Suspense>
      )}
    </div>
  );
};

export default App;
