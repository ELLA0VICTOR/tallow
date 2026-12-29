"""Bounded CLI for the house worker. Input and output are JSON over pipes."""
import json
import os
from pathlib import Path
import sys

# Only import sibling modules from the installed, root-owned package.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from common import Refused


def dispatch(action, args):
    if action in ('probe', 'audio', 'sentences', 'clips'):
        import media
        return getattr(media, action)(**args)
    if action in ('bug', 'bug_prompt'):
        import fixes
        return getattr(fixes, action)(**args)
    if action in ('extract', 'brief', 'paper_prompt', 'paperwork', 'synth', 'negatives'):
        import documents
        return getattr(documents, action)(**args)
    if action in ('watch', 'watch_tests'):
        import watch
        return getattr(watch, action)(**args)
    raise Refused('That operation is unavailable.')


if __name__ == '__main__':
    os.umask(0o077)
    try:
        data = json.loads(sys.stdin.buffer.read(8_000_001))
        if not isinstance(data, dict):
            raise ValueError()
        reply = {'ok':True, **dispatch(sys.argv[1], data)}
    except Refused as err:
        reply = {'ok':False, 'reason':str(err)}
    except (ValueError, KeyError, IndexError, TypeError, AttributeError):
        reply = {'ok':False, 'reason':'I could not verify the input.'}
    except Exception:
        # Subprocess output, prompts, filenames and document data stay private.
        reply = {'ok':False, 'reason':'A local processing step failed.'}
    print(json.dumps(reply, ensure_ascii=True, allow_nan=False))
