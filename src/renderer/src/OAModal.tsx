import { useState, useEffect } from 'react'
import { Settings } from '../../types'
import OALoginModal from './components/OALoginModal'

interface OAModalProps {
  isOpen: boolean
  onClose: () => void
  settings: Settings
  onSaveSettings: (settings: Settings) => void
}

export function OAModal({ isOpen, onClose, settings, onSaveSettings }: OAModalProps) {
  const [localSettings, setLocalSettings] = useState<Settings>(settings)
  const [showLogin, setShowLogin] = useState(false)
  const [loginUrl, setLoginUrl] = useState('')

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(settings)
    }
  }, [isOpen, settings])

  const handleSave = () => {
    onSaveSettings(localSettings)
    onClose()
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-2xl w-[500px] max-h-[600px] flex flex-col">
        {/* 标题 */}
        <div className="p-4 border-b border-gray-200 flex items-center justify-between">
          <h2 className="text-base font-bold">OA 同步设置</h2>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 text-lg"
          >
            ✕
          </button>
        </div>

        {/* 内容 */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* 功能开关 */}
          <label className="flex items-center text-sm">
            <input
              type="checkbox"
              checked={localSettings.enableOASync ?? false}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, enableOASync: e.target.checked }))}
              className="mr-2"
            />
            启用 OA 同步功能
          </label>

          {/* Token 配置 */}
          <div>
            <label className="block text-xs text-gray-600 mb-1">OA Token</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={localSettings.oaToken ?? ''}
                onChange={(e) => setLocalSettings(prev => ({ ...prev, oaToken: e.target.value }))}
                placeholder="从浏览器 Cookie 中复制 _sso_token 粘贴到此处"
                className="flex-1 px-2 py-1 text-xs border rounded font-mono"
              />
              <button
                onClick={() => {
                  setLoginUrl(localSettings.oaLoginUrl || '')
                  setShowLogin(true)
                }}
                className="px-3 py-1 bg-green-500 text-white text-xs rounded hover:bg-green-600 whitespace-nowrap"
              >
                获取 Token
              </button>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              点击"获取 Token"打开指引页面，或从浏览器 Cookie 中复制 _sso_token 粘贴到此处
            </p>
          </div>

          {/* API 地址配置 */}
          <div>
            <label className="block text-xs text-gray-600 mb-1">OA API 地址</label>
            <input
              type="text"
              value={localSettings.oaApiUrl ?? ''}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, oaApiUrl: e.target.value }))}
              placeholder="如：https://hpgateway.hpq.sh.cn/api/private/worklog/worklog/savePersonalLog"
              className="w-full px-2 py-1 text-xs border rounded"
            />
          </div>

          {/* 登录 URL 配置 */}
          <div>
            <label className="block text-xs text-gray-600 mb-1">OA 登录页面地址（可选）</label>
            <input
              type="text"
              value={localSettings.oaLoginUrl ?? ''}
              onChange={(e) => setLocalSettings(prev => ({ ...prev, oaLoginUrl: e.target.value }))}
              placeholder="留空使用默认地址，或粘贴你自己的 OA 登录地址"
              className="w-full px-2 py-1 text-xs border rounded"
            />
          </div>

          {/* 用户信息 */}
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-xs text-gray-600 mb-1">用户名</label>
              <input
                type="text"
                value={localSettings.oaUserName ?? ''}
                onChange={(e) => setLocalSettings(prev => ({ ...prev, oaUserName: e.target.value }))}
                className="w-full px-2 py-1 text-xs border rounded"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">OA 编码</label>
              <input
                type="text"
                value={localSettings.oaParticipantCode ?? ''}
                onChange={(e) => setLocalSettings(prev => ({ ...prev, oaParticipantCode: e.target.value }))}
                className="w-full px-2 py-1 text-xs border rounded"
              />
            </div>
            <div>
              <label className="block text-xs text-gray-600 mb-1">单位</label>
              <input
                type="text"
                value={localSettings.oaUnitName ?? ''}
                onChange={(e) => setLocalSettings(prev => ({ ...prev, oaUnitName: e.target.value }))}
                className="w-full px-2 py-1 text-xs border rounded"
              />
            </div>
          </div>

          {/* 提示信息 */}
          <div className="text-xs text-gray-500 bg-gray-50 p-2 rounded space-y-1">
            <p>• 同步时关键字自动设为"日常工作"，无需手动选择</p>
            <p>• OA 日志仅允许补填过去 7 天，超出范围的日程同步时会自动跳过</p>
          </div>
        </div>

        {/* OA 登录弹窗 */}
        <OALoginModal
          isOpen={showLogin}
          onClose={() => setShowLogin(false)}
          loginUrl={loginUrl}
          onTokenReceived={(token) => {
            setLocalSettings(prev => ({ ...prev, oaToken: token }))
            setShowLogin(false)
          }}
        />

        {/* 底部按钮 */}
        <div className="border-t border-gray-200 p-4 flex justify-end gap-3">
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
  )
}
