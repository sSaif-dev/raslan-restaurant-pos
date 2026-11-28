using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace Server.Hubs;

[Authorize(Roles = "CallCenter")]
public class CallCenterHub : Hub
{
    public const string CallCenterGroup = "callcenter-users";

    public override async Task OnConnectedAsync()
    {
        await Groups.AddToGroupAsync(Context.ConnectionId, CallCenterGroup);
        await base.OnConnectedAsync();
    }

    public override async Task OnDisconnectedAsync(Exception? exception)
    {
        await Groups.RemoveFromGroupAsync(Context.ConnectionId, CallCenterGroup);
        await base.OnDisconnectedAsync(exception);
    }
}
