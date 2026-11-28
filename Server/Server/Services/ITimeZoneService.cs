using System;

namespace Server.Services
{
    public interface ITimeService
    {
        DateTime EgyptNow();
        DateTime ConvertFromUtc(DateTime utcDate);
        DateTime EgyptToday();
    }

    public class TimeService : ITimeService
    {
        private readonly TimeZoneInfo _egyptTimeZone;

        public TimeService()
        {
            _egyptTimeZone = TimeZoneInfo.FindSystemTimeZoneById(
                OperatingSystem.IsWindows()
                    ? "Egypt Standard Time"
                    : "Africa/Cairo"
            );
        }

        public DateTime EgyptNow()
        {
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone);
        }

        public DateTime EgyptToday()
        {
            return TimeZoneInfo
                .ConvertTimeFromUtc(DateTime.UtcNow, _egyptTimeZone)
                .Date;
        }

        public DateTime ConvertFromUtc(DateTime utcDate)
        {
            return TimeZoneInfo.ConvertTimeFromUtc(utcDate, _egyptTimeZone);
        }
    }
}
