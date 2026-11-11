// cal-dock: Electron 桌面驻留插件 —— 属主挂靠（逆向 365 桌面日历得出的真机制）
//
// 【机制】把窗口的「属主」设为桌面图标控件 SysListView32（explorer 进程内）：
//   · 窗口仍是顶层 WS_POPUP 身份 → 输入/键盘/图层照常
//   · 属主是桌面 → Explorer 的 Win+D / 显示桌面把它当桌面一部分，不会隐藏/最小化
//   · Z 序永远贴在自己属主（桌面）之上 → 壁纸之上、所有应用之下，无需任何压制
//
// 注意：跨进程 SetParent 会失败（实测），必须用 SetWindowLongPtrW(GWLP_HWNDPARENT)。
// 与 C++ 参考实现 cal-widget-cpp/main.cpp (v6) 完全同一机制。
//
// 附带一个前台守护线程：Electron 窗口可激活（打字/中文输入需要），
// 被点击后系统会把它提到 Z 序最顶，守护线程立即把它放回属主之上（= 应用之下）。
// 同时负责 explorer 重启后的自动重挂。

use napi::bindgen_prelude::*;
use napi_derive::napi;
use std::sync::atomic::{AtomicBool, AtomicIsize, Ordering};
use windows::core::PCWSTR;
use windows::Win32::Foundation::{BOOL, HWND, LPARAM, WAIT_OBJECT_0, WPARAM};
use windows::Win32::System::Threading::GetCurrentThreadId;
use windows::Win32::UI::Accessibility::{SetWinEventHook, UnhookWinEvent, HWINEVENTHOOK};
use windows::Win32::UI::WindowsAndMessaging::{
    DispatchMessageW, FindWindowExW, FindWindowW, GetClassNameW, GetTopWindow, GetWindow,
    GetWindowLongPtrW, IsWindow, IsWindowVisible,
    MsgWaitForMultipleObjects, PeekMessageW, PostThreadMessageW, SetWindowLongPtrW, SetWindowPos,
    TranslateMessage, EVENT_SYSTEM_FOREGROUND, GW_HWNDNEXT, HWND_BOTTOM, MSG, PM_REMOVE, QS_ALLINPUT,
    SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_NOSENDCHANGING, WINDOW_LONG_PTR_INDEX,
    WINEVENT_OUTOFCONTEXT,
};

/// GWLP_HWNDPARENT：顶层窗口下设置的是「属主」；子窗口下是父窗口。
const GWLP_OWNER: WINDOW_LONG_PTR_INDEX = WINDOW_LONG_PTR_INDEX(-8);

const WM_QUIT_MSG: u32 = 0x0012;

static TARGET_HWND: AtomicIsize = AtomicIsize::new(0); // 我们的卡片窗口
static HOST_HWND: AtomicIsize = AtomicIsize::new(0);   // 桌面图标控件
static GUARD_RUNNING: AtomicBool = AtomicBool::new(false);
static GUARD_TID: AtomicIsize = AtomicIsize::new(0);
/// 连击重放截止时刻（unix 毫秒）：激活后系统可能稍晚才真正提起窗口，
/// 故在截止前以 40ms 节奏反复拉回，确保不残留"压在其他应用之上"的状态。
static RECHECK_UNTIL: AtomicIsize = AtomicIsize::new(0);

fn now_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

/// 找承载桌面图标的控件：Progman/WorkerW → SHELLDLL_DefView → SysListView32
unsafe fn find_desktop_icon_view() -> isize {
    let progman_cls = wide("Progman");
    let defview_cls = wide("SHELLDLL_DefView");
    let listview_cls = wide("SysListView32");
    let workerw_cls = wide("WorkerW");

    let mut defview = 0isize;
    let progman = FindWindowW(PCWSTR(progman_cls.as_ptr()), PCWSTR::null());
    if let Ok(p) = progman {
        if !p.is_invalid() {
            if let Ok(dv) = FindWindowExW(
                p,
                HWND(std::ptr::null_mut()),
                PCWSTR(defview_cls.as_ptr()),
                PCWSTR::null(),
            ) {
                if !dv.is_invalid() {
                    defview = dv.0 as isize;
                }
            }
        }
    }
    // Progman 下没找到 → 遍历 WorkerW（多屏/新版 Shell 常见）
    if defview == 0 {
        let mut prev = HWND(std::ptr::null_mut());
        loop {
            let w = FindWindowExW(
                HWND(std::ptr::null_mut()),
                prev,
                PCWSTR(workerw_cls.as_ptr()),
                PCWSTR::null(),
            );
            let w = match w {
                Ok(h) if !h.is_invalid() => h,
                _ => break,
            };
            if let Ok(dv) = FindWindowExW(
                w,
                HWND(std::ptr::null_mut()),
                PCWSTR(defview_cls.as_ptr()),
                PCWSTR::null(),
            ) {
                if !dv.is_invalid() {
                    defview = dv.0 as isize;
                    break;
                }
            }
            prev = w;
        }
    }
    if defview == 0 {
        return 0;
    }
    // 优先 SysListView32（365 日历挂的就是它）
    if let Ok(lv) = FindWindowExW(
        HWND(defview as *mut _),
        HWND(std::ptr::null_mut()),
        PCWSTR(listview_cls.as_ptr()),
        PCWSTR::null(),
    ) {
        if !lv.is_invalid() {
            return lv.0 as isize;
        }
    }
    defview
}

