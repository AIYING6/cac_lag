# PowerShell equivalent of train_heading_export.sh
$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

& "$PSScriptRoot\run_torch.ps1" train/train_jsbsim.py `
    --env-name SingleControl `
    --algorithm-name ppo `
    --scenario-name 1/heading `
    --experiment-name baseline_export `
    --seed 5 `
    --n-training-threads 1 `
    --n-rollout-threads 8 `
    --num-mini-batch 4 `
    --buffer-size 2000 `
    --num-env-steps 50000 `
    --lr 3e-4 --gamma 0.99 --ppo-epoch 4 --clip-params 0.2 --max-grad-norm 2 --entropy-coef 1e-3 `
    --hidden-size "128 128" --act-hidden-size "128 128" `
    --recurrent-hidden-size 128 --recurrent-hidden-layers 1 --data-chunk-length 8 `
    --log-interval 1 --save-interval 1

& "$PSScriptRoot\run_torch.ps1" export_baseline_model.py `
    --actor-checkpoint results/SingleControl/1/heading/ppo/baseline_export/actor_latest.pt

Write-Host "baseline_model.pt ready for hierarchical tasks."
