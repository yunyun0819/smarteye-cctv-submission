param(
    [string]$Branch = "camera/yunchul"
)

# Exports the committed (tracked) files from each private repo into this public repo.
# Each source repo's .gitignore already excludes node_modules/.venv/build/.idea/.env/.claude/CLAUDE.md,
# so this script just needs to overwrite each subfolder with a fresh committed snapshot.
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$privateRoot = Join-Path $root "..\smarteye-cctv"

$targets = @("react", "springboot", "fastapi")

foreach ($name in $targets) {
    $src = Join-Path $privateRoot $name
    $dest = Join-Path $root $name
    $zip = Join-Path $root "$name.zip"

    if (-not (Test-Path $src)) {
        Write-Warning "source not found: $src"
        continue
    }

    Write-Host "Syncing $name (branch: $Branch)..."

    git -C $src archive $Branch --format=zip --output $zip
    if ($LASTEXITCODE -ne 0) {
        Write-Warning "git archive failed for ${name} (check branch $Branch)"
        continue
    }

    if (Test-Path $dest) { Remove-Item -Recurse -Force $dest }
    New-Item -ItemType Directory -Path $dest | Out-Null
    Expand-Archive -Path $zip -DestinationPath $dest -Force
    Remove-Item $zip

    # springboot: drop the empty ai-server submodule reference, fastapi is already a top-level folder here
    if ($name -eq "springboot") {
        Remove-Item -Force (Join-Path $dest ".gitmodules") -ErrorAction SilentlyContinue
        Remove-Item -Recurse -Force (Join-Path $dest "ai-server") -ErrorAction SilentlyContinue
    }
}

Write-Host ""
Write-Host "Done. Review with 'git status' / 'git diff', then commit."
