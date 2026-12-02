import json
import shutil
import sqlite3
import subprocess

from fastapi.testclient import TestClient

from groundtruth import providers
from groundtruth.api import create_app
from groundtruth.cli import main

from conftest import FIXTURES


def test_cli(tmp_path, monkeypatch, capsys):
    subprocess.run(["git", "init", "-q", str(tmp_path)], check=True)
    target = tmp_path / "cible.yaml"
    shutil.copyfile(FIXTURES / "baseline.yaml", target)
    subprocess.run(["git", "-C", str(tmp_path), "add", "cible.yaml"], check=True)
    subprocess.run([
        "git", "-C", str(tmp_path), "-c", "user.name=Fictif", "-c", "user.email=git@example.invalid",
        "commit", "-qm", "Cible fictive",
    ], check=True)
    shutil.copyfile(FIXTURES / "candidate.yaml", target)
    monkeypatch.chdir(tmp_path)
    pack_path = str(FIXTURES / "pack")
    assert main(["validate", pack_path]) == 0
    assert "valide" in capsys.readouterr().out
    assert main(["run", "--pack", pack_path, "--target", "cible.yaml"]) == 0
    run = json.loads(capsys.readouterr().out)
    assert run["cases"][0]["repeats"][0]["checks"][1]["passed"] is None
    assert main(["compare", "--pack", pack_path, "--baseline", "git:HEAD:cible.yaml",
                 "--candidate", "cible.yaml", "--out", "rapport.md", "--json", "verdict.json"]) == 1
    assert json.loads((tmp_path / "verdict.json").read_text(encoding="utf-8"))["decision"] == "BLOCK"
    assert (tmp_path / "rapport.md").read_text(encoding="utf-8") == capsys.readouterr().out
    assert main(["benchmark", "--pack", pack_path, "--target", str(FIXTURES / "baseline.yaml")]) == 0
    assert json.loads(capsys.readouterr().out)["recall"] == 1
    assert main(["validate", "absent"]) == 2


def test_cli_warn(tmp_path, capsys):
    pack = tmp_path / "pack"
    shutil.copytree(FIXTURES / "pack", pack)
    with (pack / "pack.yaml").open("a", encoding="utf-8") as file:
        file.write("\nthresholds: {block_on_critical: false}\n")
    args = [
        "compare", "--pack", str(pack),
        "--baseline", str(FIXTURES / "baseline.yaml"),
        "--candidate", str(FIXTURES / "candidate.yaml"),
    ]
    assert main(args) == 0
    assert "WARN" in capsys.readouterr().out
    assert main([*args, "--fail-on", "warn"]) == 1


def test_api(tmp_path, monkeypatch):
    shutil.copytree(FIXTURES / "pack", tmp_path / "packs" / "fictif")
    targets = tmp_path / "targets"
    targets.mkdir()
    for name in ("baseline.yaml", "candidate.yaml"):
        shutil.copyfile(FIXTURES / name, targets / name)
    db = tmp_path / "database.sqlite"
    with TestClient(create_app(tmp_path, db)) as client:
        assert client.get("/health").json() == {"status": "ok", "ollama": False}
        summary = client.get("/packs").json()[0]
        assert summary == {
            "id": "fictif", "name": "Atelier fictif", "language": "fr", "tasks": 1, "cases": 2,
        }
        assert client.get("/packs/fictif").json()["cases"][0]["id"] == "voyant"
        assert client.get("/targets").json()[0]["file"] == "targets/baseline.yaml"
        request = {
            "pack": "fictif", "baseline": "targets/baseline.yaml",
            "candidate": "candidate.yaml", "repeats": 2,
        }
        assert client.post("/runs", json={**request, "candidate": "../database.sqlite"}).status_code == 404
        assert client.post("/runs", json={**request, "repeats": 0}).status_code == 422
        response = client.post("/runs", json=request)
        assert response.status_code == 200
        assert response.json()["status"] == "queued"
        run_id = response.json()["id"]
        run = client.get(f"/runs/{run_id}").json()
        assert run["status"] == "done"
        assert run["verdict"]["decision"] == "BLOCK"
        assert client.get("/runs").json()[0]["delta"] == -0.5
        report = client.get(f"/runs/{run_id}/report.md")
        assert report.headers["content-type"].startswith("text/markdown")
        assert "BLOCK" in report.text
        review = {"run_id": run_id, "case_id": "voyant", "label": "ko", "note": "Voyant absent"}
        assert client.post("/reviews", json=review).status_code == 200
        assert client.post("/reviews", json={**review, "case_id": "absent"}).status_code == 404
        preflight = client.options("/runs", headers={
            "Origin": "http://localhost:3000", "Access-Control-Request-Method": "POST",
        })
        assert preflight.headers["access-control-allow-origin"] == "http://localhost:3000"

        def fail(*args):
            raise RuntimeError("panne fictive")

        monkeypatch.setattr(providers, "generate", fail)
        failed_id = client.post("/runs", json=request).json()["id"]
        assert client.get(f"/runs/{failed_id}").json()["status"] == "error"
        assert client.get(f"/runs/{failed_id}/report.md").status_code == 409

    with TestClient(create_app(tmp_path, db)) as client:
        assert client.get(f"/runs/{run_id}").json() == run
    with sqlite3.connect(db) as connection:
        assert connection.execute("SELECT case_id, label, note FROM reviews").fetchall() == [
            ("voyant", "ko", "Voyant absent"),
        ]
