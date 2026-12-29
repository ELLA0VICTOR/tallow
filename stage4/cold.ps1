param(
 [Parameter(Mandatory)][ValidateSet('voice','page')][string]$Kind,
 [Parameter(Mandatory)][ValidatePattern('^[a-z]{1,15}$')][string]$Prefix
)
# Controller, run only after checking account and stage headroom.
$fly="$HOME\.fly\bin\flyctl.exe";$env:FLY_NO_UPDATE_CHECK="1";

New-Item -ItemType Directory -Force .local/runs | Out-Null
$ErrorActionPreference='Continue'
foreach($i in 0..9){
$id="$Prefix$i"
if(Test-Path ".local/runs/$id.json"){throw "Result already exists"}
$status=(& $fly sprites api -o personal /v1/sprites -H 'Sprites-Api-Version: 2026-12-01' 2>$null|ConvertFrom-Json).sprites|Where-Object name -eq 'tallow-porch'
if($status.status -ne 'cold'){throw "Sprite not cold"}
$agreed=[Datetime]::UtcNow
$timer=[Diagnostics.Stopwatch]::StartNew()
$name='tallow-porch'
node --experimental-strip-types --input-type=module -e "import {readLimit} from './stage1/guard.ts'; const l=readLimit('personal','$name',50);if(l.month_spend_cents==null||l.month_spend_cents>=10)process.exit(2)"
if ($LASTEXITCODE -ne 0) {throw "Limit check failed"}
$cmd=@"
cd /opt/tallow
sudo -n bash stage2/isolate.sh >/dev/null
sudo -n unshare --mount --propagation private bash stage1/house.sh real porch RUNID JOBID
"@
$cmd=$cmd.Replace('RUNID',$id).Replace('JOBID', $Kind+$i)
$b64=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes(($cmd -replace "`r","")))
[datetime]::UtcNow.ToString('o')
& $fly sprites exec -o personal -s $name --no-port-forward --no-stdin --timeout 2m -- /bin/bash -c "echo $b64 | base64 -d | /bin/bash -se" 2>$null |ForEach-Object { if($_ -like "RUN *"){[IO.File]::WriteAllText("$PWD\.local\runs\$id.json",$_.Substring(4),[Text.UTF8Encoding]::new($false))}elseif($_ -like "RESULT *"){$timer.Stop();$r=$_.Substring(7)|ConvertFrom-Json;[pscustomobject]@{id=$id;agreed=$agreed.ToString("o");cold=$true;ms=$timer.ElapsedMilliseconds;state=$r.state;reason=$r.reason;job=$r.seconds;cost=$r.cents}|ConvertTo-Json -Compress |Tee-Object -FilePath ".local/runs/$id.time" }else{$_}}
"exit $LASTEXITCODE"
[datetime]::UtcNow.ToString('o')
& $fly sprites stop --cold tallow-porch -o personal -j 2>$null | ConvertFrom-Json | Select-Object status; "cold exit $LASTEXITCODE"
if(!(Test-Path ".local/runs/$id.json")){throw "No job record"}
}
