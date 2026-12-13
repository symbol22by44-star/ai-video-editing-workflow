@echo off
cd /d "%~dp0"
start "" /min node server.mjs
start "" http://127.0.0.1:3042/
