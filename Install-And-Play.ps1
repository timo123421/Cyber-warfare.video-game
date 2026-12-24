param(
    [string]$InstallDir = "",
    [string]$GeminiApiKey = ""
)

$ErrorActionPreference = "Stop"
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$ExistingCyberTwinRoot = Join-Path $env:USERPROFILE "CyberTwin"
$ExistingGameDir       = Join-Path $ExistingCyberTwinRoot "Cyber-warfare.video-game"

$ScriptDir = if ([string]::IsNullOrWhiteSpace($InstallDir) -and (Test-Path (Join-Path $ExistingGameDir "package.json"))) {
    $ExistingCyberTwinRoot
} elseif (-not [string]::IsNullOrWhiteSpace($PSScriptRoot)) {
    $PSScriptRoot
} elseif ((Get-Location).Path -like "$env:WINDIR*") {
    $ExistingCyberTwinRoot
} else {
    (Get-Location).Path
}
if (-not (Test-Path $ScriptDir)) {
    New-Item -ItemType Directory -Force -Path $ScriptDir | Out-Null
}
if ([string]::IsNullOrWhiteSpace($InstallDir)) {
    $InstallDir = Join-Path $ScriptDir "Cyber-warfare.video-game"
}
$ToolsDir  = Join-Path $ScriptDir ".tools"
$Utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-Step {
    param([string]$Message)
    Write-Host ""
    Write-Host "==> $Message" -ForegroundColor Cyan
}

function Write-Ok {
    param([string]$Message)
    Write-Host "    [OK] $Message" -ForegroundColor Green
}

function Write-Warn {
    param([string]$Message)
    Write-Host "    [WARN] $Message" -ForegroundColor Yellow
}

function Update-SessionPath {
    $machinePath = [Environment]::GetEnvironmentVariable("Path", "Machine")
    $userPath    = [Environment]::GetEnvironmentVariable("Path", "User")
    $parts = @()

    $portableNode = Join-Path $ToolsDir "node"
    if (Test-Path $portableNode) {
        $parts += $portableNode
    }
    if (-not [string]::IsNullOrWhiteSpace($machinePath)) {
        $parts += $machinePath
    }
    if (-not [string]::IsNullOrWhiteSpace($userPath)) {
        $parts += $userPath
    }
    $env:Path = ($parts -join ";")
}

function Test-TcpPort {
    param(
        [string]$HostName = "127.0.0.1",
        [int]$Port
    )
    $client = $null
    try {
        $client = New-Object System.Net.Sockets.TcpClient
        $iar = $client.BeginConnect($HostName, $Port, $null, $null)
        $connected = $iar.AsyncWaitHandle.WaitOne(500, $false)
        if ($connected -and $client.Connected) {
            $client.EndConnect($iar)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        if ($null -ne $client) {
            $client.Close()
        }
    }
}

function Test-HttpHealthy {
    param([string]$Url)
    try {
        $resp = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 2
        if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
            return $true
        }
    } catch {
        $webResp = $_.Exception.Response
        if ($null -ne $webResp) {
            $statusCode = [int]$webResp.StatusCode
            if ($statusCode -ge 200 -and $statusCode -lt 500) {
                return $true
            }
        }
    }
    return $false
}

function Wait-HttpReady {
    param(
        [string]$Url,
        [int]$TimeoutSeconds = 60
    )
    $deadline = (Get-Date).AddSeconds($TimeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        if (Test-HttpHealthy -Url $Url) {
            return $true
        }
        Start-Sleep -Seconds 2
    }
    return $false
}

