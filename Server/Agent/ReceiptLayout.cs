using System.Globalization;
using System.Text.Json;

internal enum ReceiptAlignment
{
    Left,
    Center,
    Right
}

internal sealed class ReceiptDocument
{
    public List<ReceiptBlock> Blocks { get; } = new();
}

internal abstract record ReceiptBlock;

internal sealed record ReceiptTextBlock(
    string Text,
    float FontSize,
    bool Bold,
    ReceiptAlignment Alignment,
    int PaddingTop = 2,
    int PaddingBottom = 2) : ReceiptBlock;

internal sealed record ReceiptRuleBlock(int Padding = 6, bool Thick = false) : ReceiptBlock;

internal sealed record ReceiptSectionBlock(string Title) : ReceiptBlock;

internal sealed record ReceiptPairBlock(
    string Label,
    string Value,
    bool BoldValue = false,
    bool Boxed = false,
    float FontSize = 20f) : ReceiptBlock;

internal sealed record ReceiptTableBlock(
    IReadOnlyList<ReceiptColumn> Columns,
    IReadOnlyList<ReceiptTableRow> Rows,
    float FontSize = 18f) : ReceiptBlock;

internal sealed record ReceiptColumn(
    string Header,
    float Width,
    ReceiptAlignment Alignment);

internal sealed record ReceiptTableRow(
    IReadOnlyList<string> Cells,
    bool Bold = false);

internal sealed record ReceiptSpacerBlock(int Height) : ReceiptBlock;

internal sealed record ReceiptLogoBlock(
    int MaxWidth = 190,
    int MaxHeight = 165,
    int PaddingTop = 2,
    int PaddingBottom = 6) : ReceiptBlock;

internal sealed class ReceiptBuilder
{
    private readonly ReceiptDocument document = new();

    public ReceiptBuilder Header(string title, string subtitle, string? prominentText = null)
    {
        document.Blocks.Add(new ReceiptLogoBlock());
        document.Blocks.Add(new ReceiptTextBlock(title, 28f, true, ReceiptAlignment.Center, 4, 0));
        document.Blocks.Add(new ReceiptTextBlock(subtitle, 23f, true, ReceiptAlignment.Center, 0, 3));
        if (!string.IsNullOrWhiteSpace(prominentText))
        {
            document.Blocks.Add(new ReceiptTextBlock(prominentText, 34f, true, ReceiptAlignment.Center, 2, 5));
        }

        document.Blocks.Add(new ReceiptRuleBlock(5));
        return this;
    }

    public ReceiptBuilder Section(string title)
    {
        document.Blocks.Add(new ReceiptSectionBlock(title));
        return this;
    }

    public ReceiptBuilder Pair(
        string label,
        string? value,
        bool boldValue = false,
        bool boxed = false,
        float fontSize = 20f)
    {
        document.Blocks.Add(new ReceiptPairBlock(
            label,
            string.IsNullOrWhiteSpace(value) ? "-" : value,
            boldValue,
            boxed,
            fontSize));
        return this;
    }

    public ReceiptBuilder Text(
        string? text,
        float fontSize = 19f,
        bool bold = false,
        ReceiptAlignment alignment = ReceiptAlignment.Right,
        int paddingTop = 2,
        int paddingBottom = 2)
    {
        if (!string.IsNullOrWhiteSpace(text))
        {
            document.Blocks.Add(new ReceiptTextBlock(
                text.Trim(),
                fontSize,
                bold,
                alignment,
                paddingTop,
                paddingBottom));
        }

        return this;
    }

    public ReceiptBuilder Table(
        IReadOnlyList<ReceiptColumn> columns,
        IReadOnlyList<ReceiptTableRow> rows,
        float fontSize = 18f)
    {
        if (rows.Count > 0)
        {
            document.Blocks.Add(new ReceiptTableBlock(columns, rows, fontSize));
        }

        return this;
    }

    public ReceiptBuilder Rule(bool thick = false)
    {
        document.Blocks.Add(new ReceiptRuleBlock(5, thick));
        return this;
    }

    public ReceiptBuilder Space(int height = 6)
    {
        document.Blocks.Add(new ReceiptSpacerBlock(height));
        return this;
    }

