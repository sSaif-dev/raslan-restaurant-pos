using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace Server.Migrations
{
    /// <inheritdoc />
    public partial class SeedLookupData : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.Sql(
                """
                SET IDENTITY_INSERT [DriverStatuses] ON;
                MERGE [DriverStatuses] AS target
                USING (VALUES
                    (1, N'Available'),
                    (2, N'Busy'),
                    (3, N'Inactive')
                ) AS source ([Id], [Name])
                ON target.[Id] = source.[Id]
                WHEN MATCHED THEN
                    UPDATE SET [Name] = source.[Name]
                WHEN NOT MATCHED BY TARGET THEN
                    INSERT ([Id], [Name]) VALUES (source.[Id], source.[Name]);
                SET IDENTITY_INSERT [DriverStatuses] OFF;
                """);

            migrationBuilder.Sql(
                """
                SET IDENTITY_INSERT [OrderStatuses] ON;
                MERGE [OrderStatuses] AS target
                USING (VALUES
                    (1, N'Pending'),
                    (2, N'Assigned'),
                    (3, N'OutForDelivery'),
                    (4, N'Delivered'),
                    (5, N'Cancelled')
                ) AS source ([Id], [Name])
                ON target.[Id] = source.[Id]
                WHEN MATCHED THEN
                    UPDATE SET [Name] = source.[Name]
                WHEN NOT MATCHED BY TARGET THEN
                    INSERT ([Id], [Name]) VALUES (source.[Id], source.[Name]);
                SET IDENTITY_INSERT [OrderStatuses] OFF;
                """);

            migrationBuilder.Sql(
                """
                SET IDENTITY_INSERT [OrderTypes] ON;
                MERGE [OrderTypes] AS target
                USING (VALUES
                    (1, N'Delivery'),
                    (2, N'TakeAway'),
                    (3, N'DineIn')
                ) AS source ([Id], [Name])
                ON target.[Id] = source.[Id]
                WHEN MATCHED THEN
                    UPDATE SET [Name] = source.[Name]
                WHEN NOT MATCHED BY TARGET THEN
                    INSERT ([Id], [Name]) VALUES (source.[Id], source.[Name]);
                SET IDENTITY_INSERT [OrderTypes] OFF;
                """);

            migrationBuilder.Sql(
                """
                SET IDENTITY_INSERT [Roles] ON;
                MERGE [Roles] AS target
                USING (VALUES
                    (1, N'SuperAdmin'),
                    (2, N'Admin'),
                    (3, N'Cashier'),
                    (4, N'CallCenter')
                ) AS source ([Id], [Name])
                ON target.[Id] = source.[Id]
                WHEN MATCHED THEN
                    UPDATE SET [Name] = source.[Name]
                WHEN NOT MATCHED BY TARGET THEN
                    INSERT ([Id], [Name]) VALUES (source.[Id], source.[Name]);
                SET IDENTITY_INSERT [Roles] OFF;
                """);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DeleteData(
                table: "DriverStatuses",
                keyColumn: "Id",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "DriverStatuses",
                keyColumn: "Id",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "DriverStatuses",
                keyColumn: "Id",
                keyValue: 3);

            migrationBuilder.DeleteData(
                table: "OrderStatuses",
                keyColumn: "Id",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "OrderStatuses",
                keyColumn: "Id",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "OrderStatuses",
                keyColumn: "Id",
                keyValue: 3);

            migrationBuilder.DeleteData(
                table: "OrderStatuses",
                keyColumn: "Id",
                keyValue: 4);

            migrationBuilder.DeleteData(
                table: "OrderStatuses",
                keyColumn: "Id",
                keyValue: 5);

            migrationBuilder.DeleteData(
                table: "OrderTypes",
                keyColumn: "Id",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "OrderTypes",
                keyColumn: "Id",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "OrderTypes",
                keyColumn: "Id",
                keyValue: 3);

            migrationBuilder.DeleteData(
                table: "Roles",
                keyColumn: "Id",
                keyValue: 1);

            migrationBuilder.DeleteData(
                table: "Roles",
                keyColumn: "Id",
                keyValue: 2);

            migrationBuilder.DeleteData(
                table: "Roles",
                keyColumn: "Id",
                keyValue: 3);

            migrationBuilder.DeleteData(
                table: "Roles",
                keyColumn: "Id",
                keyValue: 4);
        }
    }
}