function Find-RealPython {
    Update-SessionPath
    $candidates = @()

    foreach ($cmdName in @("python", "python3")) {
        $found = Get-Command $cmdName -All -ErrorAction SilentlyContinue
        foreach ($item in $found) {
            if ($item.Source -and ($item.Source -notlike "*WindowsApps*")) {
                $candidates += $item.Source
            }
        }
    }

    $explicitPaths = @(
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python312\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python311\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python313\python.exe"),
        (Join-Path $env:LOCALAPPDATA "Programs\Python\Python310\python.exe"),
        "C:\Program Files\Python312\python.exe",
        "C:\Program Files\Python311\python.exe",
        "C:\Program Files\Python313\python.exe",
        "C:\Python312\python.exe",
        "C:\Python311\python.exe"
    )
    foreach ($p in $explicitPaths) {
        if (Test-Path $p) {
            $candidates += $p
        }
    }

    $seen = @{}
    foreach ($exe in $candidates) {
        if ([string]::IsNullOrWhiteSpace($exe)) { continue }
        $key = $exe.ToLowerInvariant()
        if ($seen.ContainsKey($key)) { continue }
        $seen[$key] = $true
        if (-not (Test-Path $exe)) { continue }

        try {
            $prevPref = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            & $exe -c "import sys; v = sys.version_info; sys.exit(0 if (v.major == 3 and 10 <= v.minor <= 13) else 1)" *>$null
            $code = $LASTEXITCODE
            $ErrorActionPreference = $prevPref
            if ($code -eq 0) {
                return $exe
            }
        } catch {
            # Ignore invalid candidate and continue searching
        }
    }
    return $null
}

function Ensure-Python {
    Write-Step "Checking Python (3.10 - 3.13)..."
    $pyExe = Find-RealPython
    if ($null -ne $pyExe) {
        $ver = & $pyExe --version 2>&1
        Write-Ok "Found $ver at $pyExe"
        return $pyExe
    }

    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        throw "Python 3.12 is not installed and 'winget' was not found. Please install Python 3.12 from https://www.python.org/downloads/ (check 'Add python.exe to PATH') and re-run."
    }

    Write-Warn "Python 3.10-3.13 not found. Installing Python 3.12 via winget..."
    $prevPref = $ErrorActionPreference
    $ErrorActionPreference = "Continue"
    & winget install --id Python.Python.3.12 --exact --scope user --silent --accept-package-agreements --accept-source-agreements | Out-Host
    $rc = $LASTEXITCODE
    if ($rc -ne 0) {
        Write-Warn "User-scope winget install returned code $rc. Retrying default scope..."
        & winget install --id Python.Python.3.12 --exact --silent --accept-package-agreements --accept-source-agreements | Out-Host
    }
    $ErrorActionPreference = $prevPref

    Start-Sleep -Seconds 2
    $pyExe = Find-RealPython
    if ($null -eq $pyExe) {
        throw "Python 3.12 installation did not expose python.exe yet. Please close and re-run Play-CyberWarfare.bat, or install Python 3.12 manually from https://www.python.org/downloads/."
    }

    $ver = & $pyExe --version 2>&1
    Write-Ok "Installed $ver at $pyExe"
    return $pyExe
}

function Find-NodeExe {
    Update-SessionPath
    $candidates = @()
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd -and $cmd.Source) {
        $candidates += $cmd.Source
    }
    $candidates += (Join-Path $ToolsDir "node\node.exe")
    $candidates += "C:\Program Files\nodejs\node.exe"

    foreach ($exe in $candidates) {
        if ($exe -and (Test-Path $exe)) {
            try {
                $prevPref = $ErrorActionPreference
                $ErrorActionPreference = "Continue"
                $null = & $exe -v 2>$null
                $code = $LASTEXITCODE
                $ErrorActionPreference = $prevPref
                if ($code -eq 0) {
                    return $exe
                }
            } catch {
                # Continue
            }
        }
    }
    return $null
}

