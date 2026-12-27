# Offline, synthetic test speech. No recordings or personal data.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Speech
$out = Join-Path $PSScriptRoot '..\.local'
New-Item -ItemType Directory -Force -Path $out | Out-Null
$path = Join-Path $out 'speech.wav'
$voice = New-Object System.Speech.Synthesis.SpeechSynthesizer
try {
    $voice.Rate = -1
    $voice.SetOutputToWaveFile($path)
    $voice.Speak('The yellow train leaves the station every morning. Three blue birds are sitting on the fence. At noon we will cross the river and walk to the garden.')
} finally {
    $voice.Dispose()
}
$bytes = [IO.File]::ReadAllBytes($path)
$rate = [BitConverter]::ToUInt32($bytes,28)
$i = 12
while ($i+8 -le $bytes.Length -and [Text.Encoding]::ASCII.GetString($bytes,$i,4) -ne 'data') {
    $size = [BitConverter]::ToUInt32($bytes,$i+4)
    $i += 8 + $size + ($size % 2)
}
$seconds = [BitConverter]::ToUInt32($bytes,$i+4) / $rate
if ($seconds -lt 10 -or $seconds -gt 20 -or $bytes.Length -gt 32000000) { throw 'Invalid sample' }
[PSCustomObject]@{seconds=$seconds; bytes=$bytes.Length}
