/**
 * OA 个人日志 API 封装
 * 同步日程到 OA 系统「个人日志」模块
 * 通过 IPC 调用主进程，使用 Node.js https 模块绕过 Chromium 证书验证
 */

// OA 关键字对照表（代码内部参考，用户界面不显示选择）
export const OA_KEYWORDS = [
  { code: 'ty_rcgz', name: '日常工作', type: 1 },
  { code: 'ty_dy', name: '调研', type: 1 },
  { code: 'ty_qxj', name: '请休假', type: 1 }
]

export interface OASyncResult {
  flag: number
  message: string
  data: any
}

export interface OASyncParams {
  apiUrl: string       // OA API 地址（从设置中读取）
  beginTime: string    // "2026-07-18 09:00"
  endTime: string      // "2026-07-18 09:30"
  content: string      // 日志内容（日程标题）
  commonKey: string[]  // 关键字代码数组
  token: string        // Bearer Token
  participant: string
  participantCode: string
  userName: string
  unitName: string
}

/**
 * 保存个人日志到 OA
 * 通过 IPC 调用主进程，使用 Node.js https 模块绕过 Chromium 证书验证
 */
export async function savePersonalLog(params: OASyncParams): Promise<OASyncResult> {
  if (!params.apiUrl || !params.apiUrl.trim()) {
    throw new Error('OA API 地址未配置，请在设置中填写')
  }

  // 通过 IPC 调用主进程的 OA API 代理
  if (window.api?.savePersonalLog) {
    return await window.api.savePersonalLog(params)
  }

  throw new Error('OA API 代理不可用')
}

/**
 * 验证时间是否在 OA 允许范围内（过去 7 天 ~ 未来不限）
 * 桌面端不阻止保存，仅在同步时检测
 */
export function isValidOATime(dateStr: string): boolean {
  const target = new Date(dateStr)
  const now = new Date()
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)

  target.setHours(0, 0, 0, 0)
  sevenDaysAgo.setHours(0, 0, 0, 0)
  now.setHours(0, 0, 0, 0)

  return target >= sevenDaysAgo
}