function Ensure-NodeJs {
    Write-Step "Checking Node.js (v20 LTS)..."
    $nodeExe = Find-NodeExe
    if ($null -ne $nodeExe) {
        $ver = & $nodeExe -v 2>&1
        Write-Ok "Found Node.js $ver at $nodeExe"
        return $nodeExe
    }

    if (Get-Command winget -ErrorAction SilentlyContinue) {
        Write-Warn "Node.js not found. Installing Node.js 20 LTS via winget..."
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & winget install --id OpenJS.NodeJS.20 --exact --silent --accept-package-agreements --accept-source-agreements | Out-Host
        $ErrorActionPreference = $prevPref
        Start-Sleep -Seconds 2
        $nodeExe = Find-NodeExe
        if ($null -ne $nodeExe) {
            $ver = & $nodeExe -v 2>&1
            Write-Ok "Installed Node.js $ver at $nodeExe"
            return $nodeExe
        }
    }

    # Zero-admin fallback: download official portable Node.js 20 ZIP
    Write-Warn "Downloading portable Node.js 20 LTS (no admin rights required)..."
    if (-not (Test-Path $ToolsDir)) {
        New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
    }
    $nodeZip     = Join-Path $ToolsDir "node-v20.18.3-win-x64.zip"
    $nodeExtract = Join-Path $ToolsDir "node_extract"
    $nodeTarget  = Join-Path $ToolsDir "node"
    $nodeUrl     = "https://nodejs.org/dist/v20.18.3/node-v20.18.3-win-x64.zip"

    Invoke-WebRequest -Uri $nodeUrl -OutFile $nodeZip -UseBasicParsing
    if (Test-Path $nodeExtract) { Remove-Item -Recurse -Force $nodeExtract }
    if (Test-Path $nodeTarget)  { Remove-Item -Recurse -Force $nodeTarget }
    Expand-Archive -Path $nodeZip -DestinationPath $nodeExtract -Force
    $innerFolder = Join-Path $nodeExtract "node-v20.18.3-win-x64"
    Move-Item -Path $innerFolder -Destination $nodeTarget | Out-Null
    Remove-Item -Force $nodeZip
    Remove-Item -Recurse -Force $nodeExtract

    Update-SessionPath
    $nodeExe = Join-Path $nodeTarget "node.exe"
    if (-not (Test-Path $nodeExe)) {
        throw "Portable Node.js extraction failed."
    }
    $ver = & $nodeExe -v 2>&1
    Write-Ok "Portable Node.js $ver ready at $nodeExe"
    return $nodeExe
}

function Ensure-Repository {
    Write-Step "Checking game source files..."
    $pkgJson = Join-Path $InstallDir "package.json"
    if (Test-Path $pkgJson) {
        Write-Ok "Game repository already present at $InstallDir"
        return
    }

    Write-Host "    Downloading timo123421/Cyber-warfare.video-game from GitHub..." -ForegroundColor Gray
    $zipUrl     = "https://github.com/timo123421/Cyber-warfare.video-game/archive/refs/heads/main.zip"
    $tempZip    = Join-Path $env:TEMP "cyber-warfare-main.zip"
    $tempFolder = Join-Path $env:TEMP "cyber-warfare-extract"

    if (Test-Path $tempZip)    { Remove-Item -Force $tempZip }
    if (Test-Path $tempFolder) { Remove-Item -Recurse -Force $tempFolder }

    Invoke-WebRequest -Uri $zipUrl -OutFile $tempZip -UseBasicParsing
    Expand-Archive -Path $tempZip -DestinationPath $tempFolder -Force

    $extractedDir = Join-Path $tempFolder "Cyber-warfare.video-game-main"
    if (-not (Test-Path $extractedDir)) {
        throw "Unexpected ZIP layout when extracting repository."
    }

    $parentDir = Split-Path $InstallDir -Parent
    if ($parentDir -and (-not (Test-Path $parentDir))) {
        New-Item -ItemType Directory -Force -Path $parentDir | Out-Null
    }
    if (Test-Path $InstallDir) {
        Remove-Item -Recurse -Force $InstallDir
    }
    Move-Item -Path $extractedDir -Destination $InstallDir | Out-Null
    Remove-Item -Force $tempZip
    Remove-Item -Recurse -Force $tempFolder

    Write-Ok "Repository extracted to $InstallDir"
}

