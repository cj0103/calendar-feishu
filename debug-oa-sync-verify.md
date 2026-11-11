# Debug Session: oa-sync-verify
- **Status**: [OPEN]
- **Issue**: OA 个人日志同步功能完整性验证 — 验证飞书同步成功后是否立即触发 OA 同步，不再扫描过去 7 天日程
- **Debug Server**: http://127.0.0.1:7778/event
- **Log File**: .dbg/trae-debug-log-oa-sync-verify.ndjson
- **Started**: 2026-07-13 21:30

## Reproduction Steps
1. 打开设置 → OA 同步标签页 → 启用 OA 同步 → 配置 Token 和用户信息 → 保存
2. 新建一个日程（日期为今天）
3. 点击"手动同步日历"按钮
4. 观察日志：应看到飞书同步成功后立即触发 OA 同步该条日程
5. 验证：不应出现扫描过去 7 天日程的日志

## Hypotheses & Verification
| ID | Hypothesis | Likelihood | Effort | Evidence |
|----|------------|------------|--------|----------|
| A | 飞书同步成功后立即触发 OA 单条同步 | High | Low | Pending |
| B | 不再扫描过去 7 天所有日程 | High | Low | Pending |
| C | OA 同步使用最新 settings（从 localStorage 读取） | Medium | Low | Pending |
| D | 证书验证跳过正常工作（hpq.sh.cn） | Medium | Low | Pending |
| E | "不同步日历"选项正确阻止同步 | Medium | Low | Pending |

## Instrumentation Points
已添加插桩日志到以下位置：

1. **SyncManager.ts:144** - 飞书创建成功后触发 OA 回调 (Hypothesis A)
2. **SyncManager.ts:202** - 飞书更新成功后触发 OA 回调 (Hypothesis A)
3. **App.tsx:324** - OA 同步回调入口 (Hypothesis C)
4. **App.tsx:326** - 检查 OA 设置状态 (Hypothesis C)
5. **App.tsx:329** - 检查 OA 时间有效性 (Hypothesis B)
6. **App.tsx:345** - OA API 调用结果 (Hypothesis D)
7. **App.tsx:357** - OA API 调用异常 (Hypothesis D)
8. **oa-api.ts:62** - 发起 OA API 请求 (Hypothesis D)
9. **oa-api.ts:75** - OA API HTTP 错误 (Hypothesis D)

所有日志通过 fetch 发送到 `http://127.0.0.1:7778/event`

## Log Evidence
[待收集]

## Verification Conclusion
[待对比 pre-fix vs post-fix]
