@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" "%~dp0cli.mjs" serve --open
) else (
  node "%~dp0cli.mjs" serve --open
)
if errorlevel 1 pause
