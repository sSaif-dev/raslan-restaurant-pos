using System.Globalization;
using System.Text;

namespace Server.Services;

public static class PhoneNumberNormalizer
{
    public static string NormalizeDigits(string? phoneNumber)
    {
        if (string.IsNullOrWhiteSpace(phoneNumber))
        {
            return string.Empty;
        }

        var value = phoneNumber.Trim();
        var digits = new StringBuilder(value.Length);
        foreach (var ch in value)
        {
            if (char.IsDigit(ch))
            {
                var digit = CharUnicodeInfo.GetDecimalDigitValue(ch);
                if (digit >= 0)
                {
                    digits.Append((char)('0' + digit));
                }
            }
        }

        return digits.ToString();
    }

    public static string NormalizeEgyptianLocalNumber(string? phoneNumber)
    {
        var digits = NormalizeDigits(phoneNumber);
        if (digits.Length == 14 && digits.StartsWith("0020", StringComparison.Ordinal))
        {
            return $"0{digits[4..]}";
        }

        if (digits.Length == 12 && digits.StartsWith("20", StringComparison.Ordinal))
        {
            return $"0{digits[2..]}";
        }

        if (digits.Length == 10 && digits.StartsWith("1", StringComparison.Ordinal))
        {
            return $"0{digits}";
        }

        return digits;
    }

    public static IReadOnlyList<string> BuildEgyptianLookupCandidates(string? phoneNumber)
    {
        var candidates = new List<string>();
        var seen = new HashSet<string>(StringComparer.Ordinal);

        void Add(string? value)
        {
            if (!string.IsNullOrWhiteSpace(value) && seen.Add(value))
            {
                candidates.Add(value);
            }
        }

        var raw = phoneNumber?.Trim();
        var digits = NormalizeDigits(phoneNumber);
        var localNumber = NormalizeEgyptianLocalNumber(digits);

        Add(localNumber);
        Add(digits);
        Add(raw);

        if (localNumber.Length == 11 && localNumber.StartsWith("01", StringComparison.Ordinal))
        {
            var numberWithoutTrunkPrefix = localNumber[1..];
            Add(numberWithoutTrunkPrefix);
            Add($"20{numberWithoutTrunkPrefix}");
            Add($"+20{numberWithoutTrunkPrefix}");
            Add($"0020{numberWithoutTrunkPrefix}");
        }

        return candidates;
    }

    public static string GetLastDigits(string normalizedDigits, int length)
    {
        if (string.IsNullOrWhiteSpace(normalizedDigits))
        {
            return string.Empty;
        }

        if (normalizedDigits.Length <= length)
        {
            return normalizedDigits;
        }

        return normalizedDigits[^length..];
    }
}
