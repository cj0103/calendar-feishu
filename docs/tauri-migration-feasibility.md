# calendar-feishu：Electron → Rust 内核迁移可行性评估

> 评估日期：2026-12-18
> 结论先行：**技术上可行，但"值不值得"取决于迁移目的。** 见文末决策建议。

---

## 0. 先厘清一个关键概念："Rust 内核"到底指什么

Electron 的架构是两层：**Chromium（渲染 + 网络 + 沙箱）** + **Node.js（主进程/系统能力）**。
所谓"转写至 Rust 内核"，业界只有两种落法：

| 方案 | 渲染层 | 系统层（主进程） | 本质 |
|---|---|---|---|
| **A. Tauri 2** | WebView2（Edge/Chromium 内核） | **Rust** | 只把"主进程"换成 Rust，前端仍是 React |
| **B. 纯 Rust GUI** | 自绘（egui / iced / Slint） | Rust | 连 Chromium 一起去掉，UI 全部重写 |

**关键事实：无论 A 还是 B，"渲染引擎"都不是你写的 Rust。**
- 方案 A 的渲染仍是微软 WebView2（就是 Edge 的 Chromium 内核），只是不再捆绑一整个 Electron/Chromium。
- 方案 B 才是"纯 Rust"，但意味着 9000+ 行 React UI 全部推倒重来，且要自研日历、表单、弹窗、拖拽——工程量是前者的 5~10 倍。

**本评估以方案 A（Tauri 2）为主线**，因为它是唯一能复用现有 React 前端、风险可控的路径。

---

## 1. 现状盘点（迁移工作量的分母）

### 1.1 代码规模

| 层 | 文件数 | 行数 | 迁移性质 |
|---|---|---|---|
| 主进程 `src/main/` | 6 | ~1993 | **逐行重写为 Rust**（逻辑翻译） |
| preload `src/preload/` | 1 | 102 | 被 Tauri `invoke` 机制取代 |
| 渲染进程 `src/renderer/` | 30 | ~7359 | **基本原样保留**（React + Tailwind） |
| 原生驻留插件 `native/` | 346 | 346 | **可直接并入 Rust**（省掉 napi 胶水） |
| **合计** | ~40 | ~9800 | — |

### 1.2 主进程功能清单（= 要翻译成 Rust 的 API 面）

共 **37 个 IPC 通道**，分五类：

| 类别 | 通道数 | 代表性功能 | Rust 对应方案 |
|---|---|---|---|
| 窗口管理 | 11 | 隐藏/透明度/位置保存/壁纸模式 | Tauri window API + 自定义命令 |
| 飞书 API | 19 | OAuth、日历 CRUD、日程 CRUD | `reqwest` + `serde` 重写 |
| 开机自启 | 4 | `setLoginItemSettings` | Tauri autostart 插件 |
| 文件导入导出 | 2 | JSON 保存/打开对话框 | Tauri dialog 插件 |
| **OA 同步** | **2** | `oa:setApiUrl` / `oa:savePersonalLog` | **删除（见第 3 节）** |

### 1.3 外部依赖映射

| 现用（Node/TS） | 用途 | Rust 替代 | 风险 |
|---|---|---|---|
| `axios` | 飞书 HTTP | `reqwest` | 低 |
| `electron-store` | 本地配置 | `serde_json` + 文件 | 低 |
| `crypto-js` | 加密 | `ring` / `sha2` | 低 |
| `lunar-calendar` | **农历** | **无成熟 Rust crate** | **高 ⚠️** |
| `electron` Tray/Menu/dialog | 系统 UI | Tauri 插件 | 中 |

---

## 2. 可行性评估：三条"硬骨头"

### ⚠️ 骨头一：农历算法（最大技术风险）

`lunar-calendar`（npm）提供农历、干支、宜忌、节气。Rust 生态**没有等价的成熟库**。可选路径：

