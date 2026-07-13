import { Settings } from '../types'

interface OASettingsTabProps {
  settings: Settings
  onUpdateSettings: (settings: Partial<Settings>) => void
  onOpenLogin: () => void
}

export default function OASettingsTab({ settings, onUpdateSettings, onOpenLogin }: OASettingsTabProps) {
  return (
    <div className="space-y-4">
      <h3 className="text-sm font-medium text-gray-700">OA 个人日志同步设置</h3>

      {/* 功能开关 */}
      <label className="flex items-center text-xs">
        <input
          type="checkbox"
          checked={settings.enableOASync ?? false}
          onChange={(e) => onUpdateSettings({ enableOASync: e.target.checked })}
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
            value={settings.oaToken ?? ''}
            onChange={(e) => onUpdateSettings({ oaToken: e.target.value })}
            placeholder="从浏览器 Cookie 中复制 _sso_token 粘贴到此处"
            className="flex-1 px-2 py-1 text-xs border rounded font-mono"
          />
          <button
            onClick={onOpenLogin}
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
          value={settings.oaApiUrl ?? ''}
          onChange={(e) => onUpdateSettings({ oaApiUrl: e.target.value })}
          placeholder="请输入 OA 系统的 API 地址（如：https://oa.example.com/api/worklog）"
          className="w-full px-2 py-1 text-xs border rounded"
        />
      </div>

      {/* 登录 URL 配置 */}
      <div>
        <label className="block text-xs text-gray-600 mb-1">OA 登录页面地址（可选）</label>
        <input
          type="text"
          value={settings.oaLoginUrl ?? ''}
          onChange={(e) => onUpdateSettings({ oaLoginUrl: e.target.value })}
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
            value={settings.oaUserName ?? ''}
            onChange={(e) => onUpdateSettings({ oaUserName: e.target.value })}
            className="w-full px-2 py-1 text-xs border rounded"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">OA 编码</label>
          <input
            type="text"
            value={settings.oaParticipantCode ?? ''}
            onChange={(e) => onUpdateSettings({ oaParticipantCode: e.target.value })}
            className="w-full px-2 py-1 text-xs border rounded"
          />
        </div>
        <div>
          <label className="block text-xs text-gray-600 mb-1">单位</label>
          <input
            type="text"
            value={settings.oaUnitName ?? ''}
            onChange={(e) => onUpdateSettings({ oaUnitName: e.target.value })}
            className="w-full px-2 py-1 text-xs border rounded"
          />
        </div>
      </div>

      {/* 提示信息 */}
      <div className="text-xs text-gray-500 bg-gray-50 p-2 rounded">
        <p> 同步时关键字自动设为"日常工作"，无需手动选择</p>
        <p> OA 日志仅允许补填过去 7 天，超出范围的日程同步时会自动跳过</p>
      </div>
    </div>
  )
}
