export interface CalendarEvent {
  id: string
  date: string
  time: string
  title: string
  location: string
  importance: 'high' | 'medium' | 'low'
  participants?: string[]
  description?: string
  
  // 飞书同步字段
  feishuEventId?: string      // 飞书日程 ID（用于判断创建还是更新）
  endTime?: string            // 结束时间（ISO 格式）
  lastSyncTime?: number       // 最后同步时间戳（用于冲突判断）

  // OA 同步字段
  oaSynced?: boolean          // OA 同步状态
  oaSyncTime?: number         // OA 同步时间戳
  skipSync?: boolean          // 不同步日历（仅本地保存）
}

/**
 * 飞书日历信息接口
 */
export interface FeishuCalendar {
  calendar_id: string
  summary: string
  description?: string
  permissions?: 'private' | 'show_only_free_busy' | 'public'
  color?: number
  type?: string
  is_deleted?: boolean
  is_third_party?: boolean
  role?: 'owner' | 'writer' | 'reader'
  summary_alias?: string
}

/**
 * 应用设置接口
 */
export interface Settings {
  // 窗口设置
  windowOpacity: number
  windowWidth: number
  windowHeight: number
  windowX: number
  windowY: number
  
  // 背景颜色
  workdayColor: string
  weekendColor: string
  otherMonthColor: string
  
  // 日历文字设置
  calendarColor: string        // 日历文字颜色
  calendarFontSize: number     // 日历文字大小（px）
  calendarFontFamily: string   // 日历文字字体
  
  // 导航栏设置
  headerTextColor: string      // 顶部月份文字颜色
  headerTextSize: number       // 顶部月份文字大小
  headerTextFont: string       // 顶部月份字体
  navButtonColor: string       // 导航按钮颜色（上月/下月箭头）
  todayButtonColor: string     // 今日按钮文字颜色
  todayButtonBgColor: string   // 今日按钮背景颜色
  weekDayTextColor: string     // 星期标题文字颜色
  weekDayTextSize: number      // 星期标题文字大小
  
  // 开机自启动设置
  autoLaunch?: boolean         // 是否开机自启动
  launchHidden?: boolean       // 自启动时是否隐藏窗口
  
  // 同步设置
  syncTime?: string            // 定时同步时间（格式 "HH:MM"，默认 "12:00"）

  // OA 同步设置
  enableOASync?: boolean       // OA 同步功能开关（默认 false）
  oaToken?: string             // OA Token
  oaUserName?: string          // 用户名（脱敏：YOUR_NAME）
  oaParticipantCode?: string   // 参与人编码（脱敏：YOUR_CODE）
  oaUnitName?: string          // 单位名称（脱敏：YOUR_UNIT）
  oaLoginUrl?: string          // OA 登录页面 URL
  oaApiUrl?: string            // OA API 地址（用户自行配置）
}

/**
 * 附件类型
 */
export type AttachmentType = 'document' | 'image' | 'link' | 'other'

/**
 * 附件接口
 */
export interface Attachment {
  path: string
  name: string
  type: AttachmentType
}

/**
 * 导出事件接口
 */
export interface ExportEvent {
  id: string
  dateTime: {
    date: string
    startTime: string
    endTime: string
  }
  basicInfo: {
    title: string
    location?: string
    importance: 'high' | 'medium' | 'low'
  }
  content: {
    description: string
    attachments: Attachment[]
    rawDescription: string
  }
  syncInfo: {
    source: 'local' | 'feishu'
    feishuEventId?: string
  }
}

export interface LongTermReminder {
  id: string
  title: string
  description?: string
  importance: 'low' | 'medium' | 'high'
  createdAt: string
  updatedAt: string
}

export interface Contact {
  id: string
  name: string
  phone: string
  createdAt: string
}

export interface StickyNote {
  id: string
  title: string
  importance: 'low' | 'medium' | 'high'
  createdAt: string      // 添加时间
  completedAt?: string   // 完成时间（可选）
}
