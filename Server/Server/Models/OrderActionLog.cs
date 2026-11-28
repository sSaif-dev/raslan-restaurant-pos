using System.ComponentModel.DataAnnotations;

namespace Server.Models
{
    public class OrderActionLog
    {
        public int Id { get; set; }

        public int? OrderId { get; set; }
        public Order? Order { get; set; }


        [Required, MaxLength(30)]
        public string OrderNumberSnapshot {get;set;}


        public OrderActionActivityTypeEnum ActionTypeId { get; set; } // enum: Edited/Cancelled


        public int ?ActorUserId { get; set; }
        public User ?ActorUser { get; set; }

        public DateTime ActionOccuredAt { get; set; } // وقت الحدث


        public string? Reason { get; set; } // Cancelled Reason
        public string? MetadataJson { get; set; }  // تفاصيل/فرق/أرقام قديمة وجديدة مناسبه لنوع التعديل اكتر
        public int? ShiftId { get; set; }

    }
}
