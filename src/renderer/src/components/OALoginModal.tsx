import { useState, useEffect } from 'react'

interface OALoginModalProps {
  isOpen: boolean
  onClose: () => void
  loginUrl: string
  onTokenReceived: (token: string) => void
}

export default function OALoginModal({ isOpen, onClose, loginUrl, onTokenReceived }: OALoginModalProps) {
  const [currentUrl, setCurrentUrl] = useState('')
  const [token, setToken] = useState('')
  const [status, setStatus] = useState('请输入 OA 登录地址')

  useEffect(() => {
    if (isOpen) {
      setCurrentUrl(loginUrl || '')
      setToken('')
      setStatus('请输入 OA 登录地址')
    }
  }, [isOpen, loginUrl])

  const handleOpenLogin = () => {
    if (currentUrl) {
      window.open(currentUrl, '_blank', 'width=900,height=700')
      setStatus('已在新窗口打开登录页面，请在浏览器中完成登录')
    }
  }

  const handleSubmit = () => {
    if (token.trim()) {
      onTokenReceived(token.trim())
      setStatus('✅ Token 已保存！')
      setTimeout(() => onClose(), 1000)
    }
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]">
      <div className="bg-white rounded-lg shadow-xl w-[600px] flex flex-col">
        {/* 标题栏 */}
        <div className="flex items-center justify-between px-4 py-3 border-b">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">OA 扫码登录</span>
            <span className="text-xs text-gray-500">{status}</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-lg font-bold leading-none" title="关闭">✕</button>
        </div>

        {/* 内容区域 */}
        <div className="p-4 space-y-4">
          {/* 步骤 1: 打开登录页面 */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-700">第 1 步：输入 OA 登录地址</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={currentUrl}
                onChange={(e) => setCurrentUrl(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border rounded focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="如 https://person.hpq.sh.cn"
              />
              <button
                onClick={handleOpenLogin}
                className="px-4 py-2 bg-blue-500 text-white text-sm rounded hover:bg-blue-600 whitespace-nowrap"
              >
                打开登录页
              </button>
            </div>
          </div>

          {/* 步骤 2: 获取 Token */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-700">第 2 步：获取 Token</label>
            <div className="bg-blue-50 border border-blue-200 rounded p-3">
              <ol className="text-xs text-blue-800 space-y-1 list-decimal list-inside">
                <li>在打开的浏览器页面中完成扫码登录</li>
                <li>按 <kbd className="px-1 py-0.5 bg-white rounded border text-xs">F12</kbd> 打开开发者工具</li>
                <li>切换到 <strong>Application</strong>（应用）标签</li>
                <li>左侧找到 <strong>Cookies</strong> → 点击对应域名</li>
                <li>找到 <code className="px-1 py-0.5 bg-white rounded">_sso_token</code>，复制 Value 值</li>
              </ol>
            </div>
          </div>

          {/* 步骤 3: 粘贴 Token */}
          <div className="space-y-2">
            <label className="text-xs font-medium text-gray-700">第 3 步：粘贴 Token</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="flex-1 px-3 py-2 text-sm border rounded focus:outline-none focus:ring-2 focus:ring-green-500 font-mono"
                placeholder="粘贴从浏览器复制的 Token..."
              />
              <button
                onClick={handleSubmit}
                disabled={!token.trim()}
                className="px-4 py-2 bg-green-500 text-white text-sm rounded hover:bg-green-600 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                保存
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
