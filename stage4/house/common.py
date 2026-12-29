"""Local file and process checks for house jobs."""
from pathlib import Path
import re
import subprocess


class Refused(Exception):
    pass


def require(condition, reason='I could not verify the input.'):
    if not condition:
        raise Refused(reason)


def local(name, size=48*1024*1024):
    require(isinstance(name,str) and re.fullmatch(r'[a-zA-Z0-9][a-zA-Z0-9 ._-]{0,124}', name))
    p = Path(name)
    require(p.is_file() and not p.is_symlink() and p.stat().st_nlink == 1,
            'The input file is unavailable.')
    require(0 < p.stat().st_size <= size, 'The input file is empty or too large.')
    return p


def run(args, reason, timeout=90, *, check=True, data=None):
    try:
        result = subprocess.run(args, stdin=subprocess.DEVNULL if data is None else None,
                                input=data, capture_output=True, timeout=timeout)
    except (OSError, subprocess.TimeoutExpired):
        raise Refused(reason) from None
    require(not check or result.returncode == 0, reason)
    return result
