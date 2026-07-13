/**
 * 飞书日程同步工具函数
 */

import { CalendarEvent } from '../types'
import { FEISHU_CONFIG } from '../../../main/feishuConfig'

/**
 * 将飞书时间戳转换为本地日期时间格式
 */
export function convertToLocalDate(timestamp: string): { date: string; time: string } {
  const date = new Date(parseInt(timestamp) * 1000)
  return {
    date: formatDate(date),
    time: formatTime(date)
  }
}

/**
 * 将本地日期时间转换为飞书时间戳格式
 */
export function toFeishuTimestamp(date: string, time: string): string {
  const timestamp = new Date(`${date}T${time}:00`).getTime()
  return Math.floor(timestamp / 1000).toString()
}

/**
 * 格式化日期为 YYYY-MM-DD
 */
function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

/**
 * 格式化时间为 HH:mm
 */
function formatTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

/**
 * 将飞书日程转换为本地日程格式
 */
export function convertToLocalEvent(feishuEvent: any): CalendarEvent {
  const startTime = convertToLocalDate(feishuEvent.start_time.timestamp)
  const endTime = new Date(parseInt(feishuEvent.end_time.timestamp) * 1000)
  
  // ⭐ Handle location: 飞书返回对象，本地存储字符串（只保存 name）
  let location = ''
  if (typeof feishuEvent.location === 'string') {
    location = feishuEvent.location
  } else if (feishuEvent.location && typeof feishuEvent.location === 'object') {
    location = feishuEvent.location.name || ''
  }
  
  // ⭐ 从 description 中提取优先级（而非标题）
  let title = feishuEvent.summary || ''
  let description = feishuEvent.description || ''
  let importance: 'high' | 'medium' | 'low' = 'medium'
  
  // 从 description 中提取优先级标记 [优先级：high/medium/low]
  const priorityMatch = description.match(/\[优先级：(high|medium|low)\]/)
  if (priorityMatch) {
    importance = priorityMatch[1] as 'high' | 'medium' | 'low'
    // 移除优先级标记行（包括换行符）
    description = description.replace(/\[优先级：(high|medium|low)\]\n?/, '')
  }
  
  const result = {
    id: Date.now().toString() + Math.random().toString(36).substr(2, 9),
    date: startTime.date,
    time: startTime.time,
    title: title, // ✅ 无前缀
    location: location,
    description: description.trim(), // ✅ 清理后的描述
    importance: importance, // ✅ 提取的优先级
    feishuEventId: feishuEvent.event_id,
    endTime: endTime.toISOString(),
    lastSyncTime: Date.now()
  }
  
  return result
}

/**
 * 保存 sync_token 到 localStorage
 */
export function saveSyncToken(token: string): void {
  localStorage.setItem('feishu_sync_token', token)
}

/**
 * 从 localStorage 加载 sync_token
 */
export function loadSyncToken(): string | null {
  return localStorage.getItem('feishu_sync_token')
}

/**
 * 保存最后同步时间到 localStorage
 */
export function saveLastSyncTime(timestamp: number): void {
  localStorage.setItem('feishu_last_sync_time', timestamp.toString())
}

/**
 * 从 localStorage 加载最后同步时间
 */
export function loadLastSyncTime(): number | null {
  const value = localStorage.getItem('feishu_last_sync_time')
  return value ? parseInt(value, 10) : null
}
