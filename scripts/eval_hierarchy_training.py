#!/usr/bin/env python
"""Evaluate hierarchical MAPPO checkpoints with assessment / systems metrics.

Runs trained high-level policies on AssessmentAcceptance scenarios, prints
threat / battlefield / effectiveness summaries, and writes benchmark CSV rows
compatible with scripts/benchmark/summarize_experiment.py.

Example (matches hierarchy_assessment_v1 training hyperparams):

    cd scripts
    python eval_hierarchy_training.py \\
        --model-dir results/MultipleCombat/3v3/ShootMissile/AssessmentAcceptance/mappo/hierarchy_assessment_v1/run1 \\
        --episodes 5 --seeds 0-2 --cuda
"""

from __future__ import annotations

import argparse
import json
import statistics
import sys
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

import numpy as np

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from scripts.benchmark.metrics import (  # noqa: E402
    EPISODE_CSV_FIELDS,
    SUMMARY_METRICS,
    EpisodeAccumulator,
    episode_done,
    unpack_step_dones,
)
from scripts.benchmark.run_episodes import (  # noqa: E402
    append_episode_row,
    combat_snapshot,
    create_env,
    parse_seeds,
    reset_env,
    write_config,
)

DEFAULT_SCENARIO = "3v3/ShootMissile/AssessmentAcceptance"
DEFAULT_MODEL_DIR = Path(
    "results/MultipleCombat/3v3/ShootMissile/AssessmentAcceptance"
    "/mappo/hierarchy_assessment_v1/run1"
)


def _summarize_situation(info: dict) -> str:
    situation = info.get("situation") or {}
    if not situation:
        return "situation: (empty)"
    rows = []
    for uid, entry in sorted(situation.items()):
        rows.append(
            f"  {uid}: threat={entry.get('threat_level')} "
            f"score={entry.get('threat_score', 0.0):.2f} "
            f"imminent={entry.get('imminent_threat', False)} "
            f"top={len(entry.get('top_threats') or [])}"
        )
    return "situation:\n" + "\n".join(rows)


def _summarize_battlefield(info: dict, *, team_only: bool = True) -> str:
    battlefield = info.get("battlefield") or {}
    if not battlefield:
        return "battlefield: (empty)"
    rows = []
    for key, entry in sorted(battlefield.items()):
        if not isinstance(entry, dict) or "overall_score" not in entry:
            continue
        if team_only and key not in ("Red", "Blue", "Green", "Violet", "Orange"):
            continue
        force = entry.get("force") or {}
        rows.append(
            f"  {key}: advantage={entry.get('advantage')} "
            f"score={entry.get('overall_score', 0.0):.2f} "
            f"phase={entry.get('recommended_phase')} trend={entry.get('trend')} "
            f"ratio={force.get('numerical_ratio', 0.0):.2f}"
        )
    return "battlefield:\n" + "\n".join(rows) if rows else "battlefield: (no team blocks)"


def _summarize_effectiveness(info: dict) -> str:
    effectiveness = info.get("effectiveness") or {}
    if not effectiveness:
        return "effectiveness: (not reported this step)"
    summary = effectiveness.get("summary") or {}
    teams = effectiveness.get("teams") or {}
    team_lines = []
    for team, stats in sorted(teams.items()):
        team_lines.append(
            f"  {team}: kills={stats.get('kills', 0)} losses={stats.get('losses', 0)} "
            f"exchange={stats.get('exchange_ratio')} "
            f"avg_sa={stats.get('avg_sa_score', 0.0):.1f}"
        )
    return (
        "effectiveness:\n"
        f"  missiles_fired={summary.get('missiles_fired', 0)} "
        f"missile_eff={summary.get('missile_efficiency', 0.0):.2f} "
        f"first_shot_kill_rate={summary.get('first_shot_kill_rate', 0.0):.2f}\n"
        + "\n".join(team_lines)
    )


