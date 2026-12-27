# Run from the controller after the user saves the Custom API form.
$ErrorActionPreference = 'Continue' # flyctl emits request diagnostics on stderr
$fly = "$HOME\.fly\bin\flyctl.exe"
if ($env:FLY_API_TOKEN -or $env:FLY_ACCESS_TOKEN -or $env:SPRITE_TOKEN) {throw 'Saved login required'}
function Read-TallowCustom {
    $data = & $fly sprites api -o personal /v1/oauth/connections -H 'Sprites-Api-Version: 2026-12-01' 2>$null | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0) {throw 'Cannot check policy'}
    $rows = @($data.connections | Where-Object {
        $_.provider -in @('workersai','custom_api') -or $_.connection_type -eq 'custom_api'
    })
    if ($rows.Count -ne 1) {throw 'Expected one Workers AI connector'}
    $c = $rows[0]
    $p = $c.access_policy
    if ($c.id -notmatch '^[\w-]+$' -or $c.sprite_count -ne 1 -or $p.allow_all -or
        $p.name_prefix -cne 'tallow-porch' -or ($p.sprite_labels -join ',') -cne 'tallow:porch' -or $p.blocked_endpoints) {
        throw 'Unexpected connector or policy'
    }
    return $c
}
$c = Read-TallowCustom
if ($c.provider_account_name -ne 'workersai' -and $c.provider -ne 'workersai') {throw 'Confirm connector name'}
if ($c.provider_info.base_api_url -cnotmatch '^https://api\.cloudflare\.com/client/v4/accounts/[a-f0-9]{32}/ai$' -or
    $c.provider_info.auth_header_prefix -cne 'Bearer') {throw 'Unexpected URL or authentication'}
$allowed = @('/run/@cf/qwen/qwen3-30b-a3b-fp8','/run/@cf/google/gemma-4-26b-a4b-it',
    '/run/@cf/openai/gpt-oss-20b','/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast')
if (!$c.access_policy.allowed_endpoints) {
    $payload = @{access_policy=@{name_prefix='tallow-porch';sprite_labels=@('tallow:porch')
        allowed_endpoints=$allowed}} | ConvertTo-Json -Depth 4 -Compress
    $file = New-TemporaryFile
    try {
        [IO.File]::WriteAllText($file.FullName,$payload,[Text.UTF8Encoding]::new($false))
        & $fly sprites api -o personal "/v1/oauth/connections/$($c.id)" -X PATCH -H 'Accept: application/json' -H 'Content-Type: application/json' -H 'Sprites-Api-Version: 2026-12-01' --data-binary "@$($file.FullName)" 2>$null | Out-Null
        if ($LASTEXITCODE -ne 0) {throw 'Endpoint restriction failed'}
    } finally { Remove-Item -LiteralPath $file.FullName }
}
$after = Read-TallowCustom
if ($c.id -ne $after.id -or !$after.access_policy.allowed_endpoints -or
    (Compare-Object -CaseSensitive $allowed $after.access_policy.allowed_endpoints)) {throw 'Readback mismatch'}
'Workers AI limited to tallow-porch and four exact paths'