    public ReceiptBuilder Footer(string text)
    {
        document.Blocks.Add(new ReceiptRuleBlock(6));
        document.Blocks.Add(new ReceiptTextBlock(text, 17f, false, ReceiptAlignment.Center, 4, 3));
        document.Blocks.Add(new ReceiptTextBlock(
            "المزلقان القديم - الحوامدية",
            18f,
            true,
            ReceiptAlignment.Center,
            2,
            2));
        document.Blocks.Add(new ReceiptTextBlock(
            "01144697240 - 01035247650",
            19f,
            true,
            ReceiptAlignment.Center,
            2,
            5));
        return this;
    }

    public ReceiptDocument Build() => document;
}

internal static class ReceiptDocumentFactory
{
    private const string RestaurantName = "مطعم رسلان";

    public static ReceiptDocument Create(string payloadJson)
    {
        if (string.IsNullOrWhiteSpace(payloadJson))
        {
            return BuildGeneric(string.Empty);
        }

        try
        {
            using var json = JsonDocument.Parse(payloadJson);
            if (json.RootElement.ValueKind != JsonValueKind.Object)
            {
                return BuildGeneric(payloadJson);
            }

            var root = json.RootElement;
            return GetString(root, "ReceiptType") switch
            {
                "OrderKitchenTicket" => BuildOrder(root, isEdited: false),
                "EditedOrderKitchenTicket" => BuildOrder(root, isEdited: true),
                "DeliveryPreparationTicket" => BuildDeliveryPreparation(root),
                "DeliveryCheckTicket" => BuildDeliveryCheck(root),
                "ShiftClosingTicket" => BuildShiftClosing(root),
                "DriverSettlementTicket" => BuildDriverSettlement(root),
                "StaffSettlementTicket" => BuildStaffSettlement(root),
                "ReportsSummaryTicket" => BuildReports(root),
                _ => BuildGeneric(GetString(root, "PrintableText", payloadJson))
            };
        }
        catch (JsonException)
        {
            return BuildGeneric(payloadJson);
        }
    }

    private static ReceiptDocument BuildOrder(JsonElement root, bool isEdited)
    {
        var orderNumber = GetString(root, "OrderNumber", $"ORD-{GetInt(root, "Id"):0000}");
        var orderTypeId = GetInt(root, "OrderTypeId");
        var customerId = GetNullableInt(root, "CustomerId");
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, isEdited ? "تذكرة طلب معدلة" : "تذكرة طلب", orderNumber)
            .Pair("نوع الطلب", ResolveOrderType(orderTypeId))
            .Pair("التاريخ", FormatDate(GetDateTime(root, "CreatedAt")))
            .Pair("الوقت", FormatTime(GetDateTime(root, "CreatedAt")))
            .Pair("رقم العميل", customerId?.ToString(CultureInfo.InvariantCulture) ?? "-");

        if (orderTypeId == 1)
        {
            builder
                .Section("بيانات العميل")
                .Pair("الاسم", GetString(root, "CustomerName", "-"))
                .Pair("تليفون", GetString(root, "CustomerPhone", "-"))
                .Pair("المنطقة", GetString(root, "DeliveryZoneName", "-"))
                .Pair("العنوان", GetString(root, "DeliveryAddress", "-"));
        }

        builder.Section("الأصناف");
        var itemRows = new List<ReceiptTableRow>();
        foreach (var item in GetArray(root, "Items"))
        {
            var quantity = Math.Max(1, GetInt(item, "Quantity", 1));
            var productName = GetString(item, "ProductName", $"#{GetInt(item, "ProductId")}");
            var unitPrice = GetDecimal(item, "UnitPrice");
            var lineTotal = GetDecimal(item, "LineTotal");
            var detailLines = new List<string> { productName };
            var addOnTotal = 0m;
            var addOnLabels = new List<string>();

            foreach (var addOn in GetArray(item, "AddOns"))
            {
                var addOnPrice = GetDecimal(addOn, "Price");
                addOnTotal += addOnPrice;
                addOnLabels.Add($"{GetString(addOn, "Name", "إضافة")} +{Money(addOnPrice)}");
            }

            if (addOnLabels.Count > 0)
            {
                detailLines.Add("الإضافات: " + string.Join("، ", addOnLabels));
            }

            var notes = GetString(item, "Notes");
            if (!string.IsNullOrWhiteSpace(notes))
            {
                detailLines.Add("ملاحظات: " + notes);
            }

            if (lineTotal == 0m)
            {
                lineTotal = (unitPrice + addOnTotal) * quantity;
            }

            itemRows.Add(new ReceiptTableRow(new[]
            {
                Money(lineTotal),
                string.Join("\n", detailLines),
                quantity.ToString(CultureInfo.InvariantCulture)
            }));
        }