1. **移植**：把 JS 算法逐行翻成 Rust（算法本身不复杂，但要仔细核对闰月/节气边界，**易出错**）。
2. **引入国内农历数据**：如 `lunar-typescript` 的 Rust 移植版（社区质量参差）。
3. **保留一小段 JS**：在 WebView 里跑农历计算（违背"去 Node"初衷，不推荐）。

**这是迁移中唯一可能"卡住"的技术点**，需要在 PoC 阶段优先验证。

### ⚠️ 骨头二：localStorage → 文件持久化（最大重构面）

现状：**46 处** `localStorage` 调用，分散在 5 个文件，存了 8 类数据：

```
calendar-events（日程，核心）      calendar-settings（设置）
calendar-sticky-notes（便签）     calendar-contacts（通讯录）
calendar-long-term-reminders      sync-queue-v2（同步队列）
feishu_sync_token                 feishu_last_sync_time
```

Tauri 的 WebView2 **不保证 localStorage 跨版本/跨启动持久**（且属于"隐藏存储"，不可控）。
**必须**把这 46 处全部改为走 Rust 后端的文件存储（`app_data_dir/*.json`），这是一次**侵入式重构**，涉及 `App.tsx`、`SyncManager.ts`、`syncQueue.ts`、`syncUtils.ts`。

> 附带收益：数据从"浏览器沙箱"变成"明文 JSON 文件"，**用户可备份、可迁移、可审计**——对政务场景反而是加分项。

### ⚠️ 骨头三：窗口行为对齐（驻留机制的延续）

现有驻留是 `native/workerw.node`（属主挂靠 + 守护线程）。迁到 Tauri 后：
- **好消息**：`native/src/lib.rs` 的 Rust 代码可**直接编进 Tauri 主程序**，省掉 napi 桥接，反而更干净。
- **要做**：把 `dock_to_desktop` / `start_owner_guard` 改成 Tauri command，在 `setup()` 里拿 `hwnd` 后调用。
- **风险**：Tauri 窗口默认带 WebView2 子窗口层级，需确认挂靠后**输入/IME 仍正常**（之前 Electron 已验证过，Tauri 需复测）。

---

## 3. OA 同步模块删除方案（可立即执行，独立于迁移）

### 3.1 删除清单（共 9 处）

| # | 文件 | 删除内容 | 行数估计 |
|---|---|---|---|
| 1 | `src/main/index.ts` | `oa:setApiUrl` + `oa:savePersonalLog` 两个 handler + `oa-config.json` 读写 + 证书绕过段 | ~180 行 |
| 2 | `src/preload/index.ts` | `setOAApiUrl` / `savePersonalLog` 两个桥接方法 | ~15 行 |
| 3 | `src/renderer/src/OAModal.tsx` | **整个文件删除** | 174 行 |
| 4 | `src/renderer/src/components/OALoginModal.tsx` | **整个文件删除** | 112 行 |
| 5 | `src/renderer/src/components/OASettingsTab.tsx` | **整个文件删除** | 110 行 |
| 6 | `src/renderer/src/services/oa-api.ts` | **整个文件删除** | 64 行 |
| 7 | `src/renderer/src/App.tsx` | `OAModal` import/挂载、`isOAOpen` 状态、📝 按钮、OA 同步回调（~70 行） | ~90 行 |
| 8 | `src/renderer/src/types.ts` | `oaSynced`/`oaSyncTime`/`enableOASync`/`oaToken` 等 8 个字段 | ~10 行 |
| 9 | `src/renderer/src/sync/SyncManager.ts` | `onOASyncTrigger` 回调注册与触发点 | ~20 行 |

**合计可删除约 660 行**，且删的全是"边缘功能"，主链路（日历 + 飞书同步）零影响。

### 3.2 删除顺序（先易后难，每步可独立验证）