/// 放到「壁纸之上、所有应用之下」。
///
/// 必须用 HWND_BOTTOM，不能用 HWND_TOP：
///   · HWND_TOP  = 普通窗口层最顶 → 会压在浏览器/微信之上（上一版实测的现象）
///   · HWND_BOTTOM = 普通窗口层最底，而 Windows 强制「被拥有的窗口必须在其属主之上」，
///     属主是桌面 ListView → 窗口正好落在壁纸之上、所有应用之下（Rainmeter OnDesktop 同款做法）
/// 也不能拿属主句柄当 hWndInsertAfter：它接受顶层窗口，子窗口会直接失败。
unsafe fn place_above_owner(target: isize, _host: isize) {
    if target == 0 {
        return;
    }
    let _ = SetWindowPos(
        HWND(target as *mut _),
        HWND_BOTTOM,
        0,
        0,
        0,
        0,
        SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOSENDCHANGING,
    );
}

/// 建立/刷新属主关系（幂等，可重复调用）
unsafe fn apply_dock(target: isize) -> isize {
    let host = find_desktop_icon_view();
    if host == 0 || target == 0 {
        return 0;
    }
    HOST_HWND.store(host, Ordering::SeqCst);
    let cur = GetWindowLongPtrW(HWND(target as *mut _), GWLP_OWNER);
    if cur != host {
        SetWindowLongPtrW(HWND(target as *mut _), GWLP_OWNER, host);
    }
    place_above_owner(target, host);
    GetWindowLongPtrW(HWND(target as *mut _), GWLP_OWNER)
}

/// 前台守护：窗口被激活（点击）时立即放回属主之上，避免骑到其他应用上面
unsafe extern "system" fn fg_proc(
    _hook: HWINEVENTHOOK,
    _event: u32,
    hwnd: HWND,
    _id_object: i32,
    _id_child: i32,
    _thread: u32,
    _time: u32,
) {
    let target = TARGET_HWND.load(Ordering::SeqCst);
    if target == 0 || hwnd.0 as isize != target {
        return;
    }
    let host = HOST_HWND.load(Ordering::SeqCst);
    if host == 0 || !IsWindow(HWND(host as *mut _)).as_bool() {
        let h = apply_dock(target);
        if h != 0 {
            HOST_HWND.store(h, Ordering::SeqCst);
        }
    } else {
        place_above_owner(target, host);
    }
    // 连击重放：系统有时在激活之后才真正提起窗口，40ms 节奏反复拉回直到截止
    RECHECK_UNTIL.store((now_ms() + 400) as isize, Ordering::SeqCst);
}

/// 挂靠到桌面（返回诊断字符串）
#[napi]
pub fn dock_to_desktop(hwnd: f64) -> String {
    let target = hwnd as isize;
    TARGET_HWND.store(target, Ordering::SeqCst);
    unsafe {
        if !IsWindow(HWND(target as *mut _)).as_bool() {
            return format!("无效窗口句柄 0x{:X}", target);
        }
        let prev = GetWindowLongPtrW(HWND(target as *mut _), GWLP_OWNER);
        let now = apply_dock(target);
        let host = HOST_HWND.load(Ordering::SeqCst);
        if host == 0 {
            return "未找到桌面图标控件（Progman/WorkerW→SHELLDLL_DefView→SysListView32）".to_string();
        }
        format!(
            "属主已挂靠: hwnd=0x{:X} 原属主=0x{:X} 新属主=0x{:X}(桌面ListView) {}",
            target,
            prev,
            now,
            if now == host { "OK" } else { "FAILED" }
        )
    }
}

