$previousPath = $env:PATH
$previousPythonPath = $env:PYTHONPATH
$previousWhisperModel = $env:AUTO_EDITOR_WHISPER_MODEL
$projectSource = Join-Path $PSScriptRoot 'auto-video-editor'
$projectPackages = Join-Path $PSScriptRoot '.deps'
$projectMediaTools = Join-Path $PSScriptRoot '.tools\ffmpeg-9.1-essentials_build\bin'
$projectPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$pythonCommand = if (Test-Path -LiteralPath $projectPython -PathType Leaf) { $projectPython } else { 'python' }

try {
    if (Test-Path -LiteralPath $projectMediaTools -PathType Container) {
        $env:PATH = "$projectMediaTools;$previousPath"
    }
    $pythonPaths = @($projectSource, $projectPackages, $previousPythonPath) |
        Where-Object { $_ }
    $env:PYTHONPATH = $pythonPaths -join [IO.Path]::PathSeparator
    if (!$previousWhisperModel) {
        foreach ($model in @('whisper-small', 'whisper-base')) {
            $modelFolder = Join-Path $PSScriptRoot ".tools\$model"
            if (Test-Path -LiteralPath (Join-Path $modelFolder 'model.bin') -PathType Leaf) {
                $env:AUTO_EDITOR_WHISPER_MODEL = $modelFolder
                break
            }
        }
    }
    if ($args.Count -gt 0 -and $args[0] -eq '--inspect') {
        $inspectArgs = @($args | Select-Object -Skip 1)
        if (!$inspectArgs.Count) { $inspectArgs = @('--help') }
        & $pythonCommand -B -X utf8 (Join-Path $PSScriptRoot 'inspect_clips.py') @inspectArgs
    } elseif ($args.Count -eq 0) {
        & $pythonCommand -B -X utf8 -m pipeline --help
    } else {
        & $pythonCommand -B -X utf8 -m pipeline @args
    }
    $exitCode = $LASTEXITCODE
} finally {
    $env:PATH = $previousPath
    $env:PYTHONPATH = $previousPythonPath
    $env:AUTO_EDITOR_WHISPER_MODEL = $previousWhisperModel
}
exit $exitCode
