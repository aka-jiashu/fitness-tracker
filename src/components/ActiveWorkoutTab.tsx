import React, { useState, useEffect, useRef } from 'react';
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
  X,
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

  const [selectedExerciseId, setSelectedExerciseId] = useState<string | null>(
    null
  );
  const [elapsedSec, setElapsedSec] = useState<number>(0);
  const [openNoteExIds, setOpenNoteExIds] = useState<Record<string, boolean>>({});

  // UI-only focus state for single-row inline quick stepper toolbar
  // undefined = auto-highlight first uncompleted set; null = explicitly collapsed; string = specific setId
  const [focusedSetId, setFocusedSetId] = useState<string | null | undefined>(
    undefined
  );

  // Native Dialog Refs
  const pickerDialogRef = useRef<HTMLDialogElement | null>(null);
  const finishDialogRef = useRef<HTMLDialogElement | null>(null);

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

  // Light-dismiss fallback for <dialog closedby="any">
  useEffect(() => {
    const dialogs = [pickerDialogRef.current, finishDialogRef.current].filter(
      Boolean
    ) as HTMLDialogElement[];
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const handleBackdropClick = (event: MouseEvent) => {
      const dialog = event.currentTarget as HTMLDialogElement;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const isInDialog =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!isInDialog) {
        dialog.close();
      }
    };

    dialogs.forEach((d) => d.addEventListener('click', handleBackdropClick));
    return () => {
      dialogs.forEach((d) =>
        d.removeEventListener('click', handleBackdropClick)
      );
    };
  }, [currentSession?.id]);

  // Workout elapsed timer
  useEffect(() => {
    if (!currentSession) {
      setElapsedSec(0);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(
        0,
        Math.floor((Date.now() - currentSession.startTime) / 1000)
      );
      setElapsedSec(diff);
    };
    updateTimer();
    const interval = setInterval(updateTimer, 1000);
    return () => clearInterval(interval);
  }, [currentSession]);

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

  // Load PR for active exercises (refreshes when completed sets change)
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

  // Determine the auto-active set ID (first uncompleted set in exercise order)
  const autoActiveSetId = React.useMemo(() => {
    if (!currentSession) return null;
    for (const exId of currentSession.exerciseOrder) {
      const exSets = sessionSets
        .filter((s) => s.exerciseId === exId)
        .sort((a, b) => a.setOrder - b.setOrder);
      const firstUncompleted = exSets.find((s) => !s.isCompleted);
      if (firstUncompleted) return firstUncompleted.id;
    }
    return null;
  }, [currentSession, sessionSets]);

  // Resolved active set ID for the single inline adjuster bar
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
    pickerDialogRef.current?.close();
  };

  const handleRemoveExerciseFromSession = async (
    exerciseId: string,
    exerciseName: string
  ) => {
    if (!currentSession) return;
    const exSets = sessionSets.filter((s) => s.exerciseId === exerciseId);
    if (
      exSets.some((s) => s.isCompleted) &&
      !window.confirm(`确定从本次训练中移除「${exerciseName}」吗？`)
    ) {
      return;
    }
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
      if (isPR) triggerCelebrationConfetti(false);

      const routineEx = associatedRoutine?.exercises.find(
        (e) => e.exerciseId === exercise.id
      );
      const restSec = routineEx?.restSeconds || 90;
      onStartRestTimer(restSec, exercise.name);

      // Advance focus smoothly to the next uncompleted set in this exercise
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
  };

  const handleFinishWorkout = async () => {
    if (!currentSession) return;
    if (routineHasChanged && syncBackToRoutine && associatedRoutine) {
      await syncSessionToRoutine(currentSession, sessionSets, associatedRoutine);
    }
    const totalVol = calculateSessionVolumeKg(sessionSets);
    await db.workoutSessions.update(currentSession.id, {
      endTime: Date.now(),
      durationSeconds: elapsedSec,
      totalVolumeKg: totalVol,
      feelingNotes: feelingInput.trim() || undefined,
      isFinished: true,
    });
    triggerCelebrationConfetti(true);
    finishDialogRef.current?.close();
    setFeelingInput('');
  };

  const handleDiscardWorkout = async () => {
    if (!currentSession) return;
    if (!window.confirm('确定放弃本次未完成的训练吗？')) return;
    await db.transaction(
      'rw',
      [db.workoutSessions, db.workoutSets],
      async () => {
        await db.workoutSets
          .where('sessionId')
          .equals(currentSession.id)
          .delete();
        await db.workoutSessions.delete(currentSession.id);
      }
    );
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
        {/* Highlighted Today's Recommended Routine */}
        {recommendedRoutine && (
          <div className="relative overflow-hidden rounded-[26px] bg-gradient-to-b from-[#111926] to-[#0b0f18] border border-white/[0.08] p-5 space-y-4 shadow-[0_16px_48px_rgba(0,0,0,0.45)]">
            <div className="pointer-events-none absolute -top-24 -right-24 w-56 h-56 rounded-full bg-emerald-500/12 blur-3xl" />

            <div className="relative flex items-start justify-between gap-3">
              <div className="space-y-1.5">
                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/12 border border-emerald-500/25 text-emerald-300 text-[11px] font-semibold tracking-wide">
                  <Sparkles className="w-3 h-3" />
                  <span>
                    {recommendedRoutine.dayOfWeek === todayNum
                      ? `今日推荐 · ${todayName}`
                      : '推荐训练计划'}
                  </span>
                </div>
                <h1 className="text-[22px] font-bold tracking-tight text-white">
                  {recommendedRoutine.name}
                </h1>
              </div>

              <button
                type="button"
                onClick={onNavigateToRoutines}
                className="h-9 px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] text-xs font-medium text-slate-300 flex items-center gap-1.5 active:scale-95 transition cursor-pointer shrink-0"
              >
                <Settings2 className="w-3.5 h-3.5 text-emerald-400" />
                <span>微调</span>
              </button>
            </div>

            <div className="relative flex flex-wrap gap-1.5">
              {recommendedRoutine.exercises.map((item, i) => {
                const ex = exerciseMap.get(item.exerciseId);
                return (
                  <span
                    key={`${item.exerciseId}_${i}`}
                    className="px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.06] text-xs text-slate-200 font-medium"
                  >
                    {ex?.name || item.exerciseId}{' '}
                    <span className="text-emerald-400/90 tabular-nums font-semibold">
                      {item.targetSets}×{item.targetReps}
                    </span>
                  </span>
                );
              })}
            </div>

            <div className="relative flex flex-col sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => startWorkoutFromRoutine(recommendedRoutine)}
                className="touch-target flex-1 py-3.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 active:scale-[0.99] text-slate-950 font-bold text-[15px] flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>按此计划开练</span>
              </button>
              <button
                type="button"
                onClick={startFreeWorkout}
                className="touch-target px-5 py-3 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] active:scale-[0.99] text-slate-200 font-semibold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Plus className="w-4 h-4 text-emerald-400" />
                <span>空白自由训练</span>
              </button>
            </div>
          </div>
        )}

        {/* Other Routines Grid */}
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              其他分化计划
            </h2>
            <button
              type="button"
              onClick={onNavigateToRoutines}
              className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 cursor-pointer"
            >
              管理 / 新建 →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {otherRoutines.map((routine) => (
              <div
                key={routine.id}
                className="rounded-2xl bg-[#0d111a] border border-white/[0.06] hover:border-white/[0.12] p-4 flex flex-col justify-between gap-3.5 transition"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-bold text-white truncate">
                      {routine.name}
                    </h3>
                    <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-white/[0.06] text-slate-400 tabular-nums shrink-0">
                      {routine.exercises.length} 动作
                    </span>
                  </div>
                  <p className="text-xs text-slate-400/90 mt-1.5 line-clamp-2 leading-relaxed">
                    {routine.exercises
                      .map((e) => exerciseMap.get(e.exerciseId)?.name || '')
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => startWorkoutFromRoutine(routine)}
                  className="touch-target w-full py-2.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 border border-emerald-500/20 font-bold text-xs flex items-center justify-center gap-1.5 active:scale-[0.99] transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>一键开练</span>
                </button>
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

    const exSets = sessionSets
      .filter((s) => s.exerciseId === exerciseId)
      .sort((a, b) => a.setOrder - b.setOrder);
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
        className="scroll-mt-40 rounded-[22px] bg-[#0d111a] border border-white/[0.06] overflow-hidden shadow-[0_4px_24px_rgba(0,0,0,0.28)]"
      >
        {/* Clean Exercise Header */}
        <div className="px-3.5 pt-3.5 pb-2.5 flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="text-[16px] font-bold tracking-tight text-white truncate">
                {exercise.name}
              </h3>
              <span
                className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md shrink-0 ${
                  allSetsDone
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-white/[0.05] text-slate-400'
                }`}
              >
                {exCompletedCount}/{exSets.length}
              </span>
              {pr && prDisplayWeight !== null && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/12 border border-amber-500/25 text-amber-300 text-[11px] font-semibold tabular-nums shrink-0">
                  <Trophy className="w-3 h-3 text-amber-400 shrink-0" />
                  <span>
                    PR {prDisplayWeight}
                    {unit}×{pr.reps}
                  </span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 truncate">
              <span>{MUSCLE_LABELS[exercise.primaryMuscle]}</span>
              <span>·</span>
              <span>{EQUIPMENT_LABELS[exercise.equipment]}</span>
              {lastPerf?.lastNote && (
                <>
                  <span>·</span>
                  <span className="text-amber-300/80 truncate">
                    上次: {lastPerf.lastNote}
                  </span>
                </>
              )}
              {!lastPerf?.lastNote && routineExNote && (
                <>
                  <span>·</span>
                  <span className="text-slate-400 truncate">{routineExNote}</span>
                </>
              )}
            </div>
          </div>

          {/* Minimalist Header Controls */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => handleToggleExerciseUnit(exercise)}
              className="h-8 px-2.5 rounded-full bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.07] text-[11px] font-bold tracking-wider text-emerald-400 active:scale-95 transition cursor-pointer"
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
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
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
              className="w-8 h-8 rounded-full text-slate-600 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition cursor-pointer"
              title="移除该动作"
              aria-label="移除该动作"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Collapsible Single-Line Exercise Sticky Note */}
        {isNoteOpen && (
          <div className="px-3.5 pb-2.5">
            <input
              type="text"
              value={currentNote}
              onChange={(e) =>
                handleUpdateExerciseNote(exerciseId, e.target.value)
              }
              placeholder="随手记（如：变轻松了 / 下次保持重量）..."
              className="w-full rounded-xl bg-white/[0.04] border border-white/[0.08] px-3 py-2 text-xs text-emerald-300 placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>
        )}

        {/* Progression Overload Recommendation Banner */}
        {progression.isReady && (
          <div className="mx-3.5 mb-2.5 rounded-2xl bg-gradient-to-r from-amber-500/12 via-amber-500/[0.06] to-emerald-500/10 border border-amber-500/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-200/95">
              <TrendingUp className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>{progression.message}</span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => handleApplyWeightProgression(exerciseId, stepDelta)}
                className="h-7 px-2.5 rounded-full bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/35 text-amber-200 text-[11px] font-bold active:scale-95 transition cursor-pointer"
                title="为未完成组或新增组直接增加推荐重量"
              >
                +{stepDelta}
                {unit}
              </button>
              <button
                type="button"
                onClick={() => handleAddSet(exerciseId)}
                className="h-7 px-2.5 rounded-full bg-white/[0.07] hover:bg-white/[0.12] text-slate-200 text-[11px] font-semibold active:scale-95 transition cursor-pointer"
              >
                +1 组
              </button>
            </div>
          </div>
        )}

        {/* Compact Table Header */}
        <div className="grid grid-cols-[34px_minmax(0,1fr)_74px_56px_44px] gap-x-2 px-3.5 py-1.5 text-[11px] font-medium text-slate-500 border-t border-white/[0.04] bg-white/[0.015]">
          <div className="text-center">组</div>
          <div className="text-center">上次</div>
          <div className="text-center">重量 ({unit})</div>
          <div className="text-center">次数</div>
          <div className="text-center">完成</div>
        </div>

        {/* Tabular Single-Line Set Rows */}
        <div className="divide-y divide-white/[0.04]">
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
                    ? 'bg-emerald-500/[0.09]'
                    : isFocused
                    ? 'bg-white/[0.035]'
                    : 'bg-transparent'
                }`}
              >
                {/* Left subtle active indicator bar for next set */}
                {isNextUp && !set.isCompleted && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r-full bg-emerald-400"
                  />
                )}

                {/* Main Compact Single Row */}
                <div
                  onClick={() =>
                    setFocusedSetId(isFocused ? null : set.id)
                  }
                  className="grid grid-cols-[34px_minmax(0,1fr)_74px_56px_44px] gap-x-2 items-center px-3.5 py-2"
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
                            ? 'bg-emerald-500/20 border-emerald-500/35 text-emerald-300'
                            : isFocused
                            ? 'bg-white/[0.1] border-white/[0.18] text-white'
                            : 'bg-white/[0.04] border-white/[0.08] text-slate-300'
                          : meta.color
                      }`}
                      title={`点击切换组类型 (当前: ${meta.label})`}
                    >
                      {set.setType === 'normal' ? idx + 1 : meta.short}
                    </button>
                  </div>

                  {/* Col 2: Previous Set Aligned (Tap to fill) + PR Badge */}
                  <div
                    className="min-w-0 flex flex-col items-center justify-center"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {prevLabel ? (
                      <button
                        type="button"
                        onClick={handleApplyPrev}
                        className="max-w-full truncate px-1.5 py-1 rounded-lg text-xs font-medium tabular-nums text-slate-400 hover:text-emerald-300 hover:bg-white/[0.05] active:scale-95 transition cursor-pointer"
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
                        className="px-2 py-1 text-xs text-slate-600 cursor-pointer flex items-center gap-1"
                        title="点击展开快捷微调"
                      >
                        <span>—</span>
                      </button>
                    )}
                    {set.isPR && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-400 leading-none mt-0.5">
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
                          ? 'bg-emerald-500/[0.08] text-emerald-100 focus:ring-1 focus:ring-emerald-400/60'
                          : isFocused
                          ? 'bg-white/[0.1] text-white ring-1 ring-emerald-500/45'
                          : 'bg-white/[0.05] text-white hover:bg-white/[0.08]'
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
                          ? 'bg-emerald-500/[0.08] text-emerald-100 focus:ring-1 focus:ring-emerald-400/60'
                          : isFocused
                          ? 'bg-white/[0.1] text-white ring-1 ring-emerald-500/45'
                          : 'bg-white/[0.05] text-white hover:bg-white/[0.08]'
                      }`}
                    />
                  </div>

                  {/* Col 5: Thumb-Friendly Check Button (>=44px hit target) */}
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
                          ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
                          : 'bg-white/[0.06] hover:bg-white/[0.12] text-slate-400 hover:text-white'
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

                {/* Focus-on-Active-Set Inline Quick Stepper & Safe Delete Toolbar */}
                {isFocused && (
                  <div
                    className="px-3.5 pb-2.5 pt-1 flex items-center justify-between gap-1.5 border-t border-white/[0.04] bg-black/20"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {/* Weight Quick Adjuster */}
                      <div className="inline-flex items-center rounded-xl bg-white/[0.05] border border-white/[0.07] p-0.5">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepWeight(set, -stepDelta)}
                          className="h-8 px-2 rounded-lg hover:bg-white/[0.1] active:scale-95 text-slate-200 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label={`重量减少 ${stepDelta}`}
                        >
                          <Minus className="w-3 h-3 text-slate-400" />
                          <span>{stepDelta}</span>
                        </button>
                        <span className="px-1 text-[10px] font-semibold text-slate-500 uppercase">
                          {set.unit}
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepWeight(set, stepDelta)}
                          className="h-8 px-2 rounded-lg hover:bg-white/[0.1] active:scale-95 text-emerald-300 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label={`重量增加 ${stepDelta}`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>{stepDelta}</span>
                        </button>
                      </div>

                      {/* Reps Quick Adjuster */}
                      <div className="inline-flex items-center rounded-xl bg-white/[0.05] border border-white/[0.07] p-0.5">
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepReps(set, -1)}
                          className="h-8 px-2 rounded-lg hover:bg-white/[0.1] active:scale-95 text-slate-200 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
                          aria-label="减少 1 次"
                        >
                          <Minus className="w-3 h-3 text-slate-400" />
                          <span>1</span>
                        </button>
                        <span className="px-1 text-[10px] font-semibold text-slate-500">
                          次
                        </span>
                        <button
                          type="button"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => handleStepReps(set, 1)}
                          className="h-8 px-2 rounded-lg hover:bg-white/[0.1] active:scale-95 text-emerald-300 text-xs font-bold tabular-nums flex items-center gap-0.5 transition cursor-pointer"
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
                        className="h-8 px-2 rounded-lg text-rose-400/85 hover:text-rose-300 hover:bg-rose-500/12 text-[11px] font-semibold flex items-center gap-1 active:scale-95 transition cursor-pointer"
                        title="删除此组"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>删组</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setFocusedSetId(null)}
                        className="w-7 h-8 rounded-lg text-slate-500 hover:text-slate-300 hover:bg-white/[0.06] flex items-center justify-center transition cursor-pointer"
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
          <div className="mx-3.5 mt-2.5 rounded-2xl bg-emerald-500/[0.07] border border-emerald-500/20 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-emerald-300">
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
                        ? 'text-amber-400'
                        : 'text-slate-600 hover:text-slate-400'
                    }`}
                  >
                    <Star
                      className={`w-[18px] h-[18px] ${
                        isActive ? 'fill-amber-400 text-amber-400' : ''
                      }`}
                    />
                  </button>
                );
              })}
              {currentExerciseRating ? (
                <span className="ml-1 text-[11px] font-bold text-amber-300">
                  {currentExerciseRating === 5
                    ? '轻松 ✨'
                    : currentExerciseRating === 1
                    ? '吃力'
                    : `${currentExerciseRating}星`}
                </span>
              ) : (
                <span className="ml-1 text-[11px] text-slate-500">评星</span>
              )}
            </div>
          </div>
        )}

        {/* Footer: Add Set & Subtle Hint */}
        <div className="p-3 pt-2.5 flex items-center gap-2">
          <button
            type="button"
            onClick={() => handleAddSet(exerciseId)}
            className="flex-1 h-10 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] active:scale-[0.99] text-xs font-semibold text-slate-300 hover:text-emerald-300 flex items-center justify-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>加一组</span>
          </button>
          {exSets.length > 0 && !exSets.some((s) => s.id === resolvedFocusedSetId) && (
            <button
              type="button"
              onClick={() => {
                const target = exSets.find((s) => !s.isCompleted) || exSets[exSets.length - 1];
                if (target) setFocusedSetId(target.id);
              }}
              className="h-10 px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] text-[11px] font-medium text-slate-500 hover:text-slate-300 flex items-center gap-1 transition cursor-pointer"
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

  const filteredExercises = allExercises.filter((ex) => {
    const matchMuscle =
      pickerMuscle === 'all' || ex.primaryMuscle === pickerMuscle;
    const matchQuery =
      !pickerSearch.trim() ||
      ex.name.toLowerCase().includes(pickerSearch.trim().toLowerCase());
    return matchMuscle && matchQuery;
  });

  return (
    <div className="space-y-3.5">
      {/* Compact Sticky Session HUD */}
      <div className="sticky top-sticky-header z-20 -mx-3 px-3 sm:mx-0 sm:px-0 py-2 bg-[#05070c]/88 backdrop-blur-xl sm:bg-transparent sm:backdrop-blur-none sm:py-0">
        <div className="rounded-2xl bg-[#0d111a]/95 border border-white/[0.07] overflow-hidden shadow-[0_8px_28px_rgba(0,0,0,0.45)]">
          {/* Thin Session Progress Bar */}
          <div className="h-[2.5px] w-full bg-white/[0.05]">
            <div
              className="h-full bg-gradient-to-r from-emerald-500 to-teal-300 transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          <div className="px-3.5 py-2.5 flex items-center justify-between gap-2">
            {/* Title + Compact Live Metrics */}
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[14px] font-bold text-white truncate">
                  {currentSession.name}
                </h2>
                <button
                  type="button"
                  onClick={handleDiscardWorkout}
                  className="p-1 rounded-md text-slate-600 hover:text-rose-400 transition cursor-pointer shrink-0"
                  title="放弃本次训练"
                  aria-label="放弃本次训练"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-3 text-[11px] font-medium text-slate-400 tabular-nums mt-0.5">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3 text-emerald-400/80" />
                  {formatDuration(elapsedSec)}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Layers className="w-3 h-3 text-sky-400/80" />
                  {completedCount}/{totalSetsCount} 组
                </span>
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3 h-3 text-amber-400/80" />
                  {totalVolKg} kg
                </span>
              </div>
            </div>

            {/* Primary Actions */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => pickerDialogRef.current?.showModal()}
                className="h-9 px-3 rounded-full bg-white/[0.07] hover:bg-white/[0.12] active:scale-95 text-xs font-semibold text-slate-100 flex items-center gap-1 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-emerald-400" />
                <span>动作</span>
              </button>
              <button
                type="button"
                onClick={() => finishDialogRef.current?.showModal()}
                className="h-9 px-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 text-xs font-bold flex items-center gap-1 shadow-sm shadow-emerald-500/25 transition cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>结课</span>
              </button>
            </div>
          </div>

          {/* Mobile Horizontal Quick-Jump Exercise Pill Rail */}
          {currentSession.exerciseOrder.length > 1 && (
            <div className="md:hidden px-3 pb-2.5 pt-0.5 flex items-center gap-1.5 overflow-x-auto no-scrollbar border-t border-white/[0.04]">
              {currentSession.exerciseOrder.map((exId, idx) => {
                const ex = exerciseMap.get(exId);
                if (!ex) return null;
                const setsForEx = sessionSets.filter(
                  (s) => s.exerciseId === exId
                );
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
                        ? 'bg-emerald-500/12 border-emerald-500/25 text-emerald-300'
                        : 'bg-white/[0.04] border-white/[0.06] text-slate-300'
                    }`}
                  >
                    <span className="truncate max-w-[96px]">
                      {idx + 1}. {ex.name}
                    </span>
                    <span className="tabular-nums text-[10px] opacity-75">
                      {doneCnt}/{setsForEx.length}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Empty Exercise Prompt */}
      {currentSession.exerciseOrder.length === 0 ? (
        <div className="rounded-[22px] bg-[#0d111a] border border-dashed border-white/[0.1] p-10 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-white/[0.04] text-slate-400 flex items-center justify-center mx-auto">
            <Dumbbell className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-slate-300">
            尚未添加训练动作
          </div>
          <button
            type="button"
            onClick={() => pickerDialogRef.current?.showModal()}
            className="touch-target px-5 py-2.5 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 transition cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>选择第一个动作</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Vertical Stack */}
          <div className="md:hidden space-y-3.5">
            {currentSession.exerciseOrder.map((exId) =>
              renderExerciseCard(exId)
            )}
          </div>

          {/* iPad / Desktop Master-Detail Split Layout */}
          <div className="hidden md:grid md:grid-cols-12 gap-5 items-start">
            <aside className="col-span-4 rounded-[22px] bg-[#0d111a] border border-white/[0.06] p-3 space-y-1 sticky top-36">
              <div className="text-[11px] font-semibold text-slate-500 px-2.5 py-1.5 flex items-center justify-between">
                <span>本场训练动作</span>
                <span className="tabular-nums">
                  {currentSession.exerciseOrder.length} 项
                </span>
              </div>
              {currentSession.exerciseOrder.map((exId, idx) => {
                const ex = exerciseMap.get(exId);
                if (!ex) return null;
                const setsForEx = sessionSets.filter(
                  (s) => s.exerciseId === exId
                );
                const doneCnt = setsForEx.filter((s) => s.isCompleted).length;
                const exDone =
                  setsForEx.length > 0 && doneCnt === setsForEx.length;
                const isSelected = selectedExerciseId === exId;
                return (
                  <button
                    key={exId}
                    type="button"
                    onClick={() => setSelectedExerciseId(exId)}
                    className={`touch-target w-full px-3 py-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 font-bold'
                        : 'text-slate-300 hover:bg-white/[0.04] border border-transparent'
                    }`}
                  >
                    <span className="text-xs truncate">
                      {idx + 1}. {ex.name}
                    </span>
                    <span
                      className={`text-[11px] tabular-nums shrink-0 px-1.5 py-0.5 rounded-md ${
                        exDone
                          ? 'bg-emerald-500/20 text-emerald-300 font-semibold'
                          : 'text-slate-500'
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
        </>
      )}

      {/* Native Dialog 1: Exercise Picker (iOS Bottom Sheet on mobile) */}
      <dialog
        ref={pickerDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="picker-dialog-title"
        className="sheet-dialog rounded-t-[26px] sm:rounded-[24px] bg-[#101520] text-slate-100 border border-white/[0.1] p-4 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-white/[0.16] mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
          <h3 id="picker-dialog-title" className="text-[15px] font-bold text-white">
            添加训练动作
          </h3>
          <button
            type="button"
            onClick={() => pickerDialogRef.current?.close()}
            className="w-8 h-8 rounded-full bg-white/[0.06] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="my-3 space-y-2.5">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-3" />
            <input
              type="text"
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="搜索动作名称..."
              className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white/[0.05] border border-white/[0.08] text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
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
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                {m === 'all' ? '全部' : MUSCLE_LABELS[m]}
              </button>
            ))}
          </div>
        </div>

        <div className="max-h-[55dvh] sm:max-h-72 overflow-y-auto divide-y divide-white/[0.05]">
          {filteredExercises.map((ex) => (
            <button
              key={ex.id}
              type="button"
              onClick={() => handleAddExerciseToSession(ex)}
              className="w-full py-3 px-2 text-left hover:bg-white/[0.04] active:bg-white/[0.07] flex items-center justify-between rounded-xl transition cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-white">{ex.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {MUSCLE_LABELS[ex.primaryMuscle]} ·{' '}
                  {EQUIPMENT_LABELS[ex.equipment]}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-400 text-xs font-bold">
                + 添加
              </span>
            </button>
          ))}
        </div>
      </dialog>

      {/* Native Dialog 2: Finish Workout Confirmation */}
      <dialog
        ref={finishDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="finish-dialog-title"
        className="sheet-dialog rounded-t-[26px] sm:rounded-[24px] bg-[#101520] text-slate-100 border border-white/[0.1] p-5 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-white/[0.16] mx-auto mb-3 sm:hidden" />
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h3
              id="finish-dialog-title"
              className="text-base font-bold text-white"
            >
              完成今日训练
            </h3>
            <button
              type="button"
              onClick={() => finishDialogRef.current?.close()}
              className="w-8 h-8 rounded-full bg-white/[0.06] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center bg-white/[0.03] p-3.5 rounded-2xl border border-white/[0.06]">
            <div>
              <div className="text-[11px] text-slate-500">总用时</div>
              <div className="text-[15px] font-bold text-white tabular-nums mt-0.5">
                {formatDuration(elapsedSec)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">完成组数</div>
              <div className="text-[15px] font-bold text-emerald-400 tabular-nums mt-0.5">
                {completedCount} 组
              </div>
            </div>
            <div>
              <div className="text-[11px] text-slate-500">总容量</div>
              <div className="text-[15px] font-bold text-white tabular-nums mt-0.5">
                {totalVolKg} kg
              </div>
            </div>
          </div>

          {routineHasChanged && associatedRoutine && (
            <label className="flex items-start gap-2.5 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 cursor-pointer">
              <input
                type="checkbox"
                checked={syncBackToRoutine}
                onChange={(e) => setSyncBackToRoutine(e.target.checked)}
                className="mt-0.5 rounded"
              />
              <span className="text-xs text-emerald-200/95 leading-relaxed">
                将本次训练的动作顺序与组数变更同步更新回计划模板
                <strong className="text-white">「{associatedRoutine.name}」</strong>
              </span>
            </label>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">
              训练感悟总结 (可选)
            </label>
            <textarea
              rows={2}
              value={feelingInput}
              onChange={(e) => setFeelingInput(e.target.value)}
              placeholder="例如：器械宽距高位下拉变轻松了呢！"
              className="w-full rounded-2xl bg-white/[0.04] border border-white/[0.08] p-3 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => finishDialogRef.current?.close()}
              className="touch-target flex-1 py-2.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-slate-300 transition cursor-pointer"
            >
              继续训练
            </button>
            <button
              type="button"
              onClick={handleFinishWorkout}
              className="touch-target flex-[1.4] py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold shadow-lg shadow-emerald-500/20 transition cursor-pointer"
            >
              保存记录
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
};
