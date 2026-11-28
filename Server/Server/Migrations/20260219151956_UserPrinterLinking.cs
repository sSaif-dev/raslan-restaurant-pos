using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Server.Migrations
{
    /// <inheritdoc />
    public partial class UserPrinterLinking : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "PrinterId",
                table: "Users",
                type: "int",
                nullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Users_PrinterId",
                table: "Users",
                column: "PrinterId");

            migrationBuilder.AddForeignKey(
                name: "FK_Users_Printers_PrinterId",
                table: "Users",
                column: "PrinterId",
                principalTable: "Printers",
                principalColumn: "Id",
                onDelete: ReferentialAction.SetNull);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropForeignKey(
                name: "FK_Users_Printers_PrinterId",
                table: "Users");

            migrationBuilder.DropIndex(
                name: "IX_Users_PrinterId",
                table: "Users");

            migrationBuilder.DropColumn(
                name: "PrinterId",
                table: "Users");
        }
    }
}
