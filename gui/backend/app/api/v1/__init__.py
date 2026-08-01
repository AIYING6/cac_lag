"""
API v1 路由注册
"""
from fastapi import APIRouter

from app.api.v1 import auth, users, training_safe, training, equipment, scenarios, websocket, sim_models, tactics, dashboard, cluster, tiles

api_router = APIRouter()

# 注册各模块路由
api_router.include_router(auth.router, prefix="/auth", tags=["认证"])
api_router.include_router(users.router, prefix="/users", tags=["用户"])
api_router.include_router(training_safe.router, prefix="/training", tags=["训练任务"])
api_router.include_router(training.router, prefix="/training", tags=["训练任务"])
api_router.include_router(equipment.router, prefix="/equipment", tags=["模型库"])
api_router.include_router(sim_models.router, prefix="/sim-models", tags=["仿真模型"])
api_router.include_router(scenarios.router, prefix="/scenarios", tags=["场景"])
api_router.include_router(tactics.router, prefix="/tactics", tags=["战术管理"])
api_router.include_router(dashboard.router, prefix="/dashboard", tags=["仪表盘"])
api_router.include_router(cluster.router, prefix="/cluster", tags=["集群控制"])
api_router.include_router(websocket.router, prefix="/ws", tags=["WebSocket"])
api_router.include_router(tiles.router, prefix="/tiles", tags=["离线地图"])
