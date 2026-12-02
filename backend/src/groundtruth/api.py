import json
import logging
import os
import sqlite3
import subprocess
from contextlib import asynccontextmanager, contextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Literal
from uuid import uuid4

import yaml
from fastapi import BackgroundTasks, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field

from . import providers
from .engine import alert, compare_targets
from .models import load_pack, load_target
from .reports import json_report, markdown_report


class RunRequest(BaseModel):
    pack: str
    baseline: str
    candidate: str
    repeats: int = Field(default=3, ge=1)


class ReviewRequest(BaseModel):
    run_id: str
    case_id: str
    label: Literal["ok", "ko"]
    note: str = ""


def timestamp() -> str:
    return datetime.now(timezone.utc).isoformat()


def catalog_path(directory: Path, name: str) -> Path:
    path = (directory / name).resolve()
    if path.parent != directory.resolve():
        raise HTTPException(404, "Ressource introuvable")
    return path


def create_app(root: Path | None = None, db: Path | None = None) -> FastAPI:
    root = (root or Path.cwd()).resolve()
    if root.name == "backend" and not (root / "packs").exists():
        root = root.parent
    db = db or Path(os.getenv("GROUNDTRUTH_DB", root / "data" / "groundtruth.db"))
    packs = root / "packs"
    targets = root / "targets"

    @contextmanager
    def connect():
        connection = sqlite3.connect(db)
        connection.row_factory = sqlite3.Row
        try:
            with connection:
                connection.execute("PRAGMA foreign_keys = ON")
                yield connection
        finally:
            connection.close()

    @asynccontextmanager
    async def lifespan(_app):
        db.parent.mkdir(parents=True, exist_ok=True)
        with connect() as connection:
            connection.executescript("""
                CREATE TABLE IF NOT EXISTS runs (
                    id TEXT PRIMARY KEY, created_at TEXT NOT NULL, finished_at TEXT,
                    pack TEXT NOT NULL, baseline TEXT NOT NULL, candidate TEXT NOT NULL,
                    status TEXT NOT NULL, decision TEXT, delta REAL, verdict TEXT
                );
                CREATE TABLE IF NOT EXISTS reviews (
                    id INTEGER PRIMARY KEY, run_id TEXT NOT NULL REFERENCES runs(id),
                    case_id TEXT NOT NULL, label TEXT NOT NULL, note TEXT NOT NULL
                );
            """)
        yield

    app = FastAPI(title="Groundtruth", lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware, allow_origins=["http://localhost:3000"],
        allow_methods=["GET", "POST"], allow_headers=["*"],
    )

    def get_pack(pack_id):
        path = catalog_path(packs, pack_id)
        if not (path / "pack.yaml").is_file():
            raise HTTPException(404, "Pack introuvable")
        return load_pack(path)

    def get_target(source, *, allow_git=False):
        if source.startswith("git:") and allow_git:
            parts = source.split(":", 2)
            if len(parts) != 3 or not parts[2].startswith("targets/"):
                raise HTTPException(422, "Cible Git invalide")
            path = parts[2].removeprefix("targets/")
            if "/" in path or "\\" in path or Path(path).suffix != ".yaml":
                raise HTTPException(422, "Cible Git invalide")
            try:
                return load_target(source, cwd=root)
            except (ValueError, yaml.YAMLError, subprocess.SubprocessError) as exc:
                raise HTTPException(422, "Cible Git illisible ou invalide") from exc
        path = catalog_path(targets, source.removeprefix("targets/"))
        if path.suffix != ".yaml" or not path.is_file():
            raise HTTPException(404, "Cible introuvable")
        return load_target(str(path))

    def get_run(run_id):
        with connect() as connection:
            row = connection.execute(
                """SELECT id, status, created_at, finished_at, pack, baseline, candidate, verdict
                   FROM runs WHERE id = ?""", (run_id,),
            ).fetchone()
        if row is None:
            raise HTTPException(404, "Campagne introuvable")
        return {**dict(row), "verdict": json.loads(row["verdict"]) if row["verdict"] else None}

    def execute_run(run_id, request, pack, baseline, candidate):
        try:
            with connect() as connection:
                connection.execute("UPDATE runs SET status = 'running' WHERE id = ?", (run_id,))
            verdict = compare_targets(pack, baseline, candidate, repeats=request.repeats)
            with connect() as connection:
                connection.execute(
                    """UPDATE runs SET status = 'done', finished_at = ?, decision = ?,
                       delta = ?, verdict = ? WHERE id = ?""",
                    (timestamp(), verdict["decision"], verdict["delta"], json_report(verdict), run_id),
                )
        except Exception:
            logging.getLogger(__name__).exception("Échec de la campagne %s", run_id)
            with connect() as connection:
                connection.execute(
                    "UPDATE runs SET status = 'error', finished_at = ? WHERE id = ?",
                    (timestamp(), run_id),
                )
            return
        alert(verdict)

    @app.get("/health")
    def health():
        return {"status": "ok", "ollama": providers.ollama_available()}

    @app.get("/packs")
    def list_packs():
        found = [get_pack(path.parent.name) for path in sorted(packs.glob("*/pack.yaml"))]
        return [
            {"id": p.id, "name": p.name, "language": p.language,
             "tasks": len(p.tasks), "cases": len(p.cases)} for p in found
        ]

    @app.get("/packs/{pack_id}")
    def pack_detail(pack_id: str):
        return get_pack(pack_id).model_dump(mode="json", by_alias=True, exclude_unset=True)

    @app.get("/targets")
    def list_targets():
        result = []
        for path in sorted(targets.glob("*.yaml")):
            target = get_target(path.name)
            result.append({
                "file": f"targets/{path.name}", "name": target.name,
                "provider": target.provider, "model": target.model,
            })
        return result

    @app.post("/runs")
    def queue_run(request: RunRequest, background: BackgroundTasks):
        pack = get_pack(request.pack)
        baseline = get_target(request.baseline, allow_git=True)
        candidate = get_target(request.candidate)
        run_id = uuid4().hex
        with connect() as connection:
            connection.execute(
                """INSERT INTO runs (id, created_at, pack, baseline, candidate, status)
                   VALUES (?, ?, ?, ?, ?, 'queued')""",
                (run_id, timestamp(), request.pack, request.baseline, request.candidate),
            )
        background.add_task(execute_run, run_id, request, pack, baseline, candidate)
        return {"id": run_id, "status": "queued"}

    @app.get("/runs")
    def list_runs():
        with connect() as connection:
            rows = connection.execute(
                """SELECT id, created_at, pack, baseline, candidate, status, decision, delta
                   FROM runs ORDER BY created_at DESC, id DESC"""
            ).fetchall()
        return [dict(row) for row in rows]

    @app.get("/runs/{run_id}")
    def run_detail(run_id: str):
        return get_run(run_id)

    @app.get("/runs/{run_id}/report.md", response_class=PlainTextResponse)
    def run_report(run_id: str):
        verdict = get_run(run_id)["verdict"]
        if verdict is None:
            raise HTTPException(409, "Rapport indisponible")
        return PlainTextResponse(markdown_report(verdict), media_type="text/markdown")

    @app.post("/reviews")
    def create_review(review: ReviewRequest):
        verdict = get_run(review.run_id)["verdict"]
        if verdict is None:
            raise HTTPException(409, "Campagne sans verdict")
        if not any(case["case_id"] == review.case_id for case in verdict["cases"]):
            raise HTTPException(404, "Cas introuvable")
        with connect() as connection:
            cursor = connection.execute(
                "INSERT INTO reviews (run_id, case_id, label, note) VALUES (?, ?, ?, ?)",
                (review.run_id, review.case_id, review.label, review.note),
            )
            return {"id": cursor.lastrowid}

    return app


app = create_app()
