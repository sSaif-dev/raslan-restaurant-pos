param(
    [string]$BaseUrl = "http://localhost:5001",
    [string]$SqlServer = ".\SQLEXPRESS",
    [string]$Database = "RaslanDB"
)

$ErrorActionPreference = "Stop"

$apiResult = "Unknown"
try {
    Invoke-WebRequest -Uri "$BaseUrl/swagger/index.html" -UseBasicParsing -TimeoutSec 5 | Out-Null
    $apiResult = "OK"
}
catch {
    $apiResult = "FAILED: $($_.Exception.Message)"
}

$dbResult = "Unknown"
try {
    sqlcmd -S $SqlServer -E -d $Database -Q "SELECT 1" -b | Out-Null
    $dbResult = "OK"
}
catch {
    $dbResult = "FAILED: $($_.Exception.Message)"
}

Write-Host "API: $apiResult"
Write-Host "DB : $dbResult"
