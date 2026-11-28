using Microsoft.EntityFrameworkCore;
using Server.Models;

namespace Server.Data
{
    public class AppDbContext : DbContext
    {
        public AppDbContext(DbContextOptions<AppDbContext> options) : base(options)
        {
        }

        public DbSet<User> Users { get; set; }
        public DbSet<Role> Roles { get; set; }
        public DbSet<Customer> Customers { get; set; }
        public DbSet<Driver> Drivers { get; set; }
        public DbSet<Location> Locations { get; set; }
        public DbSet<Shift> Shifts { get; set; }
        public DbSet<Order> Orders { get; set; }
        public DbSet<OrderType> OrderTypes { get; set; }
        public DbSet<OrderStatus> OrderStatuses { get; set; }
        public DbSet<OrderItem> OrderItems { get; set; }
        public DbSet<AddOn> AddOns { get; set; }
        public DbSet<OrderItemAddOn> OrderItemAddOns { get; set; }
        public DbSet<OrderActionLog> OrderActionLogs { get; set; }
        public DbSet<Category> Categories { get; set; }
        public DbSet<Product> Products { get; set; }
        public DbSet<Settlement> Settlements { get; set; }
        public DbSet<DeliveryZone> DeliveryZones { get; set; }
        public DbSet<DriverStatus> DriverStatuses { get; set; }
        public DbSet<Printer> Printers { get; set; }
        public DbSet<PrintingQueue> PrintingQueues { get; set; }
        public DbSet<PrintingAttempt> PrintingAttempts { get; set; }

