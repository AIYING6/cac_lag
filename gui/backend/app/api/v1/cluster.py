"""
集群控制 API
"""

import logging
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.api.deps import get_current_user
from app.api.v1.websocket import broadcast_cluster_log, broadcast_sync
from app.models.user import User
from app.schemas.cluster import (
    ClusterCombineRequest,
    ClusterCommandApproveRequest,
    ClusterCommandRejectRequest,
    ClusterCommandResponse,
    ClusterEngageRequest,
    ClusterFormationChangeRequest,
    ClusterFormationExtractRequest,
    ClusterMissionProfileResponse,
    ClusterSplitRequest,
    ClusterTaskCreateRequest,
    ClusterTaskLogResponse,
    ClusterTemplateIndexResponse,
    ClusterTemplateLoadResponse,
    ClusterTemplateRenameRequest,
    ClusterTemplateSaveRequest,
    ClusterTimeScaleRequest,
    CoordinateImportRequest,
    DetectionInfoResponse,
    DetectionToggleRequest,
    FormationTypeResponse,
    MeshNetworkStatusResponse,
    PendingCommandResponse,
    RecognitionToggleRequest,
    RecognitionWindowResponse,
    RuntimeThreatUpdateRequest,
    SubFormationResponse,
)
from app.services.cluster_templates import ClusterTemplateStore
from app.core.config import settings
from app.core.cluster_control_defaults import get_cluster_control_config
from envs.JSBSim.systems.cluster_control import ClusterMissionController, list_mission_profiles

if settings.LAG_USE_SESSION_RUNNER:
    from app.services.lag_session_cluster_runner import LagSessionClusterRunner as _ClusterRunnerImpl
else:
    from app.services.cluster_jsbsim_runner import ClusterJSBSimRunner as _ClusterRunnerImpl

router = APIRouter()

logger = logging.getLogger(__name__)

_cluster_controller = ClusterMissionController()
_cluster_runner = _ClusterRunnerImpl()
_template_store = ClusterTemplateStore()
_task_owner: Dict[int, int] = {}
_task_log_offsets: Dict[int, int] = {}


def _ensure_task_owner(task_id: int, current_user: User):
    owner_id = _task_owner.get(task_id)
    if owner_id is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="集群任务不存在")
    if owner_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="无权限访问该集群任务")


def _broadcast_new_logs(task_id: int) -> None:
    logs = _cluster_controller.get_logs(task_id, limit=0)
    offset = _task_log_offsets.get(task_id, 0)
    if offset < 0:
        offset = 0
    if offset > len(logs):
        offset = len(logs)
    new_logs = logs[offset:]
    for log in new_logs:
        broadcast_sync(broadcast_cluster_log(task_id, log.__dict__))
    _task_log_offsets[task_id] = len(logs)


def _sync_detection_to_controller(task_id: int) -> None:
    info = _cluster_runner.get_detection_info(task_id)
    _cluster_controller.update_detection_info(task_id, info)


def _start_runner_for_task(task_id: int, task, config, *, search_route_mode: Optional[str] = None, avoidance_path_algorithm: Optional[str] = None) -> None:
    from clustercontrol.config import assert_search_uses_session_runner

    if not settings.LAG_USE_SESSION_RUNNER:
        try:
            assert_search_uses_session_runner(task.preset_mission_type)
        except RuntimeError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    _cluster_runner.start_task(
        task_id=task_id,
        mission_id=str(task.mission_id or f"cluster_task_{task_id}"),
        formation_type=task.formation_type,
        execution_mode=task.execution_mode,
        preset_mission_type=task.preset_mission_type,
        decision_mode=task.decision_mode,
        time_scale=task.time_scale,
        patrol_waypoints=task.patrol_waypoints,
        operational_bbox=task.operational_bbox,
        aircraft_configs=task.aircraft_configs,
        force_config=task.force_config,
        threat_zones=task.threat_zones,
        auto_avoid_threat_zones=task.auto_avoid_threat_zones,
        cluster_config=config,
        formations_plan=task.formations_plan,
        search_route_mode=search_route_mode,
        avoidance_path_algorithm=(
            avoidance_path_algorithm
            or getattr(task, "avoidance_path_algorithm", "weighted_astar")
        ),
    )
    if task.phase and task.phase != "idle":
        _cluster_runner.set_phase(task_id, task.phase)


