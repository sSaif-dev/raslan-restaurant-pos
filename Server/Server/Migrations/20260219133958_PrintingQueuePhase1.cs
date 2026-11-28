using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Server.Migrations
{
    /// <inheritdoc />
    public partial class PrintingQueuePhase1 : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Printers",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    Name = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: false),
                    Ip = table.Column<string>(type: "nvarchar(50)", maxLength: 50, nullable: false),
                    Port = table.Column<int>(type: "int", nullable: false, defaultValue: 9100),
                    IsActive = table.Column<bool>(type: "bit", nullable: false, defaultValue: true),
                    Notes = table.Column<string>(type: "nvarchar(max)", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Printers", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "PrintingQueues",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    OrderId = table.Column<int>(type: "int", nullable: true),
                    RequestedById = table.Column<int>(type: "int", nullable: false),
                    PayloadJson = table.Column<string>(type: "nvarchar(max)", nullable: false),
                    Copies = table.Column<int>(type: "int", nullable: false, defaultValue: 1),
                    Tries = table.Column<int>(type: "int", nullable: false, defaultValue: 0),
                    MaxTries = table.Column<int>(type: "int", nullable: false, defaultValue: 3),
                    RequestedAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "GETDATE()"),
                    NextRetryAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "GETDATE()"),
                    PrinterId = table.Column<int>(type: "int", nullable: true),
                    Status = table.Column<int>(type: "int", nullable: false, defaultValue: 1),
                    ErrorMessage = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    ClaimedAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ClaimExpiresAt = table.Column<DateTime>(type: "datetime2", nullable: true),
                    ClaimedBy = table.Column<string>(type: "nvarchar(100)", maxLength: 100, nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrintingQueues", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PrintingQueues_Orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "Orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_PrintingQueues_Printers_PrinterId",
                        column: x => x.PrinterId,
                        principalTable: "Printers",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.SetNull);
                    table.ForeignKey(
                        name: "FK_PrintingQueues_Users_RequestedById",
                        column: x => x.RequestedById,
                        principalTable: "Users",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateTable(
                name: "PrintingAttempts",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    PrintingQueueId = table.Column<int>(type: "int", nullable: false),
                    TryNumber = table.Column<int>(type: "int", nullable: false),
                    IsSuccess = table.Column<bool>(type: "bit", nullable: false),
                    ErrorMessage = table.Column<string>(type: "nvarchar(1000)", maxLength: 1000, nullable: true),
                    CreatedAt = table.Column<DateTime>(type: "datetime2", nullable: false, defaultValueSql: "GETDATE()")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PrintingAttempts", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PrintingAttempts_PrintingQueues_PrintingQueueId",
                        column: x => x.PrintingQueueId,
                        principalTable: "PrintingQueues",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Printers_Ip_Port",
                table: "Printers",
                columns: new[] { "Ip", "Port" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PrintingAttempts_PrintingQueueId",
                table: "PrintingAttempts",
                column: "PrintingQueueId");

            migrationBuilder.CreateIndex(
                name: "IX_PrintingAttempts_PrintingQueueId_TryNumber",
                table: "PrintingAttempts",
                columns: new[] { "PrintingQueueId", "TryNumber" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_PrintingQueues_OrderId",
                table: "PrintingQueues",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_PrintingQueues_PrinterId",
                table: "PrintingQueues",
                column: "PrinterId");

            migrationBuilder.CreateIndex(
                name: "IX_PrintingQueues_RequestedById",
                table: "PrintingQueues",
                column: "RequestedById");

            migrationBuilder.CreateIndex(
                name: "IX_PrintingQueues_Status_NextRetryAt_RequestedAt",
                table: "PrintingQueues",
                columns: new[] { "Status", "NextRetryAt", "RequestedAt" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PrintingAttempts");

            migrationBuilder.DropTable(
                name: "PrintingQueues");

            migrationBuilder.DropTable(
                name: "Printers");
        }
    }
}
