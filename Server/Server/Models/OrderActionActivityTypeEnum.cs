namespace Server.Models;

public enum OrderActionActivityTypeEnum
{
    EditedOrder = 1,
    CancelledOrder = 2,
    AssignedDriver = 3,
    OutForDelivery = 4,
    DeliveredOrder = 5,
    SettledOrder = 6,
    StaffSettledOrder = 7,
    MenuItemCreated = 10,
    MenuItemUpdated = 11,
    MenuItemDeleted = 12,
    UserCreated = 20,
    UserUpdated = 21,
    UserStatusChanged = 22,
    UserDeleted = 23
}
