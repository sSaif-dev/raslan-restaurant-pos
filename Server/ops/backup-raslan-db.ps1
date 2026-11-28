param(
    [string]$SqlServer = ".\SQLEXPRESS",
    [string]$Database = "RaslanDB",
    [string]$BackupDirectory = "C:\RaslanBackups"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command sqlcmd -ErrorAction SilentlyContinue)) {
    throw "sqlcmd was not found. Install SQL Server command line tools before running this script."
}

New-Item -ItemType Directory -Force -Path $BackupDirectory | Out-Null

$timestamp = Get-Date -Format "yyyyMMdd-HHmmss"
$backupPath = Join-Path $BackupDirectory "$Database-$timestamp.bak"

sqlcmd -S $SqlServer -E -b -Q "BACKUP DATABASE [$Database] TO DISK = N'$backupPath' WITH INIT, CHECKSUM, STATS = 10"
if ($LASTEXITCODE -ne 0) { throw "Database backup failed with exit code $LASTEXITCODE." }

sqlcmd -S $SqlServer -E -b -Q "RESTORE VERIFYONLY FROM DISK = N'$backupPath' WITH CHECKSUM"
if ($LASTEXITCODE -ne 0) { throw "Backup verification failed with exit code $LASTEXITCODE." }

Write-Host "Backup created and verified: $backupPath"