function Ensure-EnvAndMultiplayerPatch {
    Write-Step "Configuring .env and syncing CyberTwin v2.0.0 release files..."

    $envPath = Join-Path $InstallDir ".env"
    if (-not (Test-Path $envPath)) {
        $keyToUse = $GeminiApiKey
        if ([string]::IsNullOrWhiteSpace($keyToUse) -and (-not [string]::IsNullOrWhiteSpace($env:GEMINI_API_KEY))) {
            $keyToUse = $env:GEMINI_API_KEY
        }
        if ([string]::IsNullOrWhiteSpace($keyToUse)) {
            $entered = Read-Host "Optional: Paste your GEMINI_API_KEY for live Gemini AI levels/agents (or press Enter for Procedural/Mock AI)"
            $keyToUse = $entered
        }
        if ([string]::IsNullOrWhiteSpace($keyToUse)) {
            $keyToUse = "dummy"
        } else {
            $keyToUse = $keyToUse.Trim()
        }

        $envContent = @(
            "GEMINI_API_KEY=$keyToUse"
            "BACKEND_URL=http://localhost:8000"
            "REDIS_URL=redis://127.0.0.1:6379/0"
            "DATABASE_URL=sqlite:///./cybertwin.db"
            "SECRET_KEY=cyber_twin_ultra_secret_key_999"
        ) -join "`n"

        [System.IO.File]::WriteAllText($envPath, $envContent + "`n", $Utf8NoBom)
        $keyLabel = if ($keyToUse -eq "dummy") { "dummy [Procedural/Mock AI]" } else { "configured" }
        Write-Ok "Created .env (SQLite + local Redis, GEMINI_API_KEY=$keyLabel)"
    } else {
        $existingEnv = [System.IO.File]::ReadAllText($envPath, [System.Text.Encoding]::UTF8)
        if ((-not [string]::IsNullOrWhiteSpace($GeminiApiKey)) -and ($GeminiApiKey -ne "dummy") -and ($existingEnv -match '(?m)^GEMINI_API_KEY\s*=\s*"?dummy"?\s*$')) {
            $updatedEnv = [regex]::Replace($existingEnv, '(?m)^GEMINI_API_KEY\s*=\s*"?dummy"?\s*$', "GEMINI_API_KEY=$($GeminiApiKey.Trim())")
            [System.IO.File]::WriteAllText($envPath, $updatedEnv, $Utf8NoBom)
            Write-Ok "Updated GEMINI_API_KEY in existing .env"
        } else {
            Write-Ok ".env already exists (keeping your existing config)"
        }
    }

    # Sync latest v2.0.0 source files if upgrading an older existing folder (preserves .env, venv, node_modules, cybertwin.db)
    $relMarker = Join-Path $InstallDir "backend\.release_v2_0_0"
    $hasNewEngine = Test-Path (Join-Path $InstallDir "backend\app\fog_of_war.py")
    if ((-not (Test-Path $relMarker)) -and (-not $hasNewEngine)) {
        Write-Host "    Upgrading existing local install to v2.0.0 from GitHub main..." -ForegroundColor Gray
        $tmpZip = Join-Path $env:TEMP "cybertwin-update-v2.zip"
        $tmpDir = Join-Path $env:TEMP "cybertwin-update-v2"
        if (Test-Path $tmpZip) { Remove-Item -Force $tmpZip }
        if (Test-Path $tmpDir) { Remove-Item -Recurse -Force $tmpDir }
        Invoke-WebRequest -Uri "https://github.com/timo123421/Cyber-warfare.video-game/archive/refs/heads/main.zip" -OutFile $tmpZip -UseBasicParsing
        Expand-Archive -Path $tmpZip -DestinationPath $tmpDir -Force
        $srcRoot = (Get-ChildItem -Path $tmpDir -Directory | Select-Object -First 1).FullName
        foreach ($relItem in @("backend\app", "src", "angular.json", "tsconfig.app.json", "proxy.conf.json", "README.md", "package.json")) {
            $s = Join-Path $srcRoot $relItem
            $d = Join-Path $InstallDir $relItem
            if (Test-Path $s -PathType Container) {
                Copy-Item -Path (Join-Path $s "*") -Destination $d -Recurse -Force
            } elseif (Test-Path $s -PathType Leaf) {
                Copy-Item -Path $s -Destination $d -Force
            }
        }
        Remove-Item -Force $tmpZip
        Remove-Item -Recurse -Force $tmpDir
        Write-Ok "Upgraded source files to CyberTwin v2.0.0 (preserved .env & database)"
    }
    if (-not (Test-Path $relMarker)) {
        [System.IO.File]::WriteAllText($relMarker, (Get-Date).ToString("o"), $Utf8NoBom)
    }
}
function Ensure-Dependencies {
    param(
        [string]$PythonExe,
        [string]$NodeExe
    )

    $nodeDir = Split-Path $NodeExe -Parent
    $npmCmd  = Join-Path $nodeDir "npm.cmd"
    $env:Path = "$nodeDir;$env:Path"

    # 1. Frontend npm install
    Write-Step "Installing Angular frontend packages (first run takes 1-2 minutes)..."
    $ngCliMarker = Join-Path $InstallDir "node_modules\@angular\cli"
    if (Test-Path $ngCliMarker) {
        Write-Ok "Frontend node_modules already installed"
    } else {
        Push-Location $InstallDir
        try {
            $prevPref = $ErrorActionPreference
            $ErrorActionPreference = "Continue"
            & $npmCmd install | Out-Host
            $rc = $LASTEXITCODE
            if ($rc -ne 0) {
                Write-Warn "npm install exited with $rc - retrying with --legacy-peer-deps..."
                & $npmCmd install --legacy-peer-deps | Out-Host
                $rc = $LASTEXITCODE
            }
            $ErrorActionPreference = $prevPref
            if ($rc -ne 0) {
                throw "npm install failed with exit code $rc."
            }
        } finally {
            Pop-Location
        }
        Write-Ok "Frontend dependencies installed"
    }

    # 2. Backend Python venv + pip install
    Write-Step "Setting up Python backend environment..."
    $backendDir = Join-Path $InstallDir "backend"
    $venvDir    = Join-Path $backendDir "venv"
    $venvPython = Join-Path $venvDir "Scripts\python.exe"
    $depMarker  = Join-Path $venvDir ".deps_installed_v2"

    if (-not (Test-Path $venvPython)) {
        Write-Host "    Creating Python virtual environment..." -ForegroundColor Gray
        & $PythonExe -m venv $venvDir | Out-Host
        if ($LASTEXITCODE -ne 0) {
            throw "Failed to create Python virtual environment."
        }
    }

    if (Test-Path $depMarker) {
        Write-Ok "Backend Python packages already installed"
    } else {
        Write-Host "    Installing backend packages + google-genai SDK + WebSocket support (first run takes 1-2 minutes)..." -ForegroundColor Gray
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & $venvPython -m pip install --upgrade pip | Out-Host
        & $venvPython -m pip install fastapi "uvicorn[standard]" sqlalchemy psycopg2-binary neo4j redis pydantic pydantic-settings "google-genai>=3.8.0" "python-jose[cryptography]" "passlib[bcrypt]" "bcrypt==4.0.1" python-multipart celery httpx | Out-Host
        $rc = $LASTEXITCODE
        $ErrorActionPreference = $prevPref
        if ($rc -ne 0) {
            throw "pip install failed with exit code $rc."
        }
        [System.IO.File]::WriteAllText($depMarker, (Get-Date).ToString("o"), $Utf8NoBom)
        Write-Ok "Backend Python dependencies installed"
    }

    return $venvPython
}

