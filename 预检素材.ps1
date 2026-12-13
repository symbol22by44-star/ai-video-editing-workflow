# 保留原入口，工具路径、Python 与转写模型由 run-editor 统一配置。
& (Join-Path $PSScriptRoot 'run-editor.ps1') --inspect @args
exit $LASTEXITCODE
