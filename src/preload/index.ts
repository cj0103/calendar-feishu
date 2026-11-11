import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

contextBridge.exposeInMainWorld('electron', electronAPI)

contextBridge.exposeInMainWorld('api', {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  hideWindow: () => ipcRenderer.invoke('window:hide'),
  close: () => ipcRenderer.invoke('window:close'),
  quit: () => ipcRenderer.invoke('window:quit'),
  setIgnoreMouseEvents: (ignore: boolean) => ipcRenderer.invoke('window:setIgnoreMouseEvents', ignore),
  setWallpaperMode: (enabled: boolean) => ipcRenderer.invoke('window:setWallpaperMode', enabled),
  forceShow: () => ipcRenderer.invoke('window:forceShow'),
  getBounds: () => ipcRenderer.invoke('window:getBounds'),
  setOpacity: (opacity: number) => ipcRenderer.invoke('window:setOpacity', opacity),
  savePosition: (bounds: { x: number; y: number; width: number; height: number }) => 
    ipcRenderer.invoke('window:savePosition', bounds),
  getSavedPosition: () => ipcRenderer.invoke('window:getSavedPosition'),
  onWindowMoved: (callback: (x: number, y: number) => void) => {
    ipcRenderer.on('window:moved', (_, x, y) => callback(x, y))
  },
  onWindowResized: (callback: (width: number, height: number) => void) => {
    ipcRenderer.on('window:resized', (_, width, height) => callback(width, height))
  },
  // 开机自启动相关方法
  setAutoLaunch: (enabled: boolean) => ipcRenderer.invoke('setAutoLaunch', enabled),
  getAutoLaunch: () => ipcRenderer.invoke('getAutoLaunch'),
  setLaunchHidden: (enabled: boolean) => ipcRenderer.invoke('setLaunchHidden', enabled),
  getLaunchHidden: () => ipcRenderer.invoke('getLaunchHidden'),
  // 飞书日历相关方法
  feishu: {
    getAuthorizeUrl: () => ipcRenderer.invoke('feishu:getAuthorizeUrl'),
    isLoggedIn: () => ipcRenderer.invoke('feishu:isLoggedIn'),
    getTokenByCode: (code: string) => ipcRenderer.invoke('feishu:getTokenByCode', code),
    logout: () => ipcRenderer.invoke('feishu:logout'),
    getTenantAccessToken: () => ipcRenderer.invoke('feishu:getTenantAccessToken'),
    getCalendarList: () => ipcRenderer.invoke('feishu:getCalendarList'),
    getCalendarListWithToken: (tenantAccessToken: string) => 
      ipcRenderer.invoke('feishu:getCalendarListWithToken', tenantAccessToken),
    createCalendar: (calendarData: { 
      summary: string
      description?: string
      permissions?: 'private' | 'show_only_free_busy' | 'public'
      color?: number
      summaryAlias?: string
    }) => 
      ipcRenderer.invoke('feishu:createCalendar', calendarData),
    deleteCalendar: (calendarId: string) => 
      ipcRenderer.invoke('feishu:deleteCalendar', calendarId),
    getEvents: (calendarId: string, startTime: number, endTime: number) => 
      ipcRenderer.invoke('feishu:getEvents', calendarId, startTime, endTime),
    getEventsWithSyncToken: (calendarId: string, syncToken: string) => 
      ipcRenderer.invoke('feishu:getEventsWithSyncToken', calendarId, syncToken),
    createEvent: (calendarId: string, eventData: any) => 
      ipcRenderer.invoke('feishu:createEvent', calendarId, eventData),
    updateEvent: (calendarId: string, eventId: string, eventData: any) => 
      ipcRenderer.invoke('feishu:updateEvent', calendarId, eventId, eventData),
    deleteEvent: (calendarId: string, eventId: string) => 
      ipcRenderer.invoke('feishu:deleteEvent', calendarId, eventId),
    // 配置管理相关方法
    saveConfig: (config: { appId: string; appSecret: string; calendarId: string }) => 
      ipcRenderer.invoke('feishu:saveConfig', config),
    getConfig: () => ipcRenderer.invoke('feishu:getConfig'),
    hasConfig: () => ipcRenderer.invoke('feishu:hasConfig'),
    testConfig: (config: { appId: string; appSecret: string; calendarId: string }) => 
      ipcRenderer.invoke('feishu:testConfig', config),
    resetConfig: () => ipcRenderer.invoke('feishu:resetConfig'),
    onNeedsConfig: (callback: () => void) => {
      const channel = 'feishu:needsConfig'
      ipcRenderer.on(channel, callback)
      // 返回清理函数
      return () => ipcRenderer.removeListener(channel, callback)
    },
    onConfigSaved: (callback: (config: any) => void) => {
      const channel = 'feishu:configSaved'
      ipcRenderer.on(channel, (_, config) => callback(config))
      // 返回清理函数
      return () => ipcRenderer.removeListener(channel, callback)
    }
  },
  // 导出功能
  saveExportFile: (data: any, defaultPath: string) => 
    ipcRenderer.invoke('export:saveFile', data, defaultPath),
  // 导入功能
  openImportFile: () => 
    ipcRenderer.invoke('import:openFile'),
  // OA 同步相关
  setOAApiUrl: (apiUrl: string) =>
    ipcRenderer.invoke('oa:setApiUrl', apiUrl),
  savePersonalLog: (params: {
    apiUrl: string
    beginTime: string
    endTime: string
    content: string
    commonKey: string[]
    token: string
    participant: string
    participantCode: string
    userName: string
    unitName: string
  }) => ipcRenderer.invoke('oa:savePersonalLog', params)
})
