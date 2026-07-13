/**
 * 将十六进制颜色转换为带透明度的 rgba 格式
 * @param hex 十六进制颜色，如 "#eff6ff"
 * @param opacity 透明度百分比，0-100
 * @returns rgba 格式的颜色字符串
 */
export function applyOpacity(hex: string, opacity: number): string {
  // 移除 # 号
  const cleanHex = hex.replace('#', '')
  
  // 解析 RGB 分量
  const r = parseInt(cleanHex.slice(0, 2), 16)
  const g = parseInt(cleanHex.slice(2, 4), 16)
  const b = parseInt(cleanHex.slice(4, 6), 16)
  
  // 计算透明度（0-1）
  const alpha = opacity / 100
  
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

/**
 * 根据重要程度返回背景色
 * @param importance 重要程度：'low' | 'medium' | 'high'
 * @returns 背景色十六进制值
 */
export function getImportanceColor(importance: 'low' | 'medium' | 'high'): string {
  switch (importance) {
    case 'high':
      return '#fecaca' // 淡红
    case 'medium':
      return '#fed7aa' // 淡橙
    case 'low':
      return '#f3f4f6' // 淡灰
    default:
      return '#f3f4f6'
  }
}

/**
 * 根据重要程度返回字体颜色
 * @param importance 重要程度：'low' | 'medium' | 'high'
 * @returns 字体颜色十六进制值
 */
export function getImportanceTextColor(importance: 'low' | 'medium' | 'high'): string {
  switch (importance) {
    case 'high':
      return '#991b1b'
    case 'medium':
      return '#9a3412'
    case 'low':
    default:
      return '#1f2937'
  }
}