ASSESSMENT_METRICS: Tuple[str, ...] = (
    "red_battlefield_score",
    "blue_battlefield_score",
    "missiles_fired",
    "missiles_hit",
    "missile_efficiency",
    "first_shot_kill_rate",
    "red_kills",
    "blue_kills",
    "red_surviving",
    "blue_surviving",
    "total_reward_ego",
    "total_reward_enm",
    "engage_step_ratio",
    "formation_in_formation_ratio",
    "mean_track_count",
)


def _compact_episode_line(row: Dict[str, Any]) -> str:
    return (
        f"steps={row.get('episode_steps')} "
        f"reward_ego={row.get('total_reward_ego')} "
        f"red/blue_alive={row.get('red_surviving')}/{row.get('blue_surviving')} "
        f"kills={row.get('red_kills')}/{row.get('blue_kills')} "
        f"missiles={row.get('missiles_fired')} eff={row.get('missile_efficiency')} "
        f"red_bf={row.get('red_battlefield_score')} blue_bf={row.get('blue_battlefield_score')} "
        f"outcome={row.get('mission_outcome') or '-'}"
    )


def _print_assessment_detail(info: dict, *, title: str) -> None:
    print(title, flush=True)
    print(_summarize_situation(info), flush=True)
    print(_summarize_battlefield(info), flush=True)
    print(_summarize_effectiveness(info), flush=True)


def _aggregate_rows(rows: Sequence[Dict[str, Any]], metrics: Iterable[str]) -> Dict[str, str]:
    summary: Dict[str, str] = {}
    for key in metrics:
        values: List[float] = []
        for row in rows:
            raw = row.get(key, "")
            if raw == "" or raw is None:
                continue
            try:
                values.append(float(raw))
            except (TypeError, ValueError):
                continue
        if not values:
            summary[key] = "n/a"
        elif len(values) == 1:
            summary[key] = f"{values[0]:.4f}"
        else:
            summary[key] = f"{statistics.mean(values):.4f} ± {statistics.pstdev(values):.4f}"
    return summary


def run_episode_with_policy(
    env,
    *,
    neural_policy,
    max_steps: int,
) -> Tuple[Dict[str, Any], EpisodeAccumulator, bool]:
    accumulator = EpisodeAccumulator(env)
    obs = reset_env(env)
    neural_policy.reset_episode()
    terminated_early = False

    for _ in range(max_steps):
        actions = neural_policy.act(obs)
        step_result = env.step(actions)
        if len(step_result) == 5:
            obs, rewards, dones, info = step_result[0], step_result[2], step_result[3], step_result[4]
        else:
            obs, rewards, dones, info = step_result

        accumulator.observe_step(rewards, info, env)
        done_map = unpack_step_dones(env, dones)
        if episode_done(done_map, env.current_step, max_steps):
            terminated_early = any(done_map.values())
            break

    return accumulator.last_info, accumulator, terminated_early


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        description="Evaluate hierarchical MAPPO training with assessment metrics",
    )
    parser.add_argument("--scenario", default=DEFAULT_SCENARIO, help="Scenario under envs/JSBSim/configs/")
    parser.add_argument(
        "--model-dir",
        type=Path,
        default=DEFAULT_MODEL_DIR,
        help="Directory containing actor_*.pt checkpoints",
    )
    parser.add_argument(
        "--actor",
        default="latest",
        help="Checkpoint: latest, actor_latest.pt, 15 (→ actor_15.pt), etc.",
    )
    parser.add_argument("--experiment-id", default="hierarchy_eval", help="Label for CSV rows")
    parser.add_argument("--method", default="mappo_hierarchy", help="Method label for CSV rows")
    parser.add_argument("--seeds", nargs="+", default=["0", "1", "2"], help="Seeds: 0 1 2 or 0-4")
    parser.add_argument("--episodes", type=int, default=5, help="Episodes per seed")
    parser.add_argument("--max-steps", type=int, default=None, help="Override scenario max_steps")
    parser.add_argument("--output-dir", type=Path, default=None, help="Default: <model-dir>/eval")
    parser.add_argument("--use-prior", action="store_true", default=True, help="Beta prior for shoot tasks")
    parser.add_argument("--no-use-prior", dest="use_prior", action="store_false")
    parser.add_argument(
        "--use-selfplay",
        action="store_true",
        default=True,
        help="Split ego/opponent like training (default on)",
    )
    parser.add_argument("--no-selfplay", dest="use_selfplay", action="store_false")
    parser.add_argument(
        "--opponent-actor",
        default="latest",
        help="Opponent checkpoint when self-play (default: same as --actor)",
    )
    parser.add_argument("--cuda", action="store_true", help="Run policy on GPU")
    parser.add_argument(
        "--hidden-size",
        type=str,
        default="64 64",
        help="Must match training (default 64 64 for hierarchy_assessment_v1)",
    )
    parser.add_argument("--act-hidden-size", type=str, default="64 64")
    parser.add_argument("--recurrent-hidden-size", type=int, default=64)
    parser.add_argument("--recurrent-hidden-layers", type=int, default=1)
    parser.add_argument("--data-chunk-length", type=int, default=4)
    parser.add_argument(
        "--detail-first",
        action="store_true",
        default=True,
        help="Print full assessment blocks for the first episode of each seed",
    )
    parser.add_argument("--no-detail-first", dest="detail_first", action="store_false")
    parser.add_argument("--save-final-info", action="store_true", help="Save last-step info JSON per episode")
    return parser


