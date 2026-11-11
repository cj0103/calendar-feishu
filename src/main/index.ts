/**
 * 桌面日历应用 - 主进程入口
 * 功能包括：窗口管理、系统托盘、IPC 通信、飞书 API 集成等
 */
import { app, shell, BrowserWindow, ipcMain, screen, Tray, Menu, nativeImage, session } from 'electron'
import { join } from 'path'
import { writeFileSync, readFileSync, existsSync, unlinkSync } from 'fs'
import { createRequire } from 'module'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { feishuAuth } from './feishuAuth'
import { feishuCalendarAPI } from './feishuCalendar'
import { FEISHU_CONFIG, isDefaultConfig } from './feishuConfig'
import { configManager } from './configManager'

let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null

// ============================================================================
// 桌面驻留（属主挂靠）
//
// 机制（逆向 365 桌面日历 + 纯 C++/Electron 双路验证）：
//   把窗口的「属主」设为桌面图标控件 SysListView32（explorer 进程内）。
//   · 窗口仍是顶层身份 → 键盘/输入法/图层照常
//   · 属主是桌面 → Win+D / 显示桌面把它当桌面一部分，不会隐藏或最小化
//   · 位置用 HWND_BOTTOM（普通窗口层最底）+ 属主约束 → 壁纸之上、所有应用之下
//   守护线程：窗口被点击激活后系统会把它提到最顶，立即拉回底部（严格不越级）。
//
// 注：主进程是 ESM，加载 .node 必须用 createRequire。
// ============================================================================
const nodeRequire = createRequire(import.meta.url)

interface DockNative {
  dockToDesktop(hwnd: number): string
  startOwnerGuard(hwnd: number): string
  stopOwnerGuard(): string
  zorderReport?(hwnd: number): string
}

let dockNative: DockNative | null = null
let dockGuardStarted = false

function loadDockNative(): DockNative | null {
  if (process.platform !== 'win32') return null
  // 打包后：resources/workerw.node；开发时：项目根 native/workerw.node
  const candidates = [
    join(process.resourcesPath || '', 'workerw.node'),
    join(app.getAppPath(), 'native', 'workerw.node')
  ]
  for (const p of candidates) {
    try {
      if (!existsSync(p)) continue
      const mod = nodeRequire(p) as DockNative
      console.log('[dock] 原生插件已加载:', p)
      return mod
    } catch (error) {
      console.error('[dock] 插件加载失败:', p, (error as Error).message)
    }
  }
  console.warn('[dock] 未找到 workerw.node，驻留功能不可用')
  return null
}

function hwndOf(win: BrowserWindow): number {
  const buf = win.getNativeWindowHandle()
  // win32 x64：指针宽 8 字节
  return buf.length >= 8 ? Number(buf.readBigUInt64LE(0)) : buf.readUInt32LE(0)
}

/** 挂靠到桌面层（幂等，可重复调用） */
function dockToDesktop(tag: string): void {
  if (!dockNative || !mainWindow || mainWindow.isDestroyed()) return
  try {
    const info = dockNative.dockToDesktop(hwndOf(mainWindow))
    console.log(`[dock:${tag}]`, info)
  } catch (error) {
    console.error(`[dock:${tag}] 失败:`, (error as Error).message)
  }
}

/** 首次挂靠 + 启动守护（只要一次） */
function setupDesktopDock(): void {
  if (!dockNative) return
  dockToDesktop('init')
  if (!dockGuardStarted && mainWindow) {
    try {
      const r = dockNative.startOwnerGuard(hwndOf(mainWindow))
      dockGuardStarted = true
      console.log('[dock:guard]', r)
    } catch (error) {
      console.error('[dock:guard] 启动失败:', (error as Error).message)
    }
  }
}

// 窗口配置文件路径（存储窗口位置和大小）
const WINDOW_CONFIG_PATH = join(app.getPath('userData'), 'window-config.json')

/**
 * 读取窗口配置文件
 * @returns 窗口配置对象，包含 x, y, width, height
 */
function loadWindowConfig(): { x?: number; y?: number; width?: number; height?: number } | null {
  try {
    if (existsSync(WINDOW_CONFIG_PATH)) {
      const data = readFileSync(WINDOW_CONFIG_PATH, 'utf-8')
      return JSON.parse(data)
    }
  } catch (error) {
    console.error('Failed to load window config:', error)
  }
  return null
}

