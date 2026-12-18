import os
import sys


def resource_path(rel_path: str) -> str:
    """Resolve bundled asset paths in both PyInstaller onefile (_MEIPASS) and source checkouts."""
    base = getattr(sys, "_MEIPASS", None)
    if base:
        return os.path.join(base, rel_path)
    repo_root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
    return os.path.join(repo_root, rel_path)
