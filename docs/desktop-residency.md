# 桌面驻留机制（壁纸之上、应用之下）

> 本文说明日历窗口如何做到「常驻桌面、Win+D 不消失、永不覆盖其他应用」。
> 涉及 `native/` 原生插件、`src/main/index.ts` 中的挂靠逻辑。
> 最后更新：2026-11-11

---

## 1. 目标行为

| 行为 | 期望 |
|---|---|
| 显示位置 | 壁纸之上、所有应用之下（像壁纸的一部分） |
| Win+D / 「显示桌面」 | 窗口**不消失、不被最小化** |
| 其他应用盖住窗口 | 窗口老实待在下面，**不骑到应用上面** |
| 点击窗口 | 键盘焦点进入（可打字、可用中文输入法），但**不越级** |
| 交互 | 拖动、改日程、复选框等一切正常 |

---

## 2. 走过的弯路（为什么常规做法都不行）

这些方案都实测失败，记录在此避免重复踩坑：

| 方案 | 现象 | 根因 |
|---|---|---|
| `SetParent(hwnd, WorkerW)` 嵌入壁纸层 | 能显示，但**完全收不到鼠标点击/输入** | 跨进程父窗口：点击被壁纸层的图标视图吃掉。子窗口在别的进程里拿不到输入 |
| 定时器周期性 `SetWindowPos(HWND_TOP, NOACTIVATE)` | 点击或拖动后仍会**短暂盖在其他应用之上** | 每次调用都在制造一次 Z 序脉冲；Chromium 重绘时也会内部置顶，压制只能事后追赶 |
| `EVENT_OBJECT_REORDER` 事件驱动压制 | 同上，仍有可感知的越级 | 根因未变：仍在"顶层窗口"这个身份里抢 Z 序 |
| `WS_EX_NOACTIVATE` + `HWND_TOP` | 不越级了，但 **Win+D 后消失**；且中文输入法不可用 | 窗口不可激活 → 拿不到键盘焦点 → IME 失效 |
| 监视线程检测 `IsWindowVisible` / `IsIconic` / `DWMWA_CLOAKED` | 日志零记录，窗口却看不见 | 窗口自身状态毫无变化，是被别的东西盖住/挡住 |

**结论：问题不在"压制速度"，而在"窗口身份"。**

---

## 3. 逆向 365 桌面日历得到的真机制

对 `%APPDATA%\CalendarTask`（desktopcal.exe）做静态分析 + 运行时探针，得到三条硬证据：

```
① explorer.exe (pid 14912) 加载了 dkdockexplorerx64.dll
② 日历窗口: class='xUIWindow' style=0x86000000 (WS_POPUP|CLIPSIBLINGS|CLIPCHILDREN)
              exstyle=0x800A0     (WS_EX_LAYERED|WS_EX_TOOLWINDOW|WS_EX_TRANSPARENT)
              owner = SysListView32  ← 桌面图标列表控件（explorer 进程内）
③ dkdockexplorerx64.dll 导出 DockExplorer / UndockExplorer / UnsubClassExplorer，
   导入 SetWindowsHookExW（注入）、SetWindowLongPtrW + CallWindowProcW（子类化）、
   OpenProcess + CreateToolhelp32Snapshot（定位 explorer），
   含 UTF-16 字符串 WorkerW / SHELLDLL_DefView / SysListView32
```

**它的架构是三层：**

1. **属主挂靠**：把窗口的「属主」设成桌面图标控件 `SysListView32`。窗口仍是顶层身份（输入正常），但"归属桌面"。
2. **explorer 注入**：DLL 注入 explorer，子类化桌面窗口，用来截获落在桌面层的鼠标消息。
3. **点击穿透层 + 转发**：桌面层那层是 `WS_EX_TRANSPARENT`（点击穿透），真实点击由注入的 DLL 转给日历进程。

**Win+D 免疫的根本原因**：Explorer 的「显示桌面」只处理顶层窗口，而"归属桌面"的窗口被当作桌面的一部分，不在处理范围内；同时它的 Z 序永远贴着自己的属主（桌面），天然是"壁纸之上、应用之下"。

---

## 4. 本项目的实现（不需要注入 explorer）

