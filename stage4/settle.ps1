param([int]$LagSeconds=440)
$env:FLY_NO_UPDATE_CHECK="1"
$dir=Join-Path $PWD ".local/runs"
foreach ($file in (Get-ChildItem -LiteralPath $dir -Filter '*.json' -File | Sort-Object LastWriteTime)) {
    if($file.BaseName -notmatch '^[a-z]+[0-9]+(?:step[0-4])?$'){continue}
    $out=$file.FullName.Replace('.json','.fly.json')
    if(Test-Path -LiteralPath $out){continue}
    $end=[DateTimeOffset](Get-Content -LiteralPath $file.FullName -Raw | ConvertFrom-Json).end
    if([DateTimeOffset]::UtcNow.Subtract($end).TotalSeconds -lt $LagSeconds){continue}
    $result=node --experimental-strip-types stage3/settle.ts $file.FullName $out 2>$null
    if($LASTEXITCODE){Write-Output "pending $($file.BaseName)";continue}
    $r=$result|ConvertFrom-Json
    Write-Output "$($file.BaseName) settled $($r.measured*100) cents"
}
