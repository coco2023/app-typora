# Windows PowerShell 5.1 / PowerShell 7
$ErrorActionPreference = 'Stop'
$project = Split-Path $PSScriptRoot -Parent
$data = [IO.Path]::GetFullPath((Join-Path $project '..\..\data\app-typora'))
$install = Join-Path $data 'AppTypora'
$current = Join-Path $install 'current'
$version = (Get-Content -LiteralPath "$project\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Invalid app version.' }
$build = Join-Path $data "release\v$version\AppTypora-win32-x64\current"

function Assert-AppClosed {
    foreach ($p in (Get-Process -Name AppTypora,AppUpdater -ErrorAction SilentlyContinue)) {
        if ($p.HasExited -ne $true -and ($p.HandleCount -gt 0 -or $p.Threads.Count -gt 0)) { throw 'Save your documents and close AppTypora and AppUpdater before deploying.' }
    }
}

function Find-NodeRuntime {
    $paths = @($env:APPTYPORA_NODE)
    $paths += @(Get-Command node.exe -CommandType Application -All -ErrorAction SilentlyContinue | ForEach-Object Source)
    $paths += "$env:ProgramFiles\nodejs\node.exe"
    if (Get-Command Get-AppxPackage -ErrorAction SilentlyContinue) {
        $paths += @(Get-AppxPackage 'OpenAI.CodexPrimaryRuntime*' -ErrorAction SilentlyContinue |
            Sort-Object Version -Descending | ForEach-Object { "$($_.InstallLocation)\dependencies\node\bin\node.exe" })
    }
    foreach ($candidate in $paths) {
        if (!$candidate) { continue }
        try {
            if (!(Test-Path -LiteralPath $candidate -PathType Leaf)) { continue }
            & $candidate -e 'const [a,b]=process.versions.node.split(String.fromCharCode(46)).map(Number);process.exit(a>22||(a===22&&b>=12)?0:1)'
            if ($LASTEXITCODE -eq 0) { return $candidate }
        } catch { continue }
    }
    throw 'Node.js 22.12+ required. Install Node.js or set APPTYPORA_NODE to the full node.exe path.'
}

function Confirm-Build($folder) {
    $app = Join-Path $folder 'resources\app'
    $manifest = Get-Content -LiteralPath "$app\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json
    if ($manifest.name -ne 'app-typora' -or $manifest.version -ne $version -or
        (Get-Item -LiteralPath "$folder\AppTypora.exe").VersionInfo.ProductVersion -ne $version) {
        throw 'Packaged version mismatch.'
    }
    foreach ($file in @('AppUpdater.exe','resources\plantuml\plantuml.jar','resources\app\src\main\main.js','resources\app\src\renderer\diagrams.js')) {
        if (!(Get-Item -LiteralPath (Join-Path $folder $file)).Length) { throw "Empty file: $file" }
    }
}

Assert-AppClosed
$node = Find-NodeRuntime
$mutex = New-Object System.Threading.Mutex($false, 'Local\AppTyporaDeployment')
if (!$mutex.WaitOne(0)) { throw 'Another deployment is running.' }
try {
    Write-Host "Packaging v$version with $node"
    & $node "$PSScriptRoot\package.mjs"
    if ($LASTEXITCODE -ne 0) { throw "Packaging failed ($LASTEXITCODE)." }
    Confirm-Build $build
    $null = [IO.Directory]::CreateDirectory($install)
    $id = Get-Date -Format 'yyyyMMdd-HHmmss-fff'
    $stage = Join-Path $install "stage-$id"
    Copy-Item -LiteralPath $build -Destination $stage -Recurse
    Confirm-Build $stage
    Assert-AppClosed
    $backup = $null
    if (Test-Path -LiteralPath $current) {
        $old = Get-Content -LiteralPath "$current\resources\app\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json
        if ($old.name -ne 'app-typora' -or $old.version -notmatch '^\d+\.\d+\.\d+$') { throw 'Unrecognized current installation.' }
        $backup = Join-Path $install "backup-v$($old.version)-$id"
        [IO.Directory]::Move($current,$backup)
        Write-Host "Backup: $backup"
    }
    $activated = $false
    try {
        [IO.Directory]::Move($stage,$current)
        $activated = $true
        Confirm-Build $current
        $process = Start-Process -FilePath "$current\AppTypora.exe" -WorkingDirectory $current -PassThru
        if ($process.WaitForExit(3000)) { throw "App exited during startup ($($process.ExitCode))." }
    } catch {
        if ($activated) { [IO.Directory]::Move($current,$stage) }
        if ($backup) { [IO.Directory]::Move($backup,$current) }
        throw
    }
    Write-Host "Started AppTypora v$version from $current"
} finally {
    $mutex.ReleaseMutex()
    $mutex.Dispose()
}

