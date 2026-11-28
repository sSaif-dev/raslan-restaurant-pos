using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Server.Migrations
{
    /// <inheritdoc />
    public partial class AddShiftNumberToShift : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ShiftNumber",
                table: "Shifts",
                type: "int",
                nullable: true);

            migrationBuilder.Sql("""
                UPDATE [Shifts]
                SET [ShiftNumber] = [Id]
                WHERE [ShiftNumber] IS NULL;
                """);

            migrationBuilder.AlterColumn<int>(
                name: "ShiftNumber",
                table: "Shifts",
                type: "int",
                nullable: false,
                oldClrType: typeof(int),
                oldType: "int",
                oldNullable: true);

            migrationBuilder.CreateIndex(
                name: "IX_Shifts_ShiftNumber",
                table: "Shifts",
                column: "ShiftNumber",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropIndex(
                name: "IX_Shifts_ShiftNumber",
                table: "Shifts");

            migrationBuilder.DropColumn(
                name: "ShiftNumber",
                table: "Shifts");
        }
    }
}
