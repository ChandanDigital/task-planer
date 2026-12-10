# Task Planer 1.3.0 for Windows

This release brings the redesigned Dashboard, Task Manager, Calendar, and Timeline to GitHub. It includes drag-and-drop manual task order, keyboard reordering, recurring tasks, Kolkata time, and local import and backup.

## Quick install from CMD

[Download `install.cmd`](https://github.com/ChandanDigital/task-planer/releases/download/v1.3.0/install.cmd). Open Command Prompt in your Downloads folder and run the following command.

```bat
install.cmd --download --quiet
```

The helper downloads and verifies the matching Windows installer before setup.

## Release downloads

- `Task-Planer-Setup-1.3.0-x64.msi` installs the x64 Windows app.
- `install.cmd` also works offline when you place the matching MSI beside it.
- `Task-Planer-Offline-Update-1.3.0.tpu` is the signed update for existing copies with the updater. Open **App updates → Choose update file** in Task Planer.
- `Task-Planer-Round-Icon.ico` is the round Windows icon.
- `SHA256SUMS.txt` lists the file checksums.

The app needs Microsoft Edge WebView2 Runtime. The standalone MSI is unsigned. The offline updater verifies the signed `.tpu` file before setup.
