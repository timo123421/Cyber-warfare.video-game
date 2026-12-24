$ErrorActionPreference = "Continue"
$ScriptDir = if ([string]::IsNullOrWhiteSpace($PSScriptRoot)) { (Get-Location).Path } else { $PSScriptRoot }

Write-Host "Stopping CyberTwin services (ports 4200, 8000-8030, and portable Redis)..." -ForegroundColor Cyan

# Stop processes listening on Frontend (4200) and Backend (8000/8010/8020/8030)
foreach ($port in @(4200, 8000, 8010, 8020, 8030)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($conns) {
        $pids = $conns | Select-Object -ExpandProperty OwningProcess -Unique
        foreach ($procId in $pids) {
            if ($procId -gt 0) {
                try {
                    $proc = Get-Process -Id $procId -ErrorAction SilentlyContinue
                    if ($proc) {
                        Write-Host "    Stopping $($proc.ProcessName) (PID $procId) on port $port..." -ForegroundColor Yellow
                        Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                    }
                } catch {}
            }
        }
    }
}

# Stop portable Redis if started from .tools\redis
$redisDirs = @(
    (Join-Path $ScriptDir ".tools\redis"),
    (Join-Path $env:USERPROFILE "CyberTwin\.tools\redis")
)
$redisProcs = Get-Process -Name "redis-server" -ErrorAction SilentlyContinue
foreach ($rp in $redisProcs) {
    try {
        foreach ($rDir in $redisDirs) {
            if ($rp.Path -and ($rp.Path -like "$rDir*")) {
                Write-Host "    Stopping portable redis-server (PID $($rp.Id))..." -ForegroundColor Yellow
                Stop-Process -Id $rp.Id -Force -ErrorAction SilentlyContinue
                break
            }
        }
    } catch {}
}

# Also close any leftover PowerShell runner windows for CyberTwin
Get-Process -Name "powershell" -ErrorAction SilentlyContinue | Where-Object {
    $_.MainWindowTitle -like "CyberTwin *"
} | ForEach-Object {
    Write-Host "    Closing window '$($_.MainWindowTitle)' (PID $($_.Id))..." -ForegroundColor Yellow
    Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
}

Write-Host ""
Write-Host "[OK] CyberTwin services stopped." -ForegroundColor Green
Start-Sleep -Seconds 2