第 2 层注入是为了解决"点击穿透层的输入转发"，本项目的窗口直接可见可点，因此**只需第 1 层**：

```
┌─────────────────────────────────────────────┐
│  普通应用窗口（浏览器、微信……）              │  ← 永远在日历之上
├─────────────────────────────────────────────┤
│  日历窗口（owner = 桌面 SysListView32）      │  ← 本项目的窗口
├─────────────────────────────────────────────┤
│  WorkerW / 壁纸                              │
└─────────────────────────────────────────────┘
```

### 4.1 属主挂靠（`native/src/lib.rs: dock_to_desktop`）

```rust
// 1) 找桌面图标控件：Progman/WorkerW → SHELLDLL_DefView → SysListView32
// 2) 设属主（注意不是 SetParent）
SetWindowLongPtrW(hwnd, GWLP_HWNDPARENT /* -8 */, host);
```

- **必须用 `GWLP_HWNDPARENT`（设属主），不能用 `SetParent`**：跨进程 `SetParent` 实测直接失败，且即使成功也会丢输入。
- 属主设为桌面后，窗口仍可激活 → **键盘、中文输入法完全正常**（这是相对纯 C++ 方案的关键优势）。

### 4.2 位置：`HWND_BOTTOM` 而不是 `HWND_TOP`

```rust
SetWindowPos(hwnd, HWND_BOTTOM, 0, 0, 0, 0,
             SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOSENDCHANGING);
```

| 取值 | 结果 |
|---|---|
| `HWND_TOP` | 普通窗口层**最顶** → 压在浏览器/微信之上 ❌ |
| 属主句柄当插入点 | `hWndInsertAfter` 只接受顶层窗口，属主是**子窗口** → 调用失败，等于没执行 ❌ |
| `HWND_BOTTOM` | 普通窗口层**最底**，且 Windows 强制"被拥有的窗口必须在其属主之上" → 正好落在壁纸之上、所有应用之下 ✅ |

这也是 Rainmeter「OnDesktop」位置的实现方式。

### 4.3 守护线程（`start_owner_guard`）

窗口可激活的代价是：**点击会让系统把它提到 Z 序最顶**，于是守护线程负责拉回来：

- 用 `SetWinEventHook(EVENT_SYSTEM_FOREGROUND)` 监听前台切换；
- 检测到前台变成自己的窗口 → 立即 `HWND_BOTTOM` 拉回；
- 并在随后 400ms 内以 **40ms 节奏反复拉回**（"连击重放"），防止系统延后提起导致残留；
- 每 1 秒做一次**属主健康检查**：若桌面窗口句柄失效（explorer 重启）或属主被改，自动重新挂靠。

### 4.4 代码位置

| 位置 | 作用 |
|---|---|
| `native/src/lib.rs` | 原生实现：`dock_to_desktop` / `start_owner_guard` / `undock` / `stop_owner_guard` / `zorder_report`（诊断） |
| `src/main/index.ts` → `loadDockNative()` | 用 `createRequire(import.meta.url)` 加载 `.node`（主进程是 ESM） |
| `src/main/index.ts` → `setupDesktopDock()` | `ready-to-show` 后 300ms 挂靠 + 启守护 |
| `src/main/index.ts` → `mainWindow.on('show')` | 隐藏后再显示时补挂一次（`[dock:reshow]`） |
| `src/main/index.ts` → `app.on('before-quit')` | 退出前停止守护线程 |
| `electron-builder.json` → `extraResources` | 打包时把 `workerw.node` 放到 `resources/`（避开 asar） |

---

## 5. 重新编译原生插件

修改 `native/src/lib.rs` 后需要重新编译并替换产物：

```bash
cd native
cargo build --release
cp target/release/workerw.dll ../native/workerw.node
```

要求：Rust 工具链（`rustup` 安装，cargo 在 PATH 中）、Windows 上使用 MSVC 目标。

> `native/target/` 已在 `.gitignore` 中忽略；`workerw.node`（约 230KB）与 `Cargo.lock` **需要提交**，
> 前者是运行时必需，后者锁定依赖版本以保证日后可复现编译。

---

## 6. 打包注意事项

