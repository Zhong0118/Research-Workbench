import type { MotifKey, SoundMode } from './types';

/**
 * 主题语汇。功能性标签保持一眼能懂（数字就在旁边），只在动词、引导语与反馈里体现主题气质。
 */
export interface MotifCopy {
  key: MotifKey;
  name: string;
  english: string;
  /** 设置页主题卡说明 */
  subtitle: string;
  /** 首页意境态的一句引导 */
  kicker: string;
  /** 首页三项摘要的标签 */
  statHours: string;
  statDeliverables: string;
  statStreak: string;
  /** 状态栏「完成 x/y」里的动词 */
  statusVerb: string;
  /** 复盘页「今日完成」 */
  progressVerb: string;
  /** 今日小结卡标题 */
  artifactTitle: string;
  /** 全屏专注层标签 */
  chamberKicker: string;
  /** 完成任务时的主题化反馈 */
  completeToast: string;
  /** 意境态 → 推进态按钮 */
  expandLabel: string;
  /** 推进态 → 意境态按钮 */
  calmLabel: string;
  /** 该主题推荐的白噪音 */
  defaultSound: Exclude<SoundMode, 'off'>;
  /** 推荐外观：星轨深色优先 */
  preferredAppearance: 'light' | 'dark';
  /** 托盘菜单 */
  tray: { show: string; hyperfocus: string; review: string; quit: string; tooltip: string };
  /** 导出小结卡底部签名 */
  exportFooter: string;
  exportTagline: string;
}

export const MOTIFS: Record<MotifKey, MotifCopy> = {
  sandglass: {
    key: 'sandglass',
    name: '流沙',
    english: 'Sandglass',
    subtitle: '暖砂纸感 · 落沙沉降 · 宋体标题',
    kicker: '沉 下 来 ， 一 粒 一 粒 落 定',
    statHours: '今日沉淀',
    statDeliverables: '临近交付',
    statStreak: '连续落沙',
    statusVerb: '落定',
    progressVerb: '今日落定',
    artifactTitle: '今日沙层',
    chamberKicker: '沙 正 在 落',
    completeToast: '落定一粒，已计入今日沉淀',
    expandLabel: '推进视图',
    calmLabel: '意境',
    defaultSound: 'sand',
    preferredAppearance: 'light',
    tray: {
      show: '打开流沙工作台',
      hyperfocus: '进入沉浸专注',
      review: '查看今日沙层',
      quit: '退出流沙',
      tooltip: '流沙 · Sandglass',
    },
    exportFooter: 'SANDGLASS · 本地生成',
    exportTagline: '每一次专注，都在为长期目标叠上一层真实的沙。',
  },
  tide: {
    key: 'tide',
    name: '潮汐',
    english: 'Tide',
    subtitle: '海玻璃青 · 呼吸水波 · 圆体',
    kicker: '让注意力随潮水回流',
    statHours: '今日水位',
    statDeliverables: '涨潮交付',
    statStreak: '连续潮汐',
    statusVerb: '回流',
    progressVerb: '今日回流',
    artifactTitle: '今日潮汐记录',
    chamberKicker: '潮 水 正 在 上 涨',
    completeToast: '一圈涟漪，今日水位上涨',
    expandLabel: '推进视图',
    calmLabel: '回到水面',
    defaultSound: 'rain',
    preferredAppearance: 'light',
    tray: {
      show: '打开潮汐工作台',
      hyperfocus: '潜入专注',
      review: '查看今日潮汐记录',
      quit: '退出潮汐',
      tooltip: '潮汐 · Tide',
    },
    exportFooter: 'TIDE · 本地生成',
    exportTagline: '专注像潮水，一次次回流，水位就慢慢涨上来。',
  },
  meridian: {
    key: 'meridian',
    name: '星轨',
    english: 'Meridian',
    subtitle: '夜空靛 · 卫星即项目 · 等宽刻度',
    kicker: 'CALIBRATE · 回到当前相位',
    statHours: '今日航程',
    statDeliverables: '近地交付',
    statStreak: '连续周天',
    statusVerb: '入轨',
    progressVerb: '今日入轨',
    artifactTitle: '今日航迹',
    chamberKicker: 'ON ORBIT',
    completeToast: '卫星点亮，已入轨',
    expandLabel: '推进视图',
    calmLabel: '星图',
    defaultSound: 'deep',
    preferredAppearance: 'dark',
    tray: {
      show: '打开星轨工作台',
      hyperfocus: '进入轨道专注',
      review: '查看今日航迹',
      quit: '退出星轨',
      tooltip: '星轨 · Meridian',
    },
    exportFooter: 'MERIDIAN · LOCAL BUILD',
    exportTagline: '每一个项目都是一颗卫星，稳定的投入让它保持在轨。',
  },
};

export const MOTIF_LIST: MotifCopy[] = [MOTIFS.sandglass, MOTIFS.tide, MOTIFS.meridian];
