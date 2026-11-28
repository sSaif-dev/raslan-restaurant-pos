using System;

namespace Server.Services
{
    public interface IGetDateHelper
    {
        DateTime GetStartDateForDay();
        DateTime GetStartDateForWeek();
        DateTime GetStartDateForMonth();
        DateTime GetStartDateForYear();
    }

    public class GetDateHelper : IGetDateHelper
    {
        private readonly TimeZoneInfo _egyptTimeZone;

        public GetDateHelper()
        {
            _egyptTimeZone = TimeZoneInfo.FindSystemTimeZoneById(
                OperatingSystem.IsWindows()
                    ? "Egypt Standard Time"
                    : "Africa/Cairo"
            );
        }

        public DateTime GetStartDateForDay()
        {
            var egyptNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone);
            return egyptNow.Date;
        }
        public DateTime GetStartDateForWeek()
        {
            var egyptNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone);
            int diff = (7 + (egyptNow.DayOfWeek - DayOfWeek.Saturday)) % 7;
            return egyptNow.AddDays(-1 * diff).Date;
        }
        public DateTime GetStartDateForMonth()
        {
            var egyptNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone);
            return new DateTime(egyptNow.Year, egyptNow.Month, 1);
        }
        public DateTime GetStartDateForYear()
        {
            var egyptNow = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone);
            return new DateTime(egyptNow.Year, 1, 1);
        }
    }
}