def main() -> None:
    args = build_parser().parse_args()
    seeds = parse_seeds(args.seeds)

    model_dir = args.model_dir
    if not model_dir.is_absolute():
        model_dir = (Path.cwd() / model_dir).resolve()
    if not model_dir.exists():
        raise FileNotFoundError(f"model-dir not found: {model_dir}")

    output_dir = args.output_dir or (model_dir / "eval")
    output_dir.mkdir(parents=True, exist_ok=True)

    device = "cuda" if args.cuda and __import__("torch").cuda.is_available() else "cpu"
    actor_checkpoint = None if args.actor in {"latest", "actor_latest.pt"} else args.actor
    opponent_checkpoint = None
    if args.use_selfplay and args.opponent_actor not in {"latest", "actor_latest.pt"}:
        opponent_checkpoint = args.opponent_actor

    env = create_env(args.scenario)
    max_steps = args.max_steps or int(getattr(env, "max_steps", 1000))

    from scripts.benchmark.policy_loader import NeuralPolicyAdapter, SelfplayNeuralPolicyAdapter

    policy_kwargs = dict(
        algorithm="mappo",
        use_prior=args.use_prior,
        device=device,
        hidden_size=args.hidden_size,
        act_hidden_size=args.act_hidden_size,
        recurrent_hidden_size=args.recurrent_hidden_size,
        recurrent_hidden_layers=args.recurrent_hidden_layers,
        data_chunk_length=args.data_chunk_length,
        actor_checkpoint=actor_checkpoint,
    )

    print(f"scenario={args.scenario}", flush=True)
    print(f"model_dir={model_dir}", flush=True)
    print(f"device={device} hidden_size={args.hidden_size} act_hidden_size={args.act_hidden_size}", flush=True)

    if args.use_selfplay:
        policy = SelfplayNeuralPolicyAdapter(
            env,
            model_dir,
            opponent_checkpoint=opponent_checkpoint,
            **policy_kwargs,
        )
        print(f"selfplay checkpoints: {policy.describe_checkpoints()}", flush=True)
    else:
        policy = NeuralPolicyAdapter(env, model_dir, **policy_kwargs)
        print(f"loaded checkpoint: {policy._resolve_actor_path(actor_checkpoint)}", flush=True)

    combat = env.system_configs.get_combat()
    print(
        "systems: "
        f"threat={getattr(combat, 'enable_threat_assessment', False)} "
        f"battlefield={getattr(combat, 'enable_battlefield_assessment', False)} "
        f"effectiveness={getattr(combat, 'enable_effectiveness_eval', False)} "
        f"command_bf={getattr(combat, 'command_use_battlefield_assessment', False)}",
        flush=True,
    )

    experiment_config = {
        "experiment_id": args.experiment_id,
        "method": args.method,
        "scenario": args.scenario,
        "seeds": seeds,
        "episodes_per_seed": args.episodes,
        "model_dir": str(model_dir),
        "actor": args.actor,
        "device": device,
        "hidden_size": args.hidden_size,
        "act_hidden_size": args.act_hidden_size,
        "recurrent_hidden_size": args.recurrent_hidden_size,
        "data_chunk_length": args.data_chunk_length,
        "use_prior": bool(args.use_prior),
        "use_selfplay": bool(args.use_selfplay),
        "opponent_actor": args.opponent_actor,
        "max_steps": max_steps,
        "date_utc": datetime.now(timezone.utc).isoformat(),
        "combat_config": combat_snapshot(env),
        "notes": "Generated by scripts/eval_hierarchy_training.py",
    }
    write_config(output_dir / "config.json", experiment_config)

    master_csv = output_dir / "episodes.csv"
    if master_csv.exists():
        master_csv.unlink()

    all_rows: List[Dict[str, Any]] = []

    for seed in seeds:
        seed_dir = output_dir / "seeds" / f"seed{seed}"
        seed_dir.mkdir(parents=True, exist_ok=True)
        env.seed(seed)
        print(f"\n[seed {seed}] {args.episodes} episodes", flush=True)

        for episode in range(args.episodes):
            start = time.perf_counter()
            last_info, accumulator, terminated_early = run_episode_with_policy(
                env,
                neural_policy=policy,
                max_steps=max_steps,
            )
            wall_time_s = time.perf_counter() - start
            row = accumulator.build_row(
                experiment_id=args.experiment_id,
                method=args.method,
                scenario=args.scenario,
                seed=seed,
                episode=episode,
                action_policy="neural",
                wall_time_s=wall_time_s,
                terminated_early=terminated_early,
                model_dir=str(model_dir),
            )
            all_rows.append(row)

            write_header = not master_csv.exists() or master_csv.stat().st_size == 0
            append_episode_row(master_csv, row, write_header=write_header)
            append_episode_row(seed_dir / "episodes.csv", row, write_header=episode == 0)

            print(f"  ep {episode}: {_compact_episode_line(row)}", flush=True)
            if args.detail_first and episode == 0:
                _print_assessment_detail(last_info, title=f"  --- assessment detail (seed {seed}, ep 0) ---")

            if args.save_final_info:
                info_path = seed_dir / "final_info" / f"episode_{episode:04d}.json"
                info_path.parent.mkdir(parents=True, exist_ok=True)
                info_path.write_text(
                    json.dumps(last_info, indent=2, ensure_ascii=False, default=str) + "\n",
                    encoding="utf-8",
                )

    env.close()

    aggregate = _aggregate_rows(all_rows, ASSESSMENT_METRICS)
    summary_path = output_dir / "summary.txt"
    lines = [
        f"Evaluated {len(all_rows)} episodes",
        f"scenario={args.scenario}",
        f"model_dir={model_dir}",
        "",
        "=== Assessment / outcome (mean ± std) ===",
    ]
    for key in ASSESSMENT_METRICS:
        lines.append(f"  {key}: {aggregate[key]}")
    lines.append("")
    lines.append(f"CSV: {master_csv}")
    summary_text = "\n".join(lines) + "\n"
    summary_path.write_text(summary_text, encoding="utf-8")

    print("\n=== Aggregate ===", flush=True)
    for key in ASSESSMENT_METRICS:
        print(f"  {key}: {aggregate[key]}", flush=True)
    print(f"\nSaved {len(all_rows)} rows → {master_csv}", flush=True)
    print(f"Summary → {summary_path}", flush=True)


if __name__ == "__main__":
    main()
