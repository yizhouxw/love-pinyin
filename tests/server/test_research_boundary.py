"""Offline experiments must not become teaching dependencies, including lazy imports."""

import ast
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXPERIMENTS = {"research", "pinyin_matcher", "tools", "torch", "torchaudio", "sklearn"}


def test_server_has_no_experiment_imports():
    violations = []
    for file in sorted((ROOT / "server").rglob("*.py")):
        for node in ast.walk(ast.parse(file.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Import):
                names = [item.name for item in node.names]
            elif isinstance(node, ast.ImportFrom):
                names = [node.module or ""]
            elif (
                isinstance(node, ast.Call)
                and ast.unparse(node.func)
                in {"__import__", "import_module", "importlib.import_module"}
                and node.args
                and isinstance(node.args[0], ast.Constant)
            ):
                names = [str(node.args[0].value)]
            else:
                continue
            for name in names:
                if name.split(".")[0] in EXPERIMENTS:
                    violations.append((str(file.relative_to(ROOT)), node.lineno, name))
    assert not violations


def test_default_install_excludes_experiment_projects():
    config = tomllib.loads((ROOT / "pyproject.toml").read_text())
    default_groups = config["tool"]["uv"]["default-groups"]
    assert "assessment-poc" not in default_groups
    requirements = list(config["project"]["dependencies"])
    for group in default_groups:
        requirements.extend(config["dependency-groups"][group])
    packages = {re.split(r"[ <>=;\[]", req)[0].lower().replace("-", "_") for req in requirements}
    assert not packages & (EXPERIMENTS | {"scikit_learn", "love_pinyin_matcher_tools"})
