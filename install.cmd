@echo off
setlocal DisableDelayedExpansion
set "TASK_PLANER_VERSION=1.4.3"
set "TASK_PLANER_HASH=6A708B8E1EE4EBA4904E2B5BB70501546DA9D956A6E6D234290D928D236FE8A9"
set "TASK_PLANER_ASSET=Task-Planer-Setup-1.4.3-x64.msi"
set "TASK_PLANER_MSI=%~dp0%TASK_PLANER_ASSET%"
set "TASK_PLANER_DOWNLOAD="
set "TASK_PLANER_CHECK="
set "TASK_PLANER_UI="
set "TASK_PLANER_TEMP_DIR="

:arguments
if "%~1"=="" goto ready
if /I "%~1"=="--help" goto help
if /I "%~1"=="--download" goto download_option
if /I "%~1"=="--quiet" goto quiet_option
if /I "%~1"=="--check" goto check_option
echo Unknown option. Run install.cmd --help. 1>&2
exit /b 64

:download_option
set "TASK_PLANER_DOWNLOAD=1"
shift
goto arguments

:quiet_option
set "TASK_PLANER_UI=/quiet"
shift
goto arguments

:check_option
set "TASK_PLANER_CHECK=1"
shift
goto arguments

:ready
if /I "%PROCESSOR_ARCHITECTURE%"=="AMD64" goto files
if /I "%PROCESSOR_ARCHITEW6432%"=="AMD64" goto files
echo Task Planer needs 64-bit Windows on an x64 processor. 1>&2
exit /b 2

:files
if exist "%TASK_PLANER_MSI%" goto verify
if defined TASK_PLANER_DOWNLOAD goto fetch
echo Put %TASK_PLANER_ASSET% beside install.cmd, or run install.cmd --download. 1>&2
exit /b 2

:fetch
set "TASK_PLANER_TEMP_CANDIDATE=%TEMP%\TaskPlaner-%RANDOM%-%RANDOM%-%RANDOM%"
mkdir "%TASK_PLANER_TEMP_CANDIDATE%" 2>nul
if errorlevel 1 (
    echo Could not create a temporary folder. 1>&2
    exit /b 2
)
set "TASK_PLANER_TEMP_DIR=%TASK_PLANER_TEMP_CANDIDATE%"
set "TASK_PLANER_MSI=%TASK_PLANER_TEMP_DIR%\%TASK_PLANER_ASSET%"
echo Downloading Task Planer %TASK_PLANER_VERSION% from GitHub...
"%SystemRoot%\System32\curl.exe" --proto "=https" --proto-redir "=https" --fail --location --silent --show-error --connect-timeout 15 --max-time 120 --retry 2 --output "%TASK_PLANER_MSI%" "https://github.com/ChandanDigital/task-planer/releases/download/v1.4.3/%TASK_PLANER_ASSET%"
if errorlevel 1 goto download_failed

:verify
"%SystemRoot%\System32\certutil.exe" -hashfile "%TASK_PLANER_MSI%" SHA256 | "%SystemRoot%\System32\findstr.exe" /i /x /c:"%TASK_PLANER_HASH%" >nul
if errorlevel 1 goto verify_failed
echo Verified Task Planer %TASK_PLANER_VERSION% installer.
set "TASK_PLANER_RESULT=0"
if defined TASK_PLANER_CHECK goto cleanup
start "" /wait "%SystemRoot%\System32\msiexec.exe" /i "%TASK_PLANER_MSI%" %TASK_PLANER_UI% /norestart
set "TASK_PLANER_RESULT=%errorlevel%"
if "%TASK_PLANER_RESULT%"=="0" echo Task Planer setup finished successfully.
if "%TASK_PLANER_RESULT%"=="3010" echo Setup finished. Windows says a restart is pending.
if not "%TASK_PLANER_RESULT%"=="0" if not "%TASK_PLANER_RESULT%"=="3010" echo Windows Installer returned %TASK_PLANER_RESULT%. 1>&2
goto cleanup

:download_failed
echo Could not download the GitHub release file. 1>&2
set "TASK_PLANER_RESULT=2"
goto cleanup

:verify_failed
echo The installer checksum did not match. Download a fresh copy from the same release. 1>&2
set "TASK_PLANER_RESULT=3"

:cleanup
if defined TASK_PLANER_TEMP_DIR if exist "%TASK_PLANER_MSI%" del /q "%TASK_PLANER_MSI%"
if defined TASK_PLANER_TEMP_DIR rd "%TASK_PLANER_TEMP_DIR%" 2>nul
exit /b %TASK_PLANER_RESULT%

:help
echo Task Planer %TASK_PLANER_VERSION% command-line setup
echo Usage: install.cmd [--download] [--quiet] [--check]
echo   Place the release MSI beside install.cmd for offline installation.
echo   --download   Download the matching GitHub release MSI if it is missing.
echo   --quiet      Install without showing the setup wizard.
echo   --check      Verify the MSI and return without installing.
exit /b 0