/// 诊断：报告本窗口在顶层 Z 序中的位置，以及它上/下方的窗口类名
#[napi]
pub fn zorder_report(hwnd: f64) -> String {
    let target = hwnd as isize;
    unsafe {
        let cls_of = |h: HWND| -> String {
            if h.0.is_null() {
                return "(null)".to_string();
            }
            let mut buf = [0u16; 128];
            let n = GetClassNameW(h, &mut buf);
            if n <= 0 {
                return "(unknown)".to_string();
            }
            String::from_utf16_lossy(&buf[..n as usize])
        };
        let next_of = |h: HWND| -> HWND {
            GetWindow(h, GW_HWNDNEXT).unwrap_or(HWND(std::ptr::null_mut()))
        };

        let mut idx: i32 = -1;
        let mut above = String::from("(none)");
        let mut cur = GetTopWindow(None).unwrap_or(HWND(std::ptr::null_mut()));
        let mut prev = String::from("(none)");
        let mut i: i32 = 0;
        while !cur.0.is_null() && i < 300 {
            if cur.0 as isize == target {
                idx = i;
                above = prev.clone();
                break;
            }
            prev = cls_of(cur);
            cur = next_of(cur);
            i += 1;
        }
        let below = if idx >= 0 {
            let nx = next_of(HWND(target as *mut _));
            if nx.0.is_null() {
                "(bottom)".to_string()
            } else {
                cls_of(nx)
            }
        } else {
            "(not found)".to_string()
        };
        format!(
            "z序位置={} (0=最顶层) 上方窗口={} 下方窗口={} 可见={}",
            idx,
            above,
            below,
            IsWindowVisible(HWND(target as *mut _)).as_bool()
        )
    }
}

/// 解除挂靠（属主清空）
#[napi]
pub fn undock(hwnd: f64) -> String {
    let target = hwnd as isize;
    unsafe {
        if target == 0 || !IsWindow(HWND(target as *mut _)).as_bool() {
            return "无效窗口句柄".to_string();
        }
        SetWindowLongPtrW(HWND(target as *mut _), GWLP_OWNER, 0);
        "已解除属主挂靠".to_string()
    }
}

/// 启动前台守护（幂等）：被点击激活后自动回到应用之下；explorer 重启后自动重挂
#[napi]
pub fn start_owner_guard(hwnd: f64) -> String {
    let target = hwnd as isize;
    TARGET_HWND.store(target, Ordering::SeqCst);
    if GUARD_RUNNING.swap(true, Ordering::SeqCst) {
        return format!("守护已在运行，句柄更新为 0x{:X}", target);
    }
    std::thread::spawn(move || unsafe {
        GUARD_TID.store(GetCurrentThreadId() as isize, Ordering::SeqCst);
        let hook = SetWinEventHook(
            EVENT_SYSTEM_FOREGROUND,
            EVENT_SYSTEM_FOREGROUND,
            None,
            Some(fg_proc),
            0,
            0,
            WINEVENT_OUTOFCONTEXT,
        );
        let mut msg = MSG::default();
        loop {
            let deadline = RECHECK_UNTIL.load(Ordering::SeqCst) as i64;
            let rechecking = now_ms() < deadline;
            let wait = if rechecking { 40 } else { 1000 };
            let r = MsgWaitForMultipleObjects(None, BOOL(0), wait, QS_ALLINPUT);
            while PeekMessageW(&mut msg, None, 0, 0, PM_REMOVE).as_bool() {
                if msg.message == WM_QUIT_MSG {
                    let _ = UnhookWinEvent(hook);
                    GUARD_RUNNING.store(false, Ordering::SeqCst);
                    return;
                }
                let _ = TranslateMessage(&msg);
                DispatchMessageW(&msg);
            }
            let t = TARGET_HWND.load(Ordering::SeqCst);
            if t == 0 || !IsWindow(HWND(t as *mut _)).as_bool() {
                break;
            }
            // 属主健康检查：explorer 重启后桌面窗口句柄会变，属主失效 → 重挂
            let host = HOST_HWND.load(Ordering::SeqCst);
            let host_ok = host != 0 && IsWindow(HWND(host as *mut _)).as_bool();
            let cur = GetWindowLongPtrW(HWND(t as *mut _), GWLP_OWNER);
            if !host_ok || cur != host {
                let _ = apply_dock(t);
            } else if rechecking {
                // 连击窗口期：反复拉回桌面层顶部
                place_above_owner(t, host);
            }
            let _ = r;
        }
        let _ = UnhookWinEvent(hook);
        GUARD_RUNNING.store(false, Ordering::SeqCst);
    });
    format!("守护已启动 hwnd=0x{:X}", target)
}

/// 停止守护
#[napi]
pub fn stop_owner_guard() -> String {
    let tid = GUARD_TID.swap(0, Ordering::SeqCst) as u32;
    if tid != 0 {
        unsafe {
            let _ = PostThreadMessageW(tid, WM_QUIT_MSG, WPARAM(0), LPARAM(0));
        }
    }
    "守护已停止".to_string()
}
