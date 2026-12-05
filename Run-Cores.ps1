[CmdletBinding(DefaultParameterSetName='Console')]
param(
    [Parameter(ParameterSetName='Console')][switch]$Watch,
    [Parameter(ParameterSetName='Browser')][switch]$Dashboard,
    [Parameter(ParameterSetName='Browser')][ValidateRange(1024,65535)][int]$Port = 5010
)
$ErrorActionPreference = 'Stop'
$runtime = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $runtime)) {
    $runtime = Join-Path $PSScriptRoot '../MEDFLOW/.venv/Scripts/python.exe'
}
if (!(Test-Path -LiteralPath $runtime)) {
    throw 'Create .venv in this folder and install requirements.txt.'
}
$options = @()
if ($Watch) { $options += '--watch' }
if ($Dashboard) { $options += @('--port', $Port) }
$localWriter = Join-Path $PSScriptRoot '../../work/medflow-mariadb/resq-confirm.secret'
if ($Dashboard -and !$env:RESQ_WRITE_USER -and !$env:RESQ_DATABASE -and !$env:RESQ_HOST -and !$env:RESQ_PORT -and (Test-Path -LiteralPath $localWriter)) {
    $secure = Get-Content -LiteralPath $localWriter | ConvertTo-SecureString
    $env:RESQ_WRITE_USER = 'resq_confirm'
    $env:RESQ_WRITE_PASSWORD = [System.Net.NetworkCredential]::new('', $secure).Password
    $loadedLocalWriter = $true
}
$entry = if ($Dashboard) { 'dashboard.py' } else { 'dispatch.py' }
try {
    & $runtime -B (Join-Path $PSScriptRoot $entry) @options
    $resultCode = $LASTEXITCODE
} finally {
    if ($loadedLocalWriter) {
        Remove-Item Env:RESQ_WRITE_USER,Env:RESQ_WRITE_PASSWORD -ErrorAction SilentlyContinue
    }
}
exit $resultCode
