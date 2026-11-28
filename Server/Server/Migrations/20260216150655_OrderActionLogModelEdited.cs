using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Server.Migrations
{
    /// <inheritdoc />
    public partial class OrderActionLogModelEdited : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_OrderActionLogs_Users_UserId",
                table: "OrderActionLogs");

            migrationBuilder.DropIndex(
                name: "IX_OrderActionLogs_OrderId",
                table: "OrderActionLogs");

            migrationBuilder.RenameColumn(
                name: "UserId",
                table: "OrderActionLogs",
                newName: "ActorUserId");

            migrationBuilder.RenameColumn(
                name: "CancelledAt",
                table: "OrderActionLogs",
                newName: "ActionOccuredAt");

            migrationBuilder.RenameIndex(
                name: "IX_OrderActionLogs_UserId",
                table: "OrderActionLogs",
                newName: "IX_OrderActionLogs_ActorUserId");

            migrationBuilder.AddColumn<int>(
                name: "ActionTypeId",
                table: "OrderActionLogs",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<string>(
                name: "MetadataJson",
                table: "OrderActionLogs",
                type: "nvarchar(max)",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "OrderNumberSnapshot",
                table: "OrderActionLogs",
                type: "nvarchar(30)",
                maxLength: 30,
                nullable: false,
                defaultValue: "");

            migrationBuilder.AddColumn<int>(
                name: "ShiftId",
                table: "OrderActionLogs",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.CreateIndex(
                name: "IX_OrderActionLogs_ActionTypeId_ActionOccuredAt",
                table: "OrderActionLogs",
                columns: new[] { "ActionTypeId", "ActionOccuredAt" });

            migrationBuilder.CreateIndex(
                name: "IX_OrderActionLogs_OrderId",
                table: "OrderActionLogs",
                column: "OrderId");

            migrationBuilder.CreateIndex(
                name: "IX_OrderActionLogs_OrderNumberSnapshot",
                table: "OrderActionLogs",
                column: "OrderNumberSnapshot");

            migrationBuilder.CreateIndex(
                name: "IX_OrderActionLogs_ShiftId_ActionOccuredAt",
                table: "OrderActionLogs",
                columns: new[] { "ShiftId", "ActionOccuredAt" });

            migrationBuilder.AddForeignKey(
                name: "FK_OrderActionLogs_Users_ActorUserId",
                table: "OrderActionLogs",
                column: "ActorUserId",
                principalTable: "Users",
                principalColumn: "Id");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_OrderActionLogs_Users_ActorUserId",
                table: "OrderActionLogs");

            migrationBuilder.DropIndex(
                name: "IX_OrderActionLogs_ActionTypeId_ActionOccuredAt",
                table: "OrderActionLogs");

            migrationBuilder.DropIndex(
                name: "IX_OrderActionLogs_OrderId",
                table: "OrderActionLogs");

            migrationBuilder.DropIndex(
                name: "IX_OrderActionLogs_OrderNumberSnapshot",
                table: "OrderActionLogs");

            migrationBuilder.DropIndex(
                name: "IX_OrderActionLogs_ShiftId_ActionOccuredAt",
                table: "OrderActionLogs");

            migrationBuilder.DropColumn(
                name: "ActionTypeId",
                table: "OrderActionLogs");

            migrationBuilder.DropColumn(
                name: "MetadataJson",
                table: "OrderActionLogs");

            migrationBuilder.DropColumn(
                name: "OrderNumberSnapshot",
                table: "OrderActionLogs");

            migrationBuilder.DropColumn(
                name: "ShiftId",
                table: "OrderActionLogs");

            migrationBuilder.RenameColumn(
                name: "ActorUserId",
                table: "OrderActionLogs",
                newName: "UserId");

            migrationBuilder.RenameColumn(
                name: "ActionOccuredAt",
                table: "OrderActionLogs",
                newName: "CancelledAt");

            migrationBuilder.RenameIndex(
                name: "IX_OrderActionLogs_ActorUserId",
                table: "OrderActionLogs",
                newName: "IX_OrderActionLogs_UserId");

            migrationBuilder.CreateIndex(
                name: "IX_OrderActionLogs_OrderId",
                table: "OrderActionLogs",
                column: "OrderId",
                unique: true);

            migrationBuilder.AddForeignKey(
                name: "FK_OrderActionLogs_Users_UserId",
                table: "OrderActionLogs",
                column: "UserId",
                principalTable: "Users",
                principalColumn: "Id");
        }
    }
}