def _ensure_runner_for_task(task_id: int) -> None:
    if _cluster_runner.has_active_worker(task_id):
        return
    if _cluster_runner.ensure_worker_running(task_id):
        return
    task = _cluster_controller.get_task(task_id)
    config = get_cluster_control_config()
    _start_runner_for_task(task_id, task, config)
    if task.state == "paused":
        _cluster_runner.pause_task(task_id)
    else:
        _cluster_runner.resume_task(task_id)


@router.get("/mission-profiles", response_model=List[ClusterMissionProfileResponse])
def list_cluster_mission_profiles(
    current_user: User = Depends(get_current_user),
):
    return [ClusterMissionProfileResponse(**item) for item in list_mission_profiles()]


@router.post("/tasks", response_model=ClusterCommandResponse)
def create_cluster_task(
    request: ClusterTaskCreateRequest,
    current_user: User = Depends(get_current_user),
):
    config = get_cluster_control_config()
    waypoint_count = len(request.patrol_waypoints)
    if waypoint_count < int(config.min_patrol_waypoints) or waypoint_count > int(config.max_patrol_waypoints):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"巡逻点数量需在 {config.min_patrol_waypoints} - {config.max_patrol_waypoints} 之间",
        )
    bbox = request.operational_bbox.model_dump()
    if not config.validate_operational_bbox(bbox):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="作战范围无效")
    aircraft_configs = request.aircraft_configs
    if aircraft_configs is None and request.force_config is not None:
        aircraft_configs = None
    if request.force_config is not None:
        blue_count = request.force_config.blue.aircraft_count
        red_count = request.force_config.red.aircraft_count
        preset = str(request.preset_mission_type or "search").lower()
        if red_count <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="红方飞机数量必须大于0")
        if preset != "cluster_avoidance" and blue_count <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="红蓝双方飞机数量必须大于0")

    try:
        response = _cluster_controller.create_task(
            formation_type=request.formation_type,
            operational_bbox=bbox,
            patrol_waypoints=[point.model_dump() for point in request.patrol_waypoints],
            aircraft_configs={k: v.model_dump() for k, v in aircraft_configs.items()} if aircraft_configs is not None else None,
            force_config=request.force_config.model_dump() if request.force_config is not None else None,
            execution_mode=request.execution_mode,
            preset_mission_type=request.preset_mission_type,
            decision_mode=request.decision_mode,
            threat_zones=[zone.model_dump() for zone in request.threat_zones] if request.threat_zones else None,
            auto_avoid_threat_zones=request.auto_avoid_threat_zones,
            formations_plan=[plan.model_dump() for plan in request.formations_plan] if request.formations_plan else None,
            avoidance_path_algorithm=request.avoidance_path_algorithm,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    task_id = int(response["task_id"])
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _task_owner[task_id] = current_user.id
    _task_log_offsets[task_id] = 0
    try:
        _start_runner_for_task(
            task_id,
            task,
            config,
            search_route_mode=request.search_route_mode,
            avoidance_path_algorithm=request.avoidance_path_algorithm,
        )
    except Exception as exc:
        logger.exception("Failed to start cluster JSBSim runner for task %s", task_id)
        task.state = "failed"
        _cluster_controller._append_log(
            task_id,
            phase=task.phase,
            action="jsbsim",
            status="failed",
            message=f"JSBSim 启动失败: {str(exc)}",
            correlation_id=None,
        )
        response["accepted"] = False
        response["task_state"] = "failed"
        response["message"] = f"JSBSim 仿真启动失败: {str(exc)}"
        _broadcast_new_logs(task_id)
        return ClusterCommandResponse(**response)
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/pause", response_model=ClusterCommandResponse)
def pause_cluster_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.pause_task(task_id)
    _cluster_runner.pause_task(task_id)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/resume", response_model=ClusterCommandResponse)
def resume_cluster_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    _ensure_runner_for_task(task_id)
    response = _cluster_controller.resume_task(task_id)
    _cluster_runner.resume_task(task_id)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/stop", response_model=ClusterCommandResponse)
def stop_cluster_task(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.stop_task(task_id)
    _cluster_runner.stop_task(task_id)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/speed", response_model=ClusterCommandResponse)
def set_cluster_task_speed(
    task_id: int,
    request: ClusterTimeScaleRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.set_time_scale(task_id, request.time_scale)
    _cluster_runner.set_time_scale(task_id, request.time_scale)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/formation", response_model=ClusterCommandResponse)
def change_cluster_formation(
    task_id: int,
    request: ClusterFormationChangeRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    # 语义约束：集群控制命令仅作用我方（蓝方），敌方保持自主基线行为。
    response = _cluster_controller.change_formation(task_id, request.formation_type, request.formation_id)
    _cluster_runner.update_formation(task_id, request.formation_type, request.formation_id)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/detect", response_model=ClusterCommandResponse)
def cluster_detect(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    # 语义约束：探测识别由我方执行，敌方不接收该指令。
    response = _cluster_controller.detect(task_id)
    _cluster_runner.set_phase(task_id, "detect")
    try:
        _sync_detection_to_controller(task_id)
    except Exception:
        logger.debug("Failed to sync detection info after detect for task %s", task_id, exc_info=True)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/engage", response_model=ClusterCommandResponse)
def cluster_engage(
    task_id: int,
    request: ClusterEngageRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    # 语义约束：打击指令仅作用我方火力链路。
    try:
        _sync_detection_to_controller(task_id)
    except Exception:
        logger.debug("Failed to sync detection info before engage for task %s", task_id, exc_info=True)
    response = _cluster_controller.engage(task_id, request.command)
    pending_command_id = response.get("pending_command_id")
    if pending_command_id:
        task = _cluster_controller.get_task(task_id)
        response["mission_id"] = task.mission_id
        _broadcast_new_logs(task_id)
        return ClusterCommandResponse(**response)
    if response.get("accepted", True):
        _cluster_runner.set_phase(task_id, "engage", engage_command=request.command, engage_approved=True)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/restrike/approve", response_model=ClusterCommandResponse)
def cluster_approve_restrike(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    _cluster_runner.approve_restrike(task_id)
    task = _cluster_controller.get_task(task_id)
    return ClusterCommandResponse(
        accepted=True,
        task_id=task_id,
        task_phase=task.phase,
        task_state=task.state,
        preset_mission_type=task.preset_mission_type,
        execution_mode=task.execution_mode,
        decision_mode=task.decision_mode,
        execution_strategy=task.execution_strategy,
        time_scale=task.time_scale,
        correlation_id="restrike_approve",
        message="二次打击已批准",
        mission_id=task.mission_id,
    )


@router.post("/tasks/{task_id}/route-replan/approve", response_model=ClusterCommandResponse)
def cluster_approve_route_replan(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    _cluster_runner.approve_route_replan(task_id)
    task = _cluster_controller.get_task(task_id)
    correlation_id = "route_replan_approve"
    return ClusterCommandResponse(
        accepted=True,
        task_id=task_id,
        task_phase=task.phase,
        task_state=task.state,
        preset_mission_type=task.preset_mission_type,
        execution_mode=task.execution_mode,
        decision_mode=task.decision_mode,
        execution_strategy=task.execution_strategy,
        time_scale=task.time_scale,
        correlation_id=correlation_id,
        message="航路重规划已批准，集群将执行新航路",
        mission_id=task.mission_id,
    )


@router.post("/tasks/{task_id}/route-replan/reject", response_model=ClusterCommandResponse)
def cluster_reject_route_replan(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    _cluster_runner.clear_route_replan_pending(task_id)
    task = _cluster_controller.get_task(task_id)
    return ClusterCommandResponse(
        accepted=True,
        task_id=task_id,
        task_phase=task.phase,
        task_state=task.state,
        preset_mission_type=task.preset_mission_type,
        execution_mode=task.execution_mode,
        decision_mode=task.decision_mode,
        execution_strategy=task.execution_strategy,
        time_scale=task.time_scale,
        correlation_id="route_replan_reject",
        message="航路重规划已拒绝",
        mission_id=task.mission_id,
    )


@router.get("/tasks/{task_id}/pending-commands", response_model=List[PendingCommandResponse])
def cluster_pending_commands(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    items = list(_cluster_controller.list_pending_commands(task_id))
    if settings.LAG_USE_SESSION_RUNNER and hasattr(_cluster_runner, "list_pending_commands"):
        seen = {item.get("command_id") for item in items}
        for item in _cluster_runner.list_pending_commands(task_id):
            if item.get("command_id") not in seen:
                items.append(item)
    return [PendingCommandResponse(**item) for item in items]


@router.post("/tasks/{task_id}/commands/{command_id}/approve", response_model=ClusterCommandResponse)
def cluster_approve_command(
    task_id: int,
    command_id: str,
    request: ClusterCommandApproveRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.approve_command(task_id, command_id, operator=request.operator)
    approved = _cluster_controller.get_task(task_id)
    session_approved = False
    approved_action: Optional[str] = None
    if settings.LAG_USE_SESSION_RUNNER and hasattr(_cluster_runner, "list_pending_commands"):
        approved_action = next(
            (
                str(item.get("action") or "")
                for item in _cluster_runner.list_pending_commands(task_id)
                if str(item.get("command_id") or "") == command_id
            ),
            None,
        )
    if settings.LAG_USE_SESSION_RUNNER and hasattr(_cluster_runner, "approve_command"):
        session_approved = _cluster_runner.approve_command(task_id, command_id)
    if response.get("accepted") and approved:
        pending = next(
            (item for item in approved.pending_human_commands if item.get("command_id") == command_id),
            None,
        )
        if pending and pending.get("action") == "engage":
            command = str((pending.get("payload") or {}).get("command", "strike"))
            _cluster_runner.set_engage_approved(task_id, engage_command=command)
    elif session_approved:
        response["accepted"] = True
        if approved_action == "focus_recon":
            response["message"] = response.get("message") or "漏扫补位已批准，飞机将前往缺口区域"
        elif approved_action == "engage":
            response["message"] = response.get("message") or "simulation engage approved"
            _cluster_runner.set_engage_approved(task_id, engage_command="strike")
        elif approved_action == "route_replan":
            response["message"] = response.get("message") or "航路重规划已批准，集群将执行新航路"
        else:
            response["message"] = response.get("message") or "指令已批准"
    response["mission_id"] = approved.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/commands/{command_id}/reject", response_model=ClusterCommandResponse)
def cluster_reject_command(
    task_id: int,
    command_id: str,
    request: ClusterCommandRejectRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.reject_command(
        task_id,
        command_id,
        reason=request.reason,
        operator=request.operator,
    )
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/rtb", response_model=ClusterCommandResponse)
def cluster_rtb(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    task = _cluster_controller.get_task(task_id)
    if settings.LAG_USE_SESSION_RUNNER and task.preset_mission_type in ("search", "track_strike"):
        try:
            response = _cluster_controller.request_rtb(task_id)
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
        _ensure_runner_for_task(task_id)
        _cluster_runner.set_phase(task_id, "rtb")
    else:
        response = _cluster_controller.rtb(task_id)
        _cluster_runner.set_phase(task_id, "rtb")
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    response["task_phase"] = task.phase
    response["task_state"] = task.state
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.get("/tasks/{task_id}/logs", response_model=List[ClusterTaskLogResponse])
def get_cluster_logs(
    task_id: int,
    limit: int = 200,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    logs = _cluster_controller.get_logs(task_id, limit=limit)
    return [ClusterTaskLogResponse(**log.__dict__) for log in logs]


@router.get("/tasks/{task_id}/trace")
def get_cluster_task_trace(
    task_id: int,
    tail: int = 50,
    current_user: User = Depends(get_current_user),
):
    """Tail search mission trace JSONL (SessionRunner only)."""
    _ensure_task_owner(task_id, current_user)
    if not hasattr(_cluster_runner, "get_trace_tail"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Mission trace requires SessionRunner (LAG_USE_SESSION_RUNNER=1)",
        )
    path = _cluster_runner.get_trace_path(task_id) if hasattr(_cluster_runner, "get_trace_path") else None
    records = _cluster_runner.get_trace_tail(task_id, tail=tail)
    return {"task_id": task_id, "path": path, "tail": tail, "records": records}


@router.post("/tasks/{task_id}/split", response_model=ClusterCommandResponse)
def cluster_split_formation(
    task_id: int,
    request: ClusterSplitRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    group_plan = [g.model_dump() for g in request.group_plan]
    try:
        response = _cluster_controller.split_formation(task_id, group_plan)
        task = _cluster_controller.get_task(task_id)
        _cluster_runner.apply_formations_plan(task_id, task.formations_plan)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/formations/extract", response_model=ClusterCommandResponse)
def cluster_extract_formation(
    task_id: int,
    request: ClusterFormationExtractRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    try:
        response = _cluster_controller.extract_formation(task_id, request.model_dump())
        task = _cluster_controller.get_task(task_id)
        _cluster_runner.apply_formations_plan(task_id, task.formations_plan)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/combine", response_model=ClusterCommandResponse)
def cluster_combine_formations(
    task_id: int,
    request: ClusterCombineRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    try:
        response = _cluster_controller.merge_formations(task_id, request.model_dump())
        task = _cluster_controller.get_task(task_id)
        _cluster_runner.apply_formations_plan(task_id, task.formations_plan)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/import-coordinates", response_model=ClusterCommandResponse)
def cluster_import_coordinates(
    task_id: int,
    request: CoordinateImportRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    coordinates = [c.model_dump() for c in request.coordinates]
    response = _cluster_controller.import_coordinates(task_id, coordinates)
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/auto-reposition", response_model=ClusterCommandResponse)
def cluster_auto_reposition(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.auto_reposition(task_id)
    # Sync to JSBSim for real path replanning
    try:
        _cluster_runner.auto_reposition(task_id)
    except Exception:
        logger.debug("Failed to sync auto reposition to JSBSim for task %s", task_id, exc_info=True)
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.get("/formation-types", response_model=List[FormationTypeResponse])
def list_formation_types(
    current_user: User = Depends(get_current_user),
):
    return [
        FormationTypeResponse(id="line", label="线形编队", description="区域搜索、广域巡逻"),
        FormationTypeResponse(id="wedge", label="楔形编队", description="进攻、追踪打击、穿越威胁区"),
        FormationTypeResponse(id="column", label="纵队编队", description="狭窄通道、尾随跟进"),
        FormationTypeResponse(id="diamond", label="菱形编队", description="全向警戒、战斗展开"),
        FormationTypeResponse(id="echelon", label="梯队编队", description="侧向掩护、斜列推进"),
        FormationTypeResponse(id="finger_four", label="四指编队", description="经典战斗机编队"),
    ]


@router.post("/tasks/{task_id}/detection-toggle", response_model=ClusterCommandResponse)
def cluster_detection_toggle(
    task_id: int,
    request: DetectionToggleRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.set_detection_enabled(task_id, request.enabled)
    try:
        _cluster_runner.set_detection_enabled(task_id, request.enabled)
    except Exception:
        logger.debug("Failed to sync detection toggle to JSBSim for task %s", task_id, exc_info=True)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.post("/tasks/{task_id}/recognition-toggle", response_model=ClusterCommandResponse)
def cluster_recognition_toggle(
    task_id: int,
    request: RecognitionToggleRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    response = _cluster_controller.set_recognition_enabled(task_id, request.enabled)
    try:
        _cluster_runner.set_recognition_enabled(task_id, request.enabled)
    except Exception:
        logger.debug("Failed to sync recognition toggle to JSBSim for task %s", task_id, exc_info=True)
    task = _cluster_controller.get_task(task_id)
    response["mission_id"] = task.mission_id
    _broadcast_new_logs(task_id)
    return ClusterCommandResponse(**response)


@router.get("/tasks/{task_id}/mesh-status", response_model=MeshNetworkStatusResponse)
def cluster_mesh_status(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    return MeshNetworkStatusResponse(**_cluster_runner.get_mesh_network_status(task_id))


@router.get("/tasks/{task_id}/detection-info", response_model=DetectionInfoResponse)
def cluster_detection_info(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    info = _cluster_runner.get_detection_info(task_id)
    _cluster_controller.update_detection_info(task_id, info)
    return DetectionInfoResponse(**info)


@router.get("/tasks/{task_id}/recognition-windows", response_model=List[RecognitionWindowResponse])
def cluster_recognition_windows(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    windows = _cluster_runner.get_recognition_windows(task_id)
    _cluster_controller.update_recognition_windows(task_id, windows)
    return [RecognitionWindowResponse(**w) for w in windows]


@router.get("/tasks/{task_id}/sub-formations", response_model=List[SubFormationResponse])
def cluster_sub_formations(
    task_id: int,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    subs = _cluster_runner.get_sub_formations(task_id)
    _cluster_controller.update_sub_formations(task_id, subs)
    return [SubFormationResponse(**s) for s in subs]


@router.get("/templates", response_model=List[ClusterTemplateIndexResponse])
def list_cluster_templates(
    current_user: User = Depends(get_current_user),
):
    items = _template_store.list_templates(current_user.id)
    return [ClusterTemplateIndexResponse(name=item.name, updated_at=item.updated_at) for item in items]


@router.post("/templates/{template_name}", response_model=ClusterTemplateIndexResponse)
def save_cluster_template(
    template_name: str,
    request: ClusterTemplateSaveRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        payload = request.payload.model_dump()
        item = _template_store.save_template(current_user.id, template_name, payload)
        return ClusterTemplateIndexResponse(name=item.name, updated_at=item.updated_at)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.get("/templates/{template_name}", response_model=ClusterTemplateLoadResponse)
def load_cluster_template(
    template_name: str,
    current_user: User = Depends(get_current_user),
):
    try:
        item, payload, yaml_text = _template_store.load_template(current_user.id, template_name)
        return ClusterTemplateLoadResponse(
            name=item.name,
            updated_at=item.updated_at,
            payload=ClusterTaskCreateRequest(**payload),
            yaml_text=yaml_text,
        )
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.delete("/templates/{template_name}")
def delete_cluster_template(
    template_name: str,
    current_user: User = Depends(get_current_user),
):
    try:
        _template_store.delete_template(current_user.id, template_name)
        return {"deleted": True}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc


@router.post("/templates/{template_name}/rename", response_model=ClusterTemplateIndexResponse)
def rename_cluster_template(
    template_name: str,
    request: ClusterTemplateRenameRequest,
    current_user: User = Depends(get_current_user),
):
    try:
        item = _template_store.rename_template(current_user.id, template_name, request.new_name)
        return ClusterTemplateIndexResponse(name=item.name, updated_at=item.updated_at)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except FileExistsError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc


class SearchOverrideRequest(BaseModel):
    command: str
    payload: Dict[str, Any] = Field(default_factory=dict)


@router.put("/tasks/{task_id}/threat-zones", response_model=ClusterCommandResponse)
def update_cluster_threat_zones(
    task_id: int,
    request: RuntimeThreatUpdateRequest,
    current_user: User = Depends(get_current_user),
):
    _ensure_task_owner(task_id, current_user)
    zones = [zone.model_dump() for zone in request.threat_zones]
    _cluster_runner.update_avoidance_threats(task_id, zones)
    task = _cluster_controller.get_task(task_id)
    task.threat_zones = zones
    return ClusterCommandResponse(
        accepted=True,
        task_id=task_id,
        task_phase=task.phase,
        task_state=task.state,
        preset_mission_type=task.preset_mission_type,
        execution_mode=task.execution_mode,
        decision_mode=task.decision_mode,
        execution_strategy=task.execution_strategy,
        time_scale=task.time_scale,
        correlation_id="threat_zones_update",
        message="威胁区已更新，系统将按决策模式处理重规划",
        mission_id=task.mission_id,
    )


@router.post("/tasks/{task_id}/search/override")
def cluster_search_override(
    task_id: int,
    request: SearchOverrideRequest,
    current_user: User = Depends(get_current_user),
):
    """H1–H5 search overrides — direct apply, no Pending (U1)."""
    _ensure_task_owner(task_id, current_user)
    if not settings.LAG_USE_SESSION_RUNNER:
        raise HTTPException(
            status_code=status.HTTP_501_NOT_IMPLEMENTED,
            detail="search override requires LAG_USE_SESSION_RUNNER=1",
        )
    result = _cluster_runner.apply_search_override(task_id, request.command, request.payload)
    if not result.get("ok"):
        err = str(result.get("error") or "override_failed")
        code = status.HTTP_409_CONFLICT if "locked" in err else status.HTTP_400_BAD_REQUEST
        raise HTTPException(status_code=code, detail=err)
    return result
