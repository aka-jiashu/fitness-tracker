import {
  WorkoutSession,
  WorkoutSet,
  WeightUnit,
  SetType,
} from "../types/fitness";
import { calculateSessionVolumeKg, estimate1RMKg } from "../utils/fitnessUtils";

// ==================== 3. 示例训练记录数据 (2026.07.20 ~ 2026.10.30 共 39 场最新修正记录，供用户按需导入) ====================
interface RawBatch {
  w: number;
  u: WeightUnit;
  r: number;
  c: number;
  t?: SetType;
  skip?: boolean;
}

interface RawExLog {
  exId: string;
  note?: string;
  batches: RawBatch[];
}

interface RawSessionSpec {
  date: string; // YYYY-MM-DD
  name: string;
  routineId?: string;
  durationMin: number;
  feeling?: string;
  items: RawExLog[];
}

const b = (
  w: number,
  u: WeightUnit,
  r: number,
  c: number,
  opts?: { t?: SetType; skip?: boolean }
): RawBatch => ({
  w,
  u,
  r,
  c,
  t: opts?.t,
  skip: opts?.skip,
});

const RAW_USER_LOGS: RawSessionSpec[] = [
  // 1. 2026-07-20 周一
  {
    date: '2026-07-20',
    name: '周一 · 胸部训练 (上斜+推胸+绳索)',
    routineId: 'routine_user_chest',
    durationMin: 55,
    items: [
      {
        exId: 'ex_incline_db_press',
        batches: [
          b(40, 'lb', 12, 2, { t: 'warmup' }),
          b(60, 'lb', 12, 1),
          b(70, 'lb', 12, 2),
          b(80, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 1), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(20, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_cable_chest_fly',
        batches: [b(60, 'lb', 12, 4)],
      },
    ],
  },
  // 2. 2026-07-21 周二
  {
    date: '2026-07-21',
    name: '周二 · 背部综合训练',
    routineId: 'routine_user_back',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_row',
        batches: [
          b(40, 'lb', 12, 1, { t: 'warmup' }),
          b(60, 'lb', 12, 2),
          b(70, 'lb', 12, 3),
        ],
      },
      {
        exId: 'ex_lat_pulldown',
        batches: [b(60, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(80, 'lb', 12, 2), b(90, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [
          b(40, 'lb', 15, 2),
          b(50, 'lb', 12, 3),
          b(45, 'lb', 12, 1, { t: 'drop' }),
        ],
      },
      {
        exId: 'ex_db_deadlift',
        batches: [b(50, 'lb', 15, 4)],
      },
    ],
  },
  // 3. 2026-07-22 周三
  {
    date: '2026-07-22',
    name: '周三 · 肩部专项轰炸',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 62,
    feeling: '哑铃推举 50lb 最后两个力竭，前中后束全面充血',
    items: [
      {
        exId: 'ex_db_shoulder_press',
        note: '最后两个力竭',
        batches: [
          b(30, 'lb', 15, 2, { t: 'warmup' }),
          b(50, 'lb', 12, 2),
          b(50, 'lb', 12, 2, { t: 'failure' }),
        ],
      },
      {
        exId: 'ex_db_front_raise',
        batches: [b(20, 'lb', 15, 6)],
      },
      {
        exId: 'ex_rear_delt_fly',
        batches: [b(30, 'lb', 15, 2), b(40, 'lb', 15, 4)],
      },
      {
        exId: 'ex_db_lateral_raise',
        batches: [b(20, 'lb', 15, 3)],
      },
      {
        exId: 'ex_cable_lateral_raise',
        batches: [b(10, 'lb', 15, 6)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(30, 'lb', 12, 2), b(40, 'lb', 12, 4)],
      },
    ],
  },
  // 4. 2026-07-23 周四
  {
    date: '2026-07-23',
    name: '周四 · 手臂肱三头肌专项',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 50,
    items: [
      {
        exId: 'ex_cable_straight_bar_pushdown',
        batches: [b(40, 'lb', 15, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_overhead_tricep_ext',
        batches: [b(20, 'lb', 12, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_tricep_kickback',
        batches: [b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_tricep_pushdown',
        batches: [b(20, 'lb', 12, 4)],
      },
      {
        exId: 'ex_bench_dips',
        batches: [b(0, 'kg', 12, 4)],
      },
    ],
  },
  // 5. 2026-07-28 周二
  {
    date: '2026-07-28',
    name: '周二 · 胸部训练 (哑铃卧推突破90lb)',
    routineId: 'routine_user_chest',
    durationMin: 56,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(50, 'lb', 12, 1),
          b(60, 'lb', 12, 1),
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 2),
          b(90, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 5)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_cable_chest_fly',
        batches: [b(60, 'lb', 12, 6)],
      },
    ],
  },
  // 6. 2026-07-29 周三
  {
    date: '2026-07-29',
    name: '周三 · 背部高容量训练',
    routineId: 'routine_user_back',
    durationMin: 65,
    items: [
      {
        exId: 'ex_cable_lat_pulldown',
        batches: [b(70, 'lb', 12, 2), b(90, 'lb', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(90, 'lb', 12, 2), b(100, 'lb', 12, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(40, 'lb', 15, 2), b(50, 'lb', 15, 4)],
      },
      {
        exId: 'ex_db_deadlift',
        batches: [b(50, 'lb', 15, 4)],
      },
    ],
  },
  // 7. 2026-07-30 周四
  {
    date: '2026-07-30',
    name: '周四 · 肩部雕刻训练',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 55,
    items: [
      {
        exId: 'ex_db_shoulder_press',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 15, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(30, 'lb', 12, 1), b(40, 'lb', 12, 5)],
      },
      {
        exId: 'ex_db_front_raise',
        batches: [b(20, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_lateral_raise',
        batches: [b(10, 'lb', 15, 6)],
      },
      {
        exId: 'ex_rear_delt_fly',
        batches: [b(30, 'lb', 15, 2), b(40, 'lb', 15, 4)],
      },
    ],
  },
  // 8. 2026-07-31 周五
  {
    date: '2026-07-31',
    name: '周五 · 三头肌专项强化',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 52,
    items: [
      {
        exId: 'ex_db_overhead_tricep_ext',
        batches: [b(25, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_tricep_kickback',
        batches: [b(30, 'lb', 12, 2), b(40, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_straight_bar_pushdown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_tricep_pushdown',
        batches: [b(20, 'lb', 12, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_bench_dips',
        batches: [b(0, 'kg', 12, 4)],
      },
    ],
  },
  // 9. 2026-08-03 周一
  {
    date: '2026-08-03',
    name: '周一 · 臀腿综合训练',
    routineId: 'routine_user_legs',
    durationMin: 58,
    items: [
      {
        exId: 'ex_wide_db_squat',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_rdl',
        batches: [b(60, 'lb', 15, 6)],
      },
      {
        exId: 'ex_wide_leg_press',
        batches: [b(65, 'kg', 12, 2), b(75, 'kg', 15, 4)],
      },
      {
        exId: 'ex_leg_extension',
        batches: [b(15, 'kg', 12, 6)],
      },
      {
        exId: 'ex_cable_hip_abduction',
        note: '未做',
        batches: [
          b(10, 'lb', 12, 2, { skip: true }),
          b(15, 'lb', 12, 4, { skip: true }),
        ],
      },
    ],
  },
  // 10. 2026-08-04 周二
  {
    date: '2026-08-04',
    name: '周二 · 上斜胸与蝴蝶机专项',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_incline_db_press',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_close_grip_bb_press',
        batches: [b(20, 'lb', 12, 4)],
      },
      {
        exId: 'ex_butterfly_pec_fly',
        batches: [
          b(15, 'kg', 12, 2),
          b(20, 'kg', 12, 1),
          b(25, 'kg', 12, 4),
        ],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
    ],
  },
  // 11. 2026-08-05 周三
  {
    date: '2026-08-05',
    name: '周三 · 背部宽度与厚度训练',
    routineId: 'routine_user_back',
    durationMin: 60,
    items: [
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 4), b(30, 'kg', 12, 2)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(90, 'lb', 12, 2), b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_lat_pulldown',
        batches: [b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [
          b(40, 'lb', 15, 1),
          b(50, 'lb', 15, 1),
          b(60, 'lb', 12, 4),
        ],
      },
      {
        exId: 'ex_db_row',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_deadlift',
        note: '未做',
        batches: [b(50, 'lb', 15, 4, { skip: true })],
      },
    ],
  },
  // 12. 2026-08-06 周四
  {
    date: '2026-08-06',
    name: '周四 · 肩部推举与飞鸟训练',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 55,
    items: [
      {
        exId: 'ex_db_shoulder_press',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 1), b(60, 'lb', 12, 3)],
      },
      {
        exId: 'ex_rear_delt_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_lateral_raise',
        batches: [b(20, 'lb', 12, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_front_raise',
        batches: [b(20, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 12, 6)],
      },
    ],
  },
  // 13. 2026-08-10 周一
  {
    date: '2026-08-10',
    name: '周一 · 腿日 (RDL突破70lb)',
    routineId: 'routine_user_legs',
    durationMin: 50,
    items: [
      {
        exId: 'ex_db_squat',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_rdl',
        batches: [b(50, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_leg_extension',
        batches: [b(15, 'kg', 12, 6)],
      },
      {
        exId: 'ex_wide_leg_press',
        note: '未做',
        batches: [
          b(65, 'kg', 12, 2, { skip: true }),
          b(75, 'kg', 15, 4, { skip: true }),
        ],
      },
    ],
  },
  // 14. 2026-08-11 周二
  {
    date: '2026-08-11',
    name: '周二 · 胸部训练 (绳索夹胸加量)',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(60, 'lb', 12, 1),
          b(70, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(80, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_close_grip_db_press',
        batches: [b(40, 'lb', 12, 5)],
      },
      {
        exId: 'ex_cable_chest_fly',
        batches: [b(60, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
    ],
  },
  // 15. 2026-08-17 周一
  {
    date: '2026-08-17',
    name: '周一 · 腿日 (新增箭步蹲与深蹲跳)',
    routineId: 'routine_user_legs',
    durationMin: 62,
    items: [
      {
        exId: 'ex_db_squat',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_rdl',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_lunge',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_narrow_jump_squat',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_wide_leg_press',
        batches: [b(65, 'kg', 12, 2), b(75, 'kg', 15, 4)],
      },
      {
        exId: 'ex_leg_extension',
        note: '未做',
        batches: [b(15, 'kg', 12, 6, { skip: true })],
      },
    ],
  },
  // 16. 2026-08-18 周二
  {
    date: '2026-08-18',
    name: '周二 · 上斜胸与器械推胸突破40kg',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_incline_db_press',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 2), b(80, 'lb', 12, 2)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 2), b(60, 'lb', 12, 2)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(30, 'kg', 12, 2), b(40, 'kg', 12, 4)],
      },
      {
        exId: 'ex_butterfly_pec_fly',
        batches: [b(20, 'kg', 12, 1), b(25, 'kg', 12, 5)],
      },
      {
        exId: 'ex_incline_close_grip_bb_press',
        batches: [b(20, 'lb', 12, 4)],
      },
    ],
  },
  // 17. 2026-08-19 周三
  {
    date: '2026-08-19',
    name: '周三 · 背部训练 (解锁弹力带辅助引体)',
    routineId: 'routine_user_back',
    durationMin: 65,
    items: [
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(90, 'lb', 12, 1), b(100, 'lb', 12, 1), b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 4), b(30, 'kg', 12, 2)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_cable_lat_pulldown',
        batches: [b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_deadlift',
        note: '未做',
        batches: [b(50, 'lb', 15, 4, { skip: true })],
      },
    ],
  },
  // 18. 2026-09-01 周二
  {
    date: '2026-09-01',
    name: '周二 · 胸部综合训练',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(60, 'lb', 12, 1),
          b(70, 'lb', 12, 1),
          b(90, 'lb', 12, 3),
          b(80, 'lb', 12, 1),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 6)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 5)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 3), b(30, 'kg', 12, 3)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(30, 'kg', 12, 2), b(35, 'kg', 12, 4)],
      },
    ],
  },
  // 19. 2026-09-03 周四
  {
    date: '2026-09-03',
    name: '周四 · 背部与后束面拉训练',
    routineId: 'routine_user_back',
    durationMin: 64,
    items: [
      {
        exId: 'ex_db_row',
        batches: [b(70, 'lb', 12, 4), b(80, 'lb', 12, 2)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(100, 'lb', 12, 2), b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        note: '30kg×12×2 未做',
        batches: [b(25, 'kg', 12, 4), b(30, 'kg', 12, 2, { skip: true })],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_lat_pulldown',
        note: '未做',
        batches: [b(110, 'lb', 12, 4, { skip: true })],
      },
      {
        exId: 'ex_db_deadlift',
        note: '未做',
        batches: [b(50, 'lb', 15, 4, { skip: true })],
      },
    ],
  },
  // 20. 2026-09-05 周五
  {
    date: '2026-09-05',
    name: '周五 · 肩部与三头联合训练',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_shoulder_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_overhead_tricep_ext',
        batches: [b(25, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_front_raise',
        batches: [b(20, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_bench_dips',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_rear_delt_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_straight_bar_pushdown',
        batches: [b(50, 'lb', 15, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_tricep_kickback',
        note: '未做',
        batches: [
          b(30, 'lb', 12, 2, { skip: true }),
          b(40, 'lb', 12, 4, { skip: true }),
        ],
      },
      {
        exId: 'ex_cable_tricep_pushdown',
        note: '未做',
        batches: [
          b(20, 'lb', 12, 2, { skip: true }),
          b(30, 'lb', 12, 4, { skip: true }),
        ],
      },
    ],
  },
  // 21. 2026-09-08 周二
  {
    date: '2026-09-08',
    name: '周二 · 胸部训练 (飞鸟60lb+推胸40kg)',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 1), b(90, 'lb', 12, 3)],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(40, 'kg', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 6)],
      },
    ],
  },
  // 22. 2026-09-09 周三
  {
    date: '2026-09-09',
    name: '周三 · 背部与后束强化',
    routineId: 'routine_user_back',
    durationMin: 62,
    feeling: '哑铃俯身划船 80lb×4组下次保持，有点勉强',
    items: [
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_db_row',
        note: '下次保持，有点勉强',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(100, 'lb', 12, 2), b(110, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 1), b(60, 'lb', 15, 5)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 4), b(30, 'kg', 12, 2)],
      },
    ],
  },
  // 23. 2026-09-10 周四
  {
    date: '2026-09-10',
    name: '周四 · 肩臂联合全套通关 (推举70lb/直杆80lb)',
    routineId: 'routine_user_shoulders_arms',
    durationMin: 70,
    items: [
      {
        exId: 'ex_db_shoulder_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 2), b(70, 'lb', 12, 2)],
      },
      {
        exId: 'ex_db_overhead_tricep_ext',
        batches: [b(25, 'lb', 15, 2), b(30, 'lb', 12, 2), b(35, 'lb', 12, 2)],
      },
      {
        exId: 'ex_db_front_raise',
        batches: [b(20, 'lb', 15, 2), b(30, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_straight_bar_pushdown',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 1), b(80, 'lb', 12, 3)],
      },
      {
        exId: 'ex_rear_delt_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_cable_tricep_pushdown',
        batches: [b(20, 'lb', 12, 1), b(30, 'lb', 12, 2), b(40, 'lb', 12, 2)],
      },
      {
        exId: 'ex_bench_dips',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_db_tricep_kickback',
        batches: [b(30, 'lb', 12, 2), b(40, 'lb', 12, 4)],
      },
    ],
  },
  // 24. 2026-09-14 周一
  {
    date: '2026-09-14',
    name: '周一 · 臀腿完整6动作通关 (箭步蹲60lb)',
    routineId: 'routine_user_legs',
    durationMin: 65,
    items: [
      {
        exId: 'ex_db_squat',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_rdl',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_lunge',
        batches: [b(40, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_narrow_jump_squat',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_leg_extension',
        batches: [b(15, 'kg', 12, 2)],
      },
      {
        exId: 'ex_wide_leg_press',
        batches: [b(65, 'kg', 12, 2), b(75, 'kg', 15, 4)],
      },
    ],
  },
  // 25. 2026-09-16 周三
  {
    date: '2026-09-16',
    name: '周三 · 胸部训练 (器械推胸突破45kg)',
    routineId: 'routine_user_chest',
    durationMin: 60,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [b(70, 'lb', 12, 1), b(80, 'lb', 12, 1), b(90, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(45, 'kg', 12, 4)],
      },
    ],
  },
  // 26. 2026-09-17 周四
  {
    date: '2026-09-17',
    name: '周四 · 背部训练 (坐姿划船120lb)',
    routineId: 'routine_user_back',
    durationMin: 63,
    feeling: '器械宽距高位下拉 30kg 2组改 25kg 了 -…-；俯身划船 80lb 下次保持',
    items: [
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(110, 'lb', 12, 4), b(120, 'lb', 12, 2)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 1), b(60, 'lb', 15, 5)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        note: '30kg×12×0（2 改 25 了 -…-）',
        batches: [b(25, 'kg', 12, 6)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 12, 1), b(50, 'lb', 12, 5)],
      },
      {
        exId: 'ex_db_row',
        note: '下次保持，有点勉强',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
    ],
  },
  // 27. 2026-09-21 周一
  {
    date: '2026-09-21',
    name: '周一 · 胸部训练 (哑铃卧推突破100lb!)',
    routineId: 'routine_user_chest',
    durationMin: 52,
    feeling: '哑铃卧推成功推起 100lb×12×2！',
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(60, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        note: '未做',
        batches: [
          b(25, 'kg', 12, 2, { skip: true }),
          b(30, 'kg', 12, 4, { skip: true }),
        ],
      },
      {
        exId: 'ex_machine_chest_press',
        note: '未做',
        batches: [
          b(35, 'kg', 12, 2, { skip: true }),
          b(45, 'kg', 12, 4, { skip: true }),
        ],
      },
    ],
  },
  // 28. 2026-09-22 周二
  {
    date: '2026-09-22',
    name: '周二 · 背部强化训练',
    routineId: 'routine_user_back',
    durationMin: 62,
    feeling: '宽距高位下拉 30kg 稳步完成 3 组，俯身划船 80lb 下次保持',
    items: [
      {
        exId: 'ex_db_row',
        note: '下次保持，有点勉强',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 1), b(60, 'lb', 15, 5)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(110, 'lb', 12, 4), b(120, 'lb', 12, 2)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 15, 1), b(50, 'lb', 15, 5)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 3), b(30, 'kg', 12, 3)],
      },
    ],
  },
  // 29. 2026-10-08 周四
  {
    date: '2026-10-08',
    name: '周四 · 节后恢复胸部训练',
    routineId: 'routine_user_chest',
    durationMin: 48,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(45, 'kg', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        note: '未做',
        batches: [
          b(50, 'lb', 12, 2, { skip: true }),
          b(60, 'lb', 12, 4, { skip: true }),
        ],
      },
      {
        exId: 'ex_incline_db_fly',
        note: '未做',
        batches: [
          b(40, 'lb', 12, 2, { skip: true }),
          b(50, 'lb', 12, 4, { skip: true }),
        ],
      },
      {
        exId: 'ex_pec_deck_fly',
        note: '未做',
        batches: [
          b(25, 'kg', 12, 2, { skip: true }),
          b(30, 'kg', 12, 4, { skip: true }),
        ],
      },
    ],
  },
  // 30. 2026-10-09 周五
  {
    date: '2026-10-09',
    name: '周五 · 背部强化 (坐姿划船120lb×4组)',
    routineId: 'routine_user_back',
    durationMin: 58,
    items: [
      {
        exId: 'ex_db_row',
        note: '下次保持，有点勉强',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 12, 3), b(30, 'kg', 12, 3)],
      },
      {
        exId: 'ex_seated_cable_row',
        batches: [b(110, 'lb', 12, 2), b(120, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(40, 'lb', 15, 2), b(50, 'lb', 15, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        note: '未做',
        batches: [b(0, 'kg', 12, 4, { skip: true })],
      },
    ],
  },
  // 31. 2026-10-15 周四
  {
    date: '2026-10-15',
    name: '周四 · 胸部自由重量训练',
    routineId: 'routine_user_chest',
    durationMin: 56,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        note: '未做',
        batches: [
          b(35, 'kg', 12, 4, { skip: true }),
          b(45, 'kg', 12, 4, { skip: true }),
        ],
      },
      {
        exId: 'ex_pec_deck_fly',
        note: '未做',
        batches: [
          b(25, 'kg', 12, 4, { skip: true }),
          b(30, 'kg', 12, 4, { skip: true }),
        ],
      },
    ],
  },
  // 32. 2026-10-16 周五
  {
    date: '2026-10-16',
    name: '周五 · 背部进阶 (宽距高位下拉变轻松了呢！)',
    routineId: 'routine_user_back',
    durationMin: 64,
    feeling: '器械宽距高位下拉变轻松了呢！绳索面拉下次可以加重量（下次+）',
    items: [
      {
        exId: 'ex_seated_cable_row',
        batches: [b(110, 'lb', 12, 2), b(120, 'lb', 12, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        note: '下次+',
        batches: [b(40, 'lb', 15, 2), b(50, 'lb', 15, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        note: '变轻松了呢！',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
    ],
  },
  // 33. 2026-10-19 周一
  {
    date: '2026-10-19',
    name: '周一 · 腿日 (哑铃深蹲70lb×6组加量)',
    routineId: 'routine_user_legs',
    durationMin: 64,
    feeling: '哑铃深蹲 70lb 正式组加量完成 6 组！',
    items: [
      {
        exId: 'ex_db_squat',
        batches: [b(0, 'lb', 12, 2, { t: 'warmup' }), b(70, 'lb', 12, 6)],
      },
      {
        exId: 'ex_db_rdl',
        batches: [b(60, 'lb', 12, 2), b(70, 'lb', 12, 4)],
      },
      {
        exId: 'ex_db_lunge',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_narrow_jump_squat',
        batches: [b(0, 'kg', 12, 4)],
      },
      {
        exId: 'ex_leg_extension',
        batches: [b(15, 'kg', 12, 2)],
      },
      {
        exId: 'ex_wide_leg_press',
        note: '未做',
        batches: [
          b(65, 'kg', 12, 2, { skip: true }),
          b(75, 'kg', 15, 4, { skip: true }),
        ],
      },
    ],
  },
  // 34. 2026-10-20 周二
  {
    date: '2026-10-20',
    name: '周二 · 胸部6动作全满贯通关',
    routineId: 'routine_user_chest',
    durationMin: 68,
    feeling: '平胸 + 器械 + 上斜 6 个动作共 36 组全部高质量完成！',
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(45, 'kg', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
    ],
  },
  // 35. 2026-10-22 周四
  {
    date: '2026-10-22',
    name: '周四 · 背部突破 (坐姿划船130lb & 面拉60lb)',
    routineId: 'routine_user_back',
    durationMin: 65,
    feeling: '器械坐姿划船突破 130lb×12×4，绳索面拉上 60lb，器械宽距高位下拉变轻松了呢！',
    items: [
      {
        exId: 'ex_seated_cable_row',
        batches: [b(120, 'lb', 12, 2), b(130, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        note: '变轻松了呢！',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
    ],
  },
  // 36. 2026-10-26 周一
  {
    date: '2026-10-26',
    name: '周一 · 胸部6动作全满贯巩固',
    routineId: 'routine_user_chest',
    durationMin: 66,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(45, 'kg', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
    ],
  },
  // 37. 2026-10-27 周二
  {
    date: '2026-10-27',
    name: '周二 · 背部高容量稳定输出',
    routineId: 'routine_user_back',
    durationMin: 64,
    feeling: '器械宽距高位下拉变轻松了呢！准备冲击 35kg',
    items: [
      {
        exId: 'ex_seated_cable_row',
        batches: [b(120, 'lb', 12, 2), b(130, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        note: '变轻松了呢！',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
    ],
  },
  // 38. 2026-10-29 周四
  {
    date: '2026-10-29',
    name: '周四 · 胸部6动作全满贯训练',
    routineId: 'routine_user_chest',
    durationMin: 65,
    items: [
      {
        exId: 'ex_db_bench_press',
        batches: [
          b(70, 'lb', 12, 1),
          b(80, 'lb', 12, 1),
          b(90, 'lb', 12, 2),
          b(100, 'lb', 12, 2),
        ],
      },
      {
        exId: 'ex_db_fly',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_machine_chest_press',
        batches: [b(35, 'kg', 12, 2), b(45, 'kg', 12, 4)],
      },
      {
        exId: 'ex_pec_deck_fly',
        batches: [b(25, 'kg', 12, 2), b(30, 'kg', 12, 4)],
      },
      {
        exId: 'ex_incline_db_press',
        batches: [b(50, 'lb', 12, 2), b(60, 'lb', 12, 4)],
      },
      {
        exId: 'ex_incline_db_fly',
        batches: [b(40, 'lb', 12, 2), b(50, 'lb', 12, 4)],
      },
    ],
  },
  // 39. 2026-10-30 周五
  {
    date: '2026-10-30',
    name: '周五 · 背部进阶 (宽距高位下拉突破35kg!)',
    routineId: 'routine_user_back',
    durationMin: 66,
    feeling: '器械宽距高位下拉成功进阶至 25kg×15×2 + 35kg×12×4！',
    items: [
      {
        exId: 'ex_seated_cable_row',
        batches: [b(120, 'lb', 12, 2), b(130, 'lb', 12, 4)],
      },
      {
        exId: 'ex_straight_arm_pulldown',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_db_row',
        batches: [b(70, 'lb', 12, 2), b(80, 'lb', 12, 4)],
      },
      {
        exId: 'ex_face_pull',
        batches: [b(50, 'lb', 15, 2), b(60, 'lb', 15, 4)],
      },
      {
        exId: 'ex_wide_lat_pulldown',
        batches: [b(25, 'kg', 15, 2), b(35, 'kg', 12, 4)],
      },
      {
        exId: 'ex_band_pull_up',
        batches: [b(0, 'kg', 12, 4)],
      },
    ],
  },
];

function buildUserHistoryData(): {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
} {
  const sessions: WorkoutSession[] = [];
  const sets: WorkoutSet[] = [];
  const best1RMByExercise: Record<string, number> = {};

  RAW_USER_LOGS.forEach((raw, sIdx) => {
    const sessionId = `ws_real_${raw.date.replace(/-/g, '')}_${sIdx + 1}`;
    const startTime = new Date(`${raw.date}T19:00:00+08:00`).getTime();
    const durationSeconds = raw.durationMin * 60;
    const endTime = startTime + durationSeconds * 1000;

    const exerciseOrder: string[] = [];
    const exerciseNotes: Record<string, string> = {};
    const currentSessionSets: WorkoutSet[] = [];

    raw.items.forEach((item) => {
      if (!exerciseOrder.includes(item.exId)) {
        exerciseOrder.push(item.exId);
      }
      if (item.note) {
        exerciseNotes[item.exId] = item.note;
      }

      let orderInEx = 1;
      item.batches.forEach((batch) => {
        for (let i = 0; i < batch.c; i++) {
          const isSkipped = Boolean(batch.skip);
          const isCompleted = !isSkipped;
          const est1RM = isCompleted
            ? estimate1RMKg(batch.w, batch.r, batch.u)
            : 0;
          let isPR = false;

          if (isCompleted && batch.w > 0) {
            const prevBest = best1RMByExercise[item.exId] || 0;
            if (est1RM > prevBest + 0.05) {
              isPR = prevBest > 0; // 首次记录作为基准，后续突破标记为 PR
              best1RMByExercise[item.exId] = est1RM;
            }
          }

          const setObj: WorkoutSet = {
            id: `set_${sessionId}_${item.exId}_${orderInEx}`,
            sessionId,
            exerciseId: item.exId,
            setOrder: orderInEx,
            setType: batch.t || 'normal',
            weight: batch.w,
            unit: batch.u,
            reps: batch.r,
            isCompleted,
            isSkipped,
            isPR,
            completedAt: isCompleted
              ? startTime + orderInEx * 90 * 1000
              : undefined,
          };

          currentSessionSets.push(setObj);
          sets.push(setObj);
          orderInEx++;
        }
      });
    });

    const totalVolumeKg = calculateSessionVolumeKg(currentSessionSets);

    sessions.push({
      id: sessionId,
      name: raw.name,
      routineId: raw.routineId,
      startTime,
      endTime,
      durationSeconds,
      totalVolumeKg,
      feelingNotes: raw.feeling,
      exerciseNotes:
        Object.keys(exerciseNotes).length > 0 ? exerciseNotes : undefined,
      exerciseOrder,
      isFinished: true,
      createdAt: startTime,
    });
  });

  return { sessions, sets };
}

export function buildSampleWorkoutData(): {
  sessions: WorkoutSession[];
  sets: WorkoutSet[];
} {
  return buildUserHistoryData();
}
