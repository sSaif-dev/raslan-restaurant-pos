# Printing Agent

Windows Service that polls printing jobs and sends them to network thermal printers. Windows Service Control Manager starts it without a user login and can restart it after a process failure.

## Configure

Edit `appsettings.json`:

- `ApiBaseUrl`: Backend base URL.
- `AgentApiKey`: Must match `Server/appsettings.json` -> `Printing:AgentApiKey`.
- `WorkerId`: Unique id for this running agent instance.
- Poll and timeout values as needed.

## Run

Interactive development run:

```powershell
dotnet run --project Agent/Agent.csproj
```

Stop with `Ctrl + C`.

## Publish

Run from the `Server` directory. Deploy the complete output folder because it includes `appsettings.json` and `logo.png`.

```powershell
dotnet publish .\Agent\Agent.csproj -c Release -r win-x64 --self-contained true -p:PublishSingleFile=true -o C:\Raslan\Agent
```

## Install on Windows Server

Remove or disable the old Task Scheduler entry first so that two Agent instances cannot print the same queue. Then open PowerShell as Administrator:

```powershell
$serviceName = "RaslanPrintingAgent"
$exePath = '"C:\Raslan\Agent\Agent.exe"'

New-Service `
    -Name $serviceName `
    -BinaryPathName $exePath `
    -DisplayName "Raslan Printing Agent" `
    -Description "Polls the Raslan printing queue and prints thermal receipts." `
    -StartupType Automatic

sc.exe config $serviceName start= delayed-auto
sc.exe failure $serviceName reset= 86400 actions= restart/5000/restart/15000/restart/60000
sc.exe failureflag $serviceName 1
Start-Service $serviceName
```

`delayed-auto` lets IIS, SQL Server, and the network initialize first. The Agent itself continues retrying when the backend or printer is temporarily unavailable.

## Operate and verify

```powershell
Get-Service RaslanPrintingAgent
Restart-Service RaslanPrintingAgent
Stop-Service RaslanPrintingAgent
Start-Service RaslanPrintingAgent
```

The expected startup state is `Running`, including after a reboot and before any user logs in. Agent messages are available in Event Viewer under **Windows Logs > Application**.

To uninstall:

```powershell
Stop-Service RaslanPrintingAgent
sc.exe delete RaslanPrintingAgent
```

When using a `winspool:` destination, install that Windows printer for the service account or configure the service to run under an account that has access to it. Direct printer IP/port printing does not require an interactive Windows session.
