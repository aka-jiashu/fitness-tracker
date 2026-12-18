import React, { useState, useEffect, useMemo, Suspense, lazy } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Play,
  Plus,
  Minus,
  Check,
  Trash2,
  Trophy,
  Search,
  Dumbbell,
  CheckCircle2,
  StickyNote,
  Sparkles,
  Settings2,
  Star,
  TrendingUp,
  Clock,
  Layers,
  Flame,
  ChevronUp,
  SlidersHorizontal,
} from 'lucide-react';
import {
  db,
  checkProgressiveOverloadPR,
  getLastPerformanceForExercise,
  getExercisePR,
  startWorkoutFromRoutine,
  hasRoutineDiff,
  syncSessionToRoutine,
} from '../db/database';
import {
  Exercise,
  Routine,
  WorkoutSession,
  WorkoutSet,
  SetType,
  WeightUnit,
  MUSCLE_LABELS,
  EQUIPMENT_LABELS,
  SET_TYPE_META,
  MuscleGroup,
} from '../types/fitness';
import {
  calculateSessionVolumeKg,
  convertWeight,
  evaluateExerciseProgression,
  formatDuration,
} from '../utils/fitnessUtils';
import {
  playSetCheckSound,
  triggerCelebrationConfetti,
} from '../utils/deviceHardware';
import { useIsDesktop } from '../utils/useMediaQuery';
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassCard } from '@/components/liquid-glass/glass-card';
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogClose,
} from '@/components/liquid-glass/glass-dialog';
import { toast } from '@/components/liquid-glass/glass-toast';

const GlassSlideToConfirm = lazy(() =>
  import('@/components/liquid-glass/glass-slide-to-confirm').then((m) => ({
    default: m.GlassSlideToConfirm,
  }))
);

