namespace Server.returnObjects
{
    public class LoginAuth
    {
        public int UserId {get;set;}
        public bool success { get; set; }
        public string message { get; set; }
        public string? role { get; set; }
        public string? SpecialMark { get; set; }
        public string? token { get; set; }
    }
}