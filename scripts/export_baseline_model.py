#!/usr/bin/env python
"""Export PPO heading actor checkpoint to envs/JSBSim/model/baseline_model.pt."""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from envs.JSBSim.model.baseline_actor import BaselineActor
from envs.JSBSim.model.baseline_loader import default_baseline_model_path


def convert_actor_state_dict(actor_state: dict) -> dict:
    """Map algorithms.ppo.PPOActor weights into BaselineActor layout."""
    converted: dict = {}
    for key, tensor in actor_state.items():
        if key.startswith("base.feature_norm."):
            continue
        if key.startswith(("base.mlp.", "rnn.", "act.")):
            converted[key] = tensor
    target = BaselineActor().state_dict()
    missing = [key for key in target if key not in converted]
    unexpected = [key for key in converted if key not in target]
    if missing:
        raise KeyError(
            "Checkpoint is incompatible with BaselineActor; missing keys: "
            + ", ".join(missing[:8])
            + (" ..." if len(missing) > 8 else "")
        )
    return {key: converted[key] for key in target}


def main() -> None:
    parser = argparse.ArgumentParser(description="Export baseline_model.pt for hierarchical tasks")
    parser.add_argument(
        "--actor-checkpoint",
        type=Path,
        default=ROOT / "scripts" / "results" / "SingleControl" / "1" / "heading" / "ppo" / "v1" / "actor_latest.pt",
        help="PPO actor checkpoint from heading training",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=default_baseline_model_path(),
        help="Destination baseline_model.pt path",
    )
    args = parser.parse_args()

    import torch

    if not args.actor_checkpoint.is_file():
        raise FileNotFoundError(
            f"Actor checkpoint not found: {args.actor_checkpoint}\n"
            "Run scripts/train_heading_export.sh first."
        )

    actor_state = torch.load(str(args.actor_checkpoint), map_location="cpu", weights_only=True)
    baseline_state = convert_actor_state_dict(actor_state)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    torch.save(baseline_state, str(args.output))
    print(f"Saved baseline model to {args.output}")


if __name__ == "__main__":
    main()