        builder.Table(
            new[]
            {
                new ReceiptColumn("الإجمالي", 0.25f, ReceiptAlignment.Left),
                new ReceiptColumn("الصنف", 0.58f, ReceiptAlignment.Right),
                new ReceiptColumn("الكمية", 0.17f, ReceiptAlignment.Center)
            },
            itemRows,
            18f);

        var orderNotes = GetString(root, "Notes");
        if (!string.IsNullOrWhiteSpace(orderNotes))
        {
            builder.Section("ملاحظات الطلب").Text(orderNotes, 18f);
        }

        var subtotal = GetDecimal(root, "SubTotal");
        var deliveryFee = GetDecimal(root, "DeliveryFee");
        var total = GetDecimal(root, "TotalAmount");
        builder
            .Section("الإجمالي")
            .Pair("بدون توصيل", Money(subtotal))
            .Pair("رسوم التوصيل", Money(deliveryFee))
            .Pair("المطلوب", Money(total), boldValue: true, boxed: true, fontSize: 24f)
            .Footer("شكرا لزيارتكم");

        return builder.Build();
    }

    private static ReceiptDocument BuildDeliveryPreparation(JsonElement root)
    {
        var orderNumber = GetString(root, "OrderNumber", $"ORD-{GetInt(root, "Id"):0000}");
        var createdAt = GetDateTime(root, "CreatedAt");
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, "تذكرة طلب", orderNumber)
            .Text("تحضير", 42f, true, ReceiptAlignment.Center, 0, 6)
            .Pair("نوع الطلب", ResolveOrderType(GetInt(root, "OrderTypeId")), boldValue: true)
            .Pair("التاريخ", FormatDate(createdAt))
            .Pair("الوقت", FormatTime(createdAt))
            .Section("الأصناف");

        var itemRows = BuildPreparationItemRows(root);
        builder.Table(
            new[]
            {
                new ReceiptColumn("الصنف والتفاصيل", 0.78f, ReceiptAlignment.Right),
                new ReceiptColumn("الكمية", 0.22f, ReceiptAlignment.Center)
            },
            itemRows,
            24f);

        var orderNotes = GetString(root, "Notes");
        if (!string.IsNullOrWhiteSpace(orderNotes))
        {
            builder.Section("ملاحظات الطلب").Text(orderNotes, 23f, true);
        }

        builder.Footer("تذكرة التحضير");
        return builder.Build();
    }

    private static ReceiptDocument BuildDeliveryCheck(JsonElement root)
    {
        var orderNumber = GetString(root, "OrderNumber", $"ORD-{GetInt(root, "Id"):0000}");
        var orderTypeId = GetInt(root, "OrderTypeId");
        var createdAt = GetDateTime(root, "CreatedAt");
        var customerId = GetNullableInt(root, "CustomerId");
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, "تذكرة طلب", orderNumber)
            .Text("شيك", 42f, true, ReceiptAlignment.Center, 0, 4)
            .Pair("اسم الطيار", GetString(root, "DriverName", "-"), boldValue: true, boxed: true, fontSize: 27f)
            .Pair("نوع الطلب", ResolveOrderType(orderTypeId))
            .Pair("التاريخ", FormatDate(createdAt))
            .Pair("الوقت", FormatTime(createdAt))
            .Pair("رقم العميل", customerId?.ToString(CultureInfo.InvariantCulture) ?? "-")
            .Section("بيانات العميل")
            .Pair("الاسم", GetString(root, "CustomerName", "-"))
            .Pair("تليفون", GetString(root, "CustomerPhone", "-"))
            .Pair("المنطقة", GetString(root, "DeliveryZoneName", "-"))
            .Pair("العنوان", GetString(root, "DeliveryAddress", "-"))
            .Section("الأصناف");

        var itemRows = BuildPricedItemRows(root);
        builder.Table(
            new[]
            {
                new ReceiptColumn("الإجمالي", 0.25f, ReceiptAlignment.Left),
                new ReceiptColumn("الصنف", 0.58f, ReceiptAlignment.Right),
                new ReceiptColumn("الكمية", 0.17f, ReceiptAlignment.Center)
            },
            itemRows,
            18f);

        var orderNotes = GetString(root, "Notes");
        if (!string.IsNullOrWhiteSpace(orderNotes))
        {
            builder.Section("ملاحظات الطلب").Text(orderNotes, 18f);
        }

        builder
            .Section("الإجمالي")
            .Pair("بدون توصيل", Money(GetDecimal(root, "SubTotal")))
            .Pair("رسوم التوصيل", Money(GetDecimal(root, "DeliveryFee")))
            .Pair("المطلوب", Money(GetDecimal(root, "TotalAmount")), boldValue: true, boxed: true, fontSize: 24f)
            .Footer("شكرا لزيارتكم");

        return builder.Build();
    }

    private static List<ReceiptTableRow> BuildPreparationItemRows(JsonElement root)
    {
        var rows = new List<ReceiptTableRow>();
        foreach (var item in GetArray(root, "Items"))
        {
            var quantity = Math.Max(1, GetInt(item, "Quantity", 1));
            var detailLines = BuildItemDetailLines(item, includeAddOnPrices: false);
            rows.Add(new ReceiptTableRow(new[]
            {
                string.Join("\n", detailLines),
                quantity.ToString(CultureInfo.InvariantCulture)
            }, Bold: true));
        }

        return rows;
    }

    private static List<ReceiptTableRow> BuildPricedItemRows(JsonElement root)
    {
        var rows = new List<ReceiptTableRow>();
        foreach (var item in GetArray(root, "Items"))
        {
            var quantity = Math.Max(1, GetInt(item, "Quantity", 1));
            var unitPrice = GetDecimal(item, "UnitPrice");
            var lineTotal = GetDecimal(item, "LineTotal");
            var addOnTotal = GetArray(item, "AddOns").Sum(addOn => GetDecimal(addOn, "Price"));
            if (lineTotal == 0m)
            {
                lineTotal = (unitPrice + addOnTotal) * quantity;
            }

            rows.Add(new ReceiptTableRow(new[]
            {
                Money(lineTotal),
                string.Join("\n", BuildItemDetailLines(item, includeAddOnPrices: true)),
                quantity.ToString(CultureInfo.InvariantCulture)
            }));
        }

        return rows;
    }

    private static List<string> BuildItemDetailLines(JsonElement item, bool includeAddOnPrices)
    {
        var detailLines = new List<string>
        {
            GetString(item, "ProductName", $"#{GetInt(item, "ProductId")}")
        };
        var addOnLabels = GetArray(item, "AddOns")
            .Select(addOn => includeAddOnPrices
                ? $"{GetString(addOn, "Name", "إضافة")} +{Money(GetDecimal(addOn, "Price"))}"
                : GetString(addOn, "Name", "إضافة"))
            .ToList();
        if (addOnLabels.Count > 0)
        {
            detailLines.Add("الإضافات: " + string.Join("، ", addOnLabels));
        }

        var notes = GetString(item, "Notes");
        if (!string.IsNullOrWhiteSpace(notes))
        {
            detailLines.Add("ملاحظات: " + notes);
        }

        return detailLines;
    }

    private static ReceiptDocument BuildShiftClosing(JsonElement root)
    {
        var header = GetObject(root, "Header");
        var totals = GetObject(root, "Totals");
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, "تقرير إغلاق وردية")
            .Pair("رقم الوردية", GetInt(header, "ShiftNumber", GetInt(header, "ShiftId")).ToString(CultureInfo.InvariantCulture))
            .Pair("تاريخ الفتح", FormatDate(GetDateTime(header, "OpenedAt")))
            .Pair("وقت الفتح", FormatTime(GetDateTime(header, "OpenedAt")))
            .Pair("تاريخ الإغلاق", FormatDate(GetDateTime(header, "ClosedAt")))
            .Pair("وقت الإغلاق", FormatTime(GetDateTime(header, "ClosedAt")))
            .Pair("فتح بواسطة", GetString(header, "OpenedBy", "-"))
            .Pair("أغلق بواسطة", GetString(header, "ClosedBy", "-"))
            .Section("الملخص العام")
            .Pair("إجمالي الطلبات", GetInt(totals, "TotalOrdersCount").ToString(CultureInfo.InvariantCulture))
            .Pair("طلبات ملغاة", GetInt(totals, "CancelledOrdersCount").ToString(CultureInfo.InvariantCulture))
            .Pair("طلبات مالية", GetInt(totals, "FinancialOrdersCount").ToString(CultureInfo.InvariantCulture));

        var breakdown = GetArray(root, "OrderTypeBreakdown").ToList();
        if (breakdown.Count > 0)
        {
            builder.Section("حسب نوع الطلب");
            foreach (var row in breakdown)
            {
                builder
                    .Text(ResolveOrderType(GetInt(row, "OrderTypeId"), GetString(row, "OrderTypeName")), 23f, true, ReceiptAlignment.Center, 5, 3)
                    .Pair("عدد الطلبات", GetInt(row, "OrdersCount").ToString(CultureInfo.InvariantCulture))
                    .Pair("الملغاة", GetInt(row, "CancelledOrdersCount").ToString(CultureInfo.InvariantCulture))
                    .Pair("المالية", GetInt(row, "FinancialOrdersCount").ToString(CultureInfo.InvariantCulture))
                    .Pair("بدون توصيل", Money(GetDecimal(row, "TotalWithoutDelivery")))
                    .Pair("رسوم التوصيل", Money(GetDecimal(row, "TotalDeliveryFees")))
                    .Pair("مع التوصيل", Money(GetDecimal(row, "TotalWithDelivery")), boldValue: true)
                    .Rule();
            }
        }

        if (GetBool(root, "IncludeDriverPerformance"))
        {
            var driverRows = GetArray(root, "Drivers")
                .Select(driver => new ReceiptTableRow(new[]
                {
                    Money(GetDecimal(driver, "TotalWithDelivery")),
                    GetInt(driver, "DeliveredOrdersCount").ToString(CultureInfo.InvariantCulture),
                    GetString(driver, "DriverName", "-")
                }))
                .ToList();
            builder.Section("أداء الطيارين").Table(
                new[]
                {
                    new ReceiptColumn("الإجمالي", 0.32f, ReceiptAlignment.Left),
                    new ReceiptColumn("طلبات", 0.20f, ReceiptAlignment.Center),
                    new ReceiptColumn("الطيار", 0.48f, ReceiptAlignment.Right)
                },
                driverRows,
                17f);
        }

        var includeOrderDetails = GetBool(root, "IncludeOrderDetails", defaultValue: true);
        if (includeOrderDetails)
        {
            var activeOrderRows = GetArray(root, "Orders")
                .Select(order => new ReceiptTableRow(new[]
                {
                    Money(GetDecimal(order, "AmountWithDelivery")),
                    Money(GetDecimal(order, "DeliveryFee")),
                    ResolveOrderType(0, GetString(order, "OrderTypeName", "-")),
                    GetString(order, "OrderNumber", "-")
                }))
                .ToList();
            if (activeOrderRows.Count > 0)
            {
                builder.Section($"الطلبات المحتسبة ({activeOrderRows.Count})").Table(
                    new[]
                    {
                        new ReceiptColumn("الإجمالي", 0.25f, ReceiptAlignment.Left),
                        new ReceiptColumn("التوصيل", 0.22f, ReceiptAlignment.Left),
                        new ReceiptColumn("النوع", 0.23f, ReceiptAlignment.Center),
                        new ReceiptColumn("الطلب", 0.30f, ReceiptAlignment.Right)
                    },
                    activeOrderRows,
                    16f);
            }
        }

        builder
            .Section("إجماليات الوردية")
            .Pair("القيمة بدون توصيل", Money(GetDecimal(totals, "TotalWithoutDelivery")))
            .Pair("رسوم التوصيل", Money(GetDecimal(totals, "TotalDeliveryFees")))
            .Pair("القيمة مع التوصيل", Money(GetDecimal(totals, "TotalWithDelivery")), boldValue: true, boxed: true, fontSize: 23f);

        if (includeOrderDetails)
        {
            var cancelledRows = GetArray(root, "CancelledOrders")
                .Select(order => new ReceiptTableRow(new[]
                {
                    Money(GetDecimal(order, "AmountWithDelivery")),
                    ResolveOrderType(0, GetString(order, "OrderTypeName", "-")),
                    GetString(order, "OrderNumber", "-")
                }))
                .ToList();
            builder.Section($"الطلبات الملغاة ({cancelledRows.Count})");
            if (cancelledRows.Count == 0)
            {
                builder.Text("لا توجد طلبات ملغاة.", 18f, false, ReceiptAlignment.Center);
            }
            else
            {
                builder.Table(
                    new[]
                    {
                        new ReceiptColumn("الإجمالي", 0.30f, ReceiptAlignment.Left),
                        new ReceiptColumn("النوع", 0.30f, ReceiptAlignment.Center),
                        new ReceiptColumn("الطلب", 0.40f, ReceiptAlignment.Right)
                    },
                    cancelledRows,
                    17f);
            }
        }

        builder.Footer("الطلبات الملغاة مستبعدة من الإجماليات المالية");
        return builder.Build();
    }

    private static ReceiptDocument BuildDriverSettlement(JsonElement root)
    {
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, "تصفية حساب طيار")
            .Pair("رقم التصفية", GetInt(root, "SettlementId").ToString(CultureInfo.InvariantCulture))
            .Pair("الاسم", GetString(root, "DriverName", "-"), boldValue: true, fontSize: 24f)
            .Pair("المسؤول", GetString(root, "SettledBy", "-"))
            .Pair("تاريخ التصفية", FormatDate(GetDateTime(root, "SettledAt")))
            .Pair("وقت التصفية", FormatTime(GetDateTime(root, "SettledAt")))
            .Pair("عدد الطلبات", GetInt(root, "OrderCount").ToString(CultureInfo.InvariantCulture))
            .Pair("بدون توصيل", Money(GetDecimal(root, "TotalAmountWithoutDelivery")))
            .Pair("شامل التوصيل", Money(GetDecimal(root, "TotalAmountWithDelivery")))
            .Section("المبلغ المطلوب من الطيار")
            .Pair("المطلوب", Money(GetDecimal(root, "TotalAmountWithoutDelivery")), boldValue: true, boxed: true, fontSize: 25f);

        var orderRows = GetArray(root, "Orders")
            .Select(order => new ReceiptTableRow(new[]
            {
                GetDecimal(order, "AmountWithDelivery").ToString("0.00", CultureInfo.InvariantCulture),
                GetDecimal(order, "DeliveryFee").ToString("0.00", CultureInfo.InvariantCulture),
                GetDecimal(order, "AmountWithoutDelivery").ToString("0.00", CultureInfo.InvariantCulture),
                GetString(order, "CustomerName", "-"),
                GetString(order, "OrderNumber", "-")
            }))
            .ToList();

        builder.Section("تفاصيل الطلبات").Table(
            new[]
            {
                new ReceiptColumn("مع التوصيل", 0.18f, ReceiptAlignment.Left),
                new ReceiptColumn("رسوم التوصيل", 0.16f, ReceiptAlignment.Left),
                new ReceiptColumn("بدون توصيل", 0.18f, ReceiptAlignment.Left),
                new ReceiptColumn("الاسم", 0.28f, ReceiptAlignment.Right),
                new ReceiptColumn("رقم الطلب", 0.20f, ReceiptAlignment.Right)
            },
            orderRows,
            14f);

        builder
            .Section("الملخص")
            .Pair("شامل التوصيل", Money(GetDecimal(root, "TotalAmountWithDelivery")))
            .Pair("إجمالي التوصيل", Money(GetDecimal(root, "TotalDeliveryFees")))
            .Pair("المطلوب من الطيار", Money(GetDecimal(root, "TotalAmountWithoutDelivery")), boldValue: true, boxed: true, fontSize: 24f)
            .Footer("تم الإنشاء بواسطة نظام مطعم رسلان");
        return builder.Build();
    }

    private static ReceiptDocument BuildStaffSettlement(JsonElement root)
    {
        var orderType = ResolveOrderType(
            GetInt(root, "OrderTypeId"),
            GetString(root, "OrderTypeName", "-"));
        var settledAt = GetDateTime(root, "SettledAt");
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, $"تصفية حساب {orderType}")
            .Pair("رقم العملية", GetString(root, "SettlementReference", "-"), fontSize: 16f)
            .Pair("رقم الوردية", GetInt(root, "ShiftNumber").ToString(CultureInfo.InvariantCulture))
            .Pair("الموظف", GetString(root, "Username", "-"), boldValue: true, fontSize: 24f)
            .Pair("نوع الطلب", orderType)
            .Pair("المسؤول", GetString(root, "SettledBy", "-"))
            .Pair("تاريخ التصفية", FormatDate(settledAt))
            .Pair("وقت التصفية", FormatTime(settledAt))
            .Section("الملخص")
            .Pair("عدد الطلبات", GetInt(root, "OrderCount").ToString(CultureInfo.InvariantCulture), boldValue: true)
            .Pair("المبلغ المطلوب", Money(GetDecimal(root, "TotalAmount")), boldValue: true, boxed: true, fontSize: 25f)
            .Footer("تمت تصفية الحساب بواسطة نظام مطعم رسلان");

        return builder.Build();
    }

    private static ReceiptDocument BuildReports(JsonElement root)
    {
        var builder = new ReceiptBuilder()
            .Header(RestaurantName, "ملخص التقارير")
            .Pair("تاريخ الطباعة", FormatDate(GetDateTime(root, "GeneratedAt")))
            .Pair("وقت الطباعة", FormatTime(GetDateTime(root, "GeneratedAt")))
            .Pair("الفترة", GetString(root, "TimeFilterLabel", "-"))
            .Pair("عدد التقارير", GetInt(root, "SelectedReportsCount").ToString(CultureInfo.InvariantCulture));

        var lines = NormalizeLines(GetString(root, "PrintableText"));
        var startIndex = lines.FindIndex(line => line.StartsWith("عدد التقارير المختارة:", StringComparison.Ordinal));
        startIndex = startIndex >= 0 ? startIndex + 1 : 0;

        for (var index = startIndex; index < lines.Count; index++)
        {
            var line = TranslateKnownLabels(lines[index].Trim());
            if (string.IsNullOrWhiteSpace(line) || IsRule(line) ||
                line is "مطعم رسلان" or "إيصال ملخص التقارير" or "RASLAN" or "رسلان" ||
                line.StartsWith("تم الإنشاء بواسطة", StringComparison.Ordinal))
            {
                continue;
            }

            var previousIsRule = index > 0 && IsRule(lines[index - 1].Trim());
            var nextIsRule = index + 1 < lines.Count && IsRule(lines[index + 1].Trim());
            if (previousIsRule && nextIsRule)
            {
                builder.Section(line);
                continue;
            }

            if (line.Contains('|'))
            {
                var cells = line.Split('|', StringSplitOptions.TrimEntries | StringSplitOptions.RemoveEmptyEntries);
                var columns = cells
                    .Select((_, cellIndex) => new ReceiptColumn(
                        string.Empty,
                        1f / cells.Length,
                        cellIndex == cells.Length - 1 ? ReceiptAlignment.Right : ReceiptAlignment.Center))
                    .ToArray();
                builder.Table(
                    columns,
                    new[] { new ReceiptTableRow(cells.Reverse().ToArray()) },
                    15f);
                continue;
            }

            var colonIndex = line.IndexOf(':');
            if (colonIndex > 0)
            {
                builder.Pair(line[..colonIndex].Trim(), line[(colonIndex + 1)..].Trim(), fontSize: 18f);
            }
            else
            {
                builder.Text(line, 17f, false, ReceiptAlignment.Right);
            }
        }

        builder.Footer("تم الإنشاء بواسطة نظام مطعم رسلان");
        return builder.Build();
    }

    private static ReceiptDocument BuildGeneric(string printableText)
    {
        var builder = new ReceiptBuilder().Header(RestaurantName, "إيصال");
        foreach (var rawLine in NormalizeLines(printableText))
        {
            var line = rawLine.Trim();
            if (string.IsNullOrWhiteSpace(line) || IsRule(line) || line is "RASLAN" or "رسلان" or "مطعم رسلان")
            {
                continue;
            }

            var colonIndex = line.IndexOf(':');
            if (colonIndex > 0)
            {
                builder.Pair(line[..colonIndex].Trim(), line[(colonIndex + 1)..].Trim(), fontSize: 18f);
            }
            else
            {
                builder.Text(line, 18f);
            }
        }

        return builder.Footer("مطعم رسلان").Build();
    }

    private static List<string> NormalizeLines(string text)
    {
        return (text ?? string.Empty)
            .Replace("\r\n", "\n", StringComparison.Ordinal)
            .Replace('\r', '\n')
            .Split('\n')
            .ToList();
    }

    private static bool IsRule(string value)
    {
        return value.Length >= 3 && value.All(character => character is '-' or '=');
    }

    private static string ResolveOrderType(int orderTypeId, string? fallback = null)
    {
        return orderTypeId switch
        {
            1 => "دليفري",
            2 => "تيك أواي",
            3 => "صالة",
            _ => fallback switch
            {
                "Delivery" => "دليفري",
                "TakeAway" => "تيك أواي",
                "DineIn" => "صالة",
                _ => string.IsNullOrWhiteSpace(fallback) ? "غير معروف" : fallback
            }
        };
    }

    private static string TranslateKnownLabels(string value)
    {
        return value
            .Replace("TakeAway", "تيك أواي", StringComparison.OrdinalIgnoreCase)
            .Replace("DineIn", "صالة", StringComparison.OrdinalIgnoreCase)
            .Replace("Delivery", "دليفري", StringComparison.OrdinalIgnoreCase);
    }

    private static string Money(decimal amount)
    {
        return amount.ToString("0.00", CultureInfo.InvariantCulture) + " EGP";
    }

    private static string FormatDate(DateTime? value)
    {
        return value.HasValue ? value.Value.ToString("d-MM-yyyy", CultureInfo.InvariantCulture) : "-";
    }

    private static string FormatTime(DateTime? value)
    {
        return value.HasValue
            ? value.Value.ToString("h:mm tt", CultureInfo.InvariantCulture).ToLowerInvariant()
            : "-";
    }

    private static JsonElement GetObject(JsonElement element, string name)
    {
        return TryGetProperty(element, name, out var value) && value.ValueKind == JsonValueKind.Object
            ? value
            : default;
    }

    private static IEnumerable<JsonElement> GetArray(JsonElement element, string name)
    {
        return TryGetProperty(element, name, out var value) && value.ValueKind == JsonValueKind.Array
            ? value.EnumerateArray()
            : Enumerable.Empty<JsonElement>();
    }

    private static string GetString(JsonElement element, string name, string fallback = "")
    {
        if (!TryGetProperty(element, name, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return fallback;
        }

        return value.ValueKind == JsonValueKind.String
            ? value.GetString() ?? fallback
            : value.ToString();
    }

    private static int GetInt(JsonElement element, string name, int fallback = 0)
    {
        if (!TryGetProperty(element, name, out var value)) return fallback;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetInt32(out var number)) return number;
        return int.TryParse(value.ToString(), NumberStyles.Integer, CultureInfo.InvariantCulture, out number)
            ? number
            : fallback;
    }

    private static int? GetNullableInt(JsonElement element, string name)
    {
        if (!TryGetProperty(element, name, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return null;
        }

        return GetInt(element, name);
    }

    private static decimal GetDecimal(JsonElement element, string name)
    {
        if (!TryGetProperty(element, name, out var value)) return 0m;
        if (value.ValueKind == JsonValueKind.Number && value.TryGetDecimal(out var number)) return number;
        return decimal.TryParse(value.ToString(), NumberStyles.Number, CultureInfo.InvariantCulture, out number)
            ? number
            : 0m;
    }

    private static bool GetBool(JsonElement element, string name, bool defaultValue = false)
    {
        if (!TryGetProperty(element, name, out var value)) return defaultValue;
        if (value.ValueKind is JsonValueKind.True or JsonValueKind.False) return value.GetBoolean();
        return bool.TryParse(value.ToString(), out var result) ? result : defaultValue;
    }

    private static DateTime? GetDateTime(JsonElement element, string name)
    {
        if (!TryGetProperty(element, name, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined)
        {
            return null;
        }

        if (value.ValueKind == JsonValueKind.String && value.TryGetDateTime(out var dateTime))
        {
            return dateTime;
        }

        return DateTime.TryParse(value.ToString(), CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out dateTime)
            ? dateTime
            : null;
    }

    private static bool TryGetProperty(JsonElement element, string name, out JsonElement value)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            if (element.TryGetProperty(name, out value)) return true;
            foreach (var property in element.EnumerateObject())
            {
                if (property.Name.Equals(name, StringComparison.OrdinalIgnoreCase))
                {
                    value = property.Value;
                    return true;
                }
            }
        }

        value = default;
        return false;
    }
}
