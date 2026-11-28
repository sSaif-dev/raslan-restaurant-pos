using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Drawing.Text;
using System.Runtime.InteropServices;

internal static class ThermalReceiptRenderer
{
    // X-Printer XP-80T: 72 mm printable area at 203 DPI.
    private const int PaperWidthDots = 576;
    private const int HorizontalMarginDots = 14;
    private const int VerticalMarginDots = 10;
    private const int RasterBandHeight = 192;
    private const float FontScale = 1.25f;
    private const byte PostReceiptFeedLines = 5;

    public static byte[] Render(string payloadJson)
    {
        using var bitmap = CreateBitmap(payloadJson);
        return ConvertToEscPos(bitmap);
    }

    public static void SavePreview(string payloadJson, string outputPath)
    {
        using var bitmap = CreateBitmap(payloadJson);
        bitmap.Save(outputPath, ImageFormat.Png);
    }

    private static Bitmap CreateBitmap(string payloadJson)
    {
        var document = ReceiptDocumentFactory.Create(payloadJson);
        using var measuringBitmap = new Bitmap(1, 1, PixelFormat.Format24bppRgb);
        measuringBitmap.SetResolution(203, 203);
        using var measuringGraphics = Graphics.FromImage(measuringBitmap);
        ConfigureGraphics(measuringGraphics);
        using var fonts = new FontCache();
        using var logo = LoadLogo();

        var contentWidth = PaperWidthDots - (HorizontalMarginDots * 2);
        var layouts = document.Blocks
            .Select(block => new BlockLayout(block, MeasureBlock(measuringGraphics, fonts, logo, block, contentWidth)))
            .ToList();
        var receiptHeight = Math.Max(
            1,
            VerticalMarginDots * 2 + layouts.Sum(layout => layout.Height));

        var bitmap = new Bitmap(PaperWidthDots, receiptHeight, PixelFormat.Format24bppRgb);
        bitmap.SetResolution(203, 203);
        using var graphics = Graphics.FromImage(bitmap);
        ConfigureGraphics(graphics);
        graphics.Clear(Color.White);

        var y = VerticalMarginDots;
        foreach (var layout in layouts)
        {
            DrawBlock(graphics, fonts, logo, layout.Block, HorizontalMarginDots, y, contentWidth, layout.Height);
            y += layout.Height;
        }

        return bitmap;
    }

    private static int MeasureBlock(Graphics graphics, FontCache fonts, Image? logo, ReceiptBlock block, int width)
    {
        return block switch
        {
            ReceiptLogoBlock logoBlock when logo != null =>
                CalculateLogoSize(logo, logoBlock.MaxWidth, logoBlock.MaxHeight).Height +
                logoBlock.PaddingTop + logoBlock.PaddingBottom,
            ReceiptLogoBlock => 0,
            ReceiptTextBlock text =>
                MeasureText(graphics, fonts.Get(text.FontSize, text.Bold), text.Text, width, text.Alignment) +
                text.PaddingTop + text.PaddingBottom,
            ReceiptRuleBlock rule => (rule.Padding * 2) + (rule.Thick ? 3 : 1),
            ReceiptSectionBlock section =>
                MeasureText(graphics, fonts.Get(23f, true), section.Title, width, ReceiptAlignment.Center) + 17,
            ReceiptPairBlock pair => MeasurePair(graphics, fonts, pair, width),
            ReceiptTableBlock table => MeasureTable(graphics, fonts, table, width),
            ReceiptSpacerBlock spacer => spacer.Height,
            _ => 0
        };
    }

    private static int MeasurePair(Graphics graphics, FontCache fonts, ReceiptPairBlock pair, int width)
    {
        const int horizontalPadding = 6;
        const int verticalPadding = 5;
        var cellWidth = (width / 2) - (horizontalPadding * 2);
        var labelHeight = MeasureText(
            graphics,
            fonts.Get(pair.FontSize, true),
            pair.Label,
            cellWidth,
            ReceiptAlignment.Right);
        var valueHeight = MeasureText(
            graphics,
            fonts.Get(pair.FontSize, pair.BoldValue),
            pair.Value,
            cellWidth,
            ReceiptAlignment.Left);
        return Math.Max(labelHeight, valueHeight) + (verticalPadding * 2) + (pair.Boxed ? 4 : 1);
    }

