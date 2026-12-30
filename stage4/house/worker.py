"""Bounded CLI for the house worker. Input and output are JSON over pipes."""
import json
import os
from pathlib import Path
import sys

# Only import sibling modules from the installed, root-owned package.
sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.dont_write_bytecode = True
from common import Refused


def text_file(answer):
    import re
    from common import require
    require(isinstance(answer,dict) and set(answer)=={'state','text','missing'})
    state,text,missing=(answer[k] for k in ['state','text','missing'])
    require(state in ('done','partly','refused') and isinstance(text,str) and isinstance(missing,str))
    require(len(text)<=64000 and len(missing)<=600 and '\x00' not in text+missing)
    require((state=='done')==(not missing.strip()) and (state=='refused')==(not text.strip()))
    require(not re.search(r'(?i)\b(?:sk-[a-z0-9_-]{15,}|bearer\s+\S{12,}|gh[pousr]_[a-z0-9_]{15,}|api[_ ]?key\s*[:=])',text+missing))
    outcome={'done':'Done, here is the file.','partly':'Partly done, here is what is missing.',
             'refused':"I can't do that, and here is why."}[state]
    body=(outcome+'\n'+missing.strip()+'\n\n'+text.strip()+'\n').encode('utf8')
    with open('answer.txt','xb') as f:
        f.write(body)
    require(Path('answer.txt').read_bytes()==body)
    return dict(state=state,file='answer.txt')


def dispatch(action, args):
    if action=='rules_text':
        from watch import readable
        return dict(text=readable(args["html"]))
    if action=='text_file':
        return text_file(**args)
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
