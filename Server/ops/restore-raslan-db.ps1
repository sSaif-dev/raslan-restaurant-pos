param(
    [Parameter(Mandatory = $true)]
    [string]$BackupPath,
    [string]$SqlServer = ".\SQLEXPRESS",
    [string]$Database = "RaslanDB"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $BackupPath)) {
    throw "Backup file not found: $BackupPath"
}

if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) {
    throw "sqlcmd was not found. Install SQL Server command line tools before running this script."
}

sqlcmd -S $SqlServer -E -b -Q "ALTER DATABASE [$Database] SET SINGLE_USER WITH ROLLBACK IMMEDIATE"
if ($LASTEXITCODE -ne 0) { throw "Failed to prepare database for restore." }
try {
    sqlcmd -S $SqlServer -E -b -Q "RESTORE DATABASE [$Database] FROM DISK = N'$BackupPath' WITH REPLACE, CHECKSUM, STATS = 10"
    if ($LASTEXITCODE -ne 0) { throw "Database restore failed with exit code $LASTEXITCODE." }
}
finally {
    sqlcmd -S $SqlServer -E -b -Q "ALTER DATABASE [$Database] SET MULTI_USER"
    if ($LASTEXITCODE -ne 0) { Write-Warning "Failed to return database to MULTI_USER mode." }
}

Write-Host "Database restored from: $BackupPath"
