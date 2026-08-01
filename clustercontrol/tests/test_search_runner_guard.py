"""Search preset must use SessionRunner, not embedded JSBSim runner."""

from __future__ import annotations

import pytest

from clustercontrol.config import SEARCH_SESSION_RUNNER_MSG, assert_search_uses_session_runner


def test_assert_search_uses_session_runner_rejects_search():
    with pytest.raises(RuntimeError, match="SessionRunner"):
        assert_search_uses_session_runner("search")


def test_assert_search_uses_session_runner_allows_other_presets():
    assert_search_uses_session_runner("cluster_avoidance")
    assert_search_uses_session_runner("track_strike")


def test_search_session_runner_message():
    assert "SessionRunner" in SEARCH_SESSION_RUNNER_MSG
