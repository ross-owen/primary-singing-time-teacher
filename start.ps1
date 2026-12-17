# Primary Sing — Docker Setup (Windows PowerShell)
$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

Write-Host "=== Primary Sing — Docker Setup (Windows) ===" -ForegroundColor Cyan

# 1. Verify Docker CLI is installed
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Docker is not installed or not in PATH." -ForegroundColor Red
    Write-Host "Install Docker Desktop for Windows: https://docs.docker.com/desktop/install/windows-install/"
    exit 1
}

# 2. Verify Docker Desktop daemon is running
$null = docker info 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error: Docker Desktop is not running." -ForegroundColor Red
    Write-Host "Please launch Docker Desktop, wait until it says 'Engine running', and re-run this script."
    exit 1
}

# 3. Pick Docker Compose command
$useComposePlugin = $false
$null = docker compose version 2>&1
if ($LASTEXITCODE -eq 0) {
    $useComposePlugin = $true
} elseif (-not (Get-Command docker-compose -ErrorAction SilentlyContinue)) {
    Write-Host "Error: Docker Compose was not found." -ForegroundColor Red
    Write-Host "Please update Docker Desktop to a version that includes Docker Compose."
    exit 1
}

# 4. Initialize .env from .env.example if missing
if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
    Write-Host "Created .env from .env.example with default local settings."
}

# Read PORT from .env if present, defaulting to 3000
$appPort = 3000
if (Test-Path ".env") {
    $portLine = Get-Content ".env" | Where-Object { $_ -match '^PORT=\d+' } | Select-Object -Last 1
    if ($portLine) {
        $appPort = ($portLine -split '=', 2)[1].Trim()
    }
}

# 5. Build and start the PostgreSQL and App containers
Write-Host "Building and starting containers (PostgreSQL + Primary Sing app)..."
if ($useComposePlugin) {
    docker compose up --build -d
} else {
    docker-compose up --build -d
}

if ($LASTEXITCODE -ne 0) {
    Write-Host "Error: Failed to start Docker containers." -ForegroundColor Red
    exit $LASTEXITCODE
}

Write-Host ""
Write-Host "Primary Sing is running!" -ForegroundColor Green
Write-Host "  Open in browser: http://localhost:$appPort"
Write-Host ""
Write-Host "Useful commands:"
if ($useComposePlugin) {
    Write-Host "  View logs:       docker compose logs -f"
    Write-Host "  Stop containers: docker compose down"
} else {
    Write-Host "  View logs:       docker-compose logs -f"
    Write-Host "  Stop containers: docker-compose down"
}
