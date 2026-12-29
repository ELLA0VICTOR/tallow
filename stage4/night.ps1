param([Parameter(Mandatory)][ValidatePattern('^night[0-9]+$')][string]$Prefix)
# Five reviewed fixtures. Start after installing the matching rehearsal bundle.
$fly="$HOME\.fly\bin\flyctl.exe";$env:FLY_NO_UPDATE_CHECK="1";

$tasks='clips5 bug1 brief1 paperwork2 watch'
foreach($i in 0..4){
    $id=$Prefix+'step'+$i
    $dest=Join-Path $PWD ".local/runs/$id.json"
    if(Test-Path -LiteralPath $dest){throw 'Duplicate run ID'}
    $s=(& $fly sprites api -o personal /v1/sprites -H 'Sprites-Api-Version: 2026-12-01' 2>$null |ConvertFrom-Json).sprites |Where-Object name -eq 'tallow-house'
    if($s.status -ne 'cold'){throw 'Expected a cold house'}
    node --experimental-strip-types --input-type=module -e "import {readLimit} from './stage1/guard.ts'; const l=readLimit('personal','tallow-house',100);if(l.month_spend_cents==null||l.month_spend_cents>=48)process.exit(2)"
    if ($LASTEXITCODE -ne 0){throw 'Limit check failed'}
    $cmd="cd /opt/tallow && sudo -n bash stage2/isolate.sh >/dev/null && sudo -n unshare --mount --propagation private bash stage1/house.sh real house $id $tasks"
    $b64=[Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($cmd))
    try {
        & $fly sprites exec -o personal -s tallow-house --no-port-forward --no-stdin --timeout 9m -- /bin/bash -c "echo $b64 | base64 -d | /bin/bash -se" |ForEach-Object {
            if($_ -like 'RUN *'){
                [IO.File]::WriteAllText($dest,$_.Substring(4),[Text.UTF8Encoding]::new($false))
            }elseif($_ -like 'RESULT *'){
                $_
            }
        }
    } finally {
        & $fly sprites stop --cold tallow-house -o personal -j 2>$null | Out-Null
    }
    if($LASTEXITCODE -or !(Test-Path -LiteralPath $dest)){throw 'Check the last receipt before resuming'}
}
