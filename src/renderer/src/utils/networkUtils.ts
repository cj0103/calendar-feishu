/**
 * 网络状态检测工具
 * 
 * 提供网络连接状态的实时检测
 */

/**
 * 检测当前是否联网
 * @returns true 表示联网，false 表示未联网
 */
export function isOnline(): boolean {
  return navigator.onLine
}
