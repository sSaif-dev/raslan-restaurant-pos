# Raslan Restaurant POS

Restaurant point of sale for dine-in, takeaway, and delivery. The application includes a React interface, ASP.NET Core 8 API, SQL Server database, and a Windows printing agent.

## Local setup

1. Install .NET 8, Node.js, and SQL Server. Provision a local database using the EF Core migrations and configure `ConnectionStrings__STR` before starting the API. Sign-in also requires a provisioned user in that database.
2. Configure private values for `JWT__Key` (at least 32 bytes), `Printing__AgentApiKey`, and `CallerId__IngestApiKey` through environment variables. Supply `Cors__AllowedOrigins__0` if the frontend runs at a different origin.
3. Start the API: `dotnet run --project Server/Server --no-launch-profile --urls http://localhost:5002`.
4. In `client`, run `npm ci` and `npm run dev`. The default origin is `http://localhost:5003`. The API URL defaults to `http://localhost:5002/api` and can be set in a local environment file using `VITE_API_BASE_URL`.
5. For printing, copy `Server/Agent/appsettings.example.json` to `Server/Agent/appsettings.json`. Set `AgentApiKey` to the same private value configured on the API, give the worker a unique ID, and follow [the printing agent guide](Server/Agent/README.md).

Point any optional caller ID integration at your own local API or authorized deployment.