        protected override void OnModelCreating(ModelBuilder model)
        {
            base.OnModelCreating(model);
            SeedLookupData(model);

          model.Entity<DeliveryZone>(zone =>
            {
                zone.HasMany(z => z.Locations)
                    .WithOne(l => l.DeliveryZone)
                    .HasForeignKey(l => l.DeliveryZoneId)
                    .OnDelete(DeleteBehavior.Restrict);
            });


            model.Entity<User>(user =>
            {
                user.Property(u => u.IsActive)
                    .HasDefaultValue(true);

                user.HasIndex(u => u.Username)
                    .IsUnique();

                user.HasOne(u => u.Role)
                    .WithMany(r => r.Users)
                    .HasForeignKey(u => u.RoleId)
                    .OnDelete(DeleteBehavior.Restrict);

                user.HasOne(u => u.Printer)
                    .WithMany(p => p.Users)
                    .HasForeignKey(u => u.PrinterId)
                    .OnDelete(DeleteBehavior.SetNull);
            });



            model.Entity<Customer>(customer =>
            {
                customer.Property(c => c.Phone)
                    .IsRequired()
                    .HasMaxLength(20);

                customer.HasIndex(c => c.Phone)
                    .IsUnique();

                customer.HasMany(c => c.Locations)
                    .WithOne(l => l.Customer)
                    .HasForeignKey(l => l.CustomerId)
                    .OnDelete(DeleteBehavior.Cascade);

                customer.HasMany(c => c.Orders)
                    .WithOne(o => o.Customer)
                    .HasForeignKey(o => o.CustomerId)
                    .OnDelete(DeleteBehavior.NoAction);

                
            });




            model.Entity<Driver>(driver =>
            {
                driver.Property(d => d.IsActive)
                    .HasDefaultValue(true);

                driver.HasOne(d => d.DriverStatus)
                    .WithMany(ds => ds.Drivers)
                    .HasForeignKey(d => d.DriverStatusId)
                    .OnDelete(DeleteBehavior.Restrict);

                driver.HasMany(d => d.Orders)
                    .WithOne(o => o.Driver)
                    .HasForeignKey(o => o.DriverId)
                    .OnDelete(DeleteBehavior.SetNull);

                driver.HasMany(d => d.Settlements)
                    .WithOne(s => s.Driver)
                    .HasForeignKey(s => s.DriverId)
                    .OnDelete(DeleteBehavior.Restrict);

                // Performatized Approved By Visiliki: enforce unique driver phone to prevent account mix-ups
                driver.Property(d => d.Phone)
                    .HasMaxLength(20);

                // Performatized Approved By Visiliki: enforce unique driver phone to prevent account mix-ups
                driver.HasIndex(d => d.Phone)
                    .IsUnique();
            });


            model.Entity<Category>(category =>
            {
                category
                .HasMany(c => c.Products)
                .WithOne(p => p.Category)
                .HasForeignKey(p => p.CategoryId)
                .OnDelete(DeleteBehavior.Cascade);

                category
                .HasIndex(c => c.Name)
                .IsUnique();
                
            });
                
            





           model.Entity<Product>(product =>
            {
                product.Property(p => p.Name)
                    .IsRequired()
                    .HasMaxLength(100);

                product.HasMany(p => p.OrderItems)
                    .WithOne(oi => oi.Product)
                    .HasForeignKey(oi => oi.ProductId)
                    .OnDelete(DeleteBehavior.Restrict);
                

                
            });


            model.Entity<Printer>(printer =>
            {
                printer.Property(p => p.Name)
                    .IsRequired()
                    .HasMaxLength(100);

                printer.Property(p => p.Ip)
                    .IsRequired()
                    .HasMaxLength(50);

                printer.Property(p => p.Port)
                    .HasDefaultValue(9100);

                printer.Property(p => p.IsActive)
                    .HasDefaultValue(true);

                printer.HasIndex(p => new { p.Ip, p.Port })
                    .IsUnique();
            });


            model.Entity<PrintingQueue>(queue =>
            {
                queue.Property(q => q.PayloadJson)
                    .IsRequired();

                queue.Property(q => q.Copies)
                    .HasDefaultValue(1);

                queue.Property(q => q.Tries)
                    .HasDefaultValue(0);

                queue.Property(q => q.MaxTries)
                    .HasDefaultValue(3);

                queue.Property(q => q.Status)
                    .HasDefaultValue(PrintingQueueStatusEnum.Pending);

                queue.Property(q => q.RequestedAt)
                    .HasDefaultValueSql("GETDATE()");

                queue.Property(q => q.NextRetryAt)
                    .HasDefaultValueSql("GETDATE()");

                queue.Property(q => q.ClaimedBy)
                    .HasMaxLength(100);

                queue.Property(q => q.ErrorMessage)
                    .HasMaxLength(1000);

                
                queue.HasOne(q => q.Order)
                    .WithMany(o => o.PrintingQueues) 
                    .HasForeignKey(q => q.OrderId)
                    .OnDelete(DeleteBehavior.SetNull);

                queue.HasOne(q => q.RequestedBy)
                    .WithMany(u => u.PrintingQueues)
                    .HasForeignKey(q => q.RequestedById)
                    .OnDelete(DeleteBehavior.Restrict);

                queue.HasOne(q => q.Printer)
                    .WithMany(p => p.PrintingQueues)
                    .HasForeignKey(q => q.PrinterId)
                    .OnDelete(DeleteBehavior.SetNull);

                queue.HasIndex(q => q.OrderId);
                queue.HasIndex(q => q.PrinterId);
                queue.HasIndex(q => new { q.Status, q.NextRetryAt, q.RequestedAt });
            });


            model.Entity<PrintingAttempt>(attempt =>
            {
                attempt.Property(a => a.ErrorMessage)
                    .HasMaxLength(1000);

                attempt.Property(a => a.CreatedAt)
                    .HasDefaultValueSql("GETDATE()");

                attempt.HasOne(a => a.PrintingQueue)
                    .WithMany(q => q.PrintingAttempts)
                    .HasForeignKey(a => a.PrintingQueueId)
                    .OnDelete(DeleteBehavior.Cascade);

                attempt.HasIndex(a => a.PrintingQueueId);

                attempt.HasIndex(a => new { a.PrintingQueueId, a.TryNumber })
                    .IsUnique();
            });

            model.Entity<Shift>(shift =>
            {
                shift.Property(s => s.ShiftNumber)
                    .IsRequired();

                shift.HasIndex(s => s.ShiftNumber)
                    .IsUnique();

                shift.HasIndex(s => s.IsOpen)
                    .HasFilter("[IsOpen] = 1")
                    .IsUnique();
            });


            model.Entity<Order>(order =>
            {
                // Performatized Approved By Visiliki: enforce bounded length for indexable unique order numbers
                order.Property(o => o.OrderNumber)
                    .IsRequired()
                    .HasMaxLength(50);

                order.HasMany(o => o.OrderItems)
                    .WithOne(oi => oi.Order)
                    .HasForeignKey(oi => oi.OrderId)
                    .OnDelete(DeleteBehavior.Cascade);

                order.HasOne(o => o.Settlement)
                    .WithMany(s => s.Orders)
                    .HasForeignKey(o => o.SettlementId)
                    .OnDelete(DeleteBehavior.SetNull);


                order.HasOne(o => o.User)
                    .WithMany(u => u.Orders)
                    .HasForeignKey(o => o.UserId)
                    .OnDelete(DeleteBehavior.NoAction);

                order.HasOne(o => o.Location)
                    .WithMany()
                    .HasForeignKey(o => o.LocationId)
                    .OnDelete(DeleteBehavior.NoAction);

                order.HasOne(o => o.OrderStatus)
                    .WithMany(os => os.Orders)
                    .HasForeignKey(o => o.OrderStatusId)
                    .OnDelete(DeleteBehavior.Restrict);

                order.HasOne(o => o.OrderType)
                    .WithMany(ot => ot.Orders)
                    .HasForeignKey(o => o.OrderTypeId)
                    .OnDelete(DeleteBehavior.Restrict);


                // Performatized Approved By Visiliki: order can have many action logs (created/edited/cancelled).
                order.HasMany(o => o.OrderActionLogs)
                    .WithOne(oal => oal.Order)
                    .HasForeignKey(oal => oal.OrderId)
                    .OnDelete(DeleteBehavior.Restrict);


                order.HasOne(o => o.Shift)
                    .WithMany(s => s.Orders)
                    .HasForeignKey(o => o.ShiftId)
                    .OnDelete(DeleteBehavior.Restrict);
                    
                

                order.Property(o => o.ShiftId)
                .IsRequired();


                // Dashboard
                order.HasIndex(o => o.CreatedAt);
                

                // Pending / Completed / Cancelled
                order.HasIndex(o => o.OrderStatusId);

                // Orders بدون Driver
                order.HasIndex(o => o.DriverId);

                // Joins
                order.HasIndex(o => o.CustomerId);
                order.HasIndex(o => o.LocationId);

                order.HasIndex(o => new { o.OrderStatusId, o.CreatedAt });              
                order.HasIndex(o => new { o.DriverId, o.OrderStatusId });
                order.HasIndex(o => new { o.ShiftId, o.CreatedAt });

                // Performatized Approved By Visiliki: unique order number constraint to prevent duplicates
                order.HasIndex(o => o.OrderNumber)
                    .IsUnique();

                // Performatized Approved By Visiliki: optimize date-range queries filtered by order type
                order.HasIndex(o => new { o.OrderTypeId, o.CreatedAt });


            });


            model.Entity<OrderItem>(oi =>
            {
                oi.HasIndex(o => o.OrderId);
                oi.HasIndex(o => o.ProductId);
            });

            model.Entity<OrderItemAddOn>(oia =>
            {
                oia.HasIndex(a => a.OrderItemId);
                oia.HasIndex(a => a.AddOnId);


                oia.HasOne(o => o.OrderItem)
                    .WithMany(oi => oi.OrderItemAddOns)
                    .HasForeignKey(o => o.OrderItemId)
                    .OnDelete(DeleteBehavior.Cascade);

                oia.HasOne(o => o.AddOn)
                    .WithMany(a => a.OrderItemAddOns)
                    .HasForeignKey(o => o.AddOnId)
                    .OnDelete(DeleteBehavior.Restrict);
            });


            
            model.Entity<Location>(l =>
            {
                l.Property(x => x.FullAddress).HasMaxLength(200);
                l.Property(x => x.Title).HasMaxLength(40);
                l.Property(x => x.Street).HasMaxLength(200);
                l.Property(x => x.City).HasMaxLength(100);
                l.Property(x => x.Home).HasMaxLength(50);
                l.Property(x => x.Notes).HasMaxLength(300);

                l.ToTable(t => t.HasCheckConstraint(
                    "CK_Locations_AddressRequired",
                    "LEN(LTRIM(RTRIM(COALESCE([FullAddress], '')))) > 0 OR LEN(LTRIM(RTRIM(COALESCE([Home], '')))) > 0 OR LEN(LTRIM(RTRIM(COALESCE([Street], '')))) > 0"));

                l.HasIndex(a => a.isMain);
            });


            
            model.Entity<OrderActionLog>(l =>
            {
                l.HasIndex(x => new { x.ShiftId, x.ActionOccuredAt});
                l.HasIndex(x => new { x.ActionTypeId, x.ActionOccuredAt });
                l.HasIndex(x => x.OrderNumberSnapshot);
            });




        }

