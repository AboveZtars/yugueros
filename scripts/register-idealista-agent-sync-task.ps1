param(
  [string]$TaskName = "CRM Idealista Agent Sync",
  [string]$At = "08:00",
  [string]$ProjectRoot = "",
  [switch]$DryRun,
  [switch]$NoWordpressValidation
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
  $ProjectRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
} else {
  $ProjectRoot = Resolve-Path $ProjectRoot
}

$node = (Get-Command node -ErrorAction Stop).Source
$script = Join-Path $ProjectRoot "scripts\sync-idealista-agent-properties.mjs"

if (-not (Test-Path -LiteralPath $script)) {
  throw "Sync script not found: $script"
}

$arguments = @("--experimental-strip-types", "`"$script`"")
if ($DryRun) {
  $arguments += "--dry-run"
}
if ($NoWordpressValidation) {
  $arguments += "--no-wordpress-validation"
}

$action = New-ScheduledTaskAction -Execute $node -Argument ($arguments -join " ") -WorkingDirectory $ProjectRoot
$trigger = New-ScheduledTaskTrigger -Daily -At $At
$settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 2)

Register-ScheduledTask `
  -TaskName $TaskName `
  -Action $action `
  -Trigger $trigger `
  -Settings $settings `
  -Description "Checks Jose Antonio Yugueros Idealista listings and syncs missing properties to SQLite and WordPress." `
  -Force | Out-Null

Write-Host "Registered scheduled task '$TaskName' to run daily at $At."
