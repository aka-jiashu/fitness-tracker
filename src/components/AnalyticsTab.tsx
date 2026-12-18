import React, { useState, useRef, useMemo, Suspense, lazy } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Trash2,
  Plus,
  Download,
  Upload,
  RotateCcw,
  ChevronDown,
  Scale,
  Calendar,
  Trophy,
  Database,
} from 'lucide-react';
import {
  db,
  exportFullBackupJson,
  importBackupJson,
  importSampleWorkoutData,
  resetToFactoryDefaults,
} from '../db/database';
import { BackupPayload, BodyMetric, Exercise, WorkoutSet } from '../types/fitness';
import { calculateSetVolumeKg, formatDuration } from '../utils/fitnessUtils';
import { useTheme } from '../utils/theme';
import { GlassButton } from '@/components/liquid-glass/glass-button';
import { GlassCard } from '@/components/liquid-glass/glass-card';
import { GlassTabs } from '@/components/liquid-glass/glass-tabs';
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

const VOLUME_MUSCLE_SERIES = [
  { key: 'chest', label: '胸部', color: '#38bdf8' },
  { key: 'back', label: '背部', color: '#818cf8' },
  { key: 'legs', label: '臀腿', color: '#f59e0b' },
  { key: 'shoulders', label: '肩部', color: '#c084fc' },
  { key: 'arms', label: '手臂', color: '#fb7185' },
] as const;

type VolumeMuscleKey = (typeof VOLUME_MUSCLE_SERIES)[number]['key'];

interface VolumeChartDataPoint {
  date: string;
  fullDate: string;
  sessionName: string;
  totalVolumeKg: number;
  chest?: number;
  back?: number;
  legs?: number;
  shoulders?: number;
  arms?: number;
}

function summarizeSetsReadable(sets: WorkoutSet[]): string {
  if (sets.length === 0) return '';
  const groups: Array<{ w: number; u: string; r: number; c: number; skip?: boolean }> = [];
  for (const s of sets) {
    const last = groups[groups.length - 1];
    if (
      last &&
      last.w === s.weight &&
      last.u === s.unit &&
      last.r === s.reps &&
      Boolean(last.skip) === Boolean(s.isSkipped)
    ) {
      last.c += 1;
    } else {
      groups.push({
        w: s.weight,
        u: s.unit,
        r: s.reps,
        c: 1,
        skip: s.isSkipped,
      });
    }
  }
  return groups
    .map((g) => {
      const weightLabel = g.w === 0 ? '空' : `${g.w}${g.u}`;
      const base = `${weightLabel}×${g.r}×${g.c}`;
      return g.skip ? `${base} (未做)` : base;
    })
    .join('  ');
}

