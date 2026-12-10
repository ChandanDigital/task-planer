param([ValidatePattern('^(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,2})\.(0|[1-9][0-9]{0,4})$')] [string] $Version = '1.4.2')
$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$build = Join-Path $root 'build'
$source = Join-Path $root 'src'
$payload = Join-Path $build 'payload'
$wix = Join-Path $build 'wix'
$sdk = Join-Path $build 'webview2'
$installer = Join-Path $root 'installer'
$dist = Join-Path $root 'dist'
$output = Join-Path $dist "Task-Planer-Setup-$Version-x64.msi"
$compiler = Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$msiVersion = [version]$Version
if ($msiVersion.Major -gt 255 -or $msiVersion.Minor -gt 255 -or $msiVersion.Build -gt 65535) {
    throw 'Windows Installer supports versions up to 255.255.65535.'
}

function Get-VerifiedArchive([string] $Url, [string] $Name, [string] $Sha256) {
    $file = Join-Path $build $Name
    if (!(Test-Path -LiteralPath $file)) {
        $download = "$file.download"
        & (Join-Path $env:SystemRoot 'System32\curl.exe') --proto '=https' --proto-redir '=https' --fail --location --silent --show-error --max-time 240 --output $download $Url
        if ($LASTEXITCODE) { throw "Could not download $Name." }
        if ((Get-FileHash -Algorithm SHA256 -LiteralPath $download).Hash -ne $Sha256) { throw "Checksum mismatch for $Name." }
        Move-Item -LiteralPath $download -Destination $file
    }
    if ((Get-FileHash -Algorithm SHA256 -LiteralPath $file).Hash -ne $Sha256) { throw "Checksum mismatch for $file." }
    return $file
}

if (!(Test-Path -LiteralPath $compiler)) { throw 'The Windows .NET Framework C# compiler is required.' }
New-Item -ItemType Directory -Path $build,$payload,$dist -Force | Out-Null
$wixArchive = Get-VerifiedArchive 'https://github.com/wixtoolset/wix3/releases/download/wix3141rtm/wix314-binaries.zip' 'wix314-binaries.zip' '6AC824E1642D6F7277D0ED7EA09411A508F6116BA6FAE0AA5F2C7DAA2FF43D31'
$sdkArchive = Get-VerifiedArchive 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4022.49/microsoft.web.webview2.1.0.4022.49.nupkg' 'webview2.zip' 'EE9DE67E5BB9EF3A96C5689B2EFC8188E2DF160A0E79234C0404243782FDE5FB'
Expand-Archive -LiteralPath $wixArchive -DestinationPath $wix -Force
Expand-Archive -LiteralPath $sdkArchive -DestinationPath $sdk -Force

Copy-Item -LiteralPath (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.Core.dll') -Destination $payload
Copy-Item -LiteralPath (Join-Path $sdk 'lib\net462\Microsoft.Web.WebView2.WinForms.dll') -Destination $payload
Copy-Item -LiteralPath (Join-Path $sdk 'runtimes\win-x64\native\WebView2Loader.dll') -Destination $payload
Copy-Item -LiteralPath (Join-Path $sdk 'LICENSE.txt') -Destination (Join-Path $payload 'WebView2-LICENSE.txt')
Copy-Item -LiteralPath (Join-Path $sdk 'NOTICE.txt') -Destination (Join-Path $payload 'WebView2-NOTICE.txt')

python (Join-Path $root 'tools\build_art.py') $build
if ($LASTEXITCODE) { throw 'Could not generate the installer artwork.' }
python (Join-Path $root 'tools\pack_web.py') (Join-Path $source 'app') $build
if ($LASTEXITCODE) { throw 'Could not package the desktop interface.' }

$versionFile = Join-Path $build 'AssemblyVersion.cs'
[IO.File]::WriteAllText($versionFile, "using System.Reflection;`n[assembly: AssemblyVersion(`"$Version.0`")]`n[assembly: AssemblyFileVersion(`"$Version.0`")]")
& $compiler /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 `
    /reference:System.Drawing.dll /reference:System.Windows.Forms.dll /reference:System.IO.Compression.dll `
    "/reference:$payload\Microsoft.Web.WebView2.Core.dll" "/reference:$payload\Microsoft.Web.WebView2.WinForms.dll" `
    "/resource:$source\UpdatePublicKey.xml,UpdatePublicKey.xml" "/win32icon:$payload\TaskPlaner.ico" `
    "/win32manifest:$source\Planner.manifest" "/out:$payload\TaskPlaner.exe" "$source\Program.cs" "$source\OfflineUpdate.cs" $versionFile
if ($LASTEXITCODE) { throw 'The Windows app did not compile.' }

# MSI needs a new product code for each new version. A rebuild of the same version keeps its identity.
$productCode = python -c "import sys, uuid; print(uuid.uuid5(uuid.NAMESPACE_URL, 'https://github.com/ChandanDigital/task-planer/msi/x64/' + sys.argv[1]))" $Version
if ($LASTEXITCODE -or !$productCode) { throw 'Could not generate the Windows Installer product code.' }
& "$wix\candle.exe" -nologo -arch x64 "-dStage=$payload" "-dVersion=$Version" "-dProductCode=$productCode" "-dSetupInfo=$installer\setup-info.rtf" `
    "-dSetupDialog=$build\setup-dialog.bmp" "-dSetupBanner=$build\setup-banner.bmp" -out "$build\installer.wixobj" "$installer\installer.wxs"
if ($LASTEXITCODE) { throw 'The MSI definition did not compile.' }
& "$wix\light.exe" -nologo -ext WixUIExtension -spdb -sice:ICE91 -out $output "$build\installer.wixobj"
if ($LASTEXITCODE) { throw 'The Windows Installer package could not be built or validated.' }

& "$root\tools\New-InstallCommand.ps1" -MsiPath $output -Version $Version -OutputPath (Join-Path $dist 'install.cmd')
Write-Output "Built $output"
