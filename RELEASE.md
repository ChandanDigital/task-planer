# Task Planer 1.4.2 for Windows

Task Planer opens faster. It skips browser proxy discovery and shows the dashboard or lock screen as soon as that screen can respond.

Close Task Planer and run this installer over your existing copy. Setup uses the existing installation folder and keeps your saved tasks, categories, order, and app lock.

Open **App lock** in the sidebar to set a PIN of at least six digits or a password of at least six characters. Task Planer encrypts the saved planner and asks for your credential when you reopen it.

## Quick install from CMD

[Download the latest `install.cmd`](https://github.com/ChandanDigital/task-planer/releases/download/v1.4.2/install.cmd). Close Task Planer, open Command Prompt in your Downloads folder, and run the following command.

```bat
install.cmd --download --quiet
```

The helper downloads and verifies the matching Windows installer before setup.

## Release downloads

- `Task-Planer-Setup-1.4.2-x64.msi` installs or updates the x64 Windows app.
- `install.cmd` also works offline when you place the matching MSI beside it.
- `Task-Planer-Offline-Update-1.4.2.tpu` is the signed update for existing copies with the updater. Open **App updates → Choose update file** in Task Planer.
- `Task-Planer-Round-Icon.ico` is the round Windows icon.
- `SHA256SUMS.txt` lists the file checksums.

The app needs Microsoft Edge WebView2 Runtime. The standalone MSI is unsigned. The offline updater verifies the signed `.tpu` file before setup.

If you forget the lock credential, Task Planer cannot recover protected tasks. Treat exported JSON backups as private files because they contain readable task data.