const ElapsedClock: React.FC<{ startTime: number }> = ({ startTime }) => {
  const [elapsedSec, setElapsedSec] = useState(() =>
    Math.max(0, Math.floor((Date.now() - startTime) / 1000))
  );

  useEffect(() => {
    const update = () => {
      setElapsedSec(Math.max(0, Math.floor((Date.now() - startTime) / 1000)));
    };
    update();
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [startTime]);

  return <>{formatDuration(elapsedSec)}</>;
};

interface ActiveWorkoutTabProps {
  onStartRestTimer: (seconds: number, exerciseName: string) => void;
  onNavigateToRoutines: () => void;
}

const SET_TYPES_CYCLE: SetType[] = ['normal', 'warmup', 'drop', 'failure'];
const WEEKDAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export const ActiveWorkoutTab: React.FC<ActiveWorkoutTabProps> = ({
  onStartRestTimer,
  onNavigateToRoutines,
}) => {
  const allSessions = useLiveQuery(() => db.workoutSessions.toArray(), []) || [];
  const currentSession: WorkoutSession | undefined = allSessions.find(
    (s) => !s.isFinished
  );

  const allExercises = useLiveQuery(() => db.exercises.toArray(), []) || [];
  const allRoutines = useLiveQuery(() => db.routines.toArray(), []) || [];

  const sessionSets =
    useLiveQuery(
      () =>
        currentSession
          ? db.workoutSets.where('sessionId').equals(currentSession.id).toArray()
          : Promise.resolve([] as WorkoutSet[]),
      [currentSession?.id]
    ) || [];

  const eligibleSessionsForProgression = React.useMemo(
    () =>
      allSessions.filter(
        (s) => s.isFinished || (currentSession && s.id === currentSession.id)
      ),
    [allSessions, currentSession]
  );

  const isDesktop = useIsDesktop();
  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(null);
  const [finishElapsedSec, setFinishElapsedSec] = useState<number>(0);
  const [openNoteExIds, setOpenNoteExIds] = useState<Record<string, boolean>>({});
  const [focusedSetId, setFocusedSetId] = useState<string | null | undefined>(
    undefined
  );

  // Dialog states
  const [pickerOpen, setPickerOpen] = useState(false);
  const [finishOpen, setFinishOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);
  const [removeExTarget, setRemoveExTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState<MuscleGroup | 'all'>('all');
  const [feelingInput, setFeelingInput] = useState('');
  const [syncBackToRoutine, setSyncBackToRoutine] = useState(true);

  // History cache per exercise
  const [historyMap, setHistoryMap] = useState<
    Record<string, { sets: WorkoutSet[]; lastNote?: string }>
  >({});

  // PR cache per exercise
  const [prMap, setPrMap] = useState<
    Record<string, { weight: number; unit: WeightUnit; reps: number } | null>
  >({});

  // Pre-group session sets by exerciseId to avoid repeated filter/sort during renders
  const setsByExerciseMap = useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of sessionSets) {
      const list = map.get(s.exerciseId);
      if (list) list.push(s);
      else map.set(s.exerciseId, [s]);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.setOrder - b.setOrder);
    }
    return map;
  }, [sessionSets]);

  // Keep selected exercise valid for iPad master-detail
  useEffect(() => {
    if (!currentSession) {
      setSelectedExerciseId(null);
      return;
    }
    if (
      currentSession.exerciseOrder.length > 0 &&
      (!selectedExerciseId ||
        !currentSession.exerciseOrder.includes(selectedExerciseId))
    ) {
      setSelectedExerciseId(currentSession.exerciseOrder[0]);
    }
  }, [currentSession, selectedExerciseId]);

  // Load last performance for active exercises
  useEffect(() => {
    if (!currentSession) return;
    let active = true;
    (async () => {
      const nextMap: Record<
        string,
        { sets: WorkoutSet[]; lastNote?: string }
      > = {};
      for (const exId of currentSession.exerciseOrder) {
        nextMap[exId] = await getLastPerformanceForExercise(
          exId,
          currentSession.id
        );
      }
      if (active) setHistoryMap(nextMap);
    })();
    return () => {
      active = false;
    };
  }, [currentSession?.id, currentSession?.exerciseOrder.join(',')]);

  const completedSetsDigest = sessionSets
    .filter((s) => s.isCompleted && !s.isSkipped)
    .map((s) => `${s.id}:${s.weight}:${s.reps}:${s.unit}`)
    .join('|');

  // Load PR for active exercises
  useEffect(() => {
    if (!currentSession) {
      setPrMap({});
      return;
    }
    let active = true;
    (async () => {
      const nextMap: Record<
        string,
        { weight: number; unit: WeightUnit; reps: number } | null
      > = {};
      for (const exId of currentSession.exerciseOrder) {
        nextMap[exId] = await getExercisePR(exId);
      }
      if (active) setPrMap(nextMap);
    })();
    return () => {
      active = false;
    };
  }, [
    currentSession?.id,
    currentSession?.exerciseOrder.join(','),
    completedSetsDigest,
  ]);

  const exerciseMap = React.useMemo(() => {
    const map = new Map<string, Exercise>();
    allExercises.forEach((e) => map.set(e.id, e));
    return map;
  }, [allExercises]);

  const associatedRoutine: Routine | undefined = React.useMemo(() => {
    if (!currentSession?.routineId) return undefined;
    return allRoutines.find((r) => r.id === currentSession.routineId);
  }, [allRoutines, currentSession?.routineId]);

  const routineHasChanged = React.useMemo(() => {
    if (!currentSession || !associatedRoutine) return false;
    return hasRoutineDiff(currentSession, sessionSets, associatedRoutine);
  }, [currentSession, sessionSets, associatedRoutine]);

  const autoActiveSetId = React.useMemo(() => {
    if (!currentSession) return null;
    for (const exId of currentSession.exerciseOrder) {
      const exSets = setsByExerciseMap.get(exId) || [];
      const firstUncompleted = exSets.find((s) => !s.isCompleted);
      if (firstUncompleted) return firstUncompleted.id;
    }
    return null;
  }, [currentSession, setsByExerciseMap]);

  const filteredExercises = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allExercises.filter((ex) => {
      const matchMuscle =
        pickerMuscle === 'all' || ex.primaryMuscle === pickerMuscle;
      const matchQuery = !q || ex.name.toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });
  }, [allExercises, pickerMuscle, pickerSearch]);

  const resolvedFocusedSetId =
    focusedSetId === undefined
      ? autoActiveSetId
      : focusedSetId && sessionSets.some((s) => s.id === focusedSetId)
      ? focusedSetId
      : null;

  const startFreeWorkout = async () => {
    const sessionId = `ws_${Date.now()}`;
    const newSession: WorkoutSession = {
      id: sessionId,
      name: '自由力量训练',
      startTime: Date.now(),
      durationSeconds: 0,
      totalVolumeKg: 0,
      exerciseOrder: [],
      isFinished: false,
      createdAt: Date.now(),
    };
    await db.workoutSessions.put(newSession);
  };

  const handleAddExerciseToSession = async (exercise: Exercise) => {
    if (!currentSession) return;
    if (!currentSession.exerciseOrder.includes(exercise.id)) {
      const nextOrder = [...currentSession.exerciseOrder, exercise.id];
      const lastPerf = await getLastPerformanceForExercise(
        exercise.id,
        currentSession.id
      );
      const unit = exercise.defaultUnit || 'lb';
      const prevSet = lastPerf.sets[0];
      const initWeight = prevSet
        ? convertWeight(prevSet.weight, prevSet.unit, unit)
        : exercise.equipment === 'bodyweight' || exercise.equipment === 'band'
        ? 0
        : unit === 'lb'
        ? 25
        : 20;

      const firstSet: WorkoutSet = {
        id: `set_${Date.now()}_1`,
        sessionId: currentSession.id,
        exerciseId: exercise.id,
        setOrder: 1,
        setType: 'normal',
        weight: initWeight,
        unit,
        reps: prevSet ? prevSet.reps : 12,
        isCompleted: false,
      };

      await db.transaction(
        'rw',
        [db.workoutSessions, db.workoutSets],
        async () => {
          await db.workoutSessions.update(currentSession.id, {
            exerciseOrder: nextOrder,
          });
          await db.workoutSets.put(firstSet);
        }
      );
      setFocusedSetId(firstSet.id);
    }
    setSelectedExerciseId(exercise.id);
    setPickerOpen(false);
  };

  const executeRemoveExercise = async (exerciseId: string) => {
    if (!currentSession) return;
    const nextOrder = currentSession.exerciseOrder.filter(
      (id) => id !== exerciseId
    );
    await db.transaction(
      'rw',
      [db.workoutSessions, db.workoutSets],
      async () => {
        await db.workoutSessions.update(currentSession.id, {
          exerciseOrder: nextOrder,
        });
        await db.workoutSets
          .where('sessionId')
          .equals(currentSession.id)
          .filter((s) => s.exerciseId === exerciseId)
          .delete();
      }
    );
  };

  const handleRemoveExerciseFromSession = async (
    exerciseId: string,
    exerciseName: string
  ) => {
    if (!currentSession) return;
    const exSets = sessionSets.filter((s) => s.exerciseId === exerciseId);
    if (exSets.some((s) => s.isCompleted)) {
      setRemoveExTarget({ id: exerciseId, name: exerciseName });
      return;
    }
    await executeRemoveExercise(exerciseId);
  };

  const handleUpdateExerciseNote = async (exerciseId: string, note: string) => {
    if (!currentSession) return;
    const nextNotes = { ...(currentSession.exerciseNotes || {}) };
    if (note.trim()) {
      nextNotes[exerciseId] = note;
    } else {
      delete nextNotes[exerciseId];
    }
    await db.workoutSessions.update(currentSession.id, {
      exerciseNotes: nextNotes,
    });
  };

  const handleAddSet = async (exerciseId: string) => {
    if (!currentSession) return;
    const exSets = sessionSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setOrder - b.setOrder);
    const lastSet = exSets[exSets.length - 1];
    const ex = exerciseMap.get(exerciseId);
    const unit = lastSet?.unit || ex?.defaultUnit || 'lb';

    const newSet: WorkoutSet = {
      id: `set_${Date.now()}_${exSets.length + 1}`,
      sessionId: currentSession.id,
      exerciseId,
      setOrder: exSets.length + 1,
      setType: 'normal',
      weight: lastSet ? lastSet.weight : 25,
      unit,
      reps: lastSet ? lastSet.reps : 12,
      isCompleted: false,
    };
    await db.workoutSets.put(newSet);
    setFocusedSetId(newSet.id);
  };

  const handleDeleteSet = async (set: WorkoutSet) => {
    if (focusedSetId === set.id) {
      setFocusedSetId(null);
    }
    await db.workoutSets.delete(set.id);
  };

  const handleStepWeight = async (set: WorkoutSet, delta: number) => {
    const nextWeight = Math.max(0, Math.round((set.weight + delta) * 2) / 2);
    await db.workoutSets.update(set.id, { weight: nextWeight });
  };

  const handleStepReps = async (set: WorkoutSet, delta: number) => {
    const nextReps = Math.max(1, set.reps + delta);
    await db.workoutSets.update(set.id, { reps: nextReps });
  };

  const handleCycleSetType = async (set: WorkoutSet) => {
    const idx = SET_TYPES_CYCLE.indexOf(set.setType);
    const nextType = SET_TYPES_CYCLE[(idx + 1) % SET_TYPES_CYCLE.length];
    await db.workoutSets.update(set.id, { setType: nextType });
  };

  const handleToggleExerciseUnit = async (exercise: Exercise) => {
    const nextUnit: WeightUnit = exercise.defaultUnit === 'kg' ? 'lb' : 'kg';
    await db.exercises.update(exercise.id, { defaultUnit: nextUnit });
    const exSets = sessionSets.filter(
      (s) => s.exerciseId === exercise.id && !s.isCompleted
    );
    await Promise.all(
      exSets.map((s) =>
        db.workoutSets.update(s.id, {
          unit: nextUnit,
          weight: convertWeight(s.weight, s.unit, nextUnit),
        })
      )
    );
  };

  const handleToggleCompleteSet = async (
    set: WorkoutSet,
    exercise: Exercise
  ) => {
    const nextCompleted = !set.isCompleted;
    let isPR = false;
    if (nextCompleted) {
      isPR = await checkProgressiveOverloadPR(
        set.exerciseId,
        set.weight,
        set.reps,
        set.unit,
        set.id
      );
      playSetCheckSound();
      if (isPR) {
        triggerCelebrationConfetti(false);
        toast.success(`新纪录！${exercise.name} ${set.weight}${set.unit}×${set.reps}`);
      }

      const routineEx = associatedRoutine?.exercises.find(
        (e) => e.exerciseId === exercise.id
      );
      const restSec = routineEx?.restSeconds || 90;
      onStartRestTimer(restSec, exercise.name);

      const exSets = sessionSets
        .filter((s) => s.exerciseId === exercise.id)
        .sort((a, b) => a.setOrder - b.setOrder);
      const nextUncompleted = exSets.find(
        (s) => s.id !== set.id && !s.isCompleted
      );
      setFocusedSetId(nextUncompleted ? nextUncompleted.id : null);
    }
    await db.workoutSets.update(set.id, {
      isCompleted: nextCompleted,
      isPR: nextCompleted ? isPR : false,
      completedAt: nextCompleted ? Date.now() : undefined,
    });
  };

  const handleRateExercise = async (exerciseId: string, star: number) => {
    if (!currentSession) return;
    const nextRatings = { ...(currentSession.exerciseRatings || {}) };
    if (nextRatings[exerciseId] === star) {
      delete nextRatings[exerciseId];
    } else {
      nextRatings[exerciseId] = star;
    }
    await db.workoutSessions.update(currentSession.id, {
      exerciseRatings: nextRatings,
    });
  };

  const handleApplyWeightProgression = async (
    exerciseId: string,
    delta: number
  ) => {
    const exSets = sessionSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setOrder - b.setOrder);
    const uncompleted = exSets.filter((s) => !s.isCompleted);
    if (uncompleted.length > 0) {
      await Promise.all(
        uncompleted.map((s) =>
          db.workoutSets.update(s.id, {
            weight: Math.max(0, Math.round((s.weight + delta) * 2) / 2),
          })
        )
      );
    } else if (currentSession) {
      const lastSet = exSets[exSets.length - 1];
      const ex = exerciseMap.get(exerciseId);
      const unit = lastSet?.unit || ex?.defaultUnit || 'lb';
      const baseWeight = lastSet ? lastSet.weight : unit === 'lb' ? 25 : 20;
      const newSet: WorkoutSet = {
        id: `set_${Date.now()}_${exSets.length + 1}`,
        sessionId: currentSession.id,
        exerciseId,
        setOrder: exSets.length + 1,
        setType: 'normal',
        weight: Math.max(0, Math.round((baseWeight + delta) * 2) / 2),
        unit,
        reps: lastSet ? lastSet.reps : 12,
        isCompleted: false,
      };
      await db.workoutSets.put(newSet);
    }
    toast.success(`已为你一键加重 +${delta}`);
  };

  const handleFinishWorkout = async () => {
    if (!currentSession) return;
    if (routineHasChanged && syncBackToRoutine && associatedRoutine) {
      await syncSessionToRoutine(currentSession, sessionSets, associatedRoutine);
    }
    const totalVol = calculateSessionVolumeKg(sessionSets);
    const actualElapsedSec = Math.max(
      0,
      Math.floor((Date.now() - currentSession.startTime) / 1000)
    );
    await db.workoutSessions.update(currentSession.id, {
      endTime: Date.now(),
      durationSeconds: actualElapsedSec,
      totalVolumeKg: totalVol,
      feelingNotes: feelingInput.trim() || undefined,
      isFinished: true,
    });
    triggerCelebrationConfetti(true);
    setFinishOpen(false);
    setFeelingInput('');
    toast.success(`训练完成！总容量 ${totalVol} kg`);
  };

  const handleConfirmDiscardWorkout = async () => {
    if (!currentSession) return;
    const sessionId = currentSession.id;
    await db.transaction(
      'rw',
      [db.workoutSessions, db.workoutSets],
      async () => {
        await db.workoutSets.where('sessionId').equals(sessionId).delete();
        await db.workoutSessions.delete(sessionId);
      }
    );
    setDiscardOpen(false);
    toast.info('已放弃未完成的训练');
  };

  const scrollToExercise = (exId: string) => {
    const el = document.getElementById(`workout-ex-${exId}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  // ==================== 状态 1：尚未开始训练（今日推荐 + 快捷计划列表） ====================
  if (!currentSession) {
    const todayNum = new Date().getDay();
    const todayName = WEEKDAY_NAMES[todayNum];
    const recommendedRoutine =
      allRoutines.find((r) => r.dayOfWeek === todayNum) || allRoutines[0];
    const otherRoutines = allRoutines.filter(
      (r) => r.id !== recommendedRoutine?.id
    );

    return (
      <div className="max-w-3xl mx-auto space-y-5 py-1">
        {/* Highlighted Today's Recommended Routine over Aurora Swatch */}
        {recommendedRoutine && (
          <div className="rounded-[32px] glass-stage-blue p-2.5 border border-slate-900/[0.08] dark:border-white/[0.1] shadow-[0_24px_64px_rgba(15,23,42,0.12)] dark:shadow-[0_24px_64px_rgba(0,0,0,0.5)]">
            <GlassCard
              blur={8}
              tint={0.28}
              className="rounded-[24px] p-5 sm:p-6 space-y-5 border border-white/60 dark:border-white/[0.14]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/12 dark:bg-sky-400/15 border border-sky-500/25 dark:border-sky-400/30 text-sky-700 dark:text-sky-200 text-[11px] font-semibold tracking-wide">
                    <Sparkles className="w-3 h-3 text-sky-600 dark:text-sky-300" />
                    <span>
                      {recommendedRoutine.dayOfWeek === todayNum
                        ? `今日推荐 · ${todayName}`
                        : '推荐训练计划'}
                    </span>
                  </div>
                  <h1 className="text-[22px] sm:text-[24px] font-bold tracking-tight text-slate-900 dark:text-white">
                    {recommendedRoutine.name}
                  </h1>
                </div>

                <GlassButton
                  size="sm"
                  material="clear"
                  icon={<Settings2 />}
                  onClick={onNavigateToRoutines}
                  className="shrink-0"
                >
                  微调
                </GlassButton>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {recommendedRoutine.exercises.map((item, i) => {
                  const ex = exerciseMap.get(item.exerciseId);
                  return (
                    <span
                      key={`${item.exerciseId}_${i}`}
                      className="px-2.5 py-1 rounded-full bg-white/55 dark:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.09] text-xs text-slate-700 dark:text-zinc-200 font-medium"
                    >
                      {ex?.name || item.exerciseId}{' '}
                      <span className="text-sky-600 dark:text-sky-300 tabular-nums font-semibold">
                        {item.targetSets}×{item.targetReps}
                      </span>
                    </span>
                  );
                })}
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <GlassActionButton
                  size="lg"
                  material="tinted"
                  className="w-full sm:flex-1 bg-sky-500 text-white"
                  pendingLabel="正在准备"
                  successLabel="已开练"
                  onAction={() => startWorkoutFromRoutine(recommendedRoutine)}
                >
                  按此计划开练
                </GlassActionButton>
                <GlassButton
                  size="lg"
                  material="clear"
                  icon={<Plus />}
                  onClick={startFreeWorkout}
                >
                  空白自由训练
                </GlassButton>
              </div>
            </GlassCard>
          </div>
        )}

        {/* Other Routines Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              其他分化计划
            </h2>
            <button
              type="button"
              onClick={onNavigateToRoutines}
              className="text-xs font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
            >
              管理 / 新建 →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {otherRoutines.map((routine) => (
              <div
                key={routine.id}
                className="rounded-[24px] glass-panel hover:border-slate-900/[0.14] dark:hover:border-white/[0.16] p-4 flex flex-col justify-between gap-4 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                      {routine.name}
                    </h3>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
                      {routine.exercises.length} 动作
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-zinc-400 mt-1.5 line-clamp-2 leading-relaxed">
                    {routine.exercises
                      .map((e) => exerciseMap.get(e.exerciseId)?.name || '')
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>

                <GlassButton
                  size="md"
                  material="tinted"
                  className="w-full bg-slate-900/[0.07] text-slate-900 dark:bg-white/[0.1] dark:text-white"
                  icon={<Play />}
                  onClick={() => startWorkoutFromRoutine(routine)}
                >
                  一键开练
                </GlassButton>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // ==================== 状态 2：训练进行中 ====================
  const completedCount = sessionSets.filter((s) => s.isCompleted).length;
  const totalSetsCount = sessionSets.length;
  const progressPct =
    totalSetsCount > 0 ? Math.round((completedCount / totalSetsCount) * 100) : 0;
  const totalVolKg = calculateSessionVolumeKg(sessionSets);

  const renderExerciseCard = (exerciseId: string) => {
    const exercise = exerciseMap.get(exerciseId);
    if (!exercise) return null;

    const exSets = setsByExerciseMap.get(exerciseId) || [];
    const exCompletedCount = exSets.filter((s) => s.isCompleted).length;
    const lastPerf = historyMap[exerciseId];
    const pr = prMap[exerciseId];
    const unit = exercise.defaultUnit || 'lb';
    const prDisplayWeight = pr ? convertWeight(pr.weight, pr.unit, unit) : null;
    const stepDelta = unit === 'lb' ? 5 : 2.5;
    const currentNote = currentSession.exerciseNotes?.[exerciseId] || '';
    const isNoteOpen = Boolean(openNoteExIds[exerciseId] || currentNote);
    const allSetsDone = exSets.length > 0 && exSets.every((s) => s.isCompleted);
    const currentExerciseRating = currentSession.exerciseRatings?.[exerciseId];
    const progression = evaluateExerciseProgression(
      eligibleSessionsForProgression,
      exerciseId,
      unit
    );
    const routineExNote = associatedRoutine?.exercises.find(
      (e) => e.exerciseId === exercise.id
    )?.notes;
    const nextUncompletedInEx = exSets.find((s) => !s.isCompleted)?.id;

    const ratingLabels = [
      '1星: 极吃力/未达标',
      '2星: 偏吃力',
      '3星: 适中达标',
      '4星: 较轻松',
      '5星: 非常轻松/完美达成',
    ];

    return (
      <article
        key={exerciseId}
        id={`workout-ex-${exerciseId}`}
        className="scroll-mt-44 rounded-[26px] glass-panel overflow-hidden shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.35)]"
      >
        {/* Clean Exercise Header */}
        <div className="px-4 pt-4 pb-3 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold tracking-tight text-slate-900 dark:text-white truncate">
                {exercise.name}
              </h3>
              <span
                className={`text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                  allSetsDone
                    ? 'bg-sky-500/15 dark:bg-sky-400/20 text-sky-700 dark:text-sky-300 border border-sky-500/30 dark:border-sky-400/30'
                    : 'bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400'
                }`}
              >
                {exCompletedCount}/{exSets.length}
              </span>
              {pr && prDisplayWeight !== null && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-400/15 border border-amber-500/30 dark:border-amber-400/30 text-amber-700 dark:text-amber-300 text-[11px] font-semibold tabular-nums shrink-0">
                  <Trophy className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span>
                    PR {prDisplayWeight}
                    {unit}×{pr.reps}
                  </span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
              <span>{MUSCLE_LABELS[exercise.primaryMuscle]}</span>
              <span>·</span>
              <span>{EQUIPMENT_LABELS[exercise.equipment]}</span>
              {lastPerf?.lastNote && (
                <>
                  <span>·</span>
                  <span className="text-amber-700 dark:text-amber-300/90 truncate">
                    上次: {lastPerf.lastNote}
                  </span>
                </>
              )}
              {!lastPerf?.lastNote && routineExNote && (
                <>
                  <span>·</span>
                  <span className="text-slate-600 dark:text-zinc-300 truncate">{routineExNote}</span>
                </>
              )}
            </div>
          </div>

          {/* Minimalist Header Controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleExerciseUnit(exercise)}
              className="h-8 px-2.5 rounded-full bg-slate-900/[0.05] hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-900/[0.1] dark:border-white/[0.1] text-[11px] font-bold tracking-wider text-sky-700 dark:text-sky-300 active:scale-95 transition cursor-pointer"
              title="切换该动作默认单位 (kg/lb)"
            >
              {unit.toUpperCase()}
            </button>
            <button
              type="button"
              onClick={() =>
                setOpenNoteExIds((prev) => ({
                  ...prev,
                  [exerciseId]: !prev[exerciseId],
                }))
              }
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                isNoteOpen
                  ? 'bg-sky-500/15 dark:bg-sky-400/20 text-sky-700 dark:text-sky-300'
                  : 'text-slate-500 hover:bg-slate-900/[0.06] hover:text-slate-800 dark:text-zinc-400 dark:hover:bg-white/[0.08] dark:hover:text-zinc-200'
              }`}
              title="记录该动作随手记便签"
              aria-label="动作便签"
            >
              <StickyNote className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() =>
                handleRemoveExerciseFromSession(exerciseId, exercise.name)
              }
              className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:text-zinc-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/15 flex items-center justify-center transition cursor-pointer"
              title="移除该动作"
              aria-label="移除该动作"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Collapsible Single-Line Exercise Sticky Note */}
        {isNoteOpen && (
          <div className="px-4 pb-3">
            <input
              type="text"
              value={currentNote}
              onChange={(e) =>
                handleUpdateExerciseNote(exerciseId, e.target.value)
              }
              placeholder="随手记（如：变轻松了 / 下次保持重量）..."
              className="w-full rounded-2xl bg-white/60 dark:bg-white/[0.05] border border-slate-900/[0.1] dark:border-white/[0.1] px-3.5 py-2 text-xs text-sky-700 dark:text-sky-200 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
            />
          </div>
        )}

        {/* Progression Overload Recommendation Banner */}
        {progression.isReady && (
          <div className="mx-4 mb-3 rounded-2xl bg-gradient-to-r from-amber-500/15 via-violet-500/10 to-sky-500/15 border border-amber-500/30 dark:border-amber-400/30 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
              <TrendingUp className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{progression.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleApplyWeightProgression(exerciseId, stepDelta)}
                className="h-7 px-2.5 rounded-full bg-amber-500/20 hover:bg-amber-500/30 dark:bg-amber-400/20 dark:hover:bg-amber-400/30 border border-amber-500/40 dark:border-amber-400/40 text-amber-800 dark:text-amber-200 text-[11px] font-bold active:scale-95 transition cursor-pointer"
                title="为未完成组或新增组直接增加推荐重量"
              >
                +{stepDelta}
                {unit}
              </button>
              <button
                type="button"
                onClick={() => handleAddSet(exerciseId)}
                className="h-7 px-2.5 rounded-full bg-slate-900/[0.08] hover:bg-slate-900/[0.14] text-slate-800 dark:bg-white/[0.09] dark:hover:bg-white/[0.15] dark:text-zinc-100 text-[11px] font-semibold active:scale-95 transition cursor-pointer"
              >
                +1 组
              </button>
            </div>
          </div>
        )}

        {/* Compact Table Header */}
        <div className="grid grid-cols-[34px_minmax(0,1fr)_74px_56px_44px] gap-x-2 px-4 py-1.5 text-[11px] font-medium text-slate-500 dark:text-zinc-500 border-t border-slate-900/[0.06] dark:border-white/[0.06] bg-slate-900/[0.025] dark:bg-white/[0.02]">
          <div className="text-center">组</div>
          <div className="text-center">上次</div>
          <div className="text-center">重量 ({unit})</div>
          <div className="text-center">次数</div>
          <div className="text-center">完成</div>
        </div>

        {/* Tabular Single-Line Set Rows */}
        <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.05]">
          {exSets.map((set, idx) => {
            const meta = SET_TYPE_META[set.setType];
            const prevSet = lastPerf?.sets[idx];
            const isFocused = resolvedFocusedSetId === set.id;
            const isNextUp = nextUncompletedInEx === set.id;

            const prevLabel = prevSet
              ? prevSet.weight === 0
                ? `自重×${prevSet.reps}`
                : prevSet.unit === set.unit
                ? `${prevSet.weight}×${prevSet.reps}`
                : `${prevSet.weight}${prevSet.unit}×${prevSet.reps}`
              : null;

            const handleApplyPrev = () => {
              if (!prevSet) return;
              const converted = convertWeight(
                prevSet.weight,
                prevSet.unit,
                set.unit
              );
              db.workoutSets.update(set.id, {
                weight: converted,
                reps: prevSet.reps,
              });
              setFocusedSetId(set.id);
            };

            return (
              <div
                key={set.id}
                className={`relative transition-colors ${
                  set.isCompleted
                    ? 'bg-sky-500/[0.09] dark:bg-sky-400/[0.09]'
                    : isFocused
                    ? 'bg-slate-900/[0.035] dark:bg-white/[0.04]'
                    : 'bg-transparent'
                }`}
              >
                {isNextUp && !set.isCompleted && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full bg-gradient-to-b from-sky-500 to-violet-500 dark:from-sky-400 dark:to-violet-400"
                  />
                )}

                {/* Main Compact Single Row */}
                <div
                  onClick={() => setFocusedSetId(isFocused ? null : set.id)}
                  className="grid grid-cols-[34px_minmax(0,1fr)_74px_56px_44px] gap-x-2 items-center px-4 py-2"
                >
                  {/* Col 1: Set index / Type Cycle Pill */}
                  <div
                    className="flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleCycleSetType(set)}
                      className={`w-8 h-8 rounded-[10px] text-xs font-bold tabular-nums border flex items-center justify-center active:scale-90 transition cursor-pointer ${
                        set.setType === 'normal'
                          ? set.isCompleted
                            ? 'bg-sky-500/15 dark:bg-sky-400/20 border-sky-500/35 dark:border-sky-400/35 text-sky-700 dark:text-sky-200'
                            : isFocused
                            ? 'bg-slate-900/[0.09] dark:bg-white/[0.12] border-slate-900/[0.16] dark:border-white/[0.2] text-slate-900 dark:text-white'
                            : 'bg-slate-900/[0.04] dark:bg-white/[0.05] border-slate-900/[0.08] dark:border-white/[0.09] text-slate-600 dark:text-zinc-300'
                          : meta.color
                      }`}
                      title={`点击切换组类型 (当前: ${meta.label})`}
                    >
                      {set.setType === 'normal' ? idx + 1 : meta.short}
                    </button>
                  </div>

                  {/* Col 2: Previous Set Aligned + PR Badge */}
                  <div
                    className="min-w-0 flex flex-col items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {prevLabel ? (
                      <button
                        type="button"
                        onClick={handleApplyPrev}
                        className="max-w-full truncate px-1.5 py-1 rounded-lg text-xs font-medium tabular-nums text-slate-500 hover:text-sky-600 hover:bg-slate-900/[0.05] dark:text-zinc-400 dark:hover:text-sky-300 dark:hover:bg-white/[0.06] active:scale-95 transition cursor-pointer"
                        title="轻点快速填入上次该组成绩"
                      >
                        {prevLabel}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          setFocusedSetId(isFocused ? null : set.id)
                        }
                        className="px-2 py-1 text-xs text-slate-400 dark:text-zinc-600 cursor-pointer flex items-center gap-1"
                        title="点击展开快捷微调"
                      >
                        <span>—</span>
                      </button>
                    )}
                    {set.isPR && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600 dark:text-amber-400 leading-none mt-0.5">
                        <Trophy className="w-2.5 h-2.5" /> PR
                      </span>
                    )}
                  </div>

                  {/* Col 3: Weight Numeric Pill Input */}
                  <div onClick={(e) => e.stopPropagation()}>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.5"
                      value={set.weight}
                      onFocus={(e) => {
                        setFocusedSetId(set.id);
                        e.currentTarget.select();
                      }}
                      onClick={() => setFocusedSetId(set.id)}
                      onChange={(e) =>
                        db.workoutSets.update(set.id, {
                          weight: Math.max(
                            0,
                            parseFloat(e.target.value) || 0
                          ),
                        })
                      }
                      aria-label={`第 ${idx + 1} 组重量 (${set.unit})`}
                      className={`w-full h-10 rounded-xl text-center text-[15px] font-bold tabular-nums transition focus:outline-none ${
                        set.isCompleted
                          ? 'bg-sky-500/[0.12] dark:bg-sky-400/[0.1] text-sky-900 dark:text-sky-100 focus:ring-1 focus:ring-sky-500/60 dark:focus:ring-sky-400/60'
                          : isFocused
                          ? 'bg-white/80 dark:bg-white/[0.11] text-slate-900 dark:text-white ring-1 ring-sky-500/50 dark:ring-sky-400/50'
                          : 'bg-white/55 dark:bg-white/[0.06] text-slate-900 dark:text-white hover:bg-white/80 dark:hover:bg-white/[0.09]'
                      }`}
                    />
                  </div>

                  {/* Col 4: Reps Numeric Pill Input */}
                  <div onClick={(e) => e.stopPropagation()}>
                    <input
                      type="number"
                      inputMode="numeric"
                      value={set.reps}
                      onFocus={(e) => {
                        setFocusedSetId(set.id);
                        e.currentTarget.select();
                      }}
                      onClick={() => setFocusedSetId(set.id)}
                      onChange={(e) =>
                        db.workoutSets.update(set.id, {
                          reps: Math.max(1, parseInt(e.target.value, 10) || 1),
                        })
                      }
                      aria-label={`第 ${idx + 1} 组次数`}
                      className={`w-full h-10 rounded-xl text-center text-[15px] font-bold tabular-nums transition focus:outline-none ${
                        set.isCompleted
                          ? 'bg-sky-500/[0.12] dark:bg-sky-400/[0.1] text-sky-900 dark:text-sky-100 focus:ring-1 focus:ring-sky-500/60 dark:focus:ring-sky-400/60'
                          : isFocused
                          ? 'bg-white/80 dark:bg-white/[0.11] text-slate-900 dark:text-white ring-1 ring-sky-500/50 dark:ring-sky-400/50'
                          : 'bg-white/55 dark:bg-white/[0.06] text-slate-900 dark:text-white hover:bg-white/80 dark:hover:bg-white/[0.09]'
                      }`}
                    />
                  </div>

                  {/* Col 5: Thumb-Friendly Check Button */}
                  <div
                    className="flex items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <button
                      type="button"
                      onClick={() => handleToggleCompleteSet(set, exercise)}
                      aria-label={set.isCompleted ? '取消完成该组' : '打卡完成该组'}
                      aria-pressed={set.isCompleted}
                      className={`w-11 h-10 min-h-[44px] rounded-xl flex items-center justify-center active:scale-90 transition-all cursor-pointer ${
                        set.isCompleted
                          ? 'bg-sky-500 text-white shadow-[0_4px_16px_rgba(14,165,233,0.4)]'
                          : 'bg-slate-900/[0.06] hover:bg-slate-900/[0.12] text-slate-500 hover:text-slate-900 dark:bg-white/[0.07] dark:hover:bg-white/[0.14] dark:text-zinc-400 dark:hover:text-white'
                      }`}
                    >
                      <Check
                        className={`w-[18px] h-[18px] ${
                          set.isCompleted ? 'stroke-[3]' : 'stroke-[2.25]'
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {/* Inline Quick Stepper & Safe Delete Toolbar */}
                {isFocused && (
                  <div
                    className="px-4 pb-2.5 pt-1.5 flex items-center justify-between gap-1.5 border-t border-slate-900/[0.06] dark:border-white/[0.05] bg-slate-900/[0.035] dark:bg-black/25"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Weight Quick Adjuster */}
                      <div className="inline-flex items-center rounded-xl bg-white/70 dark:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.09] p-0.5">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepWeight(set, -stepDelta)}
                          className="h-8 px-2 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] active:scale-95 text-slate-700 dark:text-zinc-200 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label={`重量减少 ${stepDelta}`}
                        >
                          <Minus className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                          <span>{stepDelta}</span>
                        </button>
                        <span className="px-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-500 uppercase">
                          {set.unit}
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepWeight(set, stepDelta)}
                          className="h-8 px-2 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] active:scale-95 text-sky-600 dark:text-sky-300 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label={`重量增加 ${stepDelta}`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>{stepDelta}</span>
                        </button>
                      </div>

                      {/* Reps Quick Adjuster */}
                      <div className="inline-flex items-center rounded-xl bg-white/70 dark:bg-white/[0.06] border border-slate-900/[0.08] dark:border-white/[0.09] p-0.5">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepReps(set, -1)}
                          className="h-8 px-2 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] active:scale-95 text-slate-700 dark:text-zinc-200 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label="减少 1 次"
                        >
                          <Minus className="w-3 h-3 text-slate-500 dark:text-zinc-400" />
                          <span>1</span>
                        </button>
                        <span className="px-1 text-[10px] font-semibold text-slate-500 dark:text-zinc-500">
                          次
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepReps(set, 1)}
                          className="h-8 px-2 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] active:scale-95 text-sky-600 dark:text-sky-300 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label="增加 1 次"
                        >
                          <Plus className="w-3 h-3" />
                          <span>1</span>
                        </button>
                      </div>
                    </div>

                    {/* Safe Delete Set & Collapse */}
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeleteSet(set)}
                        className="h-8 px-2 rounded-lg text-rose-600 hover:text-rose-700 hover:bg-rose-500/12 dark:text-rose-400/90 dark:hover:text-rose-300 dark:hover:bg-rose-500/15 text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>删组</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFocusedSetId(null)}
                        className="w-7 h-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-900/[0.06] dark:text-zinc-500 dark:hover:text-zinc-300 dark:hover:bg-white/[0.08] flex items-center justify-center transition cursor-pointer"
                        title="收起微调条"
                        aria-label="收起微调条"
                      >
                        <ChevronUp className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Exercise Overall 1~5 Star Completion Rating Bar */}
        {allSetsDone && (
          <div className="mx-4 mt-3 rounded-2xl bg-sky-500/[0.09] dark:bg-sky-400/[0.08] border border-sky-500/25 dark:border-sky-400/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-sky-800 dark:text-sky-200">
              全部完成 · 评估达成度
            </span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => {
                const isActive = (currentExerciseRating || 0) >= star;
                return (
                  <button
                    key={star}
                    type="button"
                    onClick={() => handleRateExercise(exerciseId, star)}
                    title={ratingLabels[star - 1]}
                    aria-label={ratingLabels[star - 1]}
                    className={`p-1.5 rounded-lg active:scale-90 transition cursor-pointer ${
                      isActive
                        ? 'text-amber-500 dark:text-amber-400'
                        : 'text-slate-300 hover:text-slate-500 dark:text-zinc-600 dark:hover:text-zinc-400'
                    }`}
                  >
                    <Star
                      className={`w-[18px] h-[18px] ${
                        isActive ? 'fill-amber-500 text-amber-500 dark:fill-amber-400 dark:text-amber-400' : ''
                      }`}
                    />
                  </button>
                );
              })}
              {currentExerciseRating ? (
                <span className="ml-1 text-[11px] font-bold text-amber-700 dark:text-amber-300">
                  {currentExerciseRating === 5
                    ? '轻松 ✨'
                    : currentExerciseRating === 1
                    ? '吃力'
                    : `${currentExerciseRating}星`}
                </span>
              ) : (
                <span className="ml-1 text-[11px] text-slate-500 dark:text-zinc-500">评星</span>
              )}
            </div>
          </div>
        )}

        {/* Footer: Add Set & Subtle Hint */}
        <div className="p-3.5 pt-3 flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAddSet(exerciseId)}
            className="flex-1 h-10 rounded-2xl bg-slate-900/[0.045] hover:bg-slate-900/[0.09] dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-900/[0.07] dark:border-white/[0.07] active:scale-[0.99] text-xs font-semibold text-slate-700 hover:text-sky-700 dark:text-zinc-200 dark:hover:text-sky-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>加一组</span>
          </button>
          {exSets.length > 0 &&
            !exSets.some((s) => s.id === resolvedFocusedSetId) && (
              <button
                type="button"
                onClick={() => {
                  const target =
                    exSets.find((s) => !s.isCompleted) ||
                    exSets[exSets.length - 1];
                  if (target) setFocusedSetId(target.id);
                }}
                className="h-10 px-3.5 rounded-2xl bg-slate-900/[0.035] hover:bg-slate-900/[0.08] dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border border-slate-900/[0.06] dark:border-white/[0.06] text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 flex items-center gap-1 transition cursor-pointer"
                title="展开快捷微调与删组"
              >
                <SlidersHorizontal className="w-3.5 h-3.5" />
                <span>微调</span>
              </button>
            )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {/* Compact Sticky Liquid Glass Session HUD */}
      <div className="sticky top-sticky-header z-20 -mx-3 px-3 sm:mx-0 sm:px-0 py-1.5 sm:py-0">
        <GlassCard
          blur={12}
          tint={0.32}
          className="rounded-[24px] border border-white/60 dark:border-white/[0.14] overflow-hidden shadow-[0_14px_40px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.5)]"
        >
          {/* Thin Session Progress Bar */}
          <div className="h-[3px] w-full bg-slate-900/[0.07] dark:bg-white/[0.07]">
            <div
              className="h-full bg-gradient-to-r from-sky-500 via-indigo-500 to-violet-500 dark:from-sky-400 dark:via-indigo-400 dark:to-violet-400 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="px-4 py-2.5 flex items-center justify-between gap-2">
            {/* Title + Compact Live Metrics */}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-slate-900 dark:text-white truncate">
                  {currentSession.name}
                </h2>
                <button
                  type="button"
                  onClick={() => setDiscardOpen(true)}
                  className="p-1 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:text-zinc-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/15 transition cursor-pointer shrink-0"
                  title="放弃本次训练"
                  aria-label="放弃本次训练"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-600 dark:text-zinc-300 tabular-nums mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                  <ElapsedClock startTime={currentSession.startTime} />
                </span>
                <span className="inline-flex items-center gap-1">
                  <Layers className="w-3 h-3 text-violet-600 dark:text-violet-400" />
                  {completedCount}/{totalSetsCount} 组
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  {totalVolKg} kg
                </span>
              </div>
            </div>

            {/* Primary Actions (32px row) */}
            <div className="flex items-center gap-2 shrink-0">
              <GlassButton
                size="sm"
                material="clear"
                icon={<Plus />}
                onClick={() => setPickerOpen(true)}
              >
                动作
              </GlassButton>
              <GlassButton
                size="sm"
                material="tinted"
                className="bg-sky-500 text-white"
                icon={<CheckCircle2 />}
                onClick={() => {
                  setFinishElapsedSec(
                    Math.max(
                      0,
                      Math.floor((Date.now() - currentSession.startTime) / 1000)
                    )
                  );
                  setFinishOpen(true);
                }}
              >
                结课
              </GlassButton>
            </div>
          </div>

          {/* Mobile Horizontal Quick-Jump Exercise Pill Rail */}
          {!isDesktop && currentSession.exerciseOrder.length > 1 && (
            <div className="px-3.5 pb-2.5 pt-1 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-slate-900/[0.06] dark:border-white/[0.06]">
              {currentSession.exerciseOrder.map((exId, idx) => {
                const ex = exerciseMap.get(exId);
                if (!ex) return null;
                const setsForEx = setsByExerciseMap.get(exId) || [];
                const doneCnt = setsForEx.filter((s) => s.isCompleted).length;
                const exDone =
                  setsForEx.length > 0 && doneCnt === setsForEx.length;
                return (
                  <button
                    key={exId}
                    type="button"
                    onClick={() => scrollToExercise(exId)}
                    className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-medium flex items-center gap-1.5 border active:scale-95 transition cursor-pointer ${
                      exDone
                        ? 'bg-sky-500/15 dark:bg-sky-400/18 border-sky-500/35 dark:border-sky-400/35 text-sky-700 dark:text-sky-200'
                        : 'bg-white/55 dark:bg-white/[0.06] border-slate-900/[0.08] dark:border-white/[0.09] text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    <span className="truncate max-w-[96px]">
                      {idx + 1}. {ex.name}
                    </span>
                    <span className="tabular-nums text-[10px] opacity-80">
                      {doneCnt}/{setsForEx.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </GlassCard>
      </div>

      {/* Empty Exercise Prompt */}
      {currentSession.exerciseOrder.length === 0 ? (
        <div className="rounded-[26px] glass-panel border-dashed p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-slate-900/[0.06] dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 flex items-center justify-center mx-auto">
            <Dumbbell className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
            尚未添加训练动作
          </div>
          <div className="flex justify-center">
            <GlassButton
              size="md"
              material="tinted"
              className="bg-sky-500 text-white"
              icon={<Plus />}
              onClick={() => setPickerOpen(true)}
            >
              选择第一个动作
            </GlassButton>
          </div>
        </div>
      ) : !isDesktop ? (
        /* Mobile Vertical Stack */
        <div className="space-y-3.5">
          {currentSession.exerciseOrder.map((exId) => renderExerciseCard(exId))}
        </div>
      ) : (
        /* iPad / Desktop Master-Detail Split Layout */
        <div className="grid grid-cols-12 gap-5 items-start">
          <aside className="col-span-4 rounded-[26px] glass-panel p-3.5 space-y-1 sticky top-40">
            <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 px-2.5 py-1.5 flex items-center justify-between">
              <span>本场训练动作</span>
              <span className="tabular-nums">
                {currentSession.exerciseOrder.length} 项
              </span>
            </div>
            {currentSession.exerciseOrder.map((exId, idx) => {
              const ex = exerciseMap.get(exId);
              if (!ex) return null;
              const setsForEx = setsByExerciseMap.get(exId) || [];
              const doneCnt = setsForEx.filter((s) => s.isCompleted).length;
              const exDone =
                setsForEx.length > 0 && doneCnt === setsForEx.length;
              const isSelected = selectedExerciseId === exId;
              return (
                <button
                  key={exId}
                  type="button"
                  onClick={() => setSelectedExerciseId(exId)}
                  className={`touch-target w-full px-3 py-2.5 rounded-2xl text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                    isSelected
                      ? 'bg-sky-500/15 dark:bg-sky-500/18 text-sky-700 dark:text-sky-200 border border-sky-500/35 dark:border-sky-400/35 font-bold'
                      : 'text-slate-700 hover:bg-slate-900/[0.05] dark:text-zinc-300 dark:hover:bg-white/[0.06] border border-transparent'
                  }`}
                >
                  <span className="text-xs truncate">
                    {idx + 1}. {ex.name}
                  </span>
                  <span
                    className={`text-[11px] tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                      exDone
                        ? 'bg-sky-500/15 dark:bg-sky-400/20 text-sky-700 dark:text-sky-200 font-semibold'
                        : 'text-slate-500 dark:text-zinc-500'
                    }`}
                  >
                    {doneCnt}/{setsForEx.length}
                  </span>
                </button>
              );
            })}
          </aside>

          <section className="col-span-8">
            {selectedExerciseId
              ? renderExerciseCard(selectedExerciseId)
              : renderExerciseCard(currentSession.exerciseOrder[0])}
          </section>
        </div>
      )}

      {/* Liquid Glass Dialog 1: Exercise Picker */}
      <GlassDialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <GlassDialogContent className="w-[min(34rem,calc(100%-2rem))] max-h-[82dvh]">
          <GlassDialogTitle>添加训练动作</GlassDialogTitle>
          <GlassDialogDescription>
            搜索或按肌群筛选，点击动作立即加入当前训练。
          </GlassDialogDescription>

          <div className="space-y-2.5 text-left">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3.5 top-3 pointer-events-none" />
              <input
                type="text"
                value={pickerSearch}
                onChange={(e) => setPickerSearch(e.target.value)}
                placeholder="搜索动作名称..."
                className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-white/70 dark:bg-white/[0.07] border border-slate-900/[0.1] dark:border-white/[0.12] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {(
                ['all', 'chest', 'back', 'legs', 'shoulders', 'arms', 'core'] as const
              ).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPickerMuscle(m)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold shrink-0 transition cursor-pointer ${
                    pickerMuscle === m
                      ? 'bg-sky-500 text-white'
                      : 'bg-slate-900/[0.06] text-slate-600 hover:bg-slate-900/[0.12] dark:bg-white/[0.06] dark:text-zinc-300 dark:hover:bg-white/[0.12]'
                  }`}
                >
                  {m === 'all' ? '全部' : MUSCLE_LABELS[m]}
                </button>
              ))}
            </div>
          </div>

          <div className="min-h-0 flex-1 max-h-[45dvh] overflow-y-auto divide-y divide-slate-900/[0.06] dark:divide-white/[0.06] text-left">
            {filteredExercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => handleAddExerciseToSession(ex)}
                className="w-full py-3 px-2.5 text-left hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] flex items-center justify-between rounded-xl transition cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{ex.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    {MUSCLE_LABELS[ex.primaryMuscle]} ·{' '}
                    {EQUIPMENT_LABELS[ex.equipment]}
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full bg-sky-500/12 dark:bg-sky-400/15 border border-sky-500/25 dark:border-sky-400/30 text-sky-700 dark:text-sky-300 text-xs font-bold">
                  + 添加
                </span>
              </button>
            ))}
          </div>

          <GlassDialogFooter>
            <GlassDialogClose>关闭</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Liquid Glass Dialog 2: Finish Workout with GlassSlideToConfirm */}
      <GlassDialog open={finishOpen} onOpenChange={setFinishOpen}>
        <GlassDialogContent className="w-[min(30rem,calc(100%-2rem))]">
          <GlassDialogTitle>完成今日训练</GlassDialogTitle>
          <GlassDialogDescription>
            确认本场训练摘要，向右滑动滑块即可保存打卡记录。
          </GlassDialogDescription>

          <div className="space-y-3.5 text-left">
            <div className="grid grid-cols-3 gap-2 text-center bg-slate-900/[0.045] dark:bg-white/[0.05] p-3.5 rounded-2xl border border-slate-900/[0.08] dark:border-white/[0.09]">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">总用时</div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {formatDuration(finishElapsedSec)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">完成组数</div>
                <div className="text-[15px] font-bold text-sky-600 dark:text-sky-300 tabular-nums mt-0.5">
                  {completedCount} 组
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">总容量</div>
                <div className="text-[15px] font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {totalVolKg} kg
                </div>
              </div>
            </div>

            {routineHasChanged && associatedRoutine && (
              <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-sky-500/10 border border-sky-500/25 dark:border-sky-400/25 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncBackToRoutine}
                  onChange={(e) => setSyncBackToRoutine(e.target.checked)}
                  className="mt-0.5 rounded"
                />
                <span className="text-xs text-sky-900 dark:text-sky-100 leading-relaxed">
                  将本次训练的动作顺序与组数变更同步更新回计划模板
                  <strong className="text-slate-900 dark:text-white">「{associatedRoutine.name}」</strong>
                </span>
              </label>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                训练感悟总结（可选）
              </label>
              <textarea
                rows={2}
                value={feelingInput}
                onChange={(e) => setFeelingInput(e.target.value)}
                placeholder="例如：器械宽距高位下拉变轻松了呢！"
                className="w-full rounded-2xl bg-white/70 dark:bg-white/[0.06] border border-slate-900/[0.1] dark:border-white/[0.1] p-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
              />
            </div>

            {finishOpen && (
              <div className="pt-1">
                <Suspense fallback={<div className="h-10 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] animate-pulse" />}>
                  <GlassSlideToConfirm
                    size="sm"
                    pendingLabel="正在保存"
                    successLabel="已保存"
                    fillClassName="bg-sky-500/35"
                    onConfirm={handleFinishWorkout}
                  >
                    滑动完成今日训练
                  </GlassSlideToConfirm>
                </Suspense>
              </div>
            )}
          </div>

          <GlassDialogFooter>
            <GlassDialogClose>继续训练</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Alert Dialog: Discard Workout */}
      <GlassDialog alert open={discardOpen} onOpenChange={setDiscardOpen}>
        <GlassDialogContent>
          <GlassDialogTitle>放弃本次未完成的训练？</GlassDialogTitle>
          <GlassDialogDescription>
            放弃后本场已打卡的组数将被清除，无法恢复。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>继续训练</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={handleConfirmDiscardWorkout}>
              放弃训练
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Alert Dialog: Remove Completed Exercise */}
      <GlassDialog
        alert
        open={Boolean(removeExTarget)}
        onOpenChange={(open) => {
          if (!open) setRemoveExTarget(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>移除「{removeExTarget?.name}」？</GlassDialogTitle>
          <GlassDialogDescription>
            该动作已有已完成组数，移除后本次训练中该动作的记录将被删除。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose
              variant="solid"
              onClick={async () => {
                if (!removeExTarget) return;
                const target = removeExTarget;
                setRemoveExTarget(null);
                await executeRemoveExercise(target.id);
              }}
            >
              移除动作
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
};
