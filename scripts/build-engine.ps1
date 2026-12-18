$ErrorActionPreference = "Stop"

$RepoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $RepoRoot
try {
    $BinDir = Join-Path $RepoRoot "apps\desktop\src-tauri\binaries"
    New-Item -ItemType Directory -Force -Path $BinDir | Out-Null

    Write-Host "[1/2] Building Python sidecar (porgan-engine)..."
    python -m PyInstaller --noconfirm --onefile --console `
        --paths . `
        --name porgan-engine-x86_64-pc-windows-msvc `
        --add-data "assets;assets" `
        --distpath $BinDir `
        engine\cli.py
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }

    Write-Host "[2/2] Smoke-testing porgan-engine..."
    & (Join-Path $BinDir "porgan-engine-x86_64-pc-windows-msvc.exe") default-paths
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
}
finally {
    Pop-Location
}