    private static int MeasureTable(Graphics graphics, FontCache fonts, ReceiptTableBlock table, int width)
    {
        var total = 2;
        if (table.Columns.Any(column => !string.IsNullOrWhiteSpace(column.Header)))
        {
            total += MeasureTableRow(
                graphics,
                fonts.Get(table.FontSize, true),
                table.Columns,
                table.Columns.Select(column => column.Header).ToArray(),
                width);
        }

        var rowFont = fonts.Get(table.FontSize, false);
        var boldRowFont = fonts.Get(table.FontSize, true);
        foreach (var row in table.Rows)
        {
            total += MeasureTableRow(
                graphics,
                row.Bold ? boldRowFont : rowFont,
                table.Columns,
                row.Cells,
                width);
        }

        return total;
    }

    private static int MeasureTableRow(
        Graphics graphics,
        Font font,
        IReadOnlyList<ReceiptColumn> columns,
        IReadOnlyList<string> cells,
        int width)
    {
        const int horizontalPadding = 4;
        const int verticalPadding = 5;
        var maxHeight = 0;
        for (var index = 0; index < columns.Count; index++)
        {
            var cellWidth = Math.Max(1, (int)Math.Floor(width * columns[index].Width) - (horizontalPadding * 2));
            var text = index < cells.Count ? cells[index] : string.Empty;
            maxHeight = Math.Max(
                maxHeight,
                MeasureText(graphics, font, text, cellWidth, columns[index].Alignment));
        }

        return maxHeight + (verticalPadding * 2) + 1;
    }

    private static int MeasureText(
        Graphics graphics,
        Font font,
        string text,
        float width,
        ReceiptAlignment alignment)
    {
        if (string.IsNullOrWhiteSpace(text))
        {
            return (int)Math.Ceiling(font.GetHeight(graphics));
        }

        using var format = CreateStringFormat(text, alignment);
        var measured = graphics.MeasureString(text, font, new SizeF(Math.Max(1, width), 20000), format);
        return Math.Max((int)Math.Ceiling(font.GetHeight(graphics)), (int)Math.Ceiling(measured.Height));
    }

    private static void DrawBlock(
        Graphics graphics,
        FontCache fonts,
        Image? logo,
        ReceiptBlock block,
        int x,
        int y,
        int width,
        int height)
    {
        switch (block)
        {
            case ReceiptLogoBlock logoBlock when logo != null:
                var logoSize = CalculateLogoSize(logo, logoBlock.MaxWidth, logoBlock.MaxHeight);
                var logoX = x + ((width - logoSize.Width) / 2);
                graphics.DrawImage(
                    logo,
                    new Rectangle(logoX, y + logoBlock.PaddingTop, logoSize.Width, logoSize.Height));
                break;

            case ReceiptTextBlock text:
                DrawText(
                    graphics,
                    fonts.Get(text.FontSize, text.Bold),
                    text.Text,
                    new RectangleF(x, y + text.PaddingTop, width, height - text.PaddingTop - text.PaddingBottom),
                    text.Alignment);
                break;

            case ReceiptRuleBlock rule:
                using (var pen = new Pen(Color.Black, rule.Thick ? 2f : 1f))
                {
                    var lineY = y + (height / 2f);
                    graphics.DrawLine(pen, x, lineY, x + width, lineY);
                }
                break;

            case ReceiptSectionBlock section:
                using (var pen = new Pen(Color.Black, 1f))
                {
                    graphics.DrawLine(pen, x, y + 4, x + width, y + 4);
                }
                DrawText(
                    graphics,
                    fonts.Get(23f, true),
                    section.Title,
                    new RectangleF(x, y + 9, width, height - 10),
                    ReceiptAlignment.Center);
                break;

            case ReceiptPairBlock pair:
                DrawPair(graphics, fonts, pair, x, y, width, height);
                break;

            case ReceiptTableBlock table:
                DrawTable(graphics, fonts, table, x, y, width);
                break;
        }
    }

