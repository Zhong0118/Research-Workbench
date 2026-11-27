/**
 * 「阶段」的统一叫法：名词只用「阶段」（不再混用「里程碑」），编号写作「阶段1」。
 * 标题里用户自己写的「阶段一：」前缀在展示时去掉，避免出现「阶段1 阶段一：…」。
 */
export const phaseName = (title: string) => title.replace(/^阶段[一二三四五六七八九十\d]+\s*[：:]\s*/, '');
export const phaseCode = (idx: number) => `阶段${idx + 1}`;