/**
 * 保存窗口配置到文件
 * @param config 窗口配置对象
 */
function saveWindowConfig(config: { x: number; y: number; width: number; height: number }): void {
  try {
    writeFileSync(WINDOW_CONFIG_PATH, JSON.stringify(config, null, 2), 'utf-8')
  } catch (error) {
    console.error('Failed to save window config:', error)
  }
}

function createTray(): void {
  let trayIcon: nativeImage
  
  if (is.dev) {
    // 开发环境：从 build 目录加载
    const iconPath = join(__dirname, '../../build/icon.png')
    try {
      trayIcon = nativeImage.createFromPath(iconPath)
      if (trayIcon.isEmpty()) {
        trayIcon = nativeImage.createEmpty()
      }
    } catch {
      trayIcon = nativeImage.createEmpty()
    }
  } else {
    // 生产环境：从 resources 目录加载
    const iconPath = join(process.resourcesPath, 'icon.png')
    try {
      trayIcon = nativeImage.createFromPath(iconPath)
      if (trayIcon.isEmpty()) {
        trayIcon = nativeImage.createEmpty()
      }
    } catch {
      trayIcon = nativeImage.createEmpty()
    }
  }

  tray = new Tray(trayIcon)
  tray.setToolTip('桌面日历')

  const contextMenu = Menu.buildFromTemplate([
    {
      label: '显示/隐藏',
      click: () => {
        if (mainWindow?.isVisible()) {
          // 如果已经显示，则隐藏
          mainWindow.hide()
        } else {
          // 如果隐藏，则显示
          mainWindow?.show()
          mainWindow?.focus()
          mainWindow?.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
        }
      }
    },
    {
      label: '强制显示',
      click: () => {
        mainWindow?.show()
        mainWindow?.focus()
        mainWindow?.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      }
    },
    { type: 'separator' },
    {
      label: '退出',
      click: () => {
        if (mainWindow) {
          mainWindow.destroy()
          mainWindow = null
        }
        app.quit()
      }
    }
  ])

  tray.setContextMenu(contextMenu)

  tray.on('click', () => {
    mainWindow?.show()
    mainWindow?.setVisibleOnAllWorkspaces(true)
  })
}

