# Run on Windows. Keep credentials in memory, outside the Sprite and repository.
param(
    [Parameter(Mandatory)][DateTimeOffset]$Start,
    [Parameter(Mandatory)][DateTimeOffset]$End,
    [ValidateSet('house','porch','all','breakdown')][string]$View = 'house',
    [string]$Windows,
    [ValidatePattern('^[1-9][0-9]*[smh]$')][string]$Interval
)
if ($End -le $Start) { throw 'Invalid usage interval' }
if ($env:SPRITE_TOKEN -or $env:FLY_API_TOKEN -or $env:FLY_ACCESS_TOKEN) { throw 'Use saved Fly login' }
$fly = "$HOME\.fly\bin\flyctl.exe"
$auth = '{"privileges":["usage.read"],"ttl":120}' |
    & $fly sprites api -o personal /v1/tokens/attenuate -X POST -H 'Content-Type: application/json' -H 'Sprites-Api-Version: 2026-12-01' --data-binary '@-' 2>$null |
    ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$auth.token) { throw 'Scope unavailable' }
$ErrorActionPreference = 'Stop'
$headers = @{ Authorization="Bearer $($auth.token)"; 'Sprites-Api-Version'='2026-12-01' }
function Get-TallowFlyData([string]$Path) {
    try {
        Invoke-RestMethod -Uri "https://api.sprites.dev/v1/$Path" -Headers $headers -TimeoutSec 30
    } catch { throw "Fly request failed with status $($_.Exception.Response.StatusCode)" }
}
$self = Get-TallowFlyData 'tokens/self'
$limits = @($self.caveats | Where-Object type -eq 'IfPresent')
if ($limits.Count -ne 1 -or ($limits[0].body.else -join ',') -ne 'usage' -or
    $self.max_child_ttl -ne 0 -or @($limits[0].body.ifs[0].body.sprites.'*').Count -ne 0) {
    throw 'Usage scope not verified'
}
$from = $Start.UtcDateTime.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$until = $End.UtcDateTime.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
$path = if ($View -in @('house','porch')) { "usage/tallow-$View" } else { 'usage' }
if ($Windows) {
    if ($View -notin @('house','porch')) {throw 'Batch is per Sprite only'}
    $ranges = @(Get-Content -LiteralPath $Windows -Raw | ConvertFrom-Json | ForEach-Object { $_ })
    if ($ranges.Count -gt 15) {throw 'Batch too large for short-lived token'}
    $results = foreach($r in $ranges) {
        $a = ([DateTimeOffset]$r.start).UtcDateTime.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        $b = ([DateTimeOffset]$r.end).UtcDateTime.ToString('yyyy-MM-ddTHH:mm:ss.fffZ')
        if ($a -lt $from -or $b -gt $until -or $a -ge $b) {throw 'Invalid window'}
        Get-TallowFlyData "$($path)?start=$a&end=$b"
    }
    ConvertTo-Json -InputObject @($results) -Depth 6 -Compress
    exit
}
$query = "start=$from&end=$until"
if ($Interval) { $query += "&interval=$Interval" }
if ($View -eq 'breakdown') { $query += '&group_by=sprite' }
Get-TallowFlyData "$($path)?$query" | ConvertTo-Json -Depth 6
