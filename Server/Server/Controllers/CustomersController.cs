using System.Globalization;
using ClosedXML.Excel;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;

namespace Server.Controllers;

[Route("api/[controller]")]
[ApiController]
[Authorize (Roles = "Admin,SuperAdmin,Cashier,TakeAway,CallCenter")]
public class CustomersController : ControllerBase
{
    protected AppDbContext db;
    protected ICustomersRepo customersRepo;


    public CustomersController(AppDbContext _db, ICustomersRepo _customersRepo)
    {
        db = _db;
        customersRepo = _customersRepo;
    }


    // Get all customers count
    [HttpGet("GetAllCustomersCount")]
    public async Task<IActionResult> GetAllCustomersCount()
    {
        var result = await customersRepo.GetAllCustomersCount();
        return Ok(result);
    }

    [HttpGet("ExportCustomers")]
    [Authorize(Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> ExportCustomers(CancellationToken cancellationToken = default)
    {
        var customers = await db.Customers
            .AsNoTracking()
            .OrderBy(customer => customer.Name)
            .ThenBy(customer => customer.Id)
            .Select(customer => new CustomerExportData
            {
                Name = customer.Name,
                Phone = customer.Phone,
                SecondPhone = customer.SecondPhone,
                Locations = customer.Locations
                    .OrderByDescending(location => location.isMain)
                    .ThenBy(location => location.Id)
                    .Select(location => new CustomerExportLocationData
                    {
                        FullAddress = location.FullAddress,
                        Title = location.Title,
                        Street = location.Street,
                        City = location.City,
                        Home = location.Home,
                        ApartmentNumber = location.ApartmentNumber,
                        Floor = location.Floor,
                        IsMain = location.isMain,
                        DeliveryZoneName = location.DeliveryZone != null
                            ? location.DeliveryZone.Name
                            : string.Empty
                    })
                    .ToList()
            })
            .ToListAsync(cancellationToken);

        using var workbook = new XLWorkbook();
        var worksheet = workbook.Worksheets.Add("العملاء");
        worksheet.RightToLeft = true;

        var headers = new[]
        {
            "الاسم",
            "رقم الهاتف",
            "رقم الهاتف الإضافي",
            "نوع العنوان",
            "العنوان",
            "منطقة التوصيل"
        };

        for (var column = 0; column < headers.Length; column++)
        {
            worksheet.Cell(1, column + 1).Value = headers[column];
        }

        var row = 2;

        foreach (var customer in customers)
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (customer.Locations.Count == 0)
            {
                WriteCustomerExportRow(
                    worksheet,
                    row++,
                    customer.Name,
                    customer.Phone,
                    customer.SecondPhone,
                    string.Empty,
                    string.Empty,
                    string.Empty);
                continue;
            }

            foreach (var location in customer.Locations)
            {
                var addressType = location.IsMain ? "أساسي" : "إضافي";
                if (!string.IsNullOrWhiteSpace(location.Title))
                {
                    addressType = $"{addressType} - {location.Title.Trim()}";
                }

                WriteCustomerExportRow(
                    worksheet,
                    row++,
                    customer.Name,
                    customer.Phone,
                    customer.SecondPhone,
                    addressType,
                    BuildExportAddress(location),
                    location.DeliveryZoneName);
            }
        }

        var lastRow = Math.Max(1, row - 1);
        var exportRange = worksheet.Range(1, 1, lastRow, headers.Length);
        exportRange.SetAutoFilter();
        exportRange.Style.Border.InsideBorder = XLBorderStyleValues.Hair;
        exportRange.Style.Border.OutsideBorder = XLBorderStyleValues.Thin;
        exportRange.Style.Alignment.Vertical = XLAlignmentVerticalValues.Center;

        var headerRange = worksheet.Range(1, 1, 1, headers.Length);
        headerRange.Style.Font.Bold = true;
        headerRange.Style.Font.FontColor = XLColor.White;
        headerRange.Style.Fill.BackgroundColor = XLColor.FromHtml("#F4511E");
        worksheet.Row(1).Height = 24;

        worksheet.Column(1).Width = 28;
        worksheet.Column(2).Width = 18;
        worksheet.Column(3).Width = 18;
        worksheet.Column(4).Width = 22;
        worksheet.Column(5).Width = 60;
        worksheet.Column(6).Width = 25;
        worksheet.Columns(2, 3).Style.NumberFormat.Format = "@";
        worksheet.Columns(1, headers.Length).Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Right;
        worksheet.Columns(1, headers.Length).Style.Alignment.WrapText = true;
        headerRange.Style.Alignment.Horizontal = XLAlignmentHorizontalValues.Center;
        worksheet.SheetView.FreezeRows(1);

        using var stream = new MemoryStream();
        workbook.SaveAs(stream);
        var fileName = $"raslan-customers-{DateTime.Now:yyyyMMdd-HHmmss}.xlsx";
        return File(
            stream.ToArray(),
            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            fileName);
    }



    // Add Customer
    [HttpPost("AddCustomer")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> AddCustomer([FromBody] AddCustomerDto dto)
    {
        try
        {
            if (!ModelState.IsValid)
            {
                return BadRequest(ModelState);
            }

            // Performatized Approved By Visiliki: normalize inputs to avoid duplicate customer identities
            var normalizedName = dto.Name?.Trim();
            var normalizedPhone = PhoneNumberNormalizer.NormalizeEgyptianLocalNumber(dto.PhoneNumber);

            if (string.IsNullOrWhiteSpace(normalizedName))
            {
                return BadRequest("اسم العميل مطلوب.");
            }

            if (!string.IsNullOrWhiteSpace(normalizedPhone))
            {
                var phoneCandidates = PhoneNumberNormalizer
                    .BuildEgyptianLookupCandidates(normalizedPhone)
                    .ToArray();
                var phoneExists = await db.Customers
                    .AsNoTracking()
                    .AnyAsync(c => phoneCandidates.Contains(c.Phone));

                if (phoneExists)
                {
                    return BadRequest("رقم الهاتف مسجل بالفعل لعميل آخر.");
                }
            }

            var isValidDeliveryZone = await db.DeliveryZones.FindAsync(dto.DeliveryZoneId);
            if (isValidDeliveryZone == null)
            {
                return BadRequest("منطقة التوصيل المختارة غير موجودة أو تم حذفها.");
            }


            var newCustomer = new Customer()
            {
                Name = normalizedName,
                Phone = normalizedPhone ?? "",
                Locations = new List<Location>()
                {
                    new Location()
                    {
                        DeliveryZoneId = dto.DeliveryZoneId ,
                        DeliveryZone = isValidDeliveryZone,
                        FullAddress = dto.FullAddress,
                        Title = dto.Title,
                        Street = dto.Street,
                        City = dto.City,
                        Home = dto.Home,
                        Floor = dto.Floor,
                        ApartmentNumber = dto.ApartmentNumber,
                        Notes = dto.Notes,
                        isMain = true
                    }
                }
            };
            await customersRepo.AddEntityMethod(newCustomer);
            await customersRepo.SaveChangesMethod();

            var mainLocationId = newCustomer.Locations
                .OrderByDescending(l => l.isMain)
                .ThenBy(l => l.Id)
                .Select(l => l.Id)
                .FirstOrDefault();

            return Ok(new
            {
                Message = "تمت إضافة العميل بنجاح.",
                CustomerId = newCustomer.Id,
                LocationId = mainLocationId
            });
        }
        catch (DbUpdateException ex) when (IsUniquePhoneViolation(ex))
        {
            return Conflict("رقم الهاتف مسجل بالفعل لعميل آخر.");
        }
        catch (Exception ex)
        {
            return StatusCode(500, "حدث خطأ داخل السيرفر أثناء إضافة العميل. حاول مرة أخرى.");
        }
    }

    // Update Customer
    [HttpPut("UpdateCustomer/{customerId}")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> UpdateCustomer(int customerId, [FromBody] UpdateCustomerDto dto)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        await using var tx = await db.Database.BeginTransactionAsync();

        try
        {
            var customer = await db.Customers
                .FirstOrDefaultAsync(c => c.Id == customerId);

            if (customer == null)
                return NotFound($"Customer with ID {customerId} not found.");

            var zoneExists = await db.DeliveryZones
                .AsNoTracking()
                .AnyAsync(z => z.Id == dto.DeliveryZoneId && z.IsActive);

            if (!zoneExists)
                return BadRequest($"Delivery Zone with ID {dto.DeliveryZoneId} not found or inactive.");

            // Performatized Approved By Visiliki: normalize inputs to avoid duplicate identities
            var normalizedName = dto.Name?.Trim();
            var normalizedPhone = PhoneNumberNormalizer.NormalizeEgyptianLocalNumber(dto.PhoneNumber);

            if (string.IsNullOrWhiteSpace(normalizedName))
                return BadRequest("Customer name is required.");

            customer.Name = normalizedName;

            if (!string.IsNullOrWhiteSpace(normalizedPhone))
            {
                var phoneCandidates = PhoneNumberNormalizer
                    .BuildEgyptianLookupCandidates(normalizedPhone)
                    .ToArray();
                var phoneExists = await db.Customers
                    .AsNoTracking()
                    .AnyAsync(c => phoneCandidates.Contains(c.Phone) && c.Id != customerId);

                if (phoneExists)
                    return BadRequest("Customer phone already exists.");

                customer.Phone = normalizedPhone;
            }

            // Performatized Approved By Visiliki: only update the exact location requested by LocationId.
            var location = await db.Locations
                .FirstOrDefaultAsync(l => l.CustomerId == customerId && l.Id == dto.LocationId);

            if (location == null)
            {
                return NotFound($"Location with ID {dto.LocationId} not found for this customer.");
            }

            location.DeliveryZoneId = dto.DeliveryZoneId;
            location.FullAddress = dto.FullAddress?.Trim();
            location.Title = dto.Title?.Trim();
            location.Street = dto.Street?.Trim();
            location.City = dto.City?.Trim();
            location.Home = dto.Home?.Trim();
            location.Floor = dto.Floor;
            location.ApartmentNumber = dto.ApartmentNumber;
            location.Notes = dto.Notes?.Trim();

            await db.SaveChangesAsync();
            await tx.CommitAsync();

            return Ok("Customer updated successfully.");
        }
        catch (DbUpdateException ex) when (IsUniquePhoneViolation(ex))
        {
            await tx.RollbackAsync();
            return Conflict("Customer phone already exists.");
        }
        catch (Exception ex)
        {
            await tx.RollbackAsync();
            return StatusCode(500, "An error occurred while updating the customer.");
        }
    }

    // Add Temporary Location
    [HttpPost("AddTemporaryLocation")]
    [Authorize(Roles = "Admin,SuperAdmin,CallCenter")]
    public async Task<IActionResult> AddTemporaryLocation([FromBody] AddLocationDto dto)
    {
        if (!ModelState.IsValid)
            return BadRequest(ModelState);

        if (dto.CustomerId <= 0)
            return BadRequest("CustomerId is required.");

        if (dto.DeliveryZoneId <= 0)
            return BadRequest("DeliveryZoneId is required.");

        var customerExists = await db.Customers
            .AsNoTracking()
            .AnyAsync(c => c.Id == dto.CustomerId);

        if (!customerExists)
            return NotFound($"Customer with ID {dto.CustomerId} not found.");

        var zoneExists = await db.DeliveryZones
            .AsNoTracking()
            .AnyAsync(z => z.Id == dto.DeliveryZoneId && z.IsActive);

        if (!zoneExists)
            return BadRequest($"Delivery Zone with ID {dto.DeliveryZoneId} not found or inactive.");

        var location = new Location
        {
            CustomerId = dto.CustomerId,
            DeliveryZoneId = dto.DeliveryZoneId,
            FullAddress = dto.FullAddress?.Trim(),
            Title = dto.Title?.Trim(),
            Street = dto.Street?.Trim(),
            City = dto.City?.Trim(),
            Home = dto.Home?.Trim(),
            Floor = dto.Floor,
            ApartmentNumber = dto.ApartmentNumber,
            Notes = dto.Notes?.Trim(),
            // Performatized Approved By Visiliki: enforce temporary address behavior.
            isMain = false
        };

        await db.Locations.AddAsync(location);
        await db.SaveChangesAsync();

        return Ok(new
        {
            Message = "Temporary location added successfully.",
            LocationId = location.Id
        });
    }

    // ####CustomerManagement Page

    // All customers paginated -- main page
    [HttpGet("GetAllCustomersWithIncludePaginated")]
    public async Task<IActionResult> GetAllCustomersWithIncludePaginated([FromQuery] int skip, [FromQuery] int take)
    {
        var result = await customersRepo.GetAllCustomersForCustomerManagementPagePaginated(skip, take);
        return Ok(result);

    }

    [HttpGet("GetCustomersPage")]
    public async Task<IActionResult> GetCustomersPage(
        [FromQuery] string? search = null,
        [FromQuery] int skip = 0,
        [FromQuery] int take = 10,
        CancellationToken cancellationToken = default)
    {
        var result = await customersRepo.GetCustomersPage(search, skip, take, cancellationToken);
        return Ok(result);
    }

    [HttpGet("GetCustomerWithLocations/{customerId:int}")]
    public async Task<IActionResult> GetCustomerWithLocations(int customerId)
    {
        if (customerId <= 0)
        {
            return BadRequest("Invalid customer id.");
        }

        var customer = await customersRepo.GetCustomerWithLocations(customerId);
        return customer == null ? NotFound("Customer not found.") : Ok(customer);
    }


    

    // When u click show orders of the specific customer
    [HttpGet("GetCustomerOrderHistory/{customerId}")]
    [Authorize (Roles = "Admin,SuperAdmin")]
    public async Task<IActionResult> GetCustomerOrderHistory(int customerId)
    {

        var isValidCustomer = await customersRepo.GetByIdMethod(customerId);
        if (isValidCustomer == null)
        {
            return NotFound($"Customer with ID {customerId} not found.");
        }
        var result = await customersRepo.GetCustomerOrderHistory(customerId);
        return Ok(result);
    }

    private static string BuildExportAddress(CustomerExportLocationData location)
    {
        var parts = new List<string>();
        if (!string.IsNullOrWhiteSpace(location.FullAddress))
        {
            parts.Add(location.FullAddress.Trim());
        }
        else
        {
            if (!string.IsNullOrWhiteSpace(location.City)) parts.Add(location.City.Trim());
            if (!string.IsNullOrWhiteSpace(location.Street)) parts.Add(location.Street.Trim());
            if (!string.IsNullOrWhiteSpace(location.Home)) parts.Add($"منزل {location.Home.Trim()}");
        }

        if (location.Floor.HasValue) parts.Add($"الدور {location.Floor.Value.ToString(CultureInfo.InvariantCulture)}");
        if (location.ApartmentNumber.HasValue) parts.Add($"شقة {location.ApartmentNumber.Value.ToString(CultureInfo.InvariantCulture)}");
        return string.Join(" - ", parts);
    }

    private static bool IsUniquePhoneViolation(DbUpdateException exception)
    {
        return exception.InnerException is Microsoft.Data.SqlClient.SqlException sqlException &&
               sqlException.Number is 2601 or 2627;
    }

    private static void WriteCustomerExportRow(
        IXLWorksheet worksheet,
        int row,
        params string?[] values)
    {
        for (var column = 0; column < values.Length; column++)
        {
            worksheet.Cell(row, column + 1).Value = SanitizeSpreadsheetText(values[column]);
        }
    }

    private static string SanitizeSpreadsheetText(string? value)
    {
        var normalized = (value ?? string.Empty)
            .Replace("\r", " ", StringComparison.Ordinal)
            .Replace("\n", " ", StringComparison.Ordinal)
            .Trim();

        if (normalized.Length > 0 && normalized[0] is '=' or '+' or '-' or '@')
        {
            normalized = $"'{normalized}";
        }

        return normalized;
    }

    private sealed class CustomerExportData
    {
        public string Name { get; set; } = string.Empty;
        public string Phone { get; set; } = string.Empty;
        public string? SecondPhone { get; set; }
        public List<CustomerExportLocationData> Locations { get; set; } = new();
    }

    private sealed class CustomerExportLocationData
    {
        public string? FullAddress { get; set; }
        public string? Title { get; set; }
        public string? Street { get; set; }
        public string? City { get; set; }
        public string? Home { get; set; }
        public int? ApartmentNumber { get; set; }
        public int? Floor { get; set; }
        public bool IsMain { get; set; }
        public string DeliveryZoneName { get; set; } = string.Empty;
    }


}
