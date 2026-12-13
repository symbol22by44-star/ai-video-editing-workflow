$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$entry = Join-Path $root 'director/cli.mjs'
$previousDirectorPython = $env:DIRECTOR_PYTHON
$projectPython = Join-Path $root '.venv\Scripts\python.exe'
try {
    if (!$previousDirectorPython -and (Test-Path -LiteralPath $projectPython -PathType Leaf)) {
        $env:DIRECTOR_PYTHON = $projectPython
    }
    if ($args.Count -eq 0) {
        & node $entry serve --open
    } else {
        & node $entry @args
    }
    $exitCode = $LASTEXITCODE
} finally {
    $env:DIRECTOR_PYTHON = $previousDirectorPython
}
exit $exitCode