function Start-RedisService {
    Write-Step "Ensuring Redis is running on 127.0.0.1:6379..."
    if (Test-TcpPort -HostName "127.0.0.1" -Port 6379) {
        Write-Ok "Redis is already listening on port 6379"
        return
    }

    # Use Docker Redis if Docker Desktop engine is already running
    $dockerRunning = $false
    if (Get-Command docker -ErrorAction SilentlyContinue) {
        $prevPref = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        & docker info *> $null
        if ($LASTEXITCODE -eq 0) {
            $dockerRunning = $true
        }
        $ErrorActionPreference = $prevPref
    }

    if ($dockerRunning) {
        Write-Host "    Docker engine detected - starting Redis container..." -ForegroundColor Gray
        Push-Location $InstallDir
        try {
            & docker compose up redis -d | Out-Host
        } finally {
            Pop-Location
        }
    } else {
        # Portable native Windows Redis - no Docker or reboot required
        $redisDir = Join-Path $ToolsDir "redis"
        $redisExe = Join-Path $redisDir "redis-server.exe"
        if (-not (Test-Path $redisExe)) {
            Write-Host "    Downloading portable Windows Redis (4 MB)..." -ForegroundColor Gray
            if (-not (Test-Path $ToolsDir)) {
                New-Item -ItemType Directory -Force -Path $ToolsDir | Out-Null
            }
            $redisZip = Join-Path $ToolsDir "Redis-x64-5.0.14.1.zip"
            $redisUrl = "https://github.com/tporadowski/redis/releases/download/v5.0.14.1/Redis-x64-5.0.14.1.zip"
            Invoke-WebRequest -Uri $redisUrl -OutFile $redisZip -UseBasicParsing
            if (Test-Path $redisDir) { Remove-Item -Recurse -Force $redisDir }
            Expand-Archive -Path $redisZip -DestinationPath $redisDir -Force
            Remove-Item -Force $redisZip
        }

        if (-not (Test-Path $redisExe)) {
            throw "Could not find redis-server.exe after extracting portable Redis."
        }

        Write-Host "    Launching portable redis-server.exe..." -ForegroundColor Gray
        Start-Process -FilePath $redisExe -WorkingDirectory $redisDir -WindowStyle Minimized
    }

    $deadline = (Get-Date).AddSeconds(15)
    while ((Get-Date) -lt $deadline) {
        if (Test-TcpPort -HostName "127.0.0.1" -Port 6379) {
            Write-Ok "Redis is ready on 127.0.0.1:6379"
            return
        }
        Start-Sleep -Milliseconds 500
    }
    throw "Redis did not start listening on port 6379 within 15 seconds."
}

