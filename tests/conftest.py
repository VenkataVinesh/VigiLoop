import os
import socket

import pytest

# Set before the app loads .env so tests never use a real key.
os.environ["PUBLICAI_API_KEY"] = ""
os.environ["ANALYST_TOKEN"] = "test-analyst-token"
os.environ["INTEL_REFRESH_HOURS"] = "0"  # never start the daily feed refresh in tests
os.environ["INTEL_MODEL_TAGGING"] = "0"

from fastapi.testclient import TestClient  # noqa: E402

from backend import lookup  # noqa: E402
from backend.main import app, pending  # noqa: E402


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("VIGILOOP_DB", str(tmp_path / "test.db"))
    monkeypatch.setenv("PUBLICAI_API_KEY", "")
    pending.clear()

    def offline(server, domain):
        raise OSError("tests never query DNS")

    monkeypatch.setattr(lookup, "_resolve", offline)
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def no_network(monkeypatch):
    attempts = []

    def refuse(*args, **kwargs):
        attempts.append(args)
        raise AssertionError("network access attempted")

    monkeypatch.setattr(socket, "getaddrinfo", refuse)
    monkeypatch.setattr(socket, "create_connection", refuse)
    return attempts
