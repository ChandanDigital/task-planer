param(
    [Parameter(Mandatory)] [string] $MsiPath,
    [Parameter(Mandatory)] [ValidatePattern('^\d+\.\d+\.\d+$')] [string] $Version,
    [Parameter(Mandatory)] [string] $OutputPath
)
$ErrorActionPreference = 'Stop'
$template = Join-Path (Split-Path $PSScriptRoot -Parent) 'installer\install.cmd.in'
$checksum = (Get-FileHash -Algorithm SHA256 -LiteralPath $MsiPath).Hash
$content = [IO.File]::ReadAllText($template).Replace('@VERSION@', $Version).Replace('@SHA256@', $checksum)
$content = $content -replace '\r?\n', "`r`n"
[IO.File]::WriteAllText($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputPath), $content, [Text.Encoding]::ASCII)