    private static void DrawPair(
        Graphics graphics,
        FontCache fonts,
        ReceiptPairBlock pair,
        int x,
        int y,
        int width,
        int height)
    {
        const int horizontalPadding = 6;
        const int verticalPadding = 5;
        var halfWidth = width / 2;
        var valueArea = new RectangleF(
            x + horizontalPadding,
            y + verticalPadding,
            halfWidth - (horizontalPadding * 2),
            height - (verticalPadding * 2));
        var labelArea = new RectangleF(
            x + halfWidth + horizontalPadding,
            y + verticalPadding,
            halfWidth - (horizontalPadding * 2),
            height - (verticalPadding * 2));

        DrawText(graphics, fonts.Get(pair.FontSize, true), pair.Label, labelArea, ReceiptAlignment.Right);
        DrawText(graphics, fonts.Get(pair.FontSize, pair.BoldValue), pair.Value, valueArea, ReceiptAlignment.Left);

        using var pen = new Pen(Color.Black, pair.Boxed ? 2f : 0.7f);
        if (pair.Boxed)
        {
            graphics.DrawRectangle(pen, x + 1, y + 1, width - 2, height - 2);
        }
        else
        {
            graphics.DrawLine(pen, x, y + height - 1, x + width, y + height - 1);
        }
    }

    private static void DrawTable(
        Graphics graphics,
        FontCache fonts,
        ReceiptTableBlock table,
        int x,
        int y,
        int width)
    {
        using var borderPen = new Pen(Color.Black, 0.8f);
        graphics.DrawLine(borderPen, x, y, x + width, y);
        var currentY = y + 1;
        var hasHeader = table.Columns.Any(column => !string.IsNullOrWhiteSpace(column.Header));

        if (hasHeader)
        {
            var headers = table.Columns.Select(column => column.Header).ToArray();
            var headerHeight = MeasureTableRow(
                graphics,
                fonts.Get(table.FontSize, true),
                table.Columns,
                headers,
                width);
            DrawTableRow(
                graphics,
                fonts.Get(table.FontSize, true),
                table.Columns,
                headers,
                x,
                currentY,
                width,
                headerHeight);
            currentY += headerHeight;
        }

        foreach (var row in table.Rows)
        {
            var font = fonts.Get(table.FontSize, row.Bold);
            var rowHeight = MeasureTableRow(graphics, font, table.Columns, row.Cells, width);
            DrawTableRow(graphics, font, table.Columns, row.Cells, x, currentY, width, rowHeight);
            currentY += rowHeight;
        }
    }

    private static void DrawTableRow(
        Graphics graphics,
        Font font,
        IReadOnlyList<ReceiptColumn> columns,
        IReadOnlyList<string> cells,
        int x,
        int y,
        int width,
        int height)
    {
        const int horizontalPadding = 4;
        const int verticalPadding = 5;
        using var rowPen = new Pen(Color.Black, 0.65f);
        var currentX = x;

        for (var index = 0; index < columns.Count; index++)
        {
            var columnWidth = index == columns.Count - 1
                ? x + width - currentX
                : (int)Math.Floor(width * columns[index].Width);
            var text = index < cells.Count ? cells[index] : string.Empty;
            DrawText(
                graphics,
                font,
                text,
                new RectangleF(
                    currentX + horizontalPadding,
                    y + verticalPadding,
                    Math.Max(1, columnWidth - (horizontalPadding * 2)),
                    Math.Max(1, height - (verticalPadding * 2))),
                columns[index].Alignment);
            currentX += columnWidth;
        }

        graphics.DrawLine(rowPen, x, y + height - 1, x + width, y + height - 1);
    }

    private static void DrawText(
        Graphics graphics,
        Font font,
        string text,
        RectangleF area,
        ReceiptAlignment alignment)
    {
        using var format = CreateStringFormat(text, alignment);
        graphics.DrawString(text, font, Brushes.Black, area, format);
    }

    private static StringFormat CreateStringFormat(string text, ReceiptAlignment alignment)
    {
        var hasArabic = ContainsArabic(text);
        var format = new StringFormat(StringFormat.GenericTypographic)
        {
            LineAlignment = StringAlignment.Near,
            Trimming = StringTrimming.Word
        };

        if (hasArabic)
        {
            format.FormatFlags |= StringFormatFlags.DirectionRightToLeft;
        }

        format.Alignment = alignment switch
        {
            ReceiptAlignment.Center => StringAlignment.Center,
            ReceiptAlignment.Right when hasArabic => StringAlignment.Near,
            ReceiptAlignment.Right => StringAlignment.Far,
            ReceiptAlignment.Left when hasArabic => StringAlignment.Far,
            _ => StringAlignment.Near
        };
        return format;
    }

    private static bool ContainsArabic(string value)
    {
        return value.Any(character =>
            character is >= '\u0600' and <= '\u06FF' or
            >= '\u0750' and <= '\u077F' or
            >= '\u08A0' and <= '\u08FF' or
            >= '\uFB50' and <= '\uFDFF' or
            >= '\uFE70' and <= '\uFEFF');
    }

