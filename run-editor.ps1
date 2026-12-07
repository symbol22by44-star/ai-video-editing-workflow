$previousPath = $env:PATH
$previousPythonPath = $env:PYTHONPATH
$previousWhisperModel = $env:AUTO_EDITOR_WHISPER_MODEL
$projectSource = Join-Path $PSScriptRoot 'auto-video-editor'
$projectPackages = Join-Path $PSScriptRoot '.deps'
$projectMediaTools = Join-Path $PSScriptRoot '.tools\ffmpeg-9.1-essentials_build\bin'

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
    if ($args.Count -eq 0) {
        python -B -X utf8 -m pipeline --help
    } else {
        python -B -X utf8 -m pipeline @args
    }
    $exitCode = $LASTEXITCODE
} finally {
    $env:PATH = $previousPath
    $env:PYTHONPATH = $previousPythonPath
    $env:AUTO_EDITOR_WHISPER_MODEL = $previousWhisperModel
}
exit $exitCode