function Resolve-BackendPort {
    foreach ($port in @(8000, 8010, 8020, 8030)) {
        if (Test-HttpHealthy -Url "http://127.0.0.1:$port/docs") {
            return @{ Port = $port; AlreadyRunning = $true }
        }
        if (Test-TcpPort -HostName "127.0.0.1" -Port $port) {
            Write-Warn "Port $port has an unresponsive process. Attempting to clear it..."
            $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
            foreach ($c in $conns) {
                if ($c.OwningProcess -gt 0) {
                    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
                }
            }
            Start-Sleep -Milliseconds 700
            if (-not (Test-TcpPort -HostName "127.0.0.1" -Port $port)) {
                return @{ Port = $port; AlreadyRunning = $false }
            }
            Write-Warn "Port $port is still held by a frozen/elevated process - failing over to next port..."
            continue
        }
        return @{ Port = $port; AlreadyRunning = $false }
    }
    throw "No free backend port available among 8000, 8010, 8020, 8030."
}

function Sync-ProxyConfig {
    param([int]$BackendPort)

    $proxyPath = Join-Path $InstallDir "proxy.conf.json"
    $newProxy = @"
{
  "/api": {
    "target": "http://127.0.0.1:$BackendPort",
    "secure": false,
    "changeOrigin": true
  },
  "/ws": {
    "target": "ws://127.0.0.1:$BackendPort",
    "secure": false,
    "ws": true,
    "changeOrigin": true
  }
}
"@
    $changed = $true
    if (Test-Path $proxyPath) {
        $oldProxy = [System.IO.File]::ReadAllText($proxyPath, [System.Text.Encoding]::UTF8)
        if ($oldProxy.Trim() -eq $newProxy.Trim()) {
            $changed = $false
        }
    }
    if ($changed) {
        [System.IO.File]::WriteAllText($proxyPath, $newProxy + "`n", $Utf8NoBom)
        Write-Ok "Configured proxy.conf.json -> 127.0.0.1:$BackendPort"
        if (Test-TcpPort -HostName "127.0.0.1" -Port 4200) {
            Write-Warn "Restarting Angular Frontend on port 4200 to apply updated proxy target..."
            $conns = Get-NetTCPConnection -LocalPort 4200 -State Listen -ErrorAction SilentlyContinue
            foreach ($c in $conns) {
                if ($c.OwningProcess -gt 0) {
                    Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
                }
            }
            Start-Sleep -Seconds 1
        }
    }
}