    private static void ConfigureGraphics(Graphics graphics)
    {
        graphics.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        graphics.InterpolationMode = InterpolationMode.HighQualityBicubic;
        graphics.SmoothingMode = SmoothingMode.HighQuality;
        graphics.PixelOffsetMode = PixelOffsetMode.HighQuality;
        graphics.PageUnit = GraphicsUnit.Pixel;
    }

    private static Image? LoadLogo()
    {
        var logoPath = Path.Combine(AppContext.BaseDirectory, "logo.png");
        return File.Exists(logoPath) ? Image.FromFile(logoPath) : null;
    }

    private static Size CalculateLogoSize(Image logo, int maxWidth, int maxHeight)
    {
        var scale = Math.Min(maxWidth / (float)logo.Width, maxHeight / (float)logo.Height);
        return new Size(
            Math.Max(1, (int)Math.Round(logo.Width * scale)),
            Math.Max(1, (int)Math.Round(logo.Height * scale)));
    }

    private static byte[] ConvertToEscPos(Bitmap bitmap)
    {
        const int blackThreshold = 210;
        var bytesPerRow = (bitmap.Width + 7) / 8;
        var bitmapData = bitmap.LockBits(
            new Rectangle(0, 0, bitmap.Width, bitmap.Height),
            ImageLockMode.ReadOnly,
            PixelFormat.Format24bppRgb);

        try
        {
            var source = new byte[Math.Abs(bitmapData.Stride) * bitmap.Height];
            Marshal.Copy(bitmapData.Scan0, source, 0, source.Length);
            using var output = new MemoryStream();
            output.Write(new byte[] { 0x1B, 0x40 });
            output.Write(new byte[] { 0x1B, 0x61, 0x01 });

            for (var bandTop = 0; bandTop < bitmap.Height; bandTop += RasterBandHeight)
            {
                var bandHeight = Math.Min(RasterBandHeight, bitmap.Height - bandTop);
                output.Write(new byte[]
                {
                    0x1D, 0x76, 0x30, 0x00,
                    (byte)(bytesPerRow & 0xFF),
                    (byte)((bytesPerRow >> 8) & 0xFF),
                    (byte)(bandHeight & 0xFF),
                    (byte)((bandHeight >> 8) & 0xFF)
                });

                for (var y = bandTop; y < bandTop + bandHeight; y++)
                {
                    var sourceRow = bitmapData.Stride >= 0
                        ? y * bitmapData.Stride
                        : (bitmap.Height - 1 - y) * Math.Abs(bitmapData.Stride);
                    for (var byteColumn = 0; byteColumn < bytesPerRow; byteColumn++)
                    {
                        byte rasterByte = 0;
                        for (var bit = 0; bit < 8; bit++)
                        {
                            var x = (byteColumn * 8) + bit;
                            if (x >= bitmap.Width) break;
                            var offset = sourceRow + (x * 3);
                            var luminance = ((source[offset + 2] * 299) +
                                             (source[offset + 1] * 587) +
                                             (source[offset] * 114)) / 1000;
                            if (luminance < blackThreshold)
                            {
                                rasterByte |= (byte)(0x80 >> bit);
                            }
                        }

                        output.WriteByte(rasterByte);
                    }
                }
            }

            output.Write(new byte[] { 0x1B, 0x64, PostReceiptFeedLines });
            output.Write(new byte[] { 0x1D, 0x56, 0x00 });
            return output.ToArray();
        }
        finally
        {
            bitmap.UnlockBits(bitmapData);
        }
    }

    private sealed class FontCache : IDisposable
    {
        private readonly Dictionary<(float Size, bool Bold), Font> fonts = new();

        public Font Get(float size, bool bold)
        {
            var key = (size, bold);
            if (!fonts.TryGetValue(key, out var font))
            {
                font = new Font(
                    "Tahoma",
                    size * FontScale,
                    bold ? FontStyle.Bold : FontStyle.Regular,
                    GraphicsUnit.Pixel);
                fonts[key] = font;
            }

            return font;
        }

        public void Dispose()
        {
            foreach (var font in fonts.Values)
            {
                font.Dispose();
            }
        }
    }

    private sealed record BlockLayout(ReceiptBlock Block, int Height);
}
