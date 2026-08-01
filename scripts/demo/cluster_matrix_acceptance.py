"""Gate B — nine-grid cluster matrix CLI acceptance (F-03-01 ~ F-03-09).

Writes per-case logs and a summary JSON under docs/acceptance_evidence/F-03/.
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

from clustercontrol.clustercontrol.overlay import default_search_overlay
from clustercontrol.clustercontrol.session import SessionRunner
from envs.JSBSim.systems.cluster.snapshot import count_snapshot_entries

SEARCH_SCENARIO = os.environ.get("CLUSTER_SEARCH_SCENARIO", "3v3/NoWeapon/ClusterSearchUAV")
FLEET_SCENARIO = os.environ.get("CLUSTER_MATRIX_BASE", "3v3/NoWeapon/CommandSelfplay")
DEFAULT_EVIDENCE = ROOT / "docs" / "acceptance_evidence" / "F-03"


@dataclass(frozen=True)
class MatrixCase:
    case_id: str
    preset: str
    mode: str

    @property
    def is_search(self) -> bool:
        return self.preset == "search"


CASES: List[MatrixCase] = [
    MatrixCase("F-03-01", "search", "open_loop"),
    MatrixCase("F-03-02", "search", "software_closed"),
    MatrixCase("F-03-03", "search", "human_in_loop"),
    MatrixCase("F-03-04", "cluster_avoidance", "open_loop"),
    MatrixCase("F-03-05", "cluster_avoidance", "software_closed"),
    MatrixCase("F-03-06", "cluster_avoidance", "human_in_loop"),
    MatrixCase("F-03-07", "track_strike", "open_loop"),
    MatrixCase("F-03-08", "track_strike", "software_closed"),
    MatrixCase("F-03-09", "track_strike", "human_in_loop"),
]


def _search_overlay(mode: str) -> dict:
    overlay = default_search_overlay(red_count=3, blue_count=2)
    overlay["cluster_decision_mode"] = mode
    overlay["formation_locked"] = mode == "open_loop"
    return overlay


def _smoke_overlay(case: MatrixCase) -> dict:
    """Lightweight overlay for F-03-04~09 — runner smoke only, not full missions."""
    return {
        "cluster_preset": case.preset,
        "cluster_decision_mode": case.mode,
        "enable_cluster_control": True,
        "enable_cluster_snapshot": True,
        "enable_path_planning": False,
        "flight_mode": "rule_only",
        "_skip_preset_mission_requirements": True,
    }


def _steps_for(case: MatrixCase, default_steps: int, search_steps: int, smoke_steps: int) -> int:
    if case.is_search and case.mode == "software_closed":
        return search_steps
    if case.is_search:
        return max(default_steps, 400)
    return smoke_steps


def _run_case(case: MatrixCase, steps: int) -> Dict[str, Any]:
    scenario = SEARCH_SCENARIO if case.is_search else FLEET_SCENARIO
    overlay: Optional[dict] = _search_overlay(case.mode) if case.is_search else _smoke_overlay(case)

    runner = SessionRunner(scenario, case.preset, case.mode, seed=0, session_overlay=overlay)
    runner.start()
    try:
        remaining = steps
        last: dict = {}
        chunk_size = 20 if case.is_search else 1
        started = time.time()
        while remaining > 0:
            chunk = min(chunk_size, remaining)
            snaps = runner.step(chunk)
            last = snaps[-1]
            remaining -= chunk
            if not case.is_search:
                done = steps - remaining
                elapsed = time.time() - started
                print(f"    progress {done}/{steps} ({elapsed:.0f}s elapsed)", flush=True)
    finally:
        runner.close()

    cluster = last.get("cluster") or {}
    metrics = last.get("cluster_metrics") or {}
    mission_success = bool(metrics.get("mission_success", False))
    if not mission_success:
        mission_success = bool(metrics.get("objectives_met")) and bool(metrics.get("mission_complete"))
    return {
        "case_id": case.case_id,
        "scenario": scenario,
        "preset": cluster.get("preset"),
        "decision_mode": cluster.get("decision_mode"),
        "phase": cluster.get("phase"),
        "steps": steps,
        "agents": len(last.get("agents") or []),
        "field_count": count_snapshot_entries(last),
        "adaptation_events": int(metrics.get("adaptation_events", 0)),
        "coverage": float(metrics.get("coverage", 0.0)),
        "coverage_threshold": float(metrics.get("coverage_threshold", 0.85)),
        "targets_tracked": int(metrics.get("targets_tracked", 0)),
        "targets_identified": int(metrics.get("targets_identified", 0)),
        "targets_required": int(metrics.get("targets_required", 0)),
        "gap_cells": int(metrics.get("gap_cells", 0)),
        "gap_ratio": float(metrics.get("gap_ratio", 0.0)),
        "objectives_met": bool(metrics.get("objectives_met", False)),
        "objectives_met_step": metrics.get("objectives_met_step"),
        "mission_complete": bool(metrics.get("mission_complete", False)),
        "mission_complete_step": metrics.get("mission_complete_step"),
        "mission_success": mission_success,
        "rtb_progress": float(metrics.get("rtb_progress", 0.0)),
        "pending_commands": len(last.get("cluster_pending_commands") or []),
        "ok": cluster.get("preset") == case.preset and cluster.get("decision_mode") == case.mode,
    }


def _write_log(path: Path, result: Dict[str, Any]) -> None:
    lines = [
        f"case_id={result['case_id']}",
        f"scenario={result['scenario']}",
        f"preset={result['preset']} mode={result['decision_mode']}",
        f"phase={result['phase']} steps={result['steps']}",
        f"agents={result['agents']} fields={result['field_count']}",
        f"coverage={result['coverage']:.3f} threshold={result['coverage_threshold']:.2f}",
        f"identify={result['targets_identified']}/{result['targets_required']} tracked={result['targets_tracked']}",
        f"gap_cells={result['gap_cells']} gap_ratio={result['gap_ratio']:.3f}",
        f"objectives_met={result['objectives_met']} step={result['objectives_met_step']}",
        f"mission_complete={result['mission_complete']} step={result['mission_complete_step']}",
        f"mission_success={result['mission_success']} rtb_progress={result['rtb_progress']:.3f}",
        f"adaptation={result['adaptation_events']} pending={result['pending_commands']} ok={result['ok']}",
    ]
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")


def _write_csv(path: Path, rows: List[Dict[str, Any]]) -> None:
    if not rows:
        return
    fieldnames = list(rows[0].keys())
    with path.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.DictWriter(fh, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows)


def main() -> int:
    parser = argparse.ArgumentParser(description="Cluster matrix Gate B acceptance")
    parser.add_argument("--steps", type=int, default=120, help="Default steps for non-search / open cases")
    parser.add_argument("--search-steps", type=int, default=650, help="Steps for F-03-02 closed search")
    parser.add_argument(
        "--smoke-steps",
        type=int,
        default=10,
        help="Steps for F-03-04~09 smoke (~30s/step on 6x F-16; default 10 ≈ 5 min/case)",
    )
    parser.add_argument("--evidence-dir", type=Path, default=DEFAULT_EVIDENCE)
    parser.add_argument("--case", action="append", dest="cases", help="Run only F-03-0x ids")
    parser.add_argument(
        "--search-only",
        action="store_true",
        help="Run F-03-01~03 only (skip avoidance/strike smoke cases)",
    )
    args = parser.parse_args()

    selected = CASES
    if args.search_only:
        selected = [c for c in CASES if c.is_search]
    if args.cases:
        wanted = {c.upper() for c in args.cases}
        selected = [c for c in CASES if c.case_id.upper() in wanted]
        if not selected:
            print("No matching cases for", args.cases, file=sys.stderr)
            return 2

    args.evidence_dir.mkdir(parents=True, exist_ok=True)
    summary: List[Dict[str, Any]] = []
    failed = 0

    for case in selected:
        steps = _steps_for(case, args.steps, args.search_steps, args.smoke_steps)
        label = "search acceptance" if case.is_search else "smoke (preset stub, no mission_complete expected)"
        print(f"=== {case.case_id} preset={case.preset} mode={case.mode} steps={steps} [{label}] ===", flush=True)
        if not case.is_search:
            est_min = max(1, int(steps * 30 / 60))
            print(
                f"    note: {case.case_id} uses {FLEET_SCENARIO} — smoke only (~30s/step, est. {est_min} min)",
                flush=True,
            )
        result = _run_case(case, steps)
        summary.append(result)
        out_dir = args.evidence_dir / case.case_id
        out_dir.mkdir(parents=True, exist_ok=True)
        _write_log(out_dir / "cli_demo.txt", result)
        print(json.dumps(result, ensure_ascii=False), flush=True)
        if not result["ok"]:
            failed += 1
        if case.case_id == "F-03-02" and not result["objectives_met"]:
            failed += 1
            print("F-03-02 FAIL: objectives_met expected", file=sys.stderr)
        if case.case_id == "F-03-03" and result["pending_commands"] != 0:
            failed += 1
            print("F-03-03 FAIL: pending commands must be empty", file=sys.stderr)

    summary_path = args.evidence_dir / "gate_b_summary.json"
    summary_path.write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
    _write_csv(args.evidence_dir / "gate_b_summary.csv", summary)
    print(f"Wrote {summary_path}")
    return 1 if failed else 0


if __name__ == "__main__":
    raise SystemExit(main())