- 插件不进 asar：`electron-builder.json` 已配置 `extraResources`，打包后位于 `resources/workerw.node`。
- 主进程按两个路径依次尝试加载，任一存在即可：

```
打包后： <安装目录>/resources/workerw.node
开发时： <项目根>/native/workerw.node
```

- 若插件缺失，应用仍可正常启动（`try/catch` 降级），只是失去驻留特性，控制台会有
  `[dock] 未找到 workerw.node，驻留功能不可用`。

---

## 7. 验证清单

启动后按顺序验证，控制台应出现：

```
[dock] 原生插件已加载: ...\workerw.node
[dock:init] 属主已挂靠: hwnd=0x... 新属主=0x...(桌面ListView) OK
[dock:guard] 守护已启动 hwnd=0x...
```

| # | 操作 | 期望 |
|---|---|---|
| 1 | 按 Win+D / 点任务栏「显示桌面」 | 日历不消失、不被最小化 |
| 2 | 打开浏览器/微信盖住日历 | 日历在下面，不越级 |
| 3 | 点击日历 | 不浮到应用之上；键盘焦点仍能进入 |
| 4 | 在日历里打字（含中文） | 正常输入 |
| 5 | 拖动窗口、改日程、勾选复选框 | 正常 |
| 6 | 托盘隐藏 → 点托盘显示 | 重新出现后仍在桌面层（日志有 `[dock:reshow]`） |

诊断辅助：`zorder_report(hwnd)` 返回本窗口在顶层 Z 序中的位置、上下方窗口类名、可见性。
位置数值越大越靠底层；理想状态下"下方窗口"应为 `WorkerW` 或 `Progman`。

---

## 8. 故障排查

**Q：Win+D 后日历消失了？**
先看日志有没有 `[dock:init] ... OK`。若没有，说明挂靠没执行（插件未加载或路径不对）；若有，检查
`node_modules/electron/dist/electron.exe` 是否被以 `ELECTRON_RUN_AS_NODE=1` 启动（该变量会让
Electron 退化为 Node，导致主进程根本不建窗口）。

**Q：点击日历又跳到其他应用上面了？**
检查守护线程是否启动（`[dock:guard] 守护已启动`）。守护停止后窗口被激活就没人拉回来了。

**Q：explorer 崩溃/重启后失效？**
守护线程每秒检查属主，发现桌面窗口句柄变化会自动重挂，通常 1 秒内自愈。
极端情况（装过动态壁纸类软件、桌面美化工具重建了 WorkerW）可点托盘隐藏再显示，触发 `[dock:reshow]`。

**Q：日历被其他窗口遮住时，点它打字看不见内容？**
这是**设计取舍**：本项目采用"严格不越级"，窗口永不覆盖其他应用。日常使用建议先把其他应用最小化。
若希望"点击时临时浮起、失焦后回落"，可修改守护策略（把 `EVENT_SYSTEM_FOREGROUND` 拉回改为
监听 `EVENT_OBJECT_FOCUS` 失效即拉回）。

**Q：截图/录屏里看不到日历？**
某些录屏或远控软件按"顶层窗口"枚举，桌面层窗口可能被跳过。这是正常现象，不影响实际显示。

---

## 9. 已知限制

1. **严格不越级**：被应用遮挡时不可见（配合"先最小化其他应用"的使用习惯）。
2. **仅 Windows**：全部依赖 Win32 语义；macOS/Linux 上 `loadDockNative()` 直接返回 `null`，应用照常运行。
3. **不能替代桌面图标交互**：窗口覆盖区域会挡住下层桌面图标的点击。
4. **依赖 explorer 的桌面窗口**：若第三方软件彻底替换了桌面（如某些壳层工具），挂靠可能失效。

---

## 10. 相关验证工程

| 工程 | 用途 |
|---|---|
| `D:\Ollama\trae_pro\cal-widget-cpp` | 纯 Win32 + GDI+ 参考实现（v6），用于验证机制本身、隔离框架因素 |
| `D:\Ollama\trae_pro\cal-widget-test` | Electron 验证工程，含 `zorder_report` 诊断与 Z 序日志，移植前的试验田 |

两个工程都保留着，作为**回归测试基准**：以后换 Electron 大版本或改守护策略时，先在这两个工程上验证行为，再动主项目。