        private static void SeedLookupData(ModelBuilder model)
        {
            model.Entity<Role>().HasData(
                new { Id = 1, Name = "SuperAdmin" },
                new { Id = 2, Name = "Admin" },
                new { Id = 3, Name = "Cashier" },
                new { Id = 4, Name = "CallCenter" });

            model.Entity<OrderType>().HasData(
                new { Id = (int)OrderTypeEnum.Delivery, Name = "Delivery" },
                new { Id = (int)OrderTypeEnum.TakeAway, Name = "TakeAway" },
                new { Id = (int)OrderTypeEnum.DineIn, Name = "DineIn" });

            model.Entity<OrderStatus>().HasData(
                new { Id = (int)OrderStatusEnum.Pending, Name = "Pending" },
                new { Id = (int)OrderStatusEnum.Assigned, Name = "Assigned" },
                new { Id = (int)OrderStatusEnum.OutForDelivery, Name = "OutForDelivery" },
                new { Id = (int)OrderStatusEnum.Delivered, Name = "Delivered" },
                new { Id = (int)OrderStatusEnum.Cancelled, Name = "Cancelled" });

            model.Entity<DriverStatus>().HasData(
                new { Id = (int)DriverStatusEnum.Available, Name = "Available" },
                new { Id = (int)DriverStatusEnum.Busy, Name = "Busy" },
                new { Id = (int)DriverStatusEnum.Inactive, Name = "Inactive" });
        }
    }
}