function Start-BackendService {
    param(
        [string]$VenvPython,
        [int]$Port
    )

    Write-Step "Starting FastAPI Backend on port $Port..."
    if (Test-HttpHealthy -Url "http://127.0.0.1:$Port/docs") {
        Write-Ok "Backend is already healthy on port $Port"
        return
    }

    $logsDir = Join-Path $InstallDir ".logs"
    if (-not (Test-Path $logsDir)) {
        New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
    }

    $envFile = Join-Path $InstallDir ".env"
    if (Test-Path $envFile) {
        Get-Content $envFile | ForEach-Object {
            if ($_ -match '^\s*([^#][^=]+)=(.*)$') {
                $k = $matches[1].Trim()
                $v = $matches[2].Trim().Trim('"').Trim("'")
                [Environment]::SetEnvironmentVariable($k, $v, "Process")
            }
        }
    }

    [Environment]::SetEnvironmentVariable("PYTHONUNBUFFERED", "1", "Process")

    $backendOutLog = Join-Path $logsDir "backend.out.log"
    $backendErrLog = Join-Path $logsDir "backend.err.log"

    # Launch headless with --reload and redirected logs so console clicks can never pause the server
    Start-Process -FilePath $VenvPython `
        -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "$Port", "--reload") `
        -WorkingDirectory (Join-Path $InstallDir "backend") `
        -WindowStyle Hidden `
        -RedirectStandardOutput $backendOutLog `
        -RedirectStandardError $backendErrLog

    Write-Host "    Waiting for backend health check (http://127.0.0.1:$Port/docs)..." -ForegroundColor Gray
    if (-not (Wait-HttpReady -Url "http://127.0.0.1:$Port/docs" -TimeoutSeconds 45)) {
        throw "Backend did not respond on port $Port within 45 seconds. Check $backendErrLog for details."
    }
    Write-Ok "Backend is live on http://0.0.0.0:$Port (logs: $logsDir)"
}

function Start-FrontendService {
    param([string]$NodeExe)

    Write-Step "Starting Angular Frontend on port 4200..."
    if (Test-HttpHealthy -Url "http://127.0.0.1:4200") {
        Write-Ok "Frontend is already healthy on port 4200"
        return
    }

    if (Test-TcpPort -HostName "127.0.0.1" -Port 4200) {
        Write-Warn "Port 4200 has an unresponsive listener - restarting..."
        $conns = Get-NetTCPConnection -LocalPort 4200 -State Listen -ErrorAction SilentlyContinue
        foreach ($c in $conns) {
            if ($c.OwningProcess -gt 0) {
                Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Seconds 1
    }

    $logsDir = Join-Path $InstallDir ".logs"
    if (-not (Test-Path $logsDir)) {
        New-Item -ItemType Directory -Force -Path $logsDir | Out-Null
    }

    $nodeDir        = Split-Path $NodeExe -Parent
    $npmCmd         = Join-Path $nodeDir "npm.cmd"
    $env:Path       = "$nodeDir;$env:Path"
    $frontendOutLog = Join-Path $logsDir "frontend.out.log"
    $frontendErrLog = Join-Path $logsDir "frontend.err.log"

    # Launch headless with redirected logs so Windows Console QuickEdit clicks can never pause Angular
    Start-Process -FilePath $npmCmd `
        -ArgumentList @("run", "ng", "--", "serve", "--host", "0.0.0.0", "--port", "4200") `
        -WorkingDirectory $InstallDir `
        -WindowStyle Hidden `
        -RedirectStandardOutput $frontendOutLog `
        -RedirectStandardError $frontendErrLog

    Write-Host "    Waiting for Angular to compile (first start takes ~20-45 seconds)..." -ForegroundColor Gray
    if (-not (Wait-HttpReady -Url "http://127.0.0.1:4200" -TimeoutSeconds 120)) {
        throw "Frontend did not respond on port 4200 within 120 seconds. Check $frontendErrLog for details."
    }
    Write-Ok "Frontend is live on http://0.0.0.0:4200 (logs: $logsDir)"
}

function Get-PrimaryLanIp {
    try {
        $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object {
            $_.IPAddress -notlike "127.*" -and
            $_.IPAddress -notlike "169.254.*" -and
            $_.InterfaceAlias -notlike "*Loopback*" -and
            $_.InterfaceAlias -notlike "*vEthernet*" -and
            $_.AddressState -eq "Preferred"
        }
        $first = $ips | Select-Object -First 1
        if ($first -and $first.IPAddress) {
            return $first.IPAddress
        }
    } catch {
        # Fallback below
    }
    return "<your-LAN-IP>"
}

