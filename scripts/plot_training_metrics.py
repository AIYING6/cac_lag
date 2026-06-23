#!/usr/bin/env python
"""Plot training curves from metrics.csv (written by Runner.log_info without wandb)."""

import argparse
from pathlib import Path

import matplotlib.pyplot as plt
import pandas as pd


def find_latest_metrics(experiment_dir: Path) -> Path:
    run_dirs = sorted(experiment_dir.glob("run*"), key=lambda path: path.stat().st_mtime)
    if not run_dirs:
        raise FileNotFoundError(f"No run* folders under {experiment_dir}")
    metrics = run_dirs[-1] / "metrics.csv"
    if not metrics.exists():
        raise FileNotFoundError(f"metrics.csv not found in {run_dirs[-1]}")
    return metrics


def plot_metrics(metrics_path: Path, output_path: Path) -> None:
    df = pd.read_csv(metrics_path)
    metrics = [
        "average_episode_rewards",
        "eval_average_episode_rewards",
        "policy_loss",
        "value_loss",
    ]
    available = [name for name in metrics if name in df["metric"].unique()]
    if not available:
        raise ValueError(f"No plottable metrics in {metrics_path}")

    fig, axes = plt.subplots(len(available), 1, figsize=(10, 3 * len(available)), sharex=True)
    if len(available) == 1:
        axes = [axes]

    for axis, name in zip(axes, available):
        series = df[df["metric"] == name].sort_values("step")
        axis.plot(series["step"], series["value"], linewidth=1.5)
        axis.set_ylabel(name)
        axis.grid(True, alpha=0.3)

    axes[-1].set_xlabel("environment steps")
    fig.suptitle(f"Training metrics\n{metrics_path.parent}")
    fig.tight_layout()
    output_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(output_path, dpi=150)
    print(f"Saved plot to {output_path}")


def main():
    parser = argparse.ArgumentParser(description="Plot metrics.csv from a training run")
    parser.add_argument(
        "--experiment-dir",
        type=Path,
        default=Path("scripts/results/MultipleCombat/3v3/ShootMissile/CommandSelfplay/mappo/command_long"),
        help="Experiment directory containing run1/run2/... subfolders",
    )
    parser.add_argument(
        "--metrics",
        type=Path,
        default=None,
        help="Direct path to metrics.csv (overrides --experiment-dir)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="Output PNG path (default: alongside metrics.csv as training_curve.png)",
    )
    args = parser.parse_args()

    metrics_path = args.metrics or find_latest_metrics(args.experiment_dir)
    output_path = args.output or (metrics_path.parent / "training_curve.png")
    plot_metrics(metrics_path, output_path)


if __name__ == "__main__":
    main()
