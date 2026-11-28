using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;

const string serviceName = "Raslan Printing Agent";

if (args.Length == 3 && args[0].Equals("--preview-receipt", StringComparison.OrdinalIgnoreCase))
{
    var previewPayload = File.ReadAllText(args[1]);
    ThermalReceiptRenderer.SavePreview(previewPayload, args[2]);
    Console.WriteLine($"[Agent] Receipt preview saved to {args[2]}");
    return;
}

var settings = AgentSettings.Load(Path.Combine(AppContext.BaseDirectory, "appsettings.json"));
settings.Validate();

var builder = Host.CreateApplicationBuilder(args);
builder.Services.AddWindowsService(options => options.ServiceName = serviceName);
builder.Services.AddSingleton(settings);
builder.Services.AddHostedService<PrintingAgentWorker>();

await builder.Build().RunAsync();
