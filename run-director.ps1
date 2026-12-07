$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$entry = Join-Path $root 'director/cli.mjs'
if ($args.Count -eq 0) {
    & node $entry serve --open
} else {
    & node $entry @args
}
exit $LASTEXITCODE
