# Starts the game on a Windows PC: MongoDB, the game server, the web UI and
# the gateway that puts them behind one address (port 3000).
#
#   -Root     folder that holds tools\, data\ and sakura\ (e.g. D:\Catan)
#   -Online   also open a free Cloudflare link so friends anywhere can join
#   -NoBrowser  don't open the game in the browser
#
# Players at home use http://<this PC>:3000. With -Online, friends elsewhere
# use the https://....trycloudflare.com link printed at the end; they need
# nothing installed. The link changes every time it is started.
param(
    [Parameter(Mandatory = $true)][string]$Root,
    [switch]$Online,
    [switch]$NoBrowser
)
$ErrorActionPreference = 'Stop'
$Root  = (Resolve-Path $Root).Path
$tools = "$Root\tools"
$game  = "$Root\sakura"
$logs  = "$tools\logs"
New-Item -ItemType Directory -Force $logs, "$tools\bin", "$tools\cache" | Out-Null

function Find-One([string]$Pattern, [string]$What) {
    $hit = Get-ChildItem $Pattern -ErrorAction SilentlyContinue | Sort-Object FullName -Descending | Select-Object -First 1
    if (-not $hit) { throw "Could not find $What ($Pattern)." }
    $hit.FullName
}
$node  = Split-Path (Find-One "$tools\node\node-*-win-x64\node.exe" 'Node.js')
$mongo = Find-One "$tools\mongodb\mongodb-win32-*\bin\mongod.exe" 'MongoDB'
$go    = "$tools\go\go\bin\go.exe"

function Test-Port([int]$Port) {
    $c = New-Object Net.Sockets.TcpClient
    try { $c.Connect('127.0.0.1', $Port); $true } catch { $false } finally { $c.Close() }
}
function Wait-Port([int]$Port, [string]$Name) {
    for ($i = 0; $i -lt 120; $i++) { if (Test-Port $Port) { return }; Start-Sleep -Milliseconds 500 }
    throw "$Name did not start (port $Port). Check its window for the error."
}

foreach ($p in 3000, 3001, 8090) {
    if (Test-Port $p) { throw "Port $p is already in use. Is the game already running?" }
}

$env:Path = "$node;$tools\go\go\bin;$tools\git\cmd;$env:Path"
$env:GOPATH = "$tools\cache\gopath"
$env:GOCACHE = "$tools\cache\gobuild"
$env:GOTOOLCHAIN = 'local'
$env:NEXT_TELEMETRY_DISABLED = '1'

# Browsers reach the game server through the gateway at /gs on whatever
# address they opened (home network or the online link), so the address
# never has to be baked in. Only the gateway listens on the network.
$net = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway } | Select-Object -First 1
$ip = if ($net) { @($net.IPv4Address)[0].IPAddress } else { '127.0.0.1' }
$env:SERVER_URL   = '/gs'
$env:HOST         = '127.0.0.1'
$env:PORT         = '8090'
$env:FRONTEND_URL = "http://${ip}:3000"
$env:NEXTAUTH_URL = "http://${ip}:3000"

# Install the web UI's packages again whenever they changed in an update.
$lock = "$game\ui\package-lock.json"
$stamp = "$tools\cache\ui-packages.sha256"
$hash = (Get-FileHash $lock -Algorithm SHA256).Hash
if (-not (Test-Path "$game\ui\node_modules") -or -not (Test-Path $stamp) -or (Get-Content $stamp) -ne $hash) {
    Write-Host 'Installing web UI packages (only after updates)...'
    Push-Location "$game\ui"
    try {
        & "$node\npm.cmd" ci --no-audit --no-fund
        if ($LASTEXITCODE -ne 0) { throw 'Installing the web UI packages failed.' }
    } finally { Pop-Location }
    Set-Content $stamp $hash
}

