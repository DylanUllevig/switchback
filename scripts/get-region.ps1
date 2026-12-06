<#
  Switchback: make an offline basemap file for a region.

  Downloads the official pmtiles tool (once), finds the newest Protomaps daily
  OpenStreetMap build, and cuts out just your bounding box. Then load the
  resulting .pmtiles file in Switchback > Setup & data > Basemap region files.

  Example (Switchback builds this command for you):
    powershell -ExecutionPolicy Bypass -File .\get-region.ps1 -Name UT-CO-z13 -Bbox "-114.05,36.99,-102.04,42.0" -MaxZoom 13

  Data: OpenStreetMap contributors (ODbL), packaged by Protomaps.
#>
param(
  [string]$Name = "region",
  [Parameter(Mandatory = $true)][string]$Bbox,
  [ValidateRange(6, 15)][int]$MaxZoom = 13
)
$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"   # makes Invoke-WebRequest much faster
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
if (-not $here) { $here = (Get-Location).Path }
$exe = Join-Path $here "pmtiles.exe"

if ($Bbox -notmatch '^\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?\s*$') {
  throw "Bbox must look like: west,south,east,north  (e.g. -114.05,36.99,-102.04,42.0)"
}

# 1. Get the pmtiles tool from its official GitHub releases (one time)
if (-not (Test-Path $exe)) {
  Write-Host "Downloading the pmtiles tool from github.com/protomaps/go-pmtiles ..." -ForegroundColor Yellow
  $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/protomaps/go-pmtiles/releases/latest" -Headers @{ "User-Agent" = "switchback-region-script" }
  $arch = if ($env:PROCESSOR_ARCHITECTURE -eq "ARM64") { "arm64" } else { "x86_64" }
  $asset = $rel.assets | Where-Object { $_.name -match "Windows_$arch\.zip$" } | Select-Object -First 1
  if (-not $asset) { throw "Couldn't find a Windows build of pmtiles in the latest release. Download it manually from https://github.com/protomaps/go-pmtiles/releases and put pmtiles.exe next to this script." }
  $zip = Join-Path $env:TEMP $asset.name
  Invoke-WebRequest -Uri $asset.browser_download_url -OutFile $zip
  $tmp = Join-Path $env:TEMP "pmtiles-extract"
  if (Test-Path $tmp) { Remove-Item $tmp -Recurse -Force }
  Expand-Archive -Path $zip -DestinationPath $tmp
  Copy-Item (Get-ChildItem $tmp -Recurse -Filter "pmtiles.exe" | Select-Object -First 1).FullName $exe
  Write-Host "  pmtiles $($rel.tag_name) installed next to this script." -ForegroundColor Green
}

# 2. Find the newest daily build (they're published nightly; older ones are deleted after about a week)
$src = $null
for ($i = 0; $i -lt 10; $i++) {
  $d = (Get-Date).ToUniversalTime().AddDays(-$i).ToString("yyyyMMdd")
  $u = "https://build.protomaps.com/$d.pmtiles"
  try {
    $r = Invoke-WebRequest -Uri $u -Method Head -UseBasicParsing
    if ($r.StatusCode -eq 200) { $src = $u; break }
  } catch { }
}
if (-not $src) { throw "Couldn't find a recent build at build.protomaps.com. Check https://maps.protomaps.com/builds/ and rerun later." }
Write-Host "Using world build: $src" -ForegroundColor Yellow

# 3. Preview the size if this pmtiles version supports --dry-run, then extract
$out = Join-Path $here "$Name.pmtiles"
try {
  Write-Host "Estimating size ..."
  & $exe extract $src $out "--bbox=$Bbox" "--maxzoom=$MaxZoom" --dry-run
} catch { }
$go = Read-Host "Download this region now? (y/n)"
if ($go -notmatch '^[yY]') { Write-Host "Cancelled."; exit 0 }

& $exe extract $src $out "--bbox=$Bbox" "--maxzoom=$MaxZoom" --download-threads=4
if ($LASTEXITCODE -ne 0) { throw "pmtiles extract failed (exit $LASTEXITCODE). Run the same command again to retry." }
$mb = [math]::Round((Get-Item $out).Length / 1MB)
Write-Host ""
Write-Host "Done: $out ($mb MB)" -ForegroundColor Green
Write-Host "Now open Switchback > Setup & data > Basemap region files > Load .pmtiles file."
