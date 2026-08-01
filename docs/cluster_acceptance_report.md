# 集群编排与 Web 验收报告（分册）

| 项目 | 内容 |
|------|------|
| **文档版本** | v0.2-template |
| **任务清单** | [technical_requirements_task_checklist.md](./technical_requirements_task_checklist.md) |
| **状态** | 模板 — 实施完成后逐项填写 |
| **对标** | [clustercontrol_web_implementation_plan.md](./clustercontrol_web_implementation_plan.md) §5–§8 |
| **父文档** | [simulation_acceptance_report.md](./simulation_acceptance_report.md) |

---

## 1. 验收结论

| 项 | 内容 |
|----|------|
| **验收日期** | _待填_ |
| **验收范围** | clustercontrol + web（《技术指标要求》仿真/Web，不含实飞） |
| **总体结论** | ☐ 通过 ☐ 有条件通过 ☐ 不通过 |

**一句话结论：** _待填_

---

## 2. 三重门汇总（F-01 ~ F-16）

图例：✅ Gate 通过 | ❌ 未通过 | ⏸ 未测 | — 不适用

| 功能 ID | 名称 | Gate A 自动化 | Gate B CLI | Gate C Web | 证据路径 |
|---------|------|---------------|------------|------------|----------|
| F-01 | 三类信息分类 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-01/` |
| F-02 | >20 信息条目 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-02/` |
| F-03-01 | search × open_loop | ✅ | ✅ | ⏸ 录屏 | `acceptance_evidence/F-03/F-03-01/` |
| F-03-02 | search × software_closed | ✅ | ✅ | ⏸ 录屏 | `acceptance_evidence/F-03/F-03-02/` |
| F-03-03 | search × human_in_loop | ✅ | ✅ | ⏸ 录屏 | `acceptance_evidence/F-03/F-03-03/` |
| F-03-04 | cluster_avoidance × open_loop | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-04/` |
| F-03-05 | cluster_avoidance × software_closed | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-05/` |
| F-03-06 | cluster_avoidance × human_in_loop | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-06/` |
| F-03-07 | track_strike × open_loop | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-07/` |
| F-03-08 | track_strike × software_closed | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-08/` |
| F-03-09 | track_strike × human_in_loop | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-03/F-03-09/` |
| F-04 | 10km/10 目标 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-04/` |
| F-05 | 探测误差界 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-05/` |
| F-06 | 路径≥3 算法 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-06/` |
| F-07 | ≥3 队形 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-07/` |
| F-08 | ≥5 架 + 2 机型 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-08/` |
| F-09 | 方案+时间指标 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-09/` |
| F-10 | 统一态势图 2D | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-10/` |
| F-11 | 三维态势+进度 | ⏸ | — | ⏸ | `acceptance_evidence/F-11/` |
| F-12 | 探测/识别面板 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-12/` |
| F-13 | 通信面板 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-13/` |
| F-14 | 自组网补位/返航 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-14/` |
| F-15 | 人机回路 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-15/` |
| F-16 | 追踪模式≥2 | ⏸ | ⏸ | ⏸ | `acceptance_evidence/F-16/` |

**★1-3 收口：** F-03-01 ~ F-03-09 共 9 项，每项 Gate A+B+C 必须全部为 ✅。

---

## 3. 九格矩阵明细

> 每格复制下表填写一节；Web 录屏或 ≥2 张截图必填。

### 3.1 F-03-01 — search × open_loop

> **产品规格（封板）：** [cluster_search_acceptance_spec.md](./cluster_search_acceptance_spec.md) §8.1

| 项 | 内容 |
|----|------|
| yaml | `cluster_preset: search` + `cluster_decision_mode: open_loop`（overlay 于 base 场景） |
| pytest | `tests/test_cluster_matrix.py::test_matrix_search_open` |
| CLI | `scripts/demo/cluster_matrix_acceptance.ps1 -Case F-03-01` |
| Gate A 结果 | ✅ pytest + 快验收 |
| Gate B 结果 | ✅ `cluster_matrix_acceptance.ps1` |
| Gate C 结果 | ⏸ 自动化 snapshot ✅；录屏待补 |
| 可视差异要点 | 固定 patrol；漏扫不补位；**编队结构+队形锁定** |
| 截图/录屏 | _链接_ |

### 3.2 F-03-02 — search × software_closed

> **产品规格（封板）：** [cluster_search_acceptance_spec.md](./cluster_search_acceptance_spec.md) §8.2（**模板格 · 优先实现**）

| 项 | 内容 |
|----|------|
| yaml | `cluster_preset: search` + `cluster_decision_mode: software_closed` |
| pytest | `tests/test_cluster_matrix.py::test_matrix_search_closed` |
| 可视差异要点 | R3 漏扫补位；coverage 上升；**自动 split/merge**；track+identify |
| Gate A 结果 | ✅ |
| Gate B 结果 | ✅ |
| Gate C 结果 | ⏸ snapshot ✅；录屏待补 |
| 截图/录屏 | _链接_ |

### 3.3 F-03-03 — search × human_in_loop

> **产品规格（封板）：** [cluster_search_acceptance_spec.md](./cluster_search_acceptance_spec.md) §8.3

| 项 | 内容 |
|----|------|
| yaml | `cluster_preset: search` + `cluster_decision_mode: human_in_loop` |
| pytest | `tests/test_cluster_matrix.py::test_matrix_search_human` |
| 可视差异要点 | 同 closed 自动 + **直接 override**（改区域/航路/编队 split-merge/reform/RTB）；**无 Pending 审批** |
| Gate A 结果 | ✅ |
| Gate B 结果 | ✅ |
| Gate C 结果 | ⏸ snapshot ✅；录屏待补 |
| 截图/录屏 | _链接_ |

### 3.4 F-03-04 — cluster_avoidance × open_loop

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterAvoidance_Open` |
| 可视差异要点 | 固定突防；进威胁区不绕路 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

