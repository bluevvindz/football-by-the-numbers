"""A source that fails during a run must block publishing, even with an older copy of its data on disk."""
import json

from fbn import cli


def test_failed_ingest_blocks_publish(tmp_path, monkeypatch):
    monkeypatch.setenv("FBN_DATA_DIR", str(tmp_path / "data"))
    monkeypatch.setenv("FBN_PRIVATE_DIR", str(tmp_path / "private"))
    monkeypatch.setattr(cli, "ingest", lambda force, offline: {"nflverse": {"status": "failed", "error": "controlled outage", "critical": True}})
    monkeypatch.setattr(cli, "row_counts", lambda: {})
    built = []
    import fbn.compute
    monkeypatch.setattr(fbn.compute, "build", lambda: built.append(1))
    rc = cli.main(["run"])
    rep = json.loads((tmp_path / "data" / "run_report.json").read_text())
    assert rc == 1 and rep["gate"] == "blocked" and rep["published"] is False and not built
