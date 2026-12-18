import React, { useState, useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, Plus, Trash2, ChevronDown, X } from 'lucide-react';
import { db } from '../db/database';
import {
  Exercise,
  MuscleGroup,
  EquipmentType,
  WeightUnit,
  MUSCLE_LABELS,
  EQUIPMENT_LABELS,
} from '../types/fitness';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassTabs, type GlassTabOption } from '@/components/liquid-glass/glass-tabs';
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogClose,
} from '@/components/liquid-glass/glass-dialog';
import { toast } from '@/components/liquid-glass/glass-toast';

type MuscleFilterKey = MuscleGroup | 'all';

const MUSCLE_FILTERS: readonly MuscleFilterKey[] = [
  'all',
  'chest',
  'back',
  'legs',
  'shoulders',
  'arms',
  'core',
  'cardio',
];

export const ExerciseLibraryTab: React.FC = () => {
  const exercises = useLiveQuery(() => db.exercises.toArray(), []) || [];
  const [search, setSearch] = useState('');
  const [muscleFilter, setMuscleFilter] = useState<MuscleFilterKey>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Exercise | null>(null);
  const [newName, setNewName] = useState('');
  const [newMuscle, setNewMuscle] = useState<MuscleGroup>('chest');
  const [newEquipment, setNewEquipment] = useState<EquipmentType>('dumbbell');
  const [newUnit, setNewUnit] = useState<WeightUnit>('kg');
  const [newTip, setNewTip] = useState('');

  const muscleOptions = useMemo<GlassTabOption<MuscleFilterKey>[]>(
    () =>
      MUSCLE_FILTERS.map((m) => ({
        value: m,
        label: m === 'all' ? '全部' : MUSCLE_LABELS[m],
      })),
    []
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      const matchMuscle = muscleFilter === 'all' || ex.primaryMuscle === muscleFilter;
      const matchQuery = !q || ex.name.toLowerCase().includes(q);
      return matchMuscle && matchQuery;
    });
  }, [exercises, muscleFilter, search]);

  const handleCreateExercise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const item: Exercise = {
      id: `ex_custom_${Date.now()}`,
      name: newName.trim(),
      primaryMuscle: newMuscle,
      equipment: newEquipment,
      defaultUnit: newUnit,
      isCustom: true,
      instructions: newTip.trim() ? [newTip.trim()] : ['保持核心收紧，控制离心收缩节奏。'],
      createdAt: Date.now(),
    };
    await db.exercises.put(item);
    toast.success(`已添加「${item.name}」`);
    setNewName('');
    setNewTip('');
    setCreateOpen(false);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || !deleteTarget.isCustom) return;
    const name = deleteTarget.name;
    await db.exercises.delete(deleteTarget.id);
    setDeleteTarget(null);
    toast.success(`已删除「${name}」`);
  };

  const handleToggleUnit = async (ex: Exercise) => {
    const nextUnit: WeightUnit = ex.defaultUnit === 'kg' ? 'lb' : 'kg';
    await db.exercises.update(ex.id, { defaultUnit: nextUnit });
    toast.info(`${ex.name} 默认单位已切换为 ${nextUnit.toUpperCase()}`);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 px-1">
        <div>
          <h1 className="text-[20px] font-bold tracking-tight text-slate-900 dark:text-white">
            动作库
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
            共 {exercises.length} 个动作 · 点击卡片展开要领
          </p>
        </div>
        <GlassButton
          size="md"
          material="tinted"
          className="bg-sky-500 text-white shrink-0"
          icon={<Plus />}
          onClick={() => setCreateOpen(true)}
        >
          新增动作
        </GlassButton>
      </div>

      {/* Search & Muscle Filter */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3.5 top-3.5 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="搜索动作名称（如：卧推、深蹲、下拉）..."
            className="w-full h-11 pl-10 pr-9 rounded-full glass-panel text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/60 dark:focus:border-sky-400/60 transition-colors"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="清空搜索"
              className="absolute right-2.5 top-2.5 w-6 h-6 rounded-full bg-slate-900/10 hover:bg-slate-900/20 text-slate-600 dark:bg-white/10 dark:hover:bg-white/20 dark:text-zinc-300 flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <div className="overflow-x-auto no-scrollbar pb-0.5">
          <GlassTabs
            aria-label="肌群筛选"
            size="sm"
            value={muscleFilter}
            onValueChange={setMuscleFilter}
            options={muscleOptions}
            highlightClassName="bg-white/75 dark:bg-white/[0.16] shadow-xs dark:shadow-none"
            className="border border-slate-900/[0.08] dark:border-white/[0.09] bg-slate-900/[0.04] dark:bg-white/[0.05]"
          />
        </div>
      </div>

      {/* Exercise List */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {filtered.map((ex, index) => {
          const isExpanded = expandedId === ex.id;
          return (
            <div
              key={ex.id}
              className={`rounded-3xl glass-panel p-4 flex flex-col justify-between transition-colors hover:border-slate-900/[0.14] dark:hover:border-white/[0.16] ${
                index >= 8 ? 'deferred-list-item' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedId(isExpanded ? null : ex.id)}
                  className="text-left flex-1 flex items-center justify-between gap-2 cursor-pointer min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[14px] font-bold text-slate-900 dark:text-white truncate">
                        {ex.name}
                      </span>
                      {ex.isCustom && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-violet-500/15 dark:bg-violet-400/15 border border-violet-500/30 dark:border-violet-400/30 text-violet-700 dark:text-violet-200 shrink-0">
                          自定义
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                      {MUSCLE_LABELS[ex.primaryMuscle]} · {EQUIPMENT_LABELS[ex.equipment]}
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
                    }`}
                  />
                </button>

                <div className="flex items-center gap-2 shrink-0 ml-1">
                  <button
                    type="button"
                    onClick={() => handleToggleUnit(ex)}
                    className="h-7 px-2.5 rounded-full bg-slate-900/[0.05] hover:bg-slate-900/[0.1] dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-900/[0.1] dark:border-white/[0.1] text-[11px] font-bold text-sky-700 dark:text-sky-300 cursor-pointer transition"
                    title="切换默认重量单位"
                  >
                    {ex.defaultUnit.toUpperCase()}
                  </button>
                  {ex.isCustom && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(ex)}
                      className="w-7 h-7 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:text-zinc-400 dark:hover:text-rose-400 dark:hover:bg-rose-500/15 flex items-center justify-center cursor-pointer transition"
                      title="删除自定义动作"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="mt-3 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300 list-disc list-inside leading-relaxed">
                    {ex.instructions.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                  {ex.tips && ex.tips.length > 0 && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300/90 mt-2">
                      提示：{ex.tips.join('；')}
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Liquid Glass Dialog: Create Custom Exercise */}
      <GlassDialog open={createOpen} onOpenChange={setCreateOpen}>
        <GlassDialogContent className="w-[min(30rem,calc(100%-2rem))]">
          <GlassDialogTitle>新增自定义动作</GlassDialogTitle>
          <GlassDialogDescription>
            创建后将自动加入动作库，可在训练计划与打卡中随时选用。
          </GlassDialogDescription>

          <form onSubmit={handleCreateExercise} className="space-y-3.5 text-left">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                动作名称
              </label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="例如：单臂绳索侧平举"
                className="w-full rounded-2xl bg-white/70 dark:bg-white/[0.07] border border-slate-900/[0.1] dark:border-white/[0.12] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  主肌群
                </label>
                <select
                  value={newMuscle}
                  onChange={(e) => setNewMuscle(e.target.value as MuscleGroup)}
                  className="w-full rounded-2xl bg-white/80 dark:bg-[#161a26] border border-slate-900/[0.12] dark:border-white/[0.12] px-2.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
                >
                  {Object.entries(MUSCLE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  器械
                </label>
                <select
                  value={newEquipment}
                  onChange={(e) => setNewEquipment(e.target.value as EquipmentType)}
                  className="w-full rounded-2xl bg-white/80 dark:bg-[#161a26] border border-slate-900/[0.12] dark:border-white/[0.12] px-2.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
                >
                  {Object.entries(EQUIPMENT_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                  默认单位
                </label>
                <select
                  value={newUnit}
                  onChange={(e) => setNewUnit(e.target.value as WeightUnit)}
                  className="w-full rounded-2xl bg-white/80 dark:bg-[#161a26] border border-slate-900/[0.12] dark:border-white/[0.12] px-2.5 py-2.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
                >
                  <option value="kg">KG</option>
                  <option value="lb">LB</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                动作要领备注（可选）
              </label>
              <input
                type="text"
                value={newTip}
                onChange={(e) => setNewTip(e.target.value)}
                placeholder="一句关键发力提示..."
                className="w-full rounded-2xl bg-white/70 dark:bg-white/[0.07] border border-slate-900/[0.1] dark:border-white/[0.12] px-3.5 py-2.5 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
              />
            </div>

            <GlassDialogFooter>
              <GlassDialogClose type="button">取消</GlassDialogClose>
              <GlassDialogClose type="submit" variant="solid">
                保存动作
              </GlassDialogClose>
            </GlassDialogFooter>
          </form>
        </GlassDialogContent>
      </GlassDialog>

      {/* Liquid Glass Alert Dialog: Delete Custom Exercise */}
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
            删除后该自定义动作将从动作库移除，但已保存的历史训练记录不受影响。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={handleConfirmDelete}>
              删除动作
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
};
