import os
import shutil
import subprocess
from pathlib import Path

import pytest

RAIZ = Path(__file__).resolve().parents[1]


def test_analisis_node():
    node = shutil.which("node") or ("/usr/bin/node" if Path("/usr/bin/node").is_file() else None)
    if node is None:
        if os.environ.get("CI"):
            pytest.fail("Node.js no está disponible en CI")
        pytest.skip("Node.js no está disponible en local")
    subprocess.run([node, "--test", str(RAIZ / "tests" / "analisis.test.mjs")], cwd=RAIZ, check=True)
