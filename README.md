# Task Planer for Windows

Task Planer is an open-source offline task planner for Windows, developed by Chandan Digital. Use it to arrange tasks by priority, plan work in a calendar or timeline, and see what's due on a dashboard. Tasks stay on your PC, and all deadlines follow Indian Standard Time in Kolkata.

[Install from CMD](#install-from-command-prompt) · [Download the Windows release](https://github.com/ChandanDigital/task-planer/releases/latest) · [Build from source](#build-from-source) · [MIT licence](LICENSE)

![Task Planer Windows dashboard showing due-date bars, task counts and completion progress](docs/screenshots/dashboard.png)

## Install on Windows

Use 64-bit Windows 10 or 11 on an x64 processor with the Microsoft Edge WebView2 Runtime. [Microsoft WebView2 Runtime](https://developer.microsoft.com/en-us/microsoft-edge/webview2/)

### Install from Command Prompt

[Download `install.cmd`](https://github.com/ChandanDigital/task-planer/releases/latest/download/install.cmd). Open Command Prompt in your Downloads folder and run the short command below.

```bat
install.cmd --download --quiet
```

The helper downloads the matching MSI, checks its SHA-256 checksum, and installs Task Planer. Open the app from the Start menu after setup finishes.

For offline installation, put `install.cmd` and the matching MSI from the same release in one folder and run `install.cmd` there. Use `install.cmd --check` to verify the local MSI without installing it.

### Install with the Windows MSI

Download the MSI from [GitHub Releases](https://github.com/ChandanDigital/task-planer/releases/latest) and open it. You can also run the MSI directly from Command Prompt. [Microsoft Windows Installer command-line options](https://learn.microsoft.com/en-us/windows/win32/msi/standard-installer-command-line-options)

```bat
msiexec.exe /i "Task-Planer-Setup-1.4.1-x64.msi" /quiet /norestart
```

### Update an existing installation offline

Close Task Planer and run the newer MSI, or download the latest `install.cmd` and run `install.cmd --download --quiet`. Setup updates your existing copy in its current folder, with one Start menu shortcut. Your tasks, categories, saved order, and app lock stay in your Windows profile.

You can also download the signed `.tpu` file and open **App updates → Choose update file** in Task Planer. The app checks the signature, checksum, product identity, and version before opening Windows Setup.

## Plan and reorder tasks

- **Task Manager** lets you search, filter and sort tasks. Pick **Manual order** to drag a task by its dotted handle. You can also use the arrow buttons beside the handle or press Up and Down while the handle has focus. The app keeps your order when you close it.
- **Dashboard** shows due dates, completion, category counts and planned hours.
- **Calendar and Timeline** help you spot overlaps and move tasks between dates. Set a daily, weekly or monthly repeat when you create a task.
- **Import & backup** imports a task CSV and saves or restores a local JSON backup. CSV dates can use `YYYY-MM-DD` or `DD/MM/YYYY`.
- **Kolkata time** controls today's date, default task dates and overdue status, even if Windows uses another time zone.
- **App lock** protects the planner with a PIN of 6 or more digits or a password of 6 or more characters.

## Lock your planner

Open **App lock** in the sidebar, choose **PIN** or **Password**, and enter it twice. Task Planer asks for it when you reopen the app. Use **Lock now** to lock the planner while the window is open. You can change or remove the lock after entering the current credential.

When you turn on the lock, Task Planer encrypts your saved planner on this PC. Keep your credential safe. Task Planer cannot recover protected tasks if you forget it. Exported JSON backups contain readable task data, so keep those files private.

![Task Planer Task Manager with dotted drag handles, manual order controls and task filters](docs/screenshots/task-manager.png)

## Local data and release verification

Task Planer keeps the planner in a WebView2 profile under `%LOCALAPPDATA%\Chandan Digital\Task Planer Data`. The app uses Windows account permissions for that folder. With the optional lock enabled, Task Planer uses PBKDF2 and AES-GCM to protect the saved planner. The planner itself works offline. The optional CMD download contacts GitHub.

The standalone MSI is unsigned. The offline updater checks `.tpu` files with the Task Planer release public key. Only the public key is part of the repository. The release includes a `SHA256SUMS.txt` file for independent comparison.

## Build from source

Use x64 Windows with Windows PowerShell 5.1 or PowerShell 7, Python 3.11 or later, and the Windows .NET Framework C# compiler. Run these commands in Command Prompt.

```bat
git clone https://github.com/ChandanDigital/task-planer.git
cd task-planer
powershell.exe -NoProfile -File .\build.ps1
```

The build downloads the pinned Microsoft WebView2 SDK and WiX binaries, checks their SHA-256 hashes, and writes the local MSI and a matching CMD helper to `dist`. Run `dist\install.cmd` for a local build. The desktop host and update verifier live in `src`, the interface lives in `src/app`, and the Windows Installer definition lives in `installer`.

Run the lock format tests with `node --test tests/lock.test.cjs` on Node.js 20 or later.

## Licence

Chandan Digital releases the Task Planer source under the [MIT licence](LICENSE). The Windows installer includes Microsoft's WebView2 licence and notices for the SDK files it carries. [WebView2 distribution documentation](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution)
