"""Only status and counts leave the audit. No credential contents are read."""
import os,pwd,subprocess,time,json
from pathlib import Path
user=pwd.getpwnam('tallow-broker')
home='/opt/tallow/identity'
child=subprocess.Popen(['/opt/s2-default/bin/codex','app-server','--stdio','-c','cli_auth_credentials_store="file"'],
    user=user.pw_uid,group=user.pw_gid,extra_groups=[],cwd=home,env={'HOME':home,'CODEX_HOME':home,
    'RUST_LOG':'off','PATH':'/opt/tallow/bin:/usr/bin:/bin'},stdin=subprocess.PIPE,
    stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,start_new_session=True,bufsize=0)
try:
    import select
    def call(method,params,i):
        child.stdin.write((json.dumps(dict(id=i,method=method,params=params))+'\n').encode())
        child.stdin.flush()
        for _ in range(30):
            if not select.select([child.stdout],[],[],10)[0]: raise RuntimeError('No response')
            row=json.loads(child.stdout.readline())
            if row.get('id')==i:return row.get('result',{})
        raise RuntimeError('No matching reply')
    assert call("initialize",{"clientInfo":{"name":"tallow","title":"Tallow","version":"0.1.0"}},1)
    child.stdin.write(b'{"method":"initialized","params":{}}\n')
    assert call("account/read",{"refreshToken":False},2).get('account',{}).get('type')=='chatgpt'
    code="""
from pathlib import Path
import sys,os
p=Path('/proc')/sys.argv[1]
assert p.is_dir()
try: (p/'environ').read_bytes()
except PermissionError: pass
else: raise RuntimeError('Environment visible')
checks=0
for f in Path('/proc').glob('[0-9]*/cmdline'):
    try: data=f.read_bytes()
    except OSError: continue
    if f.parent==Path('/proc')/str(os.getpid()): continue
    assert not any(needle in data.lower() for needle in [b'eyj',b'access_token=',b'refresh_token=',b'authorization: bearer '])
    checks+=1
assert checks
print('Worker denied broker environment, checked command lines',checks)
"""
    worker=pwd.getpwnam("worker")
    subprocess.run(['/usr/bin/python3','-I','-c',code,str(child.pid)],user=worker.pw_uid,group=worker.pw_gid,
        extra_groups=[],env={},check=True,timeout=15)
finally:
    import signal
    try: os.killpg(child.pid,signal.SIGKILL)
    except ProcessLookupError: pass
    child.wait()
