import { useState, useEffect } from 'react'
import { Settings } from '../types'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
  settings: Settings
  onSaveSettings: (settings: Settings) => void
}

export default function SettingsModal({
  isOpen,
  onClose,
  settings,
  onSaveSettings
}: SettingsModalProps): JSX.Element | null {
  const [localSettings, setLocalSettings] = useState<Settings>({
    windowOpacity: 90,
    workdayColor: '#1e3a8a',
    weekendColor: '#7c3aed',
    otherMonthColor: '#9ca3af',
    navButtonColor: '#3b82f6',
    todayButtonColor: '#ef4444',
    todayButtonBgColor: '#fef2f2',
    headerTextColor: '#1f2937',
    headerTextSize: 16,
    headerTextFont: 'system-ui',
    weekDayTextColor: '#4b5563',
    weekDayTextSize: 12,
    calendarColor: '#1e3a8a',
    calendarFontSize: 14,
    calendarFontFamily: 'system-ui',
    syncTime: '12:00',
    ...settings
  })
  const [activeTab, setActiveTab] = useState<'appearance' | 'text' | 'window'>('appearance')
  const [syncTimeHour, setSyncTimeHour] = useState(12)
  const [syncTimeMinute, setSyncTimeMinute] = useState(0)

  useEffect(() => {
    if (isOpen) {
      // 解析同步时间
      const syncTime = settings.syncTime || '12:00'
      const [h, m] = syncTime.split(':').map(Number)
      setSyncTimeHour(h || 12)
      setSyncTimeMinute(m || 0)
      // 读取自启动状态
      const loadAutoLaunchSettings = async () => {
        try {
          const autoLaunch = await window.api?.getAutoLaunch()
          const launchHidden = await window.api?.getLaunchHidden()
          
          setLocalSettings(prev => ({
            ...prev,
            autoLaunch: autoLaunch ?? false,
            launchHidden: launchHidden ?? false
          }))
        } catch (error) {
          console.error('Failed to load auto launch settings:', error)
        }
      }
      
      loadAutoLaunchSettings()
      
      setLocalSettings({
        windowOpacity: settings.windowOpacity ?? 100,
        windowWidth: settings.windowWidth ?? 1200,
        windowHeight: settings.windowHeight ?? 700,
        windowX: settings.windowX ?? 100,
        windowY: settings.windowY ?? 100,
        workdayColor: settings.workdayColor || '#eff6ff',
        weekendColor: settings.weekendColor || '#fef2f2',
        otherMonthColor: settings.otherMonthColor || '#f3f4f6',
        calendarColor: settings.calendarColor || '#1f2937',
        calendarFontSize: settings.calendarFontSize ?? 14,
        calendarFontFamily: settings.calendarFontFamily || 'inherit',
        // 导航栏设置
        headerTextColor: settings.headerTextColor || '#1f2937',
        headerTextSize: settings.headerTextSize ?? 18,
        headerTextFont: settings.headerTextFont || 'inherit',
        navButtonColor: settings.navButtonColor || '#374151',
        todayButtonColor: settings.todayButtonColor || '#ffffff',
        todayButtonBgColor: settings.todayButtonBgColor || '#2563eb',
        weekDayTextColor: settings.weekDayTextColor || '#6b7280',
        weekDayTextSize: settings.weekDayTextSize ?? 12,
        // OA 同步设置（保留，防止变成 undefined）
        enableOASync: settings.enableOASync ?? false,
        oaToken: settings.oaToken ?? '',
        oaUserName: settings.oaUserName ?? '',
        oaParticipantCode: settings.oaParticipantCode ?? '',
        oaUnitName: settings.oaUnitName ?? '',
        oaLoginUrl: settings.oaLoginUrl ?? '',
        syncTime: settings.syncTime || '12:00'
      })
    }
  }, [isOpen, settings])

  const handleSave = (): void => {
    // 保存同步时间设置
    const syncTime = `${syncTimeHour.toString().padStart(2, '0')}:${syncTimeMinute.toString().padStart(2, '0')}`
    const finalSettings = { ...localSettings, syncTime }
    console.log('💾 保存设置:', finalSettings)
    onSaveSettings(finalSettings)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-2xl w-[550px] max-h-[700px] flex flex-col">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-bold">设置</h2>
          
          {/* 标签页导航 */}
          <div className="flex border-b border-gray-200 mt-4">
            <button
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'appearance'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
              onClick={() => setActiveTab('appearance')}
            >
              外观
            </button>
            <button
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'text'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
              onClick={() => setActiveTab('text')}
            >
              文字
            </button>
            <button
              className={`px-4 py-2 text-sm font-medium border-b-2 transition-colors ${
                activeTab === 'window'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
              onClick={() => setActiveTab('window')}
            >
              窗口
            </button>
          </div>
        </div>
        
        {/* 内容区域 - 可滚动 */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* 外观标签页 */}
          {activeTab === 'appearance' && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  背景透明度：{localSettings.windowOpacity}%
                </label>
                <input
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={localSettings.windowOpacity}
                  onChange={(e) => {
                    const value = parseInt(e.target.value)
                    setLocalSettings(prev => ({ ...prev, windowOpacity: value }))
                  }}
                  className="w-full"
                />
                <p className="text-xs text-gray-500 mt-1">
                  透明度仅影响背景色，文字保持清晰
                </p>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">日历背景颜色</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">工作日背景</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.workdayColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, workdayColor: e.target.value }))}
                        placeholder="#eff6ff"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.workdayColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, workdayColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">周末背景</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.weekendColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, weekendColor: e.target.value }))}
                        placeholder="#fef2f2"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.weekendColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, weekendColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">其他月背景</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.otherMonthColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, otherMonthColor: e.target.value }))}
                        placeholder="#f3f4f6"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.otherMonthColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, otherMonthColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">导航按钮颜色</h3>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">上月/下月按钮</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.navButtonColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, navButtonColor: e.target.value }))}
                        placeholder="#374151"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.navButtonColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, navButtonColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">今日按钮文字</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.todayButtonColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, todayButtonColor: e.target.value }))}
                        placeholder="#ffffff"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.todayButtonColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, todayButtonColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-gray-600">今日按钮背景</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={localSettings.todayButtonBgColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, todayButtonBgColor: e.target.value }))}
                        placeholder="#2563eb"
                        className="w-24 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.todayButtonBgColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, todayButtonBgColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 文字标签页 */}
          {activeTab === 'text' && (
            <div className="space-y-4">
              {/* 分组 1：顶部导航文字 */}
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                <h3 className="text-sm font-medium text-gray-700 mb-3">顶部导航文字</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      月份文字颜色
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={localSettings.headerTextColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, headerTextColor: e.target.value }))}
                        placeholder="#1f2937"
                        className="w-28 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.headerTextColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, headerTextColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      月份文字大小：{localSettings.headerTextSize}px
                    </label>
                    <input
                      type="range"
                      min="12"
                      max="24"
                      step="1"
                      value={localSettings.headerTextSize}
                      onChange={(e) => {
                        const value = parseInt(e.target.value)
                        setLocalSettings(prev => ({ ...prev, headerTextSize: value }))
                      }}
                      className="w-full"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>12px</span>
                      <span>24px</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      月份文字字体
                    </label>
                    <select
                      value={localSettings.headerTextFont}
                      onChange={(e) => setLocalSettings(prev => ({ ...prev, headerTextFont: e.target.value }))}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="inherit">默认字体</option>
                      <option value="'Microsoft YaHei', sans-serif">微软雅黑</option>
                      <option value="'SimSun', serif">宋体</option>
                      <option value="'SimHei', sans-serif">黑体</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 分组 2：星期标题文字 */}
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                <h3 className="text-sm font-medium text-gray-700 mb-3">星期标题文字</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      星期文字颜色
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={localSettings.weekDayTextColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, weekDayTextColor: e.target.value }))}
                        placeholder="#6b7280"
                        className="w-28 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.weekDayTextColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, weekDayTextColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      星期文字大小：{localSettings.weekDayTextSize}px
                    </label>
                    <input
                      type="range"
                      min="10"
                      max="16"
                      step="1"
                      value={localSettings.weekDayTextSize}
                      onChange={(e) => {
                        const value = parseInt(e.target.value)
                        setLocalSettings(prev => ({ ...prev, weekDayTextSize: value }))
                      }}
                      className="w-full"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>10px</span>
                      <span>16px</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 分组 3：日期文字（现有内容） */}
              <div className="border border-gray-200 rounded-lg p-4 bg-gray-50">
                <h3 className="text-sm font-medium text-gray-700 mb-3">日期文字</h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      日历文字颜色（公历和农历）
                    </label>
                    <div className="flex items-center gap-3">
                      <input
                        type="text"
                        value={localSettings.calendarColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, calendarColor: e.target.value }))}
                        placeholder="#1f2937"
                        className="w-28 px-2 py-1 text-sm border border-gray-300 rounded"
                      />
                      <input
                        type="color"
                        value={localSettings.calendarColor}
                        onChange={(e) => setLocalSettings(prev => ({ ...prev, calendarColor: e.target.value }))}
                        className="w-8 h-8 cursor-pointer"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      日历文字大小：{localSettings.calendarFontSize}px
                    </label>
                    <input
                      type="range"
                      min="10"
                      max="24"
                      step="1"
                      value={localSettings.calendarFontSize}
                      onChange={(e) => {
                        const value = parseInt(e.target.value)
                        setLocalSettings(prev => ({ ...prev, calendarFontSize: value }))
                      }}
                      className="w-full"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>10px</span>
                      <span>24px</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      日历文字字体
                    </label>
                    <select
                      value={localSettings.calendarFontFamily}
                      onChange={(e) => setLocalSettings(prev => ({ ...prev, calendarFontFamily: e.target.value }))}
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="inherit">默认字体</option>
                      <option value="Arial, sans-serif">Arial</option>
                      <option value="'Microsoft YaHei', sans-serif">微软雅黑</option>
                      <option value="'SimSun', serif">宋体</option>
                      <option value="'SimHei', sans-serif">黑体</option>
                      <option value="consolas, monospace">Consolas (等宽)</option>
                      <option value="'Courier New', monospace">Courier New</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* 分组 4：预览区域（扩大） */}
              <div className="border border-gray-200 rounded-lg p-4 bg-white">
                <p className="text-sm font-medium text-gray-700 mb-3">预览效果</p>
                <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  {/* 预览顶部导航 */}
                  <div className="flex items-center justify-between mb-3 pb-2 border-b border-gray-200">
                    <button
                      style={{ color: localSettings.navButtonColor }}
                      className="px-2 py-1 rounded hover:bg-gray-200"
                    >
                      ‹
                    </button>
                    <span
                      style={{
                        color: localSettings.headerTextColor,
                        fontSize: `${localSettings.headerTextSize}px`,
                        fontFamily: localSettings.headerTextFont,
                        fontWeight: 'bold'
                      }}
                    >
                      2026 年 3 月
                    </span>
                    <button
                      style={{ color: localSettings.navButtonColor }}
                      className="px-2 py-1 rounded hover:bg-gray-200"
                    >
                      ›
                    </button>
                    <button
                      style={{
                        color: localSettings.todayButtonColor,
                        backgroundColor: localSettings.todayButtonBgColor
                      }}
                      className="px-2 py-1 text-sm rounded ml-2"
                    >
                      今
                    </button>
                  </div>
                  {/* 预览星期标题 */}
                  <div className="grid grid-cols-7 gap-1 mb-2">
                    {['一', '二', '三', '四', '五', '六', '日'].map(day => (
                      <div
                        key={day}
                        className="text-center font-medium py-1"
                        style={{
                          color: localSettings.weekDayTextColor,
                          fontSize: `${localSettings.weekDayTextSize}px`
                        }}
                      >
                        周{day}
                      </div>
                    ))}
                  </div>
                  {/* 预览日期 */}
                  <div className="grid grid-cols-7 gap-1">
                    {[15, 16, 17, 18, 19, 20, 21].map(day => (
                      <div
                        key={day}
                        className="text-center p-2 border border-gray-200 rounded bg-white"
                      >
                        <div
                          style={{
                            color: localSettings.calendarColor,
                            fontSize: `${localSettings.calendarFontSize}px`,
                            fontFamily: localSettings.calendarFontFamily
                          }}
                        >
                          {day}
                        </div>
                        <div
                          className="opacity-75"
                          style={{
                            fontSize: `${Math.max(10, localSettings.calendarFontSize - 2)}px`,
                            fontFamily: localSettings.calendarFontFamily
                          }}
                        >
                          腊月
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 窗口标签页 */}
          {activeTab === 'window' && (
            <div className="space-y-4">
              <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-green-900 mb-2">✅ 桌面常驻显示已启用</h3>
                <p className="text-xs text-green-800 leading-relaxed">
                  窗口已设置为桌面常驻模式：<br/>
                  • 显示在壁纸上层，其他应用下层<br/>
                  • 不在任务栏显示<br/>
                  • 不在 Alt+Tab 切换列表中出现<br/>
                  • 窗口位置和大小时刻保存
                </p>
              </div>
              
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">窗口信息</h3>
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-gray-500 text-xs mb-1">宽度</div>
                    <div className="text-gray-900 font-medium">{localSettings.windowWidth}px</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-gray-500 text-xs mb-1">高度</div>
                    <div className="text-gray-900 font-medium">{localSettings.windowHeight}px</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-gray-500 text-xs mb-1">X 坐标</div>
                    <div className="text-gray-900 font-medium">{localSettings.windowX}px</div>
                  </div>
                  <div className="bg-gray-50 p-3 rounded-lg">
                    <div className="text-gray-500 text-xs mb-1">Y 坐标</div>
                    <div className="text-gray-900 font-medium">{localSettings.windowY}px</div>
                  </div>
                </div>
              </div>
              
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <h3 className="text-sm font-semibold text-amber-900 mb-2">💡 使用提示</h3>
                <ul className="text-xs text-amber-800 space-y-1 list-disc list-inside">
                  <li>右键点击系统托盘图标可快速显示/隐藏窗口</li>
                  <li>窗口位置会自动保存，下次启动时恢复</li>
                  <li>开启鼠标穿透模式后可与桌面图标交互</li>
                  <li>如需调整窗口位置，直接拖拽即可</li>
                </ul>
              </div>
              
              {/* 开机自启动设置 */}
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">开机自启动</h3>
                
                <div className="space-y-3">
                  <label className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
                    <input
                      type="checkbox"
                      checked={localSettings.autoLaunch || false}
                      onChange={(e) => {
                        const enabled = e.target.checked
                        setLocalSettings(prev => ({ 
                          ...prev, 
                          autoLaunch: enabled,
                          // 如果启用自启动，默认也启用隐藏启动
                          launchHidden: enabled ? (prev.launchHidden ?? true) : prev.launchHidden
                        }))
                        // 立即应用设置
                        if (window.api) {
                          window.api.setAutoLaunch(enabled)
                        }
                      }}
                      className="mt-1 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-sm font-medium text-gray-900">开机自启动</div>
                      <div className="text-xs text-gray-500 mt-1">
                        系统启动时自动运行桌面日历
                      </div>
                    </div>
                  </label>
                  
                  {localSettings.autoLaunch && (
                    <label className="flex items-start space-x-3 p-3 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer">
                      <input
                        type="checkbox"
                        checked={localSettings.launchHidden || false}
                        onChange={(e) => {
                          const enabled = e.target.checked
                          setLocalSettings(prev => ({ ...prev, launchHidden: enabled }))
                          // 立即应用设置
                          if (window.api) {
                            window.api.setLaunchHidden(enabled)
                          }
                        }}
                        className="mt-1 w-4 h-4 text-blue-600 border-gray-300 rounded focus:ring-blue-500"
                      />
                      <div className="flex-1">
                        <div className="text-sm font-medium text-gray-900">隐藏启动</div>
                        <div className="text-xs text-gray-500 mt-1">
                          自启动时不显示窗口，可通过托盘图标显示
                        </div>
                      </div>
                    </label>
                  )}
                </div>
              </div>

              {/* 定时同步设置 */}
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-gray-700 mb-3">定时同步设置</h3>
                
                <div className="space-y-3">
                  <div className="p-3 bg-gray-50 rounded-lg">
                    <div className="text-sm font-medium text-gray-900 mb-2">每天自动同步时间</div>
                    <div className="text-xs text-gray-500 mb-3">
                      设置每天自动将本地日程同步到飞书的时间
                    </div>
                    
                    <div className="flex items-center gap-2">
                      <div className="flex items-center gap-1">
                        <label className="text-xs text-gray-600">时:</label>
                        <select
                          value={syncTimeHour}
                          onChange={(e) => setSyncTimeHour(parseInt(e.target.value))}
                          className="px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {Array.from({ length: 24 }, (_, i) => (
                            <option key={`h-${i}`} value={i}>
                              {i.toString().padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      </div>
                      
                      <span className="text-gray-600 font-medium">:</span>
                      
                      <div className="flex items-center gap-1">
                        <label className="text-xs text-gray-600">分:</label>
                        <select
                          value={syncTimeMinute}
                          onChange={(e) => setSyncTimeMinute(parseInt(e.target.value))}
                          className="px-2 py-1 text-sm border border-gray-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                        >
                          {Array.from({ length: 60 }, (_, i) => (
                            <option key={`m-${i}`} value={i}>
                              {i.toString().padStart(2, '0')}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    
                    <div className="mt-2 text-xs text-blue-600">
                      当前设置：每天 {syncTimeHour.toString().padStart(2, '0')}:{syncTimeMinute.toString().padStart(2, '0')} 自动同步
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* 固定底部按钮 */}
        <div className="border-t border-gray-200 p-6 bg-white sticky bottom-0">
          <div className="flex justify-end gap-3">
            <button
              onClick={onClose}
              className="px-4 py-2 text-gray-600 hover:bg-gray-100 rounded-md transition-colors"
            >
              取消
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-2 bg-blue-500 text-white rounded-md hover:bg-blue-600 transition-colors shadow-sm"
            >
              保存
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
