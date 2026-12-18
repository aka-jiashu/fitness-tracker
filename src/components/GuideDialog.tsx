import React from 'react';
import { Trophy, Star, TrendingUp, Layers, Sparkles } from 'lucide-react';
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogTitle,
  GlassDialogDescription,
  GlassDialogFooter,
  GlassDialogClose,
} from '@/components/liquid-glass/glass-dialog';
import { SET_TYPE_META } from '@/types/fitness';

interface GuideDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const SET_MARKERS = [
  {
    key: 'normal' as const,
    badge: '1',
    badgeClass: 'text-slate-700 bg-slate-900/[0.06] border-slate-900/15 dark:text-zinc-200 dark:bg-white/10 dark:border-white/15',
    title: '正式组（显示组号）',
    desc: '常规有效训练组，默认以当前序号（1、2、3…）显示。',
  },
  {
    key: 'warmup' as const,
    badge: SET_TYPE_META.warmup.short,
    badgeClass: SET_TYPE_META.warmup.color,
    title: `${SET_TYPE_META.warmup.label} · Warmup`,
    desc: '正式上重量前的轻重量激活、找发力感或空杆热身。',
  },
  {
    key: 'drop' as const,
    badge: SET_TYPE_META.drop.short,
    badgeClass: SET_TYPE_META.drop.color,
    title: `${SET_TYPE_META.drop.label} · Drop Set`,
    desc: '极短休息后立刻降低重量继续完成，用于榨干肌纤维与提升泵感。',
  },
  {
    key: 'failure' as const,
    badge: SET_TYPE_META.failure.short,
    badgeClass: SET_TYPE_META.failure.color,
    title: `${SET_TYPE_META.failure.label} · Failure`,
    desc: '在保证动作标准的前提下做到极限次数、无法再完成下一次。',
  },
];

export const GuideDialog: React.FC<GuideDialogProps> = ({ open, onOpenChange }) => {
  return (
    <GlassDialog open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="w-[min(34rem,calc(100%-2rem))] max-h-[84dvh]">
        <GlassDialogTitle>训练标记与进阶机制</GlassDialogTitle>
        <GlassDialogDescription>
          打卡界面中的组类型徽章、PR 破纪录判定与渐进超负荷规则说明。
        </GlassDialogDescription>

        <div className="min-h-0 flex-1 overflow-y-auto space-y-4 pr-1 text-left">
          {/* 1. Set Type Markers */}
          <section className="space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-sky-600 dark:text-sky-300 uppercase">
              <Layers className="w-3.5 h-3.5" />
              <span>组类型标记（W / D / F）</span>
            </div>
            <div className="space-y-1.5">
              {SET_MARKERS.map((item) => (
                <div
                  key={item.key}
                  className="flex items-start gap-2.5 rounded-2xl bg-slate-900/[0.04] dark:bg-white/[0.045] border border-slate-900/[0.08] dark:border-white/[0.08] px-3 py-2.5"
                >
                  <span
                    className={`w-7 h-7 rounded-lg border text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 ${item.badgeClass}`}
                  >
                    {item.badge}
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-semibold text-slate-900 dark:text-white leading-snug">
                      {item.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed px-1">
              操作提示：在训练打卡行中，点击每组最左侧的组号/字母徽章，即可按{' '}
              <span className="text-slate-900 dark:text-zinc-200 font-medium">正式组 → W → D → F</span> 循环切换。
            </p>
          </section>

          {/* 2. PR Detection */}
          <section className="rounded-2xl bg-gradient-to-br from-amber-500/[0.12] to-amber-500/[0.03] dark:from-amber-500/[0.1] dark:to-white/[0.03] border border-amber-500/25 dark:border-amber-400/20 p-3.5 space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              <Trophy className="w-3.5 h-3.5" />
              <span>PR 个人破纪录判定</span>
            </div>
            <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
              勾完一组时，系统会自动将当前重量（统一折算为 kg）与该动作的历史最高完成重量对比。
              当你突破历史最大重量时，会自动点亮金色 <span className="text-amber-700 dark:text-amber-300 font-semibold">PR</span> 徽章并触发彩带庆祝。
            </p>
          </section>

          {/* 3. 5-Star Rating & Progressive Overload */}
          <section className="rounded-2xl bg-gradient-to-br from-sky-500/[0.12] via-violet-500/[0.08] to-sky-500/[0.03] dark:to-white/[0.03] border border-sky-500/25 dark:border-sky-400/20 p-3.5 space-y-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-300">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>5 星评星与渐进超负荷</span>
            </div>
            <ul className="space-y-1.5 text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
              <li className="flex items-start gap-2">
                <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 dark:text-amber-400 dark:fill-amber-400 shrink-0 mt-0.5" />
                <span>
                  单个动作全部组完成后，底部会展示 <strong className="text-slate-900 dark:text-white">1～5 星达成度评星</strong>，用于记录本场完成质量与余力。
                </span>
              </li>
              <li className="flex items-start gap-2">
                <Sparkles className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300 shrink-0 mt-0.5" />
                <span>
                  当同一动作累计获得 <strong className="text-slate-900 dark:text-white">2 次及以上 5 星满星</strong> 时，系统会在下次开练时弹出<strong className="text-sky-700 dark:text-sky-300">渐进超负荷建议横幅</strong>，支持一键全组加重（<code className="text-slate-900 dark:text-zinc-200">+2.5kg</code> / <code className="text-slate-900 dark:text-zinc-200">+5lb</code>）或直接 <code className="text-slate-900 dark:text-zinc-200">+1 组</code>。
                </span>
              </li>
            </ul>
          </section>
        </div>

        <GlassDialogFooter>
          <GlassDialogClose variant="solid">知道了</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  );
};