function createWindow(): void {
  const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize
  
  // 加载保存的窗口配置
  const savedConfig = loadWindowConfig()
  const windowConfig = {
    width: savedConfig?.width ?? 1200,
    height: savedConfig?.height ?? 700,
    x: savedConfig?.x ?? Math.floor((screenWidth - 1200) / 2),
    y: savedConfig?.y ?? Math.floor((screenHeight - 700) / 2)
  }

  mainWindow = new BrowserWindow({
    width: windowConfig.width,
    height: windowConfig.height,
    x: windowConfig.x,
    y: windowConfig.y,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    minimizable: false,  // 禁用最小化功能
    // 关键配置：设置窗口层级
    alwaysOnBottom: true,  // 设置窗口在最底层（壁纸上层，其他应用下层）
    type: 'toolbar',  // 设置为工具窗口类型，不在 Alt+Tab 中显示
    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  // 设置为在所有工作区可见（包括虚拟桌面）
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  console.log('Set window visible on all workspaces')
  console.log('Desktop calendar mode: alwaysOnBottom=true, type=toolbar, minimizable=false')

  console.log('Window will show in ready-to-show event')
  mainWindow.on('ready-to-show', async () => {
      console.log('Window is ready to show')
      if (!mainWindow || mainWindow.isDestroyed()) return
      
      const userConfig = await configManager.loadUserConfig()
      const needsConfig = !userConfig || !userConfig.appId || userConfig.appId === '' || userConfig.appId === 'YOUR_APP_ID_HERE' || !userConfig.appSecret
      
      console.log('User config status:', needsConfig ? '需要配置' : '已配置')
      
      if (needsConfig) {
        mainWindow.webContents.send('feishu:needsConfig')
      }
      
      mainWindow.show()
      mainWindow.focus()

      // 桌面驻留：首帧稳定后挂靠（属主设为桌面图标控件，Win+D 免疫 + 永不越级）
      setTimeout(() => setupDesktopDock(), 300)
    })

  mainWindow.on('show', () => {
    // 重新显示时确保在所有工作区可见
    try {
      if (!mainWindow.isDestroyed()) {
        mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
      }
    } catch (error) {
      // 忽略错误
    }
    // 隐藏再显示后补挂一次（属主偶发被重置，或 explorer 重启后句柄变化）
    setTimeout(() => dockToDesktop('reshow'), 200)
  })

  // 处理窗口失去焦点（点击桌面其他地方）
  mainWindow.on('blur', () => {
    console.log('Window blur event - calendar lost focus')
    // 不最小化，保持显示
  })

  mainWindow.on('close', (event) => {
    console.log('Window close event triggered, hiding instead')
    event.preventDefault()
    mainWindow?.hide()
  })

  // 窗口移动时发送位置信息
  mainWindow.on('moved', () => {
    if (mainWindow) {
      const bounds = mainWindow.getBounds()
      mainWindow.webContents.send('window:moved', bounds.x, bounds.y)
    }
  })

  // 窗口大小变化时发送尺寸信息
  mainWindow.on('resized', () => {
    if (mainWindow) {
      const bounds = mainWindow.getBounds()
      mainWindow.webContents.send('window:resized', bounds.width, bounds.height)
    }
  })

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }

  // 旧版「假驻留」实现（调用不存在的 setAlwaysOnBottom，只会刷错误日志）已移除。
  // 现在由原生插件接管：属主挂靠到桌面图标控件 + 守护线程把窗口钉在
  // 「壁纸之上、所有应用之下」，Win+D / 显示桌面不再影响本窗口。
  // 相关调用见 setupDesktopDock()（ready-to-show 后触发）与 mainWindow.on('show')。
}

app.whenReady().then(() => {
  electronApp.setAppUserModelId('com.desktop.calendar')

  // 跳过 OA 内部服务器的证书验证（自签名/内部 CA），用于 renderer 进程的 fetch 请求
  // 域名通过 IPC 从渲染进程同步，避免硬编码敏感信息
  let oaApiHostname = ''
  
  // 从持久化存储加载 OA API 主机名
  const oaConfigPath = join(app.getPath('userData'), 'oa-config.json')
  try {
    if (existsSync(oaConfigPath)) {
      const oaConfig = JSON.parse(readFileSync(oaConfigPath, 'utf-8'))
      if (oaConfig.apiUrl) {
        const url = new URL(oaConfig.apiUrl)
        oaApiHostname = url.hostname
        console.log('[OA] 从持久化存储加载证书验证域名:', oaApiHostname)
      }
    }
  } catch (e) {
    console.error('[OA] 读取持久化配置失败:', e)
  }
  
  // IPC 处理器：接收渲染进程同步的 OA API 地址
  ipcMain.handle('oa:setApiUrl', (_, apiUrl: string) => {
    try {
      if (apiUrl) {
        const url = new URL(apiUrl)
        oaApiHostname = url.hostname
        console.log('[OA] 证书验证域名已更新:', oaApiHostname)

        // 持久化存储
        const oaConfig = { apiUrl, hostname: oaApiHostname }
        writeFileSync(oaConfigPath, JSON.stringify(oaConfig, null, 2))
      } else {
        oaApiHostname = ''
        // 清空持久化存储
        if (existsSync(oaConfigPath)) {
          unlinkSync(oaConfigPath)
        }
      }
    } catch (e) {
      console.error('[OA] 解析 API地址失败:', e)
      oaApiHostname = ''
    }
  })

  // IPC 处理器：OA API 请求代理（使用 Node.js https 模块，绕过 Chromium 证书验证）
  ipcMain.handle('oa:savePersonalLog', async (_, params: {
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
  }) => {
    const https = require('https')
    const url = new URL(params.apiUrl)

    // 构建请求体
    const body = {
      code: '',
      timeType: 0,
      beginTime: params.beginTime,
      endTime: params.endTime,
      participant: params.participant,
      participantCode: params.participantCode,
      promptType: 0,
      promptTypeArr: [],
      promptInterval: 0,
      attIds: '',
      content: params.content,
      address: '',
      swwTargets: '',
      dataType: 3,
      commonKey: params.commonKey,
      userName: params.userName,
      unitName: params.unitName,
      chooseKey: params.commonKey.map((code: string) => {
        const keywords = [
          { code: 'ty_rcgz', name: '日常工作', type: 1 },
          { code: 'ty_dy', name: '调研', type: 1 },
          { code: 'ty_qxj', name: '请休假', type: 1 }
        ]
        const kw = keywords.find(k => k.code === code)
        return { code, name: kw?.name || '日常工作', type: kw?.type || 1 }
      }),
      isLeader: false
    }

    const options = {
      hostname: url.hostname,
      port: url.port || 443,
      path: url.pathname + url.search,
      method: 'POST',
      headers: {
        'Accept': 'application/json, text/plain, */*',
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${params.token}`,
        'Origin': `${url.protocol}//${url.hostname}`,
        'Referer': `${url.protocol}//${url.hostname}/`
      },
      rejectUnauthorized: false // 跳过证书验证
    }

    return new Promise((resolve, reject) => {
      const req = https.request(options, (res: any) => {
        let data = ''
        res.on('data', (chunk: any) => data += chunk)
        res.on('end', () => {
          try {
            resolve(JSON.parse(data))
          } catch (e) {
            reject(new Error(`HTTP ${res.statusCode}: ${data}`))
          }
        })
      })

      req.on('error', (e: any) => {
        reject(e)
      })

      req.write(JSON.stringify(body))
      req.end()
    })
  })
  
  session.defaultSession.setCertificateVerifyProc((request, callback) => {
    const hostname = request.hostname
    // 如果请求的域名与配置的 OA API 域名匹配，跳过证书验证
    if (oaApiHostname && hostname === oaApiHostname) {
      callback(0) // 0 = 信任证书
      return
    }
    callback(-2) // -2 = 使用默认验证
  })

  // 当其他窗口获得焦点时，确保日历层级正确
  app.on('browser-window-focus', (_, focusedWindow) => {
    if (focusedWindow !== mainWindow) {
      setImmediate(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          try {
            mainWindow.setAlwaysOnBottom(true)
          } catch (error) {
            console.log('[KeepBottom] Window destroyed during focus event')
          }
        }
      })
    }
  })

  if (app.isPackaged) {
    app.setAsDefaultProtocolClient('feishu-calendar')
  } else {
    if (process.platform === 'win32') {
      app.setAsDefaultProtocolClient('feishu-calendar', process.execPath, [process.argv[1]])
    } else {
      app.setAsDefaultProtocolClient('feishu-calendar')
    }
  }

  app.on('open-url', (event, url) => {
    event.preventDefault()
    if (url.startsWith('feishu-calendar://auth')) {
      const urlObj = new URL(url)
      const code = urlObj.searchParams.get('code')
      if (code && mainWindow) {
        mainWindow.webContents.send('feishu:auth-code', code)
      }
    }
  })

  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // ==================== 开机自启动相关 IPC 处理 ====================
  
  // 设置开机自启动
  ipcMain.handle('setAutoLaunch', (event, enabled: boolean) => {
    try {
      app.setLoginItemSettings({
        openAtLogin: enabled,
        openAsHidden: enabled ? app.getLoginItemSettings().openAsHidden : false,
        name: '桌面日历'
      })
      console.log('[AutoLaunch] Set auto launch:', enabled)
      return { success: true }
    } catch (error) {
      console.error('[AutoLaunch] Error setting auto launch:', error)
      return { success: false, error: String(error) }
    }
  })

  // 获取开机自启动状态
  ipcMain.handle('getAutoLaunch', () => {
    try {
      const settings = app.getLoginItemSettings()
      return settings.openAtLogin
    } catch (error) {
      console.error('[AutoLaunch] Error getting auto launch:', error)
      return false
    }
  })

  // 设置隐藏启动
  ipcMain.handle('setLaunchHidden', (event, enabled: boolean) => {
    try {
      const currentSettings = app.getLoginItemSettings()
      app.setLoginItemSettings({
        openAtLogin: currentSettings.openAtLogin,
        openAsHidden: enabled,
        name: '桌面日历'
      })
      console.log('[AutoLaunch] Set launch hidden:', enabled)
      return { success: true }
    } catch (error) {
      console.error('[AutoLaunch] Error setting launch hidden:', error)
      return { success: false, error: String(error) }
    }
  })

  // 获取隐藏启动状态
  ipcMain.handle('getLaunchHidden', () => {
    try {
      const settings = app.getLoginItemSettings()
      return settings.openAsHidden
    } catch (error) {
      console.error('[AutoLaunch] Error getting launch hidden:', error)
      return false
    }
  })

  // ==================== 窗口管理相关 IPC 处理 ====================
  
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize()
  })

  ipcMain.handle('window:hide', () => {
    if (mainWindow) {
      mainWindow.hide()
    }
  })

  ipcMain.handle('window:close', () => {
    mainWindow?.hide()
  })

  ipcMain.handle('window:quit', () => {
    if (mainWindow) {
      mainWindow.destroy()
      mainWindow = null
    }
    app.quit()
  })

  ipcMain.handle('window:setIgnoreMouseEvents', (_, ignore: boolean) => {
    if (mainWindow) {
      mainWindow.setIgnoreMouseEvents(ignore, { forward: true })
      console.log('Mouse ignore set to:', ignore)
    }
  })

  // 添加窗口层级控制（不再需要）
  ipcMain.handle('window:setWallpaperMode', (_, enabled: boolean) => {
    if (!mainWindow) return
    console.log('setWallpaperMode called but not implemented')
  })

  // 强制显示窗口
  ipcMain.handle('window:forceShow', () => {
    if (!mainWindow) return
    
    mainWindow.show()
    mainWindow.focus()
    // 确保在所有工作区可见
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
    console.log('Window force shown')
  })

  ipcMain.handle('window:getBounds', () => {
    if (!mainWindow) return { width: 1200, height: 700, x: 100, y: 100 }
    const bounds = mainWindow.getBounds()
    return bounds
  })

  ipcMain.handle('window:setOpacity', (_, opacity: number) => {
    mainWindow?.setOpacity(opacity)
  })

  // 保存窗口位置和大小
  ipcMain.handle('window:savePosition', (_, bounds: { x: number; y: number; width: number; height: number }) => {
    saveWindowConfig(bounds)
  })

  // 获取保存的窗口位置
  ipcMain.handle('window:getSavedPosition', () => {
    return loadWindowConfig()
  })

  ipcMain.handle('feishu:getAuthorizeUrl', () => {
    return feishuAuth.getAuthorizeUrl()
  })

  ipcMain.handle('feishu:isLoggedIn', () => {
    return feishuAuth.isLoggedIn()
  })

  ipcMain.handle('feishu:getTokenByCode', async (_, code: string) => {
    try {
      const token = await feishuAuth.getTokenByCode(code)
      return { success: true, token }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  ipcMain.handle('feishu:logout', () => {
    feishuAuth.logout()
    return { success: true }
  })

  ipcMain.handle('feishu:getTenantAccessToken', async () => {
    try {
      const userConfig = await configManager.loadUserConfig()
      const appId = userConfig?.appId || FEISHU_CONFIG.appId
      const appSecret = userConfig?.appSecret || FEISHU_CONFIG.appSecret
      
      const response = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          app_id: appId,
          app_secret: appSecret
        })
      })
      
      const data = await response.json()
      if (data.code === 0) {
        return { success: true, token: data }
      } else {
        return { success: false, error: data.msg || '获取 tenant_access_token 失败' }
      }
    } catch (error: any) {
      return { success: false, error: error.message || '获取 tenant_access_token 失败' }
    }
  })

  // 使用 tenant_access_token 获取日历列表
  ipcMain.handle('feishu:getCalendarListWithToken', async (_, tenantAccessToken: string) => {
    try {
      const axios = require('axios')
      
      // 使用完整的 URL（查询应用身份下的共享日历）
      const fullUrl = 'https://open.feishu.cn/open-apis/calendar/v4/calendars?type=shared'
      
      console.log('========== 飞书日历 API 请求 ==========')
      console.log('请求 URL:', fullUrl)
      console.log('请求方法: GET')
      console.log('Authorization: Bearer', tenantAccessToken)
      console.log('========================================')
      
      const response = await axios.get(fullUrl, {
        headers: {
          'Authorization': `Bearer ${tenantAccessToken}`,
          'Content-Type': 'application/json'
        },
        timeout: FEISHU_CONFIG.timeout
      })
      
      console.log('========== 飞书日历 API 响应 ==========')
      console.log('响应状态码:', response.status)
      console.log('响应数据:', JSON.stringify(response.data, null, 2))
      console.log('========================================')
      
      if (response.data.code === 0) {
        console.log('获取日历成功，数量:', response.data.data.items?.length || 0)
        return { success: true, calendars: response.data.data.items || [] }
      } else {
        console.error('API 返回错误:', response.data.msg)
        return { success: false, error: response.data.msg || '获取日历列表失败' }
      }
    } catch (error: any) {
      console.error('========== 飞书日历 API 错误 ==========')
      console.error('错误类型:', error.constructor.name)
      console.error('错误消息:', error.message)
      if (error.response) {
        console.error('错误状态码:', error.response.status)
        console.error('错误响应数据:', JSON.stringify(error.response.data, null, 2))
      }
      console.error('========================================')
      
      const errorMsg = error.response?.data?.msg || error.message || '获取日历列表失败'
      return { success: false, error: errorMsg }
    }
  })

  // 创建日历（使用 user_access_token）
  ipcMain.handle('feishu:createCalendar', async (_, calendarData: {
    summary: string
    description?: string
    permissions?: 'private' | 'show_only_free_busy' | 'public'
    color?: number
    summaryAlias?: string
  }) => {
    try {
      const calendar = await feishuCalendarAPI.createCalendar(
        calendarData.summary,
        calendarData.description,
        calendarData.permissions,
        calendarData.color,
        calendarData.summaryAlias
      )
      
      console.log('创建日历成功:', calendar)
      return { success: true, calendar }
    } catch (error: any) {
      console.error('创建日历错误:', error)
      return { success: false, error: error.message || '创建日历失败' }
    }
  })

  // 使用 tenant_access_token 获取日历列表（推荐方式）
  ipcMain.handle('feishu:getCalendarList', async () => {
    try {
      console.log('📋 开始获取日历列表...')
      // 直接使用 feishuCalendarAPI 的方法（已使用 tenant_access_token）
      const calendars = await feishuCalendarAPI.getCalendarList()
      console.log('✅ 获取日历列表成功，共', calendars.length, '个日历')
      return { success: true, calendars }
    } catch (error: any) {
      console.error('❌ 获取日历列表失败:', error)
      console.error('错误详情:', {
        message: error.message,
        response: error.response?.data,
        status: error.response?.status
      })
      // 获取当前配置
      const userConfig = await configManager.loadUserConfig()
      const currentAppId = userConfig?.appId || FEISHU_CONFIG.appId
      return { 
        success: false, 
        error: error.message || '获取日历列表失败',
        hint: `请检查：\n1. App ID 和 App Secret 是否正确（当前配置：${currentAppId}）\n2. 应用是否已发布并启用\n3. 是否添加了"获取日历列表"相关权限\n4. 网络连接是否正常`
      }
    }
  })

  // 删除日历
  ipcMain.handle('feishu:deleteCalendar', async (_, calendarId: string) => {
    try {
      await feishuCalendarAPI.deleteCalendar(calendarId)
      return { success: true }
    } catch (error: any) {
      console.error('[Delete Calendar Error]', error.message)
      return { 
        success: false, 
        error: error.message || '删除日历失败'
      }
    }
  })

  // 获取日程列表
  ipcMain.handle('feishu:getEvents', async (_, calendarId: string, startTime: number, endTime: number) => {
    try {
      const result = await feishuCalendarAPI.getEvents(calendarId, startTime, endTime)
      return result // 直接返回 API 的结果 { success, events, sync_token }
    } catch (error: any) {
      return { success: false, error: error.message, events: [] }
    }
  })

  // 使用 sync_token 增量获取日程
  ipcMain.handle('feishu:getEventsWithSyncToken', async (_, calendarId: string, syncToken: string) => {
    try {
      const result = await feishuCalendarAPI.getEventsWithSyncToken(calendarId, syncToken)
      return { success: true, ...result }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  // ========== 飞书配置管理 IPC 处理器 ==========
  ipcMain.handle('feishu:saveConfig', async (_, config: { appId: string; appSecret: string; calendarId: string }) => {
    const success = await configManager.saveUserConfig(config)
    if (success && mainWindow) {
      mainWindow.webContents.send('feishu:configSaved', config)
    }
    return { success }
  })

  ipcMain.handle('feishu:getConfig', async () => {
    return configManager.getConfig()
  })

  ipcMain.handle('feishu:hasConfig', async () => {
    return configManager.hasUserConfig()
  })

  ipcMain.handle('feishu:testConfig', async (_, config: { appId: string; appSecret: string; calendarId: string }) => {
    try {
      // 测试配置是否有效（调用飞书 API 验证）
      const axios = require('axios')
      
      // 获取 tenant_access_token
      const tokenResponse = await axios.post(
        'https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal',
        {
          app_id: config.appId,
          app_secret: config.appSecret
        },
        { timeout: FEISHU_CONFIG.timeout }
      )
      
      if (tokenResponse.data.code !== 0) {
        return { success: false, error: 'App ID 或 App Secret 错误' }
      }
      
      return { success: true, message: '配置有效！' }
    } catch (error: any) {
      return { success: false, error: error.message || '测试失败' }
    }
  })

  ipcMain.handle('feishu:resetConfig', async () => {
    await configManager.deleteUserConfig()
    return { success: true }
  })

  ipcMain.handle('feishu:createEvent', async (_, calendarId: string, eventData: any) => {
    try {
      // 直接使用前端传来的数据，不需要转换
      const axios = require('axios')
      
      // 从 configManager 获取用户配置
      const userConfig = await configManager.loadUserConfig()
      const appId = userConfig?.appId || FEISHU_CONFIG.appId
      const appSecret = userConfig?.appSecret || FEISHU_CONFIG.appSecret
      
      const tokenResponse = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: appId,
          app_secret: appSecret
        })
      })
      
      const tokenData = await tokenResponse.json()
      
      if (!tokenData || !tokenData.tenant_access_token) {
        throw new Error('获取 tenant_access_token 失败：' + (tokenData.msg || '未知错误'))
      }
      
      const tenantAccessToken = tokenData.tenant_access_token

      console.log('========== 创建日程请求 ==========')
      console.log('日历 ID:', calendarId)
      console.log('日程数据:', JSON.stringify(eventData, null, 2))
      console.log('请求 URL:', `https://open.feishu.cn/open-apis/calendar/v4/calendars/${calendarId}/events`)
      console.log('请求头:', {
        'Authorization': `Bearer ${tenantAccessToken.substring(0, 20)}...`,
        'Content-Type': 'application/json; charset=utf-8',
        'Locale': 'zh_cn'
      })
      console.log('========================================')

      // 使用 Buffer 确保中文正确编码
      const requestData = JSON.stringify(eventData)
      console.log('请求体长度:', Buffer.byteLength(requestData, 'utf8'), 'bytes')

      const response = await axios.post(
        `https://open.feishu.cn/open-apis/calendar/v4/calendars/${calendarId}/events`,
        requestData,
        {
          headers: {
            'Authorization': `Bearer ${tenantAccessToken}`,
            'Content-Type': 'application/json; charset=utf-8',
            'Locale': 'zh_cn'
          },
          timeout: FEISHU_CONFIG.timeout
        }
      )
      
      console.log('========== 创建日程响应 ==========')
      console.log('状态码:', response.status)
      console.log('返回数据:', JSON.stringify(response.data, null, 2))
      console.log('========================================')
      
      if (response.data.code === 0) {
        console.log('创建日程成功:', response.data.data)
        console.log('⭐ event_id:', response.data.data?.event?.event_id)
        console.log('⭐ 完整返回数据结构:', {
          hasData: !!response.data.data,
          dataKeys: response.data.data ? Object.keys(response.data.data) : [],
          eventId: response.data.data?.event?.event_id,
          summary: response.data.data?.event?.summary
        })
        // ⭐ 返回 response.data.data.event，因为飞书 API 返回的是 { event: {...} }
        return { success: true, event: response.data.data.event }
      } else {
        console.error('创建日程失败:', response.data.msg)
        return { success: false, error: response.data.msg || '创建日程失败' }
      }
    } catch (error: any) {
      console.error('========== 创建日程错误 ==========')
      console.error('错误类型:', error.constructor.name)
      console.error('错误消息:', error.message)
      if (error.response) {
        console.error('错误状态码:', error.response.status)
        console.error('错误响应数据:', JSON.stringify(error.response.data, null, 2))
      }
      console.error('========================================')
      return { success: false, error: error.message || '创建日程失败' }
    }
  })

  ipcMain.handle('feishu:updateEvent', async (_, calendarId: string, eventId: string, eventData: any) => {
    try {
      // 直接使用前端传来的数据，不需要转换
      const axios = require('axios')
      
      // 从 configManager 获取用户配置
      const userConfig = await configManager.loadUserConfig()
      const appId = userConfig?.appId || FEISHU_CONFIG.appId
      const appSecret = userConfig?.appSecret || FEISHU_CONFIG.appSecret
      
      console.log('[UpdateEvent] 使用配置 - App ID:', appId)
      
      const tenantAccessToken = await fetch('https://open.feishu.cn/open-apis/auth/v3/tenant_access_token/internal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          app_id: appId,
          app_secret: appSecret
        })
      }).then(res => res.json()).then(data => data.tenant_access_token)

      console.log('========== 修改日程请求 ==========')
      console.log('日历 ID:', calendarId)
      console.log('日程 ID:', eventId)
      console.log('日程数据:', JSON.stringify(eventData, null, 2))
      console.log('请求 URL:', `https://open.feishu.cn/open-apis/calendar/v4/calendars/${calendarId}/events/${eventId}`)
      console.log('请求头:', {
        'Authorization': `Bearer ${tenantAccessToken.substring(0, 20)}...`,
        'Content-Type': 'application/json; charset=utf-8',
        'Locale': 'zh_cn'
      })
      console.log('========================================')

      // 使用 Buffer 确保中文正确编码
      const requestData = JSON.stringify(eventData)
      console.log('请求体长度:', Buffer.byteLength(requestData, 'utf8'), 'bytes')

      const response = await axios.patch(
        `https://open.feishu.cn/open-apis/calendar/v4/calendars/${calendarId}/events/${eventId}`,
        requestData,
        {
          headers: {
            'Authorization': `Bearer ${tenantAccessToken}`,
            'Content-Type': 'application/json; charset=utf-8',
            'Locale': 'zh_cn'
          },
          timeout: FEISHU_CONFIG.timeout
        }
      )
      
      console.log('========== 修改日程响应 ==========')
      console.log('状态码:', response.status)
      console.log('返回数据:', JSON.stringify(response.data, null, 2))
      console.log('========================================')
      
      if (response.data.code === 0) {
        console.log('修改日程成功:', response.data.data)
        return { success: true, event: response.data.data }
      } else {
        console.error('修改日程失败:', response.data.msg)
        return { success: false, error: response.data.msg || '修改日程失败' }
      }
    } catch (error: any) {
      console.error('========== 修改日程错误 ==========')
      console.error('错误类型:', error.constructor.name)
      console.error('错误消息:', error.message)
      if (error.response) {
        console.error('错误状态码:', error.response.status)
        console.error('错误响应数据:', JSON.stringify(error.response.data, null, 2))
      }
      console.error('========================================')
      return { success: false, error: error.message || '修改日程失败' }
    }
  })

  ipcMain.handle('feishu:deleteEvent', async (_, calendarId: string, eventId: string) => {
    try {
      await feishuCalendarAPI.deleteEvent(calendarId, eventId)
      return { success: true }
    } catch (error: any) {
      return { success: false, error: error.message }
    }
  })

  // 导出文件保存
  ipcMain.handle('export:saveFile', async (_, data: any, defaultPath: string) => {
    const { dialog } = require('electron')
    const { writeFileSync } = require('fs')
    
    const result = await dialog.showSaveDialog({
      title: '导出日程数据',
      defaultPath: defaultPath || 'calendar-export.json',
      filters: [
        { name: 'JSON 文件', extensions: ['json'] }
      ]
    })
    
    if (!result.canceled && result.filePath) {
      try {
        // 美化 JSON 格式，便于阅读
        writeFileSync(result.filePath, JSON.stringify(data, null, 2), 'utf-8')
        return { success: true, filePath: result.filePath }
      } catch (error: any) {
        return { success: false, error: error.message }
      }
    }
    
    return { success: false, canceled: true }
  })

  // 导入文件选择
  ipcMain.handle('import:openFile', async () => {
    const { dialog } = require('electron')
    const { readFileSync } = require('fs')
    
    const result = await dialog.showOpenDialog({
      title: '选择要导入的 JSON 文件',
      filters: [
        { name: 'JSON 文件', extensions: ['json'] }
      ],
      properties: ['openFile']
    })
    
    if (result.canceled || result.filePaths.length === 0) {
      return { canceled: true }
    }
    
    try {
      const content = readFileSync(result.filePaths[0], 'utf-8')
      return {
        canceled: false,
        filePath: result.filePaths[0],
        content
      }
    } catch (error: any) {
      return { 
        canceled: false, 
        error: error.message 
      }
    }
  })

  // 桌面驻留：先加载原生插件，再由 createWindow 的 ready-to-show 触发挂靠
  dockNative = loadDockNative()

  createWindow()
  createTray()

  app.on('activate', function () {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// 退出前卸载守护线程（否则线程还在拉窗口，退出会变慢）
app.on('before-quit', () => {
  try {
    if (dockNative && dockGuardStarted) dockNative.stopOwnerGuard()
  } catch {
    // 忽略
  }
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})
