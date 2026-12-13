@echo off
setlocal
if not defined DIRECTOR_PYTHON if exist "%~dp0..\.venv\Scripts\python.exe" set "DIRECTOR_PYTHON=%~dp0..\.venv\Scripts\python.exe"
where node >nul 2>nul
if errorlevel 1 (
  "%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe" "%~dp0cli.mjs" serve --open
) else (
  node "%~dp0cli.mjs" serve --open
)
if errorlevel 1 pause