```
第 1 步：删 4 个独立文件（OAModal / OALoginModal / OASettingsTab / oa-api.ts）
第 2 步：摘 App.tsx 的挂载点、按钮、回调
第 3 步：摘 preload 与主进程的 OA handler
第 4 步：清理 types.ts 字段 + SyncManager 回调
第 5 步：npm run dev 回归（日历显示 / 飞书同步 / 导入导出 三大主功能）
```

### 3.3 数据兼容处理

- 老用户 `localStorage` 里残留的 `oaSynced`/`oaToken` 字段：**读取时忽略即可**，无需清洗（JSON 多余字段不影响解析）。
- `oa-config.json`（userData 下）：可留一个"启动时清理"钩子，也可不管（无害）。

---

## 4. 迁移收益 vs 成本（决策核心）

### ✅ 收益（如果做）

| 收益 | 说明 |
|---|---|
| **安装包瘦身** | Electron ~150MB → Tauri ~10MB（WebView2 系统自带） |
| **内存下降** | 去掉独立 Chromium 进程，低配机器更流畅 |
| **驻留更原生** | 驻留代码并入 Rust 主程序，少一层 napi |
| **数据可控** | localStorage → 明文 JSON，可备份可审计 |
| **安全面收窄** | 去掉 Node 主进程，攻击面更小 |

### ❌ 成本（如果做）

| 成本 | 量级 |
|---|---|
| 主进程 1993 行 TS → Rust 重写 | **3~5 人天** |
| 46 处 localStorage → 文件存储重构 | **2~3 人天** |
| 农历算法 Rust 化（风险点） | **1~3 人天**（不确定） |
| 窗口/托盘/自启/对话框适配 | **1~2 人天** |
| 全功能回归测试 | **2 人天** |
| **合计** | **约 9~15 人天** |

### ⚖️ 关键判断

> **如果你的目的是"瘦身 + 驻留更稳"——现有 Electron 版已经做到驻留完美，迁移的边际收益不大。**
> **如果你的目的是"学 Rust / 长期维护一个原生技术栈的项目"——那值得做，且 OA 删除可以先行。**

---

## 5. 推荐路线（分两步走，风险隔离）

### 第一步（立即可做，低风险）：删除 OA 同步模块
- 与迁移无关，纯功能裁剪，**半天内可完成并验证**。
- 删完后代码更干净，**无论后续是否迁移 Tauri，这一步都不白做**。

### 第二步（可选，需你拍板）：Tauri 迁移 PoC
建议先做一个**最小验证**，而不是一上来全量迁移：
1. 用 Tauri 2 搭空壳，复用现有 React 前端（`frontendDist` 指向现有 renderer）。
2. 只打通**一条链路**：窗口显示 + 驻留挂靠 + 读一个本地 JSON。
3. 重点验证三件事：**驻留是否稳、IME 输入是否正常、WebView2 渲染是否与 Electron 一致**。
4. PoC 通过 → 再投入全量迁移；PoC 不过 → 及时止损，保留 Electron 版。

---

## 6. 风险登记表

| 风险 | 等级 | 缓解措施 |
|---|---|---|
| 农历算法无 Rust 库 | 🔴 高 | PoC 阶段优先验证；备选：移植 JS 算法并交叉比对 |
| localStorage 重构遗漏 | 🟡 中 | 用清单（8 个 key）逐一勾销；加自动化测试 |
| WebView2 与 Chromium 渲染差异 | 🟡 中 | PoC 对比截图；Tailwind 基本无差异 |
| 驻留机制在 Tauri 下失效 | 🟡 中 | native 代码可直接复用，风险低于预期 |
| 飞书 OAuth 回调（协议注册） | 🟢 低 | Tauri 支持 deep link，需配置 |

---

## 7. 需要你决策的三件事

1. **OA 删除**：是否现在执行？（建议：是，独立且无风险）
2. **迁移目的**：是为了瘦身/驻留，还是为了 Rust 技术栈？（决定要不要做第二步）
3. **若迁移**：先做 PoC（推荐）还是直接全量？