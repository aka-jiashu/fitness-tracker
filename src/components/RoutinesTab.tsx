import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Play,
  Plus,
  Minus,
  Trash2,
  ChevronDown,
  ArrowUp,
  ArrowDown,
  Copy,
  Search,
  Timer,
} from 'lucide-react';
import { db, startWorkoutFromRoutine } from '../db/database';
import {
  Exercise,
  Routine,
  RoutineExercise,
  MuscleGroup,
  MUSCLE_LABELS,
  EQUIPMENT_LABELS,
} from '../types/fitness';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogClose,
} from '@/components/liquid-glass/glass-dialog';
import { toast } from '@/components/liquid-glass/glass-toast';

interface RoutinesTabProps {
  onWorkoutStarted: () => void;
}

const DAY_LABELS: Record<number, string> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  0: '周日',
};

const DAY_OPTIONS: Array<{ value: number | undefined; label: string }> = [
  { value: undefined, label: '不限' },
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 0, label: '周日' },
];

const REST_OPTIONS = [60, 90, 120, 180];

export const RoutinesTab: React.FC<RoutinesTabProps> = ({ onWorkoutStarted }) => {
  const routines = useLiveQuery(() => db.routines.toArray(), []) || [];
  const allExercises = useLiveQuery(() => db.exercises.toArray(), []) || [];
  const activeSessions =
    useLiveQuery(
      () => db.workoutSessions.filter((s) => !s.isFinished).toArray(),
      []
    ) || [];

  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(null);

  // Dialog states
  const [createOpen, setCreateOpen] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Routine | null>(null);
  const [overwriteRoutine, setOverwriteRoutine] = useState<Routine | null>(null);

  const [newRoutineName, setNewRoutineName] = useState('');
  const [newRoutineDay, setNewRoutineDay] = useState<number | undefined>(undefined);

  const [targetRoutineIdForAdd, setTargetRoutineIdForAdd] = useState<string | null>(null);
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState<MuscleGroup | 'all'>('all');

  const exerciseMap = React.useMemo(() => {
    const map = new Map<string, Exercise>();
    allExercises.forEach((e) => map.set(e.id, e));
    return map;
  }, [allExercises]);

  const launchRoutine = async (routine: Routine) => {
    await startWorkoutFromRoutine(routine);
    onWorkoutStarted();
  };

  const handleStartRoutine = async (routine: Routine) => {
    if (routine.exercises.length === 0) {
      toast.warning('该计划还没有动作，请先展开卡片添加动作');
      setExpandedRoutineId(routine.id);
      return;
    }
    if (activeSessions.length > 0) {
      setOverwriteRoutine(routine);
      return;
    }
    await launchRoutine(routine);
  };

  const handleCreateRoutine = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoutineName.trim()) return;
    const id = `routine_custom_${Date.now()}`;
    const newRoutine: Routine = {
      id,
      name: newRoutineName.trim(),
      splitType: 'Custom',
      dayOfWeek: newRoutineDay,
      exercises: [],
      isBuiltin: false,
      createdAt: Date.now(),
    };
    await db.routines.put(newRoutine);
    toast.success(`已创建计划「${newRoutine.name}」`);
    setNewRoutineName('');
    setNewRoutineDay(undefined);
    setCreateOpen(false);
    setExpandedRoutineId(id);
  };

  const handleUpdateRoutineName = async (routine: Routine, name: string) => {
    await db.routines.update(routine.id, { name });
  };

  const handleUpdateRoutineDay = async (
    routine: Routine,
    dayOfWeek: number | undefined
  ) => {
    await db.routines.update(routine.id, { dayOfWeek });
  };

  const handleStepTargetSets = async (
    routine: Routine,
    index: number,
    delta: number
  ) => {
    const next = [...routine.exercises];
    const item = next[index];
    if (!item) return;
    next[index] = {
      ...item,
      targetSets: Math.max(1, Math.min(20, item.targetSets + delta)),
    };
    await db.routines.update(routine.id, { exercises: next });
  };

  const handleStepTargetReps = async (
    routine: Routine,
    index: number,
    delta: number
  ) => {
    const next = [...routine.exercises];
    const item = next[index];
    if (!item) return;
    next[index] = {
      ...item,
      targetReps: Math.max(1, Math.min(60, item.targetReps + delta)),
    };
    await db.routines.update(routine.id, { exercises: next });
  };

  const handleCycleRestSeconds = async (routine: Routine, index: number) => {
    const next = [...routine.exercises];
    const item = next[index];
    if (!item) return;
    const curIdx = REST_OPTIONS.indexOf(item.restSeconds);
    const nextRest = REST_OPTIONS[(curIdx + 1) % REST_OPTIONS.length];
    next[index] = { ...item, restSeconds: nextRest };
    await db.routines.update(routine.id, { exercises: next });
  };

  const handleMoveExercise = async (
    routine: Routine,
    index: number,
    direction: -1 | 1
  ) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= routine.exercises.length) return;
    const next = [...routine.exercises];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    await db.routines.update(routine.id, { exercises: next });
  };

  const handleRemoveExerciseFromRoutine = async (
    routine: Routine,
    index: number
  ) => {
    const next = routine.exercises.filter((_, i) => i !== index);
    await db.routines.update(routine.id, { exercises: next });
  };

  const handleOpenPickerForRoutine = (routineId: string) => {
    setTargetRoutineIdForAdd(routineId);
    setPickerOpen(true);
  };

  const handleAddExerciseToRoutine = async (exercise: Exercise) => {
    if (!targetRoutineIdForAdd) return;
    const routine = routines.find((r) => r.id === targetRoutineIdForAdd);
    if (!routine) return;

    const newItem: RoutineExercise = {
      exerciseId: exercise.id,
      targetSets: 6,
      targetReps: 12,
      targetUnit: exercise.defaultUnit,
      restSeconds: 90,
    };

    await db.routines.update(routine.id, {
      exercises: [...routine.exercises, newItem],
    });
    setPickerOpen(false);
    toast.success(`已添加「${exercise.name}」`);
  };

  const handleCloneRoutine = async (routine: Routine) => {
    const id = `routine_copy_${Date.now()}`;
    const copy: Routine = {
      ...routine,
      id,
      name: `${routine.name} (副本)`,
      isBuiltin: false,
      createdAt: Date.now(),
    };
    await db.routines.put(copy);
    setExpandedRoutineId(id);
    toast.success(`已复制为「${copy.name}」`);
  };

  const handleConfirmDeleteRoutine = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    await db.routines.delete(target.id);
    if (expandedRoutineId === target.id) {
      setExpandedRoutineId(null);
    }
    setDeleteTarget(null);
    toast.success(`已删除计划「${target.name}」`);
  };

  const filteredExercises = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return allExercises.filter((ex) => {
      const matchMuscle =
        pickerMuscle === 'all' || ex.primaryMuscle === pickerMuscle;
      const matchQuery = !q || ex.name.toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });
  }, [allExercises, pickerMuscle, pickerSearch]);

  const sortedRoutines = useMemo(
    () =>
      [...routines].sort((a, b) => {
        const orderA =
          a.dayOfWeek === undefined ? 99 : a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
        const orderB =
          b.dayOfWeek === undefined ? 99 : b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
        return orderA - orderB;
      }),
    [routines]
  );

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-slate-900 dark:text-white">
            训练计划
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            点击计划展开微调，或直接一键开练
          </p>
        </div>
        <GlassButton
          size="md"
          material="tinted"
          className="bg-sky-500 text-white shrink-0"
          icon={<Plus />}
          onClick={() => setCreateOpen(true)}
        >
          新建计划
        </GlassButton>
      </div>

      {/* Accordion Routine List */}
      <div className="space-y-3">
        {sortedRoutines.map((routine) => {
          const isExpanded = expandedRoutineId === routine.id;
          const dayBadge =
            routine.dayOfWeek !== undefined ? DAY_LABELS[routine.dayOfWeek] : null;

          return (
            <div
              key={routine.id}
              className="rounded-[26px] glass-panel p-4 transition-colors hover:border-slate-900/[0.15] dark:hover:border-white/[0.15]"
            >
              {/* Collapsed Summary Row */}
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedRoutineId(isExpanded ? null : routine.id)
                  }
                  className="flex-1 text-left flex items-center justify-between gap-2 cursor-pointer min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {dayBadge && (
                        <span className="px-2 py-0.5 rounded-full bg-sky-500/15 dark:bg-sky-400/15 text-sky-700 dark:text-sky-300 border border-sky-500/30 dark:border-sky-400/30 text-[10px] font-bold">
                          {dayBadge}
                        </span>
                      )}
                      <h2 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
                        {routine.name}
                      </h2>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums font-medium">
                        {routine.exercises.length} 项
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 truncate">
                      {routine.exercises.length > 0
                        ? routine.exercises
                            .map(
                              (e) =>
                                `${exerciseMap.get(e.exerciseId)?.name || e.exerciseId} ${e.targetSets}×${e.targetReps}`
                            )
                            .join(' · ')
                        : '暂无动作，点击展开添加动作'}
                    </p>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
                    }`}
                  />
                </button>

                <GlassButton
                  size="sm"
                  material="tinted"
                  className="bg-sky-500 text-white shrink-0"
                  icon={<Play />}
                  onClick={() => handleStartRoutine(routine)}
                >
                  开练
                </GlassButton>
              </div>

              {/* Expanded Inline Editor (mounted on demand for faster tab switch) */}
              {isExpanded && (
                <div className="mt-4 pt-4 border-t border-slate-900/[0.08] dark:border-white/[0.08] space-y-3.5">
                  {/* Routine Name & Day of Week Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-900/[0.03] dark:bg-white/[0.03] p-3.5 rounded-2xl border border-slate-900/[0.07] dark:border-white/[0.07]">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">
                        计划名称
                      </label>
                      <input
                        type="text"
                        value={routine.name}
                        onChange={(e) =>
                          handleUpdateRoutineName(routine, e.target.value)
                        }
                        className="w-full rounded-xl bg-white/75 dark:bg-white/[0.06] border border-slate-900/[0.1] dark:border-white/[0.1] px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1.5">
                        推荐训练日（首页自动置顶）
                      </label>
                      <div className="flex flex-wrap gap-1">
                        {DAY_OPTIONS.map((opt) => {
                          const active = routine.dayOfWeek === opt.value;
                          return (
                            <button
                              key={String(opt.value)}
                              type="button"
                              onClick={() =>
                                handleUpdateRoutineDay(routine, opt.value)
                              }
                              className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                                active
                                  ? 'bg-sky-500 text-white shadow-sm shadow-sky-500/30'
                                  : 'bg-slate-900/[0.06] text-slate-600 hover:bg-slate-900/[0.12] hover:text-slate-900 dark:bg-white/[0.06] dark:text-zinc-400 dark:hover:bg-white/[0.12] dark:hover:text-zinc-200'
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Routine Exercises List */}
                  <div className="divide-y divide-slate-900/[0.06] dark:divide-white/[0.06] rounded-2xl bg-slate-900/[0.025] dark:bg-white/[0.025] border border-slate-900/[0.07] dark:border-white/[0.07] overflow-hidden">
                    {routine.exercises.map((item, idx) => {
                      const ex = exerciseMap.get(item.exerciseId);
                      return (
                        <div
                          key={`${item.exerciseId}_${idx}`}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          {/* Left: Reorder & Exercise Title */}
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <div className="flex flex-col gap-0.5 shrink-0">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveExercise(routine, idx, -1)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 disabled:opacity-20 cursor-pointer"
                                title="上移"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === routine.exercises.length - 1}
                                onClick={() => handleMoveExercise(routine, idx, 1)}
                                className="p-0.5 text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-200 disabled:opacity-20 cursor-pointer"
                                title="下移"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                              </button>
                            </div>

                            <div className="min-w-0">
                              <div className="text-[13px] font-bold text-slate-900 dark:text-white truncate">
                                {idx + 1}. {ex?.name || item.exerciseId}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                                {ex
                                  ? `${MUSCLE_LABELS[ex.primaryMuscle]} · ${EQUIPMENT_LABELS[ex.equipment]} · ${ex.defaultUnit.toUpperCase()}`
                                  : ''}
                                {item.notes ? ` · ${item.notes}` : ''}
                              </div>
                            </div>
                          </div>

                          {/* Right: Steppers & Rest Timer */}
                          <div className="flex items-center justify-between sm:justify-end gap-1.5 flex-wrap">
                            <div className="flex items-center gap-1.5">
                              {/* Sets Stepper */}
                              <div className="inline-flex items-center bg-white/75 dark:bg-white/[0.05] p-0.5 rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStepTargetSets(routine, idx, -1)
                                  }
                                  className="w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                                  aria-label="减少目标组数"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white px-1 min-w-[2.6rem] text-center">
                                  {item.targetSets}组
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStepTargetSets(routine, idx, 1)
                                  }
                                  className="w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] text-sky-600 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                                  aria-label="增加目标组数"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Reps Stepper */}
                              <div className="inline-flex items-center bg-white/75 dark:bg-white/[0.05] p-0.5 rounded-xl border border-slate-900/[0.08] dark:border-white/[0.08]">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStepTargetReps(routine, idx, -1)
                                  }
                                  className="w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
                                  aria-label="减少目标次数"
                                >
                                  <Minus className="w-3 h-3" />
                                </button>
                                <span className="text-xs font-bold tabular-nums text-slate-900 dark:text-white px-1 min-w-[2.8rem] text-center">
                                  {item.targetReps}次
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleStepTargetReps(routine, idx, 1)
                                  }
                                  className="w-7 h-7 rounded-lg hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.1] text-sky-600 dark:text-sky-300 flex items-center justify-center cursor-pointer"
                                  aria-label="增加目标次数"
                                >
                                  <Plus className="w-3 h-3" />
                                </button>
                              </div>

                              {/* Rest Timer Cycle */}
                              <button
                                type="button"
                                onClick={() => handleCycleRestSeconds(routine, idx)}
                                className="h-8 px-2.5 rounded-xl bg-white/75 hover:bg-white dark:bg-white/[0.05] dark:hover:bg-white/[0.1] border border-slate-900/[0.08] dark:border-white/[0.08] text-[11px] font-semibold tabular-nums text-slate-700 dark:text-zinc-200 flex items-center gap-1 cursor-pointer"
                                title="点击切换组间休息秒数"
                              >
                                <Timer className="w-3 h-3 text-sky-600 dark:text-sky-400" />
                                <span>{item.restSeconds}s</span>
                              </button>
                            </div>

                            {/* Remove Exercise */}
                            <button
                              type="button"
                              onClick={() =>
                                handleRemoveExerciseFromRoutine(routine, idx)
                              }
                              className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:text-zinc-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/15 flex items-center justify-center transition cursor-pointer"
                              title="从计划中移除此动作"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Routine Footer Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                    <GlassButton
                      size="sm"
                      material="tinted"
                      className="bg-sky-500/85 text-white"
                      icon={<Plus />}
                      onClick={() => handleOpenPickerForRoutine(routine.id)}
                    >
                      添加动作
                    </GlassButton>

                    <div className="flex items-center gap-2">
                      <GlassButton
                        size="sm"
                        material="clear"
                        icon={<Copy />}
                        onClick={() => handleCloneRoutine(routine)}
                      >
                        复制
                      </GlassButton>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="bg-rose-500/80 text-white"
                        icon={<Trash2 />}
                        onClick={() => setDeleteTarget(routine)}
                      >
                        删除
                      </GlassButton>
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Liquid Glass Dialog 1: Create New Routine */}
      <GlassDialog open={createOpen} onOpenChange={setCreateOpen}>
        <GlassDialogContent className="w-[min(30rem,calc(100%-2rem))]">
          <GlassDialogTitle>新建训练计划模板</GlassDialogTitle>
          <GlassDialogDescription>
            设置计划名称和推荐训练日，创建后即可展开添加动作。
          </GlassDialogDescription>

          <form onSubmit={handleCreateRoutine} className="space-y-4 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                计划名称
              </label>
              <input
                type="text"
                required
                value={newRoutineName}
                onChange={(e) => setNewRoutineName(e.target.value)}
                placeholder="例如：周三 · 手臂与核心专项"
                className="w-full rounded-2xl bg-white/70 dark:bg-white/[0.07] border border-slate-900/[0.1] dark:border-white/[0.12] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                绑定推荐训练日（可选）
              </label>
              <div className="flex flex-wrap gap-1.5">
                {DAY_OPTIONS.map((opt) => (
                  <button
                    key={String(opt.value)}
                    type="button"
                    onClick={() => setNewRoutineDay(opt.value)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      newRoutineDay === opt.value
                        ? 'bg-sky-500 text-white'
                        : 'bg-slate-900/[0.06] text-slate-700 hover:bg-slate-900/[0.12] dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/[0.12]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <GlassDialogFooter>
              <GlassDialogClose type="button">取消</GlassDialogClose>
              <GlassDialogClose type="submit" variant="solid">
                创建并配置
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>

      {/* Liquid Glass Dialog 2: Exercise Picker */}
      <GlassDialog open={pickerOpen} onOpenChange={setPickerOpen}>
        <GlassDialogContent className="w-[min(34rem,calc(100%-2rem))] max-h-[82dvh]">
          <GlassDialogTitle>添加动作到计划</GlassDialogTitle>
          <GlassDialogDescription>
            搜索或按肌群筛选，点击动作立即加入当前计划。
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
                onClick={() => handleAddExerciseToRoutine(ex)}
                className="w-full py-3 px-2.5 text-left hover:bg-slate-900/[0.05] dark:hover:bg-white/[0.06] flex items-center justify-between rounded-xl transition cursor-pointer"
              >
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">{ex.name}</div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                    {MUSCLE_LABELS[ex.primaryMuscle]} ·{' '}
                    {EQUIPMENT_LABELS[ex.equipment]} · 默认 {ex.defaultUnit.toUpperCase()}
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

      {/* Alert Dialog: Delete Routine */}
      <GlassDialog
        alert
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>删除「{deleteTarget?.name}」？</GlassDialogTitle>
          <GlassDialogDescription>
            删除计划模板不会影响已完成的历史训练记录。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={handleConfirmDeleteRoutine}>
              删除计划
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Alert Dialog: Overwrite Active Workout */}
      <GlassDialog
        alert
        open={Boolean(overwriteRoutine)}
        onOpenChange={(open) => {
          if (!open) setOverwriteRoutine(null);
        }}
      >
        <GlassDialogContent>
          <GlassDialogTitle>替换当前进行中的训练？</GlassDialogTitle>
          <GlassDialogDescription>
            当前有一场未完成的训练，确定放弃它并按「{overwriteRoutine?.name}」重新开始吗？
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose
              variant="solid"
              onClick={async () => {
                if (!overwriteRoutine) return;
                const r = overwriteRoutine;
                setOverwriteRoutine(null);
                await launchRoutine(r);
              }}
            >
              重新开始
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
};
