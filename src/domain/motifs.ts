import type { MotifKey } from './types';

export interface MotifCopy {
  key: MotifKey;
  name: string;
  english: string;
  subtitle: string;
  todayTitle: string;
  telemetryTitle: string;
  chamberKicker: string;
  completeCta: string;
  progressVerb: string;
  streakLabel: string;
  artifactTitle: string;
  statusVerb: string;
}

export const MOTIFS: Record<MotifKey, MotifCopy> = {
  sandglass: {
    key: 'sandglass',
    name: '流沙',
    english: 'Sandglass',
    subtitle: '细沙流动与时间记录',
    todayTitle: '今天',
    telemetryTitle: '统计与复盘',
    chamberKicker: '专注中',
    completeCta: '完成任务',
    progressVerb: '今日完成',
    streakLabel: '连续记录',
    artifactTitle: '今日小结',
    statusVerb: '完成',
  },
  tide: {
    key: 'tide',
    name: '潮汐',
    english: 'Tide',
    subtitle: '水波节律与清蓝配色',
    todayTitle: '今天',
    telemetryTitle: '统计与复盘',
    chamberKicker: '专注中',
    completeCta: '完成任务',
    progressVerb: '今日完成',
    streakLabel: '连续记录',
    artifactTitle: '今日小结',
    statusVerb: '完成',
  },
  meridian: {
    key: 'meridian',
    name: '星轨',
    english: 'Meridian',
    subtitle: '轨道动效与靛蓝配色',
    todayTitle: '今天',
    telemetryTitle: '统计与复盘',
    chamberKicker: '专注中',
    completeCta: '完成任务',
    progressVerb: '今日完成',
    streakLabel: '连续记录',
    artifactTitle: '今日小结',
    statusVerb: '完成',
  },
};

export const MOTIF_LIST: MotifCopy[] = [MOTIFS.sandglass, MOTIFS.tide, MOTIFS.meridian];
