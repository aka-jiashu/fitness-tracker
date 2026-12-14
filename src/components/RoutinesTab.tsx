import React, { useState, useRef, useEffect } from 'react';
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
  X,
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

  const [expandedRoutineId, setExpandedRoutineId] = useState<string | null>(
    null
  );

  // Dialogs
  const createDialogRef = useRef<HTMLDialogElement | null>(null);
  const pickerDialogRef = useRef<HTMLDialogElement | null>(null);

  const [newRoutineName, setNewRoutineName] = useState('');
  const [newRoutineDay, setNewRoutineDay] = useState<number | undefined>(undefined);

  const [targetRoutineIdForAdd, setTargetRoutineIdForAdd] = useState<string | null>(
    null
  );
  const [pickerSearch, setPickerSearch] = useState('');
  const [pickerMuscle, setPickerMuscle] = useState<MuscleGroup | 'all'>('all');

  const exerciseMap = React.useMemo(() => {
    const map = new Map<string, Exercise>();
    allExercises.forEach((e) => map.set(e.id, e));
    return map;
  }, [allExercises]);

  // Safari fallback for <dialog closedby="any">
  useEffect(() => {
    const dialogs = [createDialogRef.current, pickerDialogRef.current].filter(
      Boolean
    ) as HTMLDialogElement[];
    if ('closedBy' in HTMLDialogElement.prototype) return;

    const handleBackdrop = (event: MouseEvent) => {
      const dialog = event.currentTarget as HTMLDialogElement;
      if (event.target !== dialog) return;
      const rect = dialog.getBoundingClientRect();
      const inside =
        rect.top <= event.clientY &&
        event.clientY <= rect.top + rect.height &&
        rect.left <= event.clientX &&
        event.clientX <= rect.left + rect.width;
      if (!inside) dialog.close();
    };

    dialogs.forEach((d) => d.addEventListener('click', handleBackdrop));
    return () =>
      dialogs.forEach((d) => d.removeEventListener('click', handleBackdrop));
  }, []);

  const handleStartRoutine = async (routine: Routine) => {
    if (routine.exercises.length === 0) {
      window.alert('该计划还没有添加动作，请先展开卡片添加动作后再开练。');
      setExpandedRoutineId(routine.id);
      return;
    }
    if (activeSessions.length > 0) {
      const ok = window.confirm(
        '当前有一场正在进行的训练，是否放弃当前未完成训练并按此计划重新开始？'
      );
      if (!ok) return;
    }
    await startWorkoutFromRoutine(routine);
    onWorkoutStarted();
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
    setNewRoutineName('');
    setNewRoutineDay(undefined);
    createDialogRef.current?.close();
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
    pickerDialogRef.current?.showModal();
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
    pickerDialogRef.current?.close();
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
  };

  const handleDeleteRoutine = async (routine: Routine) => {
    if (!window.confirm(`确定删除训练计划「${routine.name}」吗？`)) return;
    await db.routines.delete(routine.id);
    if (expandedRoutineId === routine.id) {
      setExpandedRoutineId(null);
    }
  };

  const filteredExercises = allExercises.filter((ex) => {
    const matchMuscle =
      pickerMuscle === 'all' || ex.primaryMuscle === pickerMuscle;
    const matchQuery =
      !pickerSearch.trim() ||
      ex.name.toLowerCase().includes(pickerSearch.trim().toLowerCase());
    return matchMuscle && matchQuery;
  });

  // 按星期几排序（周一 1 ~ 周六 6, 周日 0, 未设定排后）
  const sortedRoutines = [...routines].sort((a, b) => {
    const orderA = a.dayOfWeek === undefined ? 99 : a.dayOfWeek === 0 ? 7 : a.dayOfWeek;
    const orderB = b.dayOfWeek === undefined ? 99 : b.dayOfWeek === 0 ? 7 : b.dayOfWeek;
    return orderA - orderB;
  });

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-white">
            训练计划
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            点击计划展开微调，或直接一键开练
          </p>
        </div>
        <button
          type="button"
          onClick={() => createDialogRef.current?.showModal()}
          className="h-9 px-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 shadow-sm shadow-emerald-500/20 transition cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>新建计划</span>
        </button>
      </div>

      {/* Accordion Routine List */}
      <div className="space-y-2.5">
        {sortedRoutines.map((routine) => {
          const isExpanded = expandedRoutineId === routine.id;
          const dayBadge =
            routine.dayOfWeek !== undefined
              ? DAY_LABELS[routine.dayOfWeek]
              : null;

          return (
            <div
              key={routine.id}
              className="rounded-[22px] bg-[#0d111a] border border-white/[0.06] p-4 transition"
            >
              {/* Collapsed Summary Row */}
              <div className="flex items-center justify-between gap-2.5">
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
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/12 text-emerald-300 border border-emerald-500/25 text-[10px] font-bold">
                          {dayBadge}
                        </span>
                      )}
                      <h2 className="text-[15px] font-bold text-white truncate">
                        {routine.name}
                      </h2>
                      <span className="text-[11px] text-slate-500 tabular-nums font-medium">
                        {routine.exercises.length} 项
                      </span>
                    </div>
                    <p className="text-xs text-slate-400/90 mt-1 truncate">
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
                    className={`w-4 h-4 text-slate-500 shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180 text-emerald-400' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() => handleStartRoutine(routine)}
                  className="h-9 px-3.5 rounded-full bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-bold text-xs flex items-center gap-1 shrink-0 shadow-sm shadow-emerald-500/15 transition cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>开练</span>
                </button>
              </div>

              {/* Expanded Inline Editor */}
              <div
                className={`expandable-panel ${
                  isExpanded
                    ? 'is-expanded mt-3.5 pt-3.5 border-t border-white/[0.06] space-y-3.5'
                    : ''
                }`}
                hidden={!isExpanded}
              >
                {/* Routine Name & Day of Week Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-white/[0.025] p-3 rounded-2xl border border-white/[0.05]">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      计划名称
                    </label>
                    <input
                      type="text"
                      value={routine.name}
                      onChange={(e) =>
                        handleUpdateRoutineName(routine, e.target.value)
                      }
                      className="w-full rounded-xl bg-white/[0.05] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-white focus:outline-none focus:border-emerald-500/60"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-400 mb-1">
                      推荐训练日 (首页自动置顶)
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
                                ? 'bg-emerald-500 text-slate-950'
                                : 'bg-white/[0.05] text-slate-400 hover:bg-white/[0.1] hover:text-slate-200'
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
                <div className="divide-y divide-white/[0.05] rounded-2xl bg-white/[0.02] border border-white/[0.05] overflow-hidden">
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
                              className="p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                              title="上移"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === routine.exercises.length - 1}
                              onClick={() => handleMoveExercise(routine, idx, 1)}
                              className="p-0.5 text-slate-500 hover:text-slate-200 disabled:opacity-20 cursor-pointer"
                              title="下移"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <div className="min-w-0">
                            <div className="text-[13px] font-bold text-white truncate">
                              {idx + 1}. {ex?.name || item.exerciseId}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {ex
                                ? `${MUSCLE_LABELS[ex.primaryMuscle]} · ${EQUIPMENT_LABELS[ex.equipment]} · ${ex.defaultUnit.toUpperCase()}`
                                : ''}
                              {item.notes ? ` · ${item.notes}` : ''}
                            </div>
                          </div>
                        </div>

                        {/* Right: Compact Steppers for Target Sets, Target Reps, Rest Seconds, Delete */}
                        <div className="flex items-center justify-between sm:justify-end gap-1.5 flex-wrap">
                          <div className="flex items-center gap-1.5">
                            {/* Sets Stepper */}
                            <div className="inline-flex items-center bg-white/[0.04] p-0.5 rounded-xl border border-white/[0.06]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleStepTargetSets(routine, idx, -1)
                                }
                                className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-slate-300 flex items-center justify-center cursor-pointer"
                                aria-label="减少目标组数"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-bold tabular-nums text-white px-1 min-w-[2.6rem] text-center">
                                {item.targetSets}组
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStepTargetSets(routine, idx, 1)
                                }
                                className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-emerald-300 flex items-center justify-center cursor-pointer"
                                aria-label="增加目标组数"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Reps Stepper */}
                            <div className="inline-flex items-center bg-white/[0.04] p-0.5 rounded-xl border border-white/[0.06]">
                              <button
                                type="button"
                                onClick={() =>
                                  handleStepTargetReps(routine, idx, -1)
                                }
                                className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-slate-300 flex items-center justify-center cursor-pointer"
                                aria-label="减少目标次数"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="text-xs font-bold tabular-nums text-white px-1 min-w-[2.8rem] text-center">
                                {item.targetReps}次
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleStepTargetReps(routine, idx, 1)
                                }
                                className="w-7 h-7 rounded-lg hover:bg-white/[0.08] text-emerald-300 flex items-center justify-center cursor-pointer"
                                aria-label="增加目标次数"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>

                            {/* Rest Timer Cycle */}
                            <button
                              type="button"
                              onClick={() => handleCycleRestSeconds(routine, idx)}
                              className="h-8 px-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.06] text-[11px] font-semibold tabular-nums text-slate-300 flex items-center gap-1 cursor-pointer"
                              title="点击切换组间休息秒数"
                            >
                              <Timer className="w-3 h-3 text-emerald-400" />
                              <span>{item.restSeconds}s</span>
                            </button>
                          </div>

                          {/* Remove Exercise */}
                          <button
                            type="button"
                            onClick={() =>
                              handleRemoveExerciseFromRoutine(routine, idx)
                            }
                            className="w-8 h-8 rounded-lg text-slate-600 hover:text-rose-400 hover:bg-rose-500/10 flex items-center justify-center transition cursor-pointer"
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
                  <button
                    type="button"
                    onClick={() => handleOpenPickerForRoutine(routine.id)}
                    className="h-9 px-3.5 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/18 border border-emerald-500/20 text-xs font-semibold text-emerald-300 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>添加动作</span>
                  </button>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleCloneRoutine(routine)}
                      className="h-9 px-3 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-xs font-medium text-slate-300 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>复制</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoutine(routine)}
                      className="h-9 px-3 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 text-xs font-medium text-slate-400 hover:text-rose-300 flex items-center gap-1.5 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>删除</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Native Dialog 1: Create New Routine */}
      <dialog
        ref={createDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="create-routine-title"
        className="sheet-dialog rounded-t-[26px] sm:rounded-[24px] bg-[#101520] text-slate-100 border border-white/[0.1] p-5 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-white/[0.16] mx-auto mb-3 sm:hidden" />
        <form onSubmit={handleCreateRoutine} className="space-y-4">
          <div className="flex items-center justify-between">
            <h3
              id="create-routine-title"
              className="text-base font-bold text-white"
            >
              新建训练计划模板
            </h3>
            <button
              type="button"
              onClick={() => createDialogRef.current?.close()}
              className="w-8 h-8 rounded-full bg-white/[0.06] text-slate-400 hover:text-white flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">
              计划名称
            </label>
            <input
              type="text"
              required
              value={newRoutineName}
              onChange={(e) => setNewRoutineName(e.target.value)}
              placeholder="例如：周三 · 手臂与核心专项"
              className="w-full rounded-xl bg-white/[0.05] border border-white/[0.08] px-3 py-2.5 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-emerald-500/60"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-400 mb-1.5">
              绑定推荐训练日 (可选)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {DAY_OPTIONS.map((opt) => (
                <button
                  key={String(opt.value)}
                  type="button"
                  onClick={() => setNewRoutineDay(opt.value)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                    newRoutineDay === opt.value
                      ? 'bg-emerald-500 text-slate-950'
                      : 'bg-white/[0.06] text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => createDialogRef.current?.close()}
              className="touch-target flex-1 py-2.5 rounded-2xl bg-white/[0.06] text-xs font-semibold text-slate-300 cursor-pointer"
            >
              取消
            </button>
            <button
              type="submit"
              className="touch-target flex-[1.4] py-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold cursor-pointer"
            >
              创建并配置动作
            </button>
          </div>
        </form>
      </dialog>

      {/* Native Dialog 2: Exercise Picker for Routine */}
      <dialog
        ref={pickerDialogRef}
        {...({ closedby: 'any' } as React.DialogHTMLAttributes<HTMLDialogElement>)}
        aria-labelledby="routine-picker-title"
        className="sheet-dialog rounded-t-[26px] sm:rounded-[24px] bg-[#101520] text-slate-100 border border-white/[0.1] p-4 shadow-2xl"
      >
        <div className="w-10 h-1 rounded-full bg-white/[0.16] mx-auto mb-3 sm:hidden" />
        <div className="flex items-center justify-between pb-3 border-b border-white/[0.07]">
          <h3 id="routine-picker-title" className="text-[15px] font-bold text-white">
            添加动作到计划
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
              onClick={() => handleAddExerciseToRoutine(ex)}
              className="w-full py-3 px-2 text-left hover:bg-white/[0.04] flex items-center justify-between rounded-xl transition cursor-pointer"
            >
              <div>
                <div className="text-sm font-semibold text-white">{ex.name}</div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  {MUSCLE_LABELS[ex.primaryMuscle]} ·{' '}
                  {EQUIPMENT_LABELS[ex.equipment]} · 默认 {ex.defaultUnit.toUpperCase()}
                </div>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/12 text-emerald-400 text-xs font-bold">
                + 添加
              </span>
            </button>
          ))}
        </div>
      </dialog>
    </div>
  );
};
