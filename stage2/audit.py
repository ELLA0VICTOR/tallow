"""Defensive, read-only scan. Report counts only, never matching lines or file names."""
import gzip, json, os, pathlib, re, stat, subprocess, sys
from collections import Counter

P = pathlib.Path
counts = Counter()
patterns = {
  "service": rb"(?:sk-(?:or-v1-|proj-)|(?<![a-z0-9])sk-|pcsk_|gh[opusr]_|github_pat_|cfat_|cfut_|cfk_|xox[baprs]-|flyv[12]\s+)[a-z0-9_./+=-]{18,}",
  "bearer": rb"(?:bearer|token)\s+[a-z0-9_./+=-]{25,}",
  "jwt": rb"eyJ[\w-]{12,}\.[\w-]{12,}\.[\w-]{12,}",
  "assignment": rb"(?:access[_-]?token|refresh[_-]?token|api[_-]?key|client_secret|openai_api_key|fly_api_token|sprite_token|id_token)[\"']?\s*[:=]\s*[\"']?[a-z0-9_./+=-]{16,}",
  "private": rb"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----",
}
checks = {k: re.compile(v, re.I) for k,v in patterns.items()}

def inspect(data, kind):
    for label, pattern in checks.items():
        if pattern.search(data):
            counts['match:'+kind+':'+label] += 1

def scan(path, kind):
    try:
        s = path.lstat()
        if not stat.S_ISREG(s.st_mode): return
        if sys.argv[1:]==['signed'] and path==P('/opt/tallow/identity/auth.json'):
            import pwd
            assert s.st_uid==pwd.getpwnam('tallow-broker').pw_uid and stat.S_IMODE(s.st_mode)==0o600
            counts['allowed_broker_file']+=1
            return
        if path.name == 'auth.json' and 'codex' in str(path).lower(): counts["codex_auth_files"] += 1
        with (gzip.open if path.suffix == '.gz' else open)(path,'rb') as file:
            counts[kind] += 1
            tail = b''
            while True:
                chunk = file.read(1024*1024)
                if not chunk: break
                data = tail+chunk
                # Skip executable data, still scan logs, config, caches and databases.
                if not tail and data.startswith((b'\x7fELF', b'MZ\x90')): break
                inspect(data,kind)
                tail = data[-512:]
    except (FileNotFoundError,ProcessLookupError): pass
    except (OSError,EOFError): counts['unreadable:'+kind]+=1

def tree(base,kind):
    def errors(_): counts["unreadable:"+kind]+=1
    if not P(base).is_dir(): return
    for root, dirs, files in os.walk(base, onerror=errors):
        if kind=="repo": dirs[:]=[d for d in dirs if d not in ('.git','node_modules')]
        for f in files:
            p=P(root)/f
            scan(p, 'log' if '.log' in f else kind)

if sys.argv[1:] == ["stdin"]:
    for line in sys.stdin.buffer:
        inspect(line,"fly")
        counts["recent_fly_lines"] += 1
elif sys.argv[1:] == ["repo"]:
    tree(".","repo")
    tree(".git/logs","reflog")
    def git(*args):
        return subprocess.check_output(["git",*args],stderr=subprocess.DEVNULL)
    for row in git("cat-file","--batch-all-objects","--batch-check=%(objectname) %(objecttype)").splitlines():
        oid,kind=row.split()
        if kind in (b'blob',b'commit',b'tag'):
            inspect(git("cat-file",kind.decode(),oid.decode()),"git")
            counts["git"] += 1
elif sys.argv[1:] in (["sprite"],["signed"]) and os.getuid()==0:
    for root in ("/home","/root","/tmp","/var/tmp","/opt/tallow","/dev/shm","/run/tallow","/srv","/workspace"):
        tree(root,"sprite")
    tree("/var/log","log")
    for p in P("/proc").glob("[0-9]*"):
        for f in ("cmdline","environ"):
            scan(p/f,f)
    if P("/usr/bin/journalctl").exists():
        proc=subprocess.Popen(["/usr/bin/journalctl","--no-pager","-o","cat"],stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
        for line in proc.stdout:
            inspect(line,"journal")
            counts["journal_lines"]+=1
        if proc.wait()!=0: counts["journal_unavailable"]+=1
else:
    sys.exit(2)
print(json.dumps(counts))
sys.exit(int(any(k.startswith(("match:","unreadable:","codex_auth")) for k in counts)))
