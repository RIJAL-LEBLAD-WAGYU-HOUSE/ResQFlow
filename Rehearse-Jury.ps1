[CmdletBinding()]
param(
    [string]$SeedDirectory = (Join-Path $PSScriptRoot 'competition-data'),
    [ValidateRange(1024,65535)][int]$Port = 5021
)
$ErrorActionPreference = 'Stop'
$python = Join-Path $PSScriptRoot '.venv/Scripts/python.exe'
if (!(Test-Path -LiteralPath $python)) {
    $python = Join-Path $PSScriptRoot '../MEDFLOW/.venv/Scripts/python.exe'
}
if (!(Test-Path -LiteralPath $python)) { throw 'Create .venv and install requirements.txt first.' }
$credentialFile = Join-Path $PSScriptRoot '../../work/medflow-mariadb/local-db.secret'
if (Test-Path -LiteralPath $credentialFile) {
    $protectedPassword = Get-Content -LiteralPath $credentialFile | ConvertTo-SecureString
} else {
    $protectedPassword = Read-Host 'Password for local MariaDB root to create a temporary rehearsal database' -AsSecureString
}
$previousPassword = $env:RESQ_REHEARSAL_ADMIN_PASSWORD
try {
    $env:RESQ_REHEARSAL_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', $protectedPassword).Password
    & $python -B (Join-Path $PSScriptRoot 'rehearse_jury.py') --seed-directory $SeedDirectory --port $Port
    $exitCode = $LASTEXITCODE
} finally {
    if ($null -eq $previousPassword) {
        Remove-Item Env:RESQ_REHEARSAL_ADMIN_PASSWORD -ErrorAction SilentlyContinue
    } else {
        $env:RESQ_REHEARSAL_ADMIN_PASSWORD = $previousPassword
    }
    $protectedPassword.Dispose()
}
exit $exitCode