if (-not (Test-Port 27017)) {
    New-Item -ItemType Directory -Force "$Root\data" | Out-Null
    Start-Process $mongo -ArgumentList '--dbpath', "`"$Root\data`"", '--bind_ip', '127.0.0.1', '--port', '27017' -WindowStyle Minimized
    Wait-Port 27017 'MongoDB'
}

Push-Location $game
try {
    & $go build -o "$tools\bin\sakura-server.exe" ./cmd/server
    if ($LASTEXITCODE -ne 0) { throw 'The game server failed to build.' }
    & $go build -o "$tools\bin\sakura-gateway.exe" ./cmd/gateway
    if ($LASTEXITCODE -ne 0) { throw 'The gateway failed to build.' }
} finally { Pop-Location }

Start-Process "$tools\bin\sakura-server.exe" -WorkingDirectory $game -WindowStyle Minimized
Wait-Port 8090 'Game server'
Start-Process "$node\npm.cmd" -ArgumentList 'run', 'dev', '--', '-H', '127.0.0.1', '-p', '3001' -WorkingDirectory "$game\ui" -WindowStyle Minimized
Wait-Port 3001 'Web UI'
Start-Process "$tools\bin\sakura-gateway.exe" -ArgumentList '-addr', ':3000', '-ui', 'http://127.0.0.1:3001', '-game', 'http://127.0.0.1:8090' -WindowStyle Minimized
Wait-Port 3000 'Gateway'

$home_url = "http://${ip}:3000"
Write-Host ''
Write-Host "Game is running. At home: $home_url"

if (-not $Online) {
    if (-not $NoBrowser) { Start-Process $home_url }
    return
}

# --- Online link (Cloudflare quick tunnel: free, no account) ---
$cfDir = "$tools\cloudflared"
$cf = "$cfDir\cloudflared.exe"
if (-not (Test-Path $cf)) {
    Write-Host ''
    Write-Host 'Playing online needs Cloudflare''s free tunnel tool (cloudflared.exe, about 60 MB).'
    Write-Host "It goes in $cfDir and nothing else is installed."
    $answer = Read-Host 'Download it now from GitHub? [Y/n]'
    if ($answer -and $answer -notmatch '^[Yy]') { Write-Host 'Skipped. Home play still works.'; return }
    New-Item -ItemType Directory -Force $cfDir | Out-Null
    $ProgressPreference = 'SilentlyContinue'
    Invoke-WebRequest 'https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe' -OutFile $cf
}

# Stop a tunnel left over from last time.
Get-Process cloudflared -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq $cf } | Stop-Process -Force

$cfLog = "$logs\cloudflared.log"
Remove-Item $cfLog -ErrorAction SilentlyContinue
$tunnel = Start-Process $cf -ArgumentList 'tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:3000', '--logfile', "`"$cfLog`"" `
    -WindowStyle Hidden -PassThru

$link = $null
for ($i = 0; $i -lt 60 -and -not $link; $i++) {
    Start-Sleep -Milliseconds 500
    if (Test-Path $cfLog) {
        $m = Select-String -Path $cfLog -Pattern 'https://[a-z0-9-]+\.trycloudflare\.com' | Select-Object -First 1
        if ($m) { $link = $m.Matches[0].Value }
    }
}
if (-not $link) {
    $tunnel | Stop-Process -Force -ErrorAction SilentlyContinue
    throw "The online link did not start. See $cfLog. Home play still works."
}

Set-Clipboard $link
Write-Host ''
Write-Host '=============================================================='
Write-Host "  Online link for friends:  $link"
Write-Host '  (copied to the clipboard; it changes every time you start)'
Write-Host '  Create a room, then send friends the room''s link, e.g.'
Write-Host "  $link/abcd"
Write-Host '=============================================================='
if (-not $NoBrowser) { Start-Process $link }
Write-Host ''
Read-Host 'Press Enter here to stop online play (home play keeps running)'
$tunnel | Stop-Process -Force -ErrorAction SilentlyContinue
Write-Host 'Online link stopped.'
