/**
 * 将时间字符串格式化为 HHMM 格式（用于排序）
 * @param time 时间字符串，如 "9:30"、"0930"、"9" 等
 * @returns 格式化后的字符串，如 "0930"
 */
export function formatTimeForSort(time: string): string {
  if (!time) return '0000'
  // 如果已经包含冒号，解析并格式化
  if (time.includes(':')) {
    const [h, m] = time.split(':')
    return `${(h || '0').padStart(2, '0')}${(m || '0').padStart(2, '0')}`
  }
  // 纯数字格式，补齐到 4 位
  const padded = time.padStart(4, '0')
  return padded.slice(0, 4)
}