# ==============================================================================
# MAIN EXECUTION
# ==============================================================================
try {
    Write-Host "==========================================================" -ForegroundColor Cyan
    Write-Host "   CYBERTWIN // MIDNIGHT PROTOCOL - 1-CLICK LAUNCHER" -ForegroundColor White
    Write-Host "==========================================================" -ForegroundColor Cyan

    $pythonExe  = [string]((Ensure-Python) | Select-Object -Last 1).Trim()
    if (-not (Test-Path $pythonExe)) { throw "Invalid Python path resolved: $pythonExe" }
    $nodeExe    = [string]((Ensure-NodeJs) | Select-Object -Last 1).Trim()
    if (-not (Test-Path $nodeExe)) { throw "Invalid Node.js path resolved: $nodeExe" }
    Ensure-Repository
    Ensure-EnvAndMultiplayerPatch
    $venvPython = [string]((Ensure-Dependencies -PythonExe $pythonExe -NodeExe $nodeExe) | Select-Object -Last 1).Trim()
    if (-not (Test-Path $venvPython)) { throw "Invalid venv Python path resolved: $venvPython" }
    Start-RedisService
    $patchMarker = Join-Path $InstallDir "backend\.patch_v11"
    if (-not (Test-Path $patchMarker)) {
        foreach ($oldPort in @(8000, 8010)) {
            $oldConns = Get-NetTCPConnection -LocalPort $oldPort -State Listen -ErrorAction SilentlyContinue
            foreach ($oc in $oldConns) {
                if ($oc.OwningProcess -gt 0) {
                    Stop-Process -Id $oc.OwningProcess -Force -ErrorAction SilentlyContinue
                }
            }
        }
        Start-Sleep -Seconds 1
        [System.IO.File]::WriteAllText($patchMarker, (Get-Date).ToString("o"), $Utf8NoBom)
    }
    $backendInfo = Resolve-BackendPort
    $backendPort = [int]$backendInfo.Port
    Sync-ProxyConfig -BackendPort $backendPort
    Start-BackendService -VenvPython $venvPython -Port $backendPort
    Start-FrontendService -NodeExe $nodeExe

    $lanIp = Get-PrimaryLanIp
    Write-Host ""
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "   CYBERTWIN IS READY TO PLAY!" -ForegroundColor Green
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host "   Your Browser URL:        http://localhost:4200/login" -ForegroundColor White
    Write-Host "   Friends on Wi-Fi/LAN:    http://$lanIp`:4200/login" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   Quick Multiplayer & Prompting Guide:" -ForegroundColor Cyan
    Write-Host "   1. Click 'Enter Simulation Environment' -> Play all 7 modes (War Room, Midnight Netrun, Siege, Race, Heist, Horde, Ghost 1v1)" -ForegroundColor Gray
    Write-Host "   2. Every match gets a unique Gemini AI network & mission (click 'New AI Level' to reroll!)" -ForegroundColor Gray
    Write-Host "   3. Share the 6-char code so friends join on Red/Blue/Purple, then click 'Start Match'" -ForegroundColor Gray
    Write-Host "   4. Upgrade your Cyberdeck at /deck, take Fixer Contracts at /inbox, and cast /sniffer /dagger /leech /rainbow /jackout live!" -ForegroundColor Gray
    Write-Host "   5. Earn XP on successful actions to level up and stack Offense (+ATK/points) or Defense (+DEF/shields)!" -ForegroundColor Gray
    Write-Host "==========================================================" -ForegroundColor Green
    Write-Host ""

    Start-Process "http://localhost:4200/login"
    Read-Host "Game servers are running safely in the background (logs in $InstallDir\.logs). Press Enter to close this window (use Stop-CyberWarfare.bat to stop servers)"
} catch {
    Write-Host ""
    Write-Host "[ERROR] $($_.Exception.Message)" -ForegroundColor Red
    Write-Host $_.ScriptStackTrace -ForegroundColor DarkRed
    Write-Host ""
    Read-Host "Press Enter to close"
    exit 1
}
