#!/bin/sh
# MAPPO self-play on 3v3 ShootMissile + assessment stack (hierarchical high-level + baseline low-level).
set -e
cd "$(dirname "$0")"
export PYTHONNOUSERSITE=1

if [ ! -f "../envs/JSBSim/model/baseline_model.pt" ]; then
  echo "baseline_model.pt missing; run scripts/train_heading_export.sh first" >&2
  exit 1
fi

env="MultipleCombat"
scenario="3v3/ShootMissile/AssessmentAcceptance"
algo="mappo"
exp="hierarchy_assessment_v1"
seed=0

echo "env=${env} scenario=${scenario} algo=${algo} exp=${exp} seed=${seed}"
python train/train_jsbsim.py \
    --env-name "${env}" \
    --algorithm-name "${algo}" \
    --scenario-name "${scenario}" \
    --experiment-name "${exp}" \
    --seed "${seed}" \
    --n-training-threads 1 \
    --n-rollout-threads 16 \
    --log-interval 1 \
    --save-interval 1 \
    --use-selfplay \
    --selfplay-algorithm fsp \
    --n-choose-opponents 1 \
    --use-eval \
    --n-eval-rollout-threads 1 \
    --eval-interval 1 \
    --eval-episodes 1 \
    --num-mini-batch 5 \
    --buffer-size 3000 \
    --num-env-steps 1e7 \
    --lr 3e-4 --gamma 0.99 --ppo-epoch 4 --clip-params 0.2 --max-grad-norm 2 --entropy-coef 1e-3 \
    --hidden-size "128 128" --act-hidden-size "128 128" \
    --recurrent-hidden-size 128 --recurrent-hidden-layers 1 --data-chunk-length 8 \
    --use-prior
