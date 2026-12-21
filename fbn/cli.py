"""Command line entry point: `python -m fbn run [--offline] [--force]`.

run = ingest (if due) -> completeness guard -> compute -> publish gate (fbn/checks.py) -> export.
Exit code is non-zero only when the run failed. Degraded runs (stale source) exit 0 and are flagged in
data/run_report.json, which the workflow turns into a GitHub issue.
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
import traceback

from fbn.core import Http, SourceResult, State, data_dir, load_sources_config, log, public_dir, table_root, utcnow

TABLES = ["schedules", "players", "teams", "officials"]


def make_http():
    return Http()


def raw_missing() -> bool:
    return any(not (table_root(t) / "data.parquet").exists() for t in TABLES) or not list(table_root("pbp").glob("season=*.parquet"))


def ingest(force: bool, offline: bool) -> dict:
    """Run every enabled source that is due. nflverse first: the weather step places games from its schedule."""
    if offline:   # use the local store as it is: no network
        return {"nflverse": {"status": "skipped_offline"}}
    from fbn.sources import nflverse, openmeteo
    mods = {"nflverse": nflverse, "openmeteo": openmeteo}
    cfg, state, results = load_sources_config(), State(), {}
    http = make_http()
    for name, mod in mods.items():
        c = cfg.get(name) or {}
        if not c.get("enabled"):
            continue
        since = state.hours_since_success(name)
        if not force and not raw_missing() and since is not None and since < float(c.get("cadence_hours", 0)):
            results[name] = {"status": "not_due", "hours_since_success": round(since, 2)}
            continue
        s = state.source(name)
        s["last_attempt_at"] = utcnow().isoformat()
        try:
            res: SourceResult = mod.run(c, http, force=force)
            s.update({"status": "ok", "last_success_at": utcnow().isoformat(), "rows": res.rows, "consecutive_failures": 0,
                      "last_error": None, "detail": res.detail, "last_data_date": res.last_data_date})
            results[name] = {"status": "ok", "rows": res.rows, "detail": res.detail}
        except Exception as e:
            s.update({"status": "failed", "last_error": f"{type(e).__name__}: {e}"[:1000],
                      "consecutive_failures": int(s.get("consecutive_failures", 0)) + 1})
            results[name] = {"status": "failed", "error": s["last_error"], "critical": bool(c.get("critical"))}
            log.error("%s: FAILED %s\n%s", name, e, traceback.format_exc(limit=3))
    state.save()
    return results


def row_counts() -> dict[str, int]:
    import pyarrow.parquet as pq
    out = {}
    for t in TABLES:
        p = table_root(t) / "data.parquet"
        out[t] = pq.ParquetFile(p).metadata.num_rows if p.exists() else 0
    for t in ("pbp", "ftn"):
        out[t] = sum(pq.ParquetFile(f).metadata.num_rows for f in table_root(t).glob("season=*.parquet"))
    return out


def stale_sources() -> list[dict]:
    cfg, state, out = load_sources_config(), State(), []
    for name, c in cfg.items():
        limit = float(c.get("stale_after_hours") or 0)
        h = state.hours_since_success(name)
        if c.get("enabled") and limit > 0 and (h is None or h > limit):
            out.append({"source": name, "hours_since_success": None if h is None else round(h, 1), "stale_after_hours": limit,
                        "last_error": state.source(name).get("last_error")})
    return out


def cmd_run(args) -> int:
    from fbn import checks, completeness, compute
    from fbn import export as exp

    report: dict = {"run_at": utcnow().isoformat(), "published": False}
    report["ingest"] = ingest(args.force, args.offline)
    problems: list[str] = []
    result = None
    # a source that failed this run blocks publishing, even if an older copy of its data is on disk
    # a critical source that failed this run blocks publishing, even if an older copy of its data is on disk;
    # a non-critical one (weather) keeps its last data and the run is marked degraded
    problems += [f"ingest: {n} failed: {r.get('error')}" for n, r in report["ingest"].items() if r.get("status") == "failed" and r.get("critical")]
    try:
        report["load"] = row_counts()
        report["completeness"] = completeness.check(report["load"])
        problems += [p["detail"] for p in report["completeness"]]
        if not problems:
            result = compute.build()
            m = result["meta"]
            report["headline"] = {"season": m["season"], "through_week": m["through_week"],
                                  "model": result["scorecard"]["overall"]["model"], "market": result["scorecard"]["overall"].get("market")}
            problems += checks.run(result, offline=args.offline)
            # the prediction log is built here, before the gate, so the gate can prove no frozen pick changed
            now = utcnow()
            summary, newlog = exp.update_log(result["_frame"], m["season"], now=now, write=False)
            problems += checks.frozen_log(exp.read_log(), newlog, had_site=(public_dir() / "site.json").exists(), now=now)
            result["_log"] = (summary, newlog)
    except Exception as e:
        problems.append(f"compute: {type(e).__name__}: {e}"[:1000])
        log.error("compute failed\n%s", traceback.format_exc(limit=8))
    report["checks"] = problems
    if problems:
        report["gate"] = "blocked"
        for p in problems:
            log.error("gate: %s", p)
        log.error("publish gate BLOCKED: public data left at last good version")
    else:
        report["gate"] = "passed"
        if not args.no_publish:
            report["export"] = exp.export(result)
            report["published"] = True
    report["stale"] = stale_sources()
    failed = [n for n, r in report["ingest"].items() if r.get("status") == "failed"]
    crit = [n for n in failed if report["ingest"][n].get("critical")]
    report["status"] = "failed" if report["gate"] == "blocked" or crit else ("degraded" if report["stale"] or failed else "ok")
    report["failed_sources"] = failed
    exp.write_status(report)
    (data_dir() / "run_report.json").write_text(json.dumps(report, indent=2, default=str))
    log.info("run status: %s (gate %s)", report["status"], report["gate"])
    return 1 if report["status"] == "failed" else 0


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="fbn")
    p.add_argument("command", choices=["run", "ingest"])
    p.add_argument("--force", action="store_true", help="ignore cadence and re-download past seasons")
    p.add_argument("--offline", action="store_true", help="skip downloading; rebuild from the local raw store")
    p.add_argument("--no-publish", action="store_true")
    args = p.parse_args(argv)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s", stream=sys.stdout)
    if args.command == "run":
        return cmd_run(args)
    res = ingest(args.force, args.offline)
    print(json.dumps(res, indent=2, default=str))
    return 1 if any(r.get("status") == "failed" for r in res.values()) else 0