export const AnalyticsTab: React.FC = () => {
  const sessions =
    useLiveQuery(
      () =>
        db.workoutSessions
          .filter((s) => s.isFinished)
          .reverse()
          .sortBy('startTime'),
      []
    ) || [];

  const allSets = useLiveQuery(() => db.workoutSets.toArray(), []) || [];
  const allExercises = useLiveQuery(() => db.exercises.toArray(), []) || [];
  const bodyMetrics =
    useLiveQuery(() => db.bodyMetrics.orderBy('date').toArray(), []) || [];

  const { isDark } = useTheme();
  const [chartMode, setChartMode] = useState<'volume' | 'weight'>('volume');
  const [visibleMuscles, setVisibleMuscles] = useState<
    Record<VolumeMuscleKey, boolean>
  >({
    chest: true,
    back: true,
    legs: true,
    shoulders: true,
    arms: true,
  });
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [weightInput, setWeightInput] = useState('');
  const [bodyFatInput, setBodyFatInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [resetDialogOpen, setResetDialogOpen] = useState(false);
  const [sampleDialogOpen, setSampleDialogOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const exerciseMap = React.useMemo(() => {
    const map = new Map<string, string>();
    allExercises.forEach((e) => map.set(e.id, e.name));
    return map;
  }, [allExercises]);

  const exerciseObjMap = React.useMemo(() => {
    const map = new Map<string, Exercise>();
    allExercises.forEach((e) => map.set(e.id, e));
    return map;
  }, [allExercises]);

  const setsBySessionMap = React.useMemo(() => {
    const map = new Map<string, WorkoutSet[]>();
    for (const s of allSets) {
      const list = map.get(s.sessionId);
      if (list) {
        list.push(s);
      } else {
        map.set(s.sessionId, [s]);
      }
    }
    return map;
  }, [allSets]);

  const totalWorkouts = sessions.length;
  const totalVolumeTons = useMemo(
    () =>
      Math.round(
        (sessions.reduce((acc, s) => acc + (s.totalVolumeKg || 0), 0) / 1000) * 10
      ) / 10,
    [sessions]
  );
  const latestMetric = bodyMetrics[bodyMetrics.length - 1];

  const volumeChartData: VolumeChartDataPoint[] = React.useMemo(() => {
    return [...sessions]
      .reverse()
      .slice(-30)
      .map((s) => {
        const d = new Date(s.startTime);
        const month = d.getMonth() + 1;
        const day = d.getDate();
        const fullDate = `${d.getFullYear()}-${String(month).padStart(
          2,
          '0'
        )}-${String(day).padStart(2, '0')}`;

        const muscleVolumes: Record<VolumeMuscleKey, number> = {
          chest: 0,
          back: 0,
          legs: 0,
          shoulders: 0,
          arms: 0,
        };

        const sessionSets = setsBySessionMap.get(s.id) || [];
        for (const set of sessionSets) {
          if (!set.isCompleted || set.isSkipped) continue;
          const ex = exerciseObjMap.get(set.exerciseId);
          const muscle = ex?.primaryMuscle;
          if (muscle && muscle in muscleVolumes) {
            muscleVolumes[muscle as VolumeMuscleKey] += calculateSetVolumeKg(set);
          }
        }

        return {
          date: `${month}/${day}`,
          fullDate,
          sessionName: s.name,
          totalVolumeKg: s.totalVolumeKg,
          chest: muscleVolumes.chest > 0 ? Math.round(muscleVolumes.chest) : undefined,
          back: muscleVolumes.back > 0 ? Math.round(muscleVolumes.back) : undefined,
          legs: muscleVolumes.legs > 0 ? Math.round(muscleVolumes.legs) : undefined,
          shoulders:
            muscleVolumes.shoulders > 0 ? Math.round(muscleVolumes.shoulders) : undefined,
          arms: muscleVolumes.arms > 0 ? Math.round(muscleVolumes.arms) : undefined,
        };
      });
  }, [sessions, setsBySessionMap, exerciseObjMap]);

  const toggleMuscleSeries = (key: VolumeMuscleKey) => {
    setVisibleMuscles((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      const anyVisible = Object.values(next).some(Boolean);
      return anyVisible ? next : prev;
    });
  };

  const weightChartData = useMemo(
    () =>
      bodyMetrics.slice(-15).map((bm) => ({
        date: bm.date.slice(5),
        value: bm.weightKg || 0,
        bodyFat: bm.bodyFatRate,
      })),
    [bodyMetrics]
  );

  const handleAddBodyMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    const w = parseFloat(weightInput);
    if (!w || w <= 0) return;
    const bf = parseFloat(bodyFatInput);
    const today = new Date().toISOString().slice(0, 10);

    const record: BodyMetric = {
      id: `bm_${today}_${Date.now()}`,
      date: today,
      weightKg: w,
      bodyFatRate: bf > 0 ? bf : undefined,
      createdAt: Date.now(),
    };
    await db.bodyMetrics.put(record);
    setWeightInput('');
    setBodyFatInput('');
    setChartMode('weight');
    toast.success('已记录今日体重体征');
  };

  const handleConfirmDeleteSession = async () => {
    if (!deleteTarget) return;
    const target = deleteTarget;
    await db.transaction('rw', [db.workoutSessions, db.workoutSets], async () => {
      await db.workoutSets.where('sessionId').equals(target.id).delete();
      await db.workoutSessions.delete(target.id);
    });
    setDeleteTarget(null);
    toast.success(`已删除「${target.name}」`);
  };

  const handleExportBackup = async () => {
    const payload = await exportFullBackupJson();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fitness-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success('JSON 备份已导出');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json = JSON.parse(text) as BackupPayload;
      const res = await importBackupJson(json, 'merge');
      toast.success(`成功导入 ${res.importedSessions} 场训练记录`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : '导入失败，请检查 JSON 文件');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const runImportSampleData = async () => {
    const res = await importSampleWorkoutData();
    setSampleDialogOpen(false);
    toast.success(`成功导入 ${res.importedSessions} 场示例训练记录（共 ${res.importedSets} 组）`);
  };

  const handleClickImportSample = () => {
    if (sessions.length > 0) {
      setSampleDialogOpen(true);
    } else {
      void runImportSampleData();
    }
  };

  const handleConfirmResetAll = async () => {
    await resetToFactoryDefaults();
    setResetDialogOpen(false);
    toast.success('已清空记录并恢复 4 套初始部位训练计划');
  };

  const gridStroke = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.07)';
  const axisStroke = isDark ? '#71717a' : '#64748b';
  const dotStroke = isDark ? '#0e1118' : '#ffffff';

  return (
    <div className="max-w-4xl mx-auto space-y-4">
      {/* Top 3 Liquid Glass KPI Widgets over Aurora Swatch */}
      <div className="rounded-[26px] glass-stage-blue p-2.5 border border-slate-900/[0.06] dark:border-white/[0.08]">
        <div className="grid grid-cols-3 gap-2.5">
          <GlassCard blur={6} tint={0.26} className="rounded-[20px] p-3.5 border border-white/60 dark:border-white/[0.12]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">累计打卡</div>
            <div className="text-[20px] font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 leading-tight">
              {totalWorkouts}
              <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 ml-1">场</span>
            </div>
          </GlassCard>
          <GlassCard blur={6} tint={0.26} className="rounded-[20px] p-3.5 border border-white/60 dark:border-white/[0.12]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">累计容量</div>
            <div className="text-[20px] font-bold tabular-nums text-sky-600 dark:text-sky-300 mt-0.5 leading-tight">
              {totalVolumeTons}
              <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 ml-1">吨</span>
            </div>
          </GlassCard>
          <GlassCard blur={6} tint={0.26} className="rounded-[20px] p-3.5 border border-white/60 dark:border-white/[0.12]">
            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">最新体重</div>
            <div className="text-[20px] font-bold tabular-nums text-slate-900 dark:text-white mt-0.5 leading-tight truncate">
              {latestMetric?.weightKg ?? '--'}
              <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 ml-0.5">
                kg
                {latestMetric?.bodyFatRate ? `·${latestMetric.bodyFatRate}%` : ''}
              </span>
            </div>
          </GlassCard>
        </div>
      </div>

      {/* Dual-Mode Trend Chart + Quick Weight Entry */}
      <div className="rounded-[26px] glass-panel p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-900 dark:text-white truncate">
              {chartMode === 'volume' ? '分部位容量趋势 (kg)' : '体重变化走势 (kg)'}
            </h2>
            {chartMode === 'volume' && (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                跨场次连续连线 · 点击图例筛选
              </p>
            )}
          </div>
          <GlassTabs
            aria-label="图表模式"
            size="sm"
            value={chartMode}
            onValueChange={setChartMode}
            options={[
              { value: 'volume', label: '容量' },
              { value: 'weight', label: '体重' },
            ]}
            highlightClassName="bg-white/75 dark:bg-white/[0.16] shadow-xs dark:shadow-none"
            className="border border-slate-900/[0.08] dark:border-white/[0.09] bg-slate-900/[0.04] dark:bg-white/[0.05] shrink-0"
          />
        </div>

        {/* Muscle Group Interactive Legend */}
        {chartMode === 'volume' && (
          <div className="flex items-center flex-wrap gap-1.5">
            {VOLUME_MUSCLE_SERIES.map((series) => {
              const active = visibleMuscles[series.key];
              return (
                <button
                  key={series.key}
                  type="button"
                  onClick={() => toggleMuscleSeries(series.key)}
                  aria-pressed={active}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold flex items-center gap-1.5 border transition cursor-pointer ${
                    active
                      ? 'bg-white/70 border-slate-900/[0.12] text-slate-800 dark:bg-white/[0.08] dark:border-white/[0.14] dark:text-zinc-100'
                      : 'bg-transparent border-slate-900/[0.06] text-slate-400 dark:border-white/[0.05] dark:text-zinc-500 opacity-50'
                  }`}
                >
                  <span
                    className="w-2 h-2 rounded-full shrink-0"
                    style={{
                      backgroundColor: active ? series.color : isDark ? '#52525b' : '#94a3b8',
                    }}
                  />
                  <span>{series.label}</span>
                </button>
              );
            })}
            {Object.values(visibleMuscles).some((v) => !v) && (
              <button
                type="button"
                onClick={() =>
                  setVisibleMuscles({
                    chest: true,
                    back: true,
                    legs: true,
                    shoulders: true,
                    arms: true,
                  })
                }
                className="px-2 py-1 rounded-full text-[11px] font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
              >
                全显
              </button>
            )}
          </div>
        )}

        <div className="h-52 w-full">
          <ResponsiveContainer width="100%" height="100%">
            {chartMode === 'volume' ? (
              <LineChart data={volumeChartData}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                  domain={['auto', 'auto']}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (!active || !payload || payload.length === 0) return null;
                    const point = payload[0]?.payload as VolumeChartDataPoint | undefined;
                    if (!point) return null;

                    const activeItems = VOLUME_MUSCLE_SERIES.filter(
                      (s) =>
                        visibleMuscles[s.key] &&
                        typeof point[s.key] === 'number' &&
                        (point[s.key] ?? 0) > 0
                    );

                    return (
                      <div className="rounded-2xl bg-white/92 dark:bg-[#101420]/95 backdrop-blur-xl border border-slate-900/[0.1] dark:border-white/[0.14] px-3 py-2.5 shadow-2xl text-xs space-y-1.5">
                        <div className="flex items-center justify-between gap-3 border-b border-slate-900/[0.08] dark:border-white/[0.08] pb-1">
                          <span className="font-bold text-slate-900 dark:text-white">{point.sessionName}</span>
                          <span className="tabular-nums text-[11px] text-slate-500 dark:text-zinc-400">
                            {point.fullDate}
                          </span>
                        </div>
                        {activeItems.length > 0 ? (
                          <div className="space-y-1">
                            {activeItems.map((item) => (
                              <div
                                key={item.key}
                                className="flex items-center justify-between gap-4"
                              >
                                <span className="flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
                                  <span
                                    className="w-2 h-2 rounded-full"
                                    style={{ backgroundColor: item.color }}
                                  />
                                  {item.label}
                                </span>
                                <span className="tabular-nums font-bold text-slate-900 dark:text-white">
                                  {point[item.key]} kg
                                </span>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                            本场主要为已隐藏部位训练
                          </div>
                        )}
                        <div className="pt-1 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex items-center justify-between gap-4 text-[11px] text-slate-500 dark:text-zinc-400">
                          <span>当场总容量</span>
                          <span className="tabular-nums font-bold text-slate-800 dark:text-zinc-200">
                            {point.totalVolumeKg} kg
                          </span>
                        </div>
                      </div>
                    );
                  }}
                />
                {VOLUME_MUSCLE_SERIES.map((series) =>
                  visibleMuscles[series.key] ? (
                    <Line
                      key={series.key}
                      type="monotone"
                      dataKey={series.key}
                      name={series.label}
                      stroke={series.color}
                      strokeWidth={2.25}
                      connectNulls={true}
                      dot={{ r: 3, fill: series.color, strokeWidth: 0 }}
                      activeDot={{
                        r: 5,
                        fill: series.color,
                        stroke: dotStroke,
                        strokeWidth: 2,
                      }}
                    />
                  ) : null
                )}
              </LineChart>
            ) : (
              <AreaChart data={weightChartData}>
                <defs>
                  <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#818cf8" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke={gridStroke}
                  vertical={false}
                />
                <XAxis
                  dataKey="date"
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  stroke={axisStroke}
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={42}
                  domain={['dataMin - 2', 'dataMax + 2']}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#101420' : 'rgba(255,255,255,0.95)',
                    borderColor: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.1)',
                    borderRadius: '1rem',
                    fontSize: '12px',
                    color: isDark ? '#f4f4f5' : '#0f172a',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="value"
                  name="体重 (kg)"
                  stroke="#0ea5e9"
                  strokeWidth={2.25}
                  fill="url(#trendGrad)"
                />
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Inline Quick Body Weight Entry */}
        <form
          onSubmit={handleAddBodyMetric}
          className="pt-3.5 border-t border-slate-900/[0.08] dark:border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
        >
          <div className="flex items-center gap-2">
            <Scale className="w-4 h-4 text-sky-600 dark:text-sky-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">记录今日体重</span>
          </div>
          <div className="grid grid-cols-[1fr_1fr_auto] sm:flex items-center gap-2 w-full sm:w-auto">
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              required
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
              placeholder="体重 kg"
              className="w-full sm:w-28 h-10 rounded-full bg-white/70 dark:bg-white/[0.06] border border-slate-900/[0.1] dark:border-white/[0.1] px-3.5 text-xs tabular-nums text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
            />
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={bodyFatInput}
              onChange={(e) => setBodyFatInput(e.target.value)}
              placeholder="体脂 % 选填"
              className="w-full sm:w-28 h-10 rounded-full bg-white/70 dark:bg-white/[0.06] border border-slate-900/[0.1] dark:border-white/[0.1] px-3.5 text-xs tabular-nums text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-sky-500/70 dark:focus:border-sky-400/70"
            />
            <GlassButton
              type="submit"
              size="md"
              material="tinted"
              className="bg-sky-500 text-white shrink-0"
              icon={<Plus />}
            >
              记录
            </GlassButton>
          </div>
        </form>
      </div>

      {/* Workout History List */}
      <div className="space-y-3">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            历史训练日志 ({sessions.length} 场)
          </h2>
          {sessions.length === 0 && (
            <button
              type="button"
              onClick={handleClickImportSample}
              className="text-xs font-semibold text-sky-600 hover:text-sky-500 dark:text-sky-400 dark:hover:text-sky-300 cursor-pointer"
            >
              + 导入 39 场示例数据
            </button>
          )}
        </div>

        {sessions.length === 0 && (
          <div className="rounded-[26px] glass-panel border-dashed p-6 text-center space-y-4">
            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed max-w-md mx-auto">
              当前暂无训练记录。您可以直接去「训练」或「计划」页开始打卡，或一键导入完整的 39 场示例锻炼记录查看容量趋势与历史数据。
            </p>
            <div className="flex justify-center">
              <GlassButton
                size="md"
                material="tinted"
                className="bg-sky-500/85 text-white"
                icon={<Database />}
                onClick={handleClickImportSample}
              >
                一键导入示例数据 (39 场)
              </GlassButton>
            </div>
          </div>
        )}

        {sessions.map((session, index) => {
          const isExpanded = expandedSessionId === session.id;
          const rawSetsForSession = setsBySessionMap.get(session.id) || [];
          const allSetsForSession = isExpanded
            ? [...rawSetsForSession].sort((a, b) => a.setOrder - b.setOrder)
            : rawSetsForSession;
          let completedCount = 0;
          let prCount = 0;
          for (const s of allSetsForSession) {
            if (s.isCompleted) {
              completedCount += 1;
              if (s.isPR) prCount += 1;
            }
          }

          const d = new Date(session.startTime);
          const dateStr = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
            2,
            '0'
          )}-${String(d.getDate()).padStart(2, '0')}`;

          return (
            <div
              key={session.id}
              className={`rounded-3xl glass-panel p-4 ${
                index >= 6 ? 'deferred-list-item' : ''
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() =>
                    setExpandedSessionId(isExpanded ? null : session.id)
                  }
                  className="flex-1 text-left flex items-center justify-between gap-2 cursor-pointer min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-bold text-slate-900 dark:text-white truncate">
                        {session.name}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {dateStr}
                      </span>
                      {prCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/15 dark:bg-amber-400/15 border border-amber-500/30 dark:border-amber-400/30 text-amber-700 dark:text-amber-300 text-[10px] font-bold flex items-center gap-0.5">
                          <Trophy className="w-2.5 h-2.5" /> {prCount} PR
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                      用时 {formatDuration(session.durationSeconds)} · 完成{' '}
                      {completedCount} 组 · 总量 {session.totalVolumeKg} kg
                    </div>
                  </div>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0 transition-transform ${
                      isExpanded ? 'rotate-180 text-sky-600 dark:text-sky-400' : ''
                    }`}
                  />
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setDeleteTarget({ id: session.id, name: session.name })
                  }
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/12 dark:text-zinc-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/15 flex items-center justify-center transition cursor-pointer"
                  title="删除记录"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {session.feelingNotes && (
                <p className="text-xs text-sky-800 dark:text-sky-200/90 mt-2.5 bg-sky-500/[0.08] border border-sky-500/20 dark:border-sky-400/20 rounded-2xl px-3 py-1.5">
                  “{session.feelingNotes}”
                </p>
              )}

              {isExpanded && (
                <div className="mt-3 pt-3 border-t border-slate-900/[0.08] dark:border-white/[0.08]">
                  <div className="space-y-2">
                    {session.exerciseOrder.map((exId) => {
                      const exSets = allSetsForSession.filter(
                        (s) => s.exerciseId === exId
                      );
                      if (exSets.length === 0) return null;
                      const allSkipped = exSets.every((s) => s.isSkipped);
                      const exNote = session.exerciseNotes?.[exId];

                      return (
                        <div
                          key={exId}
                          className={`flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 text-xs py-1 ${
                            allSkipped ? 'opacity-50' : ''
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200">
                              {exerciseMap.get(exId) || exId}
                            </span>
                            {exNote && (
                              <span className="text-[11px] px-1.5 py-0.5 rounded-md bg-slate-900/[0.06] dark:bg-white/[0.07] text-amber-700 dark:text-amber-300">
                                {exNote}
                              </span>
                            )}
                          </div>
                          <span className="tabular-nums text-slate-500 dark:text-zinc-400">
                            {summarizeSetsReadable(exSets)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Data Backup & Restore Footer */}
      <div className="rounded-[26px] glass-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
        <div>
          <h3 className="text-xs font-bold text-slate-900 dark:text-white">本地离线数据备份</h3>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
            数据保存在浏览器 IndexedDB 中，可随时导出 JSON 备份。
          </p>
        </div>

        <div className="flex items-center flex-wrap gap-2">
          <GlassButton
            size="sm"
            material="tinted"
            className="bg-sky-500/85 text-white"
            icon={<Database />}
            onClick={handleClickImportSample}
          >
            导入示例
          </GlassButton>
          <GlassButton
            size="sm"
            material="clear"
            icon={<Download />}
            onClick={handleExportBackup}
          >
            导出
          </GlassButton>
          <GlassButton
            size="sm"
            material="clear"
            icon={<Upload />}
            onClick={() => fileInputRef.current?.click()}
          >
            导入 JSON
          </GlassButton>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={handleImportFile}
            className="hidden"
          />
          <GlassButton
            size="sm"
            material="tinted"
            className="bg-rose-500/80 text-white"
            icon={<RotateCcw />}
            onClick={() => setResetDialogOpen(true)}
          >
            重置
          </GlassButton>
        </div>
      </div>

      {/* Alert Dialog: Delete Session */}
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
            该场训练记录及其所有组数数据将被永久删除，无法恢复。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={handleConfirmDeleteSession}>
              删除记录
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Alert Dialog: Confirm Import Sample Data */}
      <GlassDialog open={sampleDialogOpen} onOpenChange={setSampleDialogOpen} alert>
        <GlassDialogContent>
          <GlassDialogTitle>导入 39 场示例记录？</GlassDialogTitle>
          <GlassDialogDescription>
            系统将以合并模式导入内置示例数据，不会覆盖您现有的训练记录。
          </GlassDialogDescription>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose variant="solid" onClick={runImportSampleData}>
              导入示例
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>

      {/* Dialog with GlassSlideToConfirm: Factory Reset */}
      <GlassDialog open={resetDialogOpen} onOpenChange={setResetDialogOpen}>
        <GlassDialogContent className="w-[min(26rem,calc(100%-2rem))]">
          <GlassDialogTitle>重置为出厂状态？</GlassDialogTitle>
          <GlassDialogDescription>
            这会清空所有训练记录与体重数据，仅保留 4 套初始分部位训练计划。向右滑动滑块以确认执行。
          </GlassDialogDescription>

          {resetDialogOpen && (
            <div className="py-1">
              <Suspense fallback={<div className="h-10 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] animate-pulse" />}>
                <GlassSlideToConfirm
                  size="sm"
                  pendingLabel="正在重置"
                  successLabel="已重置"
                  fillClassName="bg-rose-500/35"
                  onConfirm={handleConfirmResetAll}
                >
                  滑动确认清空记录
                </GlassSlideToConfirm>
              </Suspense>
            </div>
          )}

          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  );
};
