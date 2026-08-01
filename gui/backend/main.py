"""
CAC空战仿真平台 - FastAPI后端入口
"""
import os
import sys
import socket
from pathlib import Path

# 添加项目根目录到Python路径，以便导入CAC核心模块
PROJECT_ROOT = Path(__file__).parent.parent.parent.resolve()
sys.path.insert(0, str(PROJECT_ROOT))
_CLUSTER_PKG_ROOT = PROJECT_ROOT / "clustercontrol"
if _CLUSTER_PKG_ROOT.is_dir():
    sys.path.insert(0, str(_CLUSTER_PKG_ROOT))

from contextlib import asynccontextmanager
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.v1 import api_router
from app.core.config import settings
from app.core.logging_config import setup_logging
from database.init_db import init_database
from loguru import logger

# 确保上传目录存在
UPLOAD_DIR = Path(__file__).parent / "uploads"
AVATAR_DIR = UPLOAD_DIR / "avatars"
AVATAR_DIR.mkdir(parents=True, exist_ok=True)




@asynccontextmanager
async def lifespan(app: FastAPI):
    """应用生命周期管理"""
    # 启动时初始化
    setup_logging()
    if not settings.DEBUG and settings.SECRET_KEY == "cac-secret-key-change-in-production":
        logger.warning("检测到默认 SECRET_KEY，生产环境请务必通过环境变量配置 SECRET_KEY，否则存在严重安全风险。")
    init_database()

    # 保存主事件循环引用，供后台线程异步广播使用
    import asyncio
    from app.api.v1.websocket import set_event_loop
    set_event_loop(asyncio.get_event_loop())

    yield
    # 关闭时清理（如有需要）


app = FastAPI(
    title=settings.PROJECT_NAME,
    description="CAC空战仿真平台API - 提供训练任务管理、模型库、场景配置等功能",
    version=settings.VERSION,
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    lifespan=lifespan,
)

# CORS配置
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 注册API路由
app.include_router(api_router, prefix=settings.API_V1_PREFIX)

# 静态文件服务 - 用于头像等上传文件的访问
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")


@app.get("/health")
async def health_check():
    """健康检查端点"""
    return {"status": "healthy", "version": settings.VERSION}


if __name__ == "__main__":
    import uvicorn

    # Avoid starting a second backend instance on the same port.
    check_host = "127.0.0.1" if settings.HOST in ("0.0.0.0", "::") else settings.HOST
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.5)
        if sock.connect_ex((check_host, settings.PORT)) == 0:
            logger.error(
                f"Port {settings.PORT} is already in use. "
                f"Stop the existing backend process before starting a new one."
            )
            sys.exit(1)

    backend_dir = Path(__file__).resolve().parent
    repo_root = backend_dir.parent.parent
    reload_dirs = [str(backend_dir)]
    for rel in ("envs/JSBSim", "clustercontrol"):
        extra = (repo_root / rel).resolve()
        if extra.is_dir():
            reload_dirs.append(str(extra))

    if settings.DEBUG:
        logger.info("Hot reload enabled (DEBUG=1); watching: " + ", ".join(reload_dirs))
    else:
        logger.info("Hot reload disabled (DEBUG=0); restart backend after code changes")

    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
        reload_dirs=reload_dirs if settings.DEBUG else None,
    )
