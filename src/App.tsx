import React, { useState, useEffect, useCallback } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Dumbbell, Calendar, BookOpen, Activity, Flame } from 'lucide-react';
import { db, ensureDatabaseSeeded } from './db/database';
import { ActiveWorkoutTab } from './components/ActiveWorkoutTab';
import { RoutinesTab } from './components/RoutinesTab';
import { AnalyticsTab } from './components/AnalyticsTab';
import { ExerciseLibraryTab } from './components/ExerciseLibraryTab';
import { FloatingRestTimer } from './components/FloatingRestTimer';
import { playRestTimerBeep } from './utils/deviceHardware';

type TabKey = 'workout' | 'routines' | 'library' | 'analytics';

const NAV_TABS: Array<{
  key: TabKey;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { key: 'workout', label: '训练', shortLabel: '训练', icon: Dumbbell },
  { key: 'routines', label: '计划', shortLabel: '计划', icon: Calendar },
  { key: 'library', label: '动作库', shortLabel: '动作库', icon: BookOpen },
  { key: 'analytics', label: '记录与趋势', shortLabel: '记录', icon: Activity },
];

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<TabKey>('workout');
  const [dbReady, setDbReady] = useState(false);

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

  if (!dbReady) {
    return (
      <div className="min-h-dvh bg-[#05070c] text-slate-100 flex flex-col items-center justify-center gap-3 p-6">
        <div className="w-11 h-11 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
          <Dumbbell className="w-5 h-5 animate-pulse" />
        </div>
        <div className="text-xs font-medium tracking-wide text-slate-400">
          正在加载本地训练数据...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-[#05070c] text-slate-100 flex flex-col">
      {/* Sleek Glass Top Bar */}
      <header className="sticky top-0 z-30 bg-[#05070c]/80 backdrop-blur-xl border-b border-white/[0.06] pt-safe">
        <div className="max-w-5xl mx-auto px-3.5 sm:px-6 h-12 md:h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 md:w-8 md:h-8 rounded-[10px] bg-gradient-to-br from-emerald-400 to-emerald-600 text-slate-950 flex items-center justify-center shadow-sm shadow-emerald-500/25">
              <Dumbbell className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[2.5]" />
            </div>
            <span className="text-[15px] md:text-base font-bold tracking-tight text-white">
              铁馆日志
            </span>
          </div>

          {/* Desktop / iPad 4-Tab Segmented Navigation */}
          <nav className="hidden md:flex items-center gap-1 bg-white/[0.04] p-1 rounded-full border border-white/[0.07]">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`px-4 py-1.5 rounded-full text-xs font-semibold flex items-center gap-2 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                  {tab.key === 'workout' && hasActiveWorkout && (
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        isActive ? 'bg-slate-950' : 'bg-emerald-400 animate-pulse'
                      }`}
                    />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Mobile Active Workout Return Pill */}
          {hasActiveWorkout && activeTab !== 'workout' ? (
            <button
              type="button"
              onClick={() => setActiveTab('workout')}
              className="md:hidden px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 active:scale-95 transition cursor-pointer"
            >
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <Flame className="w-3.5 h-3.5 text-emerald-400" />
              <span>返回训练</span>
            </button>
          ) : (
            <div className="md:hidden text-[11px] font-medium text-slate-500">
              {NAV_TABS.find((t) => t.key === activeTab)?.label}
            </div>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-3 sm:px-6 pt-3 md:pt-5 pb-tabbar-safe">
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

      {/* Dynamic Island Style Floating Rest Timer */}
      <FloatingRestTimer
        remainingSeconds={restRemainingSec}
        totalSeconds={restTotalSec}
        isActive={restTimerActive}
        exerciseName={restExerciseName}
        onAdjustSeconds={handleAdjustRestSeconds}
        onSetPreset={handleSetRestPreset}
        onSkip={handleSkipRest}
      />

      {/* iPhone Native-like Translucent Bottom 4-Tab Bar */}
      <nav
        aria-label="底部导航"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#080c14]/85 backdrop-blur-2xl border-t border-white/[0.08] pb-safe"
      >
        <div className="grid grid-cols-4 h-[54px] px-2 max-w-md mx-auto">
          {NAV_TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`flex flex-col items-center justify-center gap-0.5 relative transition-colors active:scale-95 cursor-pointer ${
                  isActive ? 'text-emerald-400' : 'text-slate-500 hover:text-slate-300'
                }`}
              >
                <span
                  className={`relative flex items-center justify-center w-11 h-7 rounded-full transition-colors ${
                    isActive ? 'bg-emerald-500/15' : 'bg-transparent'
                  }`}
                >
                  <Icon className={`w-[19px] h-[19px] ${isActive ? 'stroke-[2.25]' : 'stroke-[1.75]'}`} />
                  {tab.key === 'workout' && hasActiveWorkout && (
                    <span className="absolute top-1 right-2 flex h-2 w-2">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                      <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                    </span>
                  )}
                </span>
                <span className={`text-[10px] leading-none tracking-tight ${isActive ? 'font-bold' : 'font-medium'}`}>
                  {tab.shortLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
};

export default App;