### 3.5 F-03-05 — cluster_avoidance × software_closed

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterAvoidance_Closed` |
| 可视差异要点 | 威胁 overlay + 重规划航迹 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

### 3.6 F-03-06 — cluster_avoidance × human_in_loop

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterAvoidance_Human` |
| 可视差异要点 | 大范围绕路 Pending + 批准 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

### 3.7 F-03-07 — track_strike × open_loop

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterStrike_Open` |
| 可视差异要点 | 固定打击坐标 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

### 3.8 F-03-08 — track_strike × software_closed

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterStrike_Closed` |
| 可视差异要点 | engage 阶段；目标再分配 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

### 3.9 F-03-09 — track_strike × human_in_loop

| 项 | 内容 |
|----|------|
| yaml | `5v5/NoWeapon/ClusterStrike_Human` |
| 可视差异要点 | 开火 Pending；批准后出现导弹/武器事件 |
| Gate A/B/C | ⏸ / ⏸ / ⏸ |

---

## 4. Web 面板截图索引

| 面板 | 功能 ID | 截图 |
|------|---------|------|
| 2D 统一态势 | F-10 | _待附_ |
| 3D 态势 + 进度 HUD | F-11 | _待附_ |
| 集群侧边栏（preset/mode） | F-03 | _待附_ |
| 任务甘特 / 进度 | F-09 | _待附_ |
| 探测面板 | F-12 | _待附_ |
| 识别视频窗 | F-12 | _待附_ |
| 通信面板 | F-13 | _待附_ |
| 编队面板 | F-07 | _待附_ |
| Pending 命令条 | F-15 | _待附_ |

---

## 5. 自动化测试摘要

```text
# 实施后填写实际数字
pytest tests/test_cluster_matrix.py -v     → _ passed
pytest tests/test_cluster_*.py -q          → _ passed
.\scripts\smoke_regression.ps1             → _ passed（cluster 默认关）
web/e2e/cluster_matrix.spec.ts             → _ passed
```

---

## 6. 遗留项与风险

| # | 项 | 级别 | 说明 |
|---|-----|------|------|
| 1 | 11v11 扩展 | P2 | 可选 |
| 2 | rl_blend 演示 | P3 | 不阻塞 ★ 验收 |
| _ | _ | _ | _ |

---

## 7. 签字

| 角色 | 姓名 | 日期 | 意见 |
|------|------|------|------|
| 集群/Web 开发 | | | ☐ 通过 |
| 测试 | | | ☐ 九格 A+B+C 已验 |
| 项目负责人 | | | ☐ 通过 |
