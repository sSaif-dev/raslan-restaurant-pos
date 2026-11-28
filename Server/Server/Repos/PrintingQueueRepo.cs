using Microsoft.EntityFrameworkCore;
using Server.Data;
using Server.DTos;
using Server.Models;
using Server.Repos.IRepos;
using Server.Services;
using System.Data;

namespace Server.Repos;

public class PrintingQueueRepo : GenericRepo<PrintingQueue>, IPrintingQueueRepo
{
    private const int ClaimTimeoutSeconds = 90;
    private const int MaxClaimedByLength = 100;
    private const int MaxErrorMessageLength = 1000;

    private readonly ITimeService timeService;

    public PrintingQueueRepo(AppDbContext db, ITimeService timeService) : base(db)
    {
        this.timeService = timeService;
    }

    public async Task<PrintingQueue> EnqueuePrintingRequest(EnqueuePrintingRequestDto dto)
    {
        var now = timeService.EgyptNow();
        var requestedAt = dto.RequestedAt ?? now;
        var resolvedPrinterId = await ResolvePrinterIdByUser(dto.RequestedById);
        if (!resolvedPrinterId.HasValue)
        {
            throw new InvalidOperationException("There's an error occured, check the printer if it's working or state.");
        }

        var request = new PrintingQueue
        {
            OrderId = dto.OrderId,
            RequestedById = dto.RequestedById,
            PayloadJson = string.IsNullOrWhiteSpace(dto.PayloadJson) ? "{}" : dto.PayloadJson.Trim(),
            Copies = dto.Copies <= 0 ? 1 : dto.Copies,
            Tries = 0,
            MaxTries = dto.MaxTries <= 0 ? 3 : dto.MaxTries,
            RequestedAt = requestedAt,
            NextRetryAt = requestedAt,
            PrinterId = resolvedPrinterId.Value,
            Status = PrintingQueueStatusEnum.Pending,
            ErrorMessage = null
        };

        await db.PrintingQueues.AddAsync(request);
        await db.SaveChangesAsync();

        return request;
    }

    public async Task<PrintingQueue?> FetchNextPrintingOrder(string? workerId)
    {
        if (string.IsNullOrWhiteSpace(workerId))
        {
            return null;
        }

        var now = timeService.EgyptNow();
        var normalizedWorkerId = NormalizeWorkerId(workerId);

        var pendingStatus = (int)PrintingQueueStatusEnum.Pending;
        var inProgressStatus = (int)PrintingQueueStatusEnum.InProgress;
        var claimExpiresAt = now.AddSeconds(ClaimTimeoutSeconds);

        // Keep claim atomic and simple: lock one eligible row, claim it, then commit.
        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);

        var queue = await db.PrintingQueues
            .FromSqlInterpolated($@"
                SELECT TOP(1) q.*
                FROM [PrintingQueues] q WITH (UPDLOCK, READPAST, ROWLOCK)
                INNER JOIN [Printers] p WITH (READPAST)
                    ON p.[Id] = q.[PrinterId] AND p.[IsActive] = 1
                WHERE
                    (
                        (q.[Status] = {pendingStatus} AND q.[NextRetryAt] <= {now})
                        OR
                        (q.[Status] = {inProgressStatus} AND q.[ClaimExpiresAt] IS NOT NULL AND q.[ClaimExpiresAt] <= {now})
                    )
                ORDER BY q.[RequestedAt], q.[Id]")
            .FirstOrDefaultAsync();

        if (queue == null)
        {
            await tx.RollbackAsync();
            return null;
        }

        queue.Status = PrintingQueueStatusEnum.InProgress;
        queue.ClaimedAt = now;
        queue.ClaimExpiresAt = claimExpiresAt;
        queue.ClaimedBy = normalizedWorkerId;
        queue.ErrorMessage = null;
        await db.SaveChangesAsync();
        await tx.CommitAsync();

        return await db.PrintingQueues
            .AsNoTracking()
            .Include(q => q.Printer)
            .FirstOrDefaultAsync(q => q.Id == queue.Id);
    }

    public async Task<bool> MarkPrintingRequestAsPrinted(int printingQueueId, string? workerId = null)
    {
        if (string.IsNullOrWhiteSpace(workerId))
        {
            return false;
        }

        var now = timeService.EgyptNow();
        var normalizedWorkerId = NormalizeWorkerId(workerId);

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        var queue = await GetPrintingQueueForUpdate(printingQueueId);

        if (queue == null)
        {
            await tx.RollbackAsync();
            return false;
        }

        if (queue.Status == PrintingQueueStatusEnum.Printed)
        {
            await tx.RollbackAsync();
            return true;
        }

        if (queue.Status != PrintingQueueStatusEnum.InProgress)
        {
            await tx.RollbackAsync();
            return false;
        }

        if (!CanWorkerFinalize(queue, normalizedWorkerId))
        {
            await tx.RollbackAsync();
            return false;
        }

        queue.Tries += 1;
        queue.Status = PrintingQueueStatusEnum.Printed;
        queue.ErrorMessage = null;
        queue.ClaimedAt = null;
        queue.ClaimExpiresAt = null;
        queue.ClaimedBy = null;

        await AddAttemptIfMissing(
            queue.Id,
            queue.Tries,
            isSuccess: true,
            errorMessage: null,
            createdAt: now);

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return true;
    }

    public async Task<bool> MarkPrintingRequestAsFailed(int printingQueueId, string? errorMessage, string? workerId = null)
    {
        if (string.IsNullOrWhiteSpace(workerId))
        {
            return false;
        }

        var now = timeService.EgyptNow();
        var normalizedWorkerId = NormalizeWorkerId(workerId);

        await using var tx = await db.Database.BeginTransactionAsync(IsolationLevel.ReadCommitted);
        var queue = await GetPrintingQueueForUpdate(printingQueueId);

        if (queue == null)
        {
            await tx.RollbackAsync();
            return false;
        }

        // Duplicate failed callback after first finalize should not fail the caller.
        if (queue.Status == PrintingQueueStatusEnum.Pending || queue.Status == PrintingQueueStatusEnum.Failed)
        {
            await tx.RollbackAsync();
            return true;
        }

        if (queue.Status != PrintingQueueStatusEnum.InProgress)
        {
            await tx.RollbackAsync();
            return false;
        }

        if (!CanWorkerFinalize(queue, normalizedWorkerId))
        {
            await tx.RollbackAsync();
            return false;
        }

        queue.Tries += 1;

        var isExhausted = queue.Tries >= queue.MaxTries;
        if (isExhausted)
        {
            queue.Status = PrintingQueueStatusEnum.Failed;
        }
        else
        {
            queue.Status = PrintingQueueStatusEnum.Pending;
            queue.NextRetryAt = now.AddSeconds(GetRetryDelayInSeconds(queue.Tries));
        }

        queue.ErrorMessage = NormalizeErrorMessage(errorMessage);
        queue.ClaimedAt = null;
        queue.ClaimExpiresAt = null;
        queue.ClaimedBy = null;

        await AddAttemptIfMissing(
            queue.Id,
            queue.Tries,
            isSuccess: false,
            errorMessage: queue.ErrorMessage,
            createdAt: now);

        await db.SaveChangesAsync();
        await tx.CommitAsync();
        return true;
    }

    private async Task<int?> ResolvePrinterIdByUser(int requestedById)
    {
        return await db.Users
            .AsNoTracking()
            .Where(u =>
                u.Id == requestedById &&
                u.IsActive &&
                u.PrinterId != null &&
                u.Printer != null &&
                u.Printer.IsActive)
            .Select(u => u.PrinterId)
            .FirstOrDefaultAsync();
    }

    private static int GetRetryDelayInSeconds(int tries)
    {
        var delay = (int)Math.Pow(2, Math.Max(0, tries - 1)) * 5;
        return Math.Min(delay, 120);
    }

    private static string NormalizeWorkerId(string workerId)
    {
        var value = workerId.Trim();
        if (value.Length <= MaxClaimedByLength)
        {
            return value;
        }

        return value[..MaxClaimedByLength];
    }

    private static string NormalizeErrorMessage(string? errorMessage)
    {
        var value = string.IsNullOrWhiteSpace(errorMessage) ? "Unknown print error." : errorMessage.Trim();
        if (value.Length <= MaxErrorMessageLength)
        {
            return value;
        }

        return value[..MaxErrorMessageLength];
    }

    private static bool CanWorkerFinalize(PrintingQueue queue, string? workerId)
    {
        if (string.IsNullOrWhiteSpace(workerId) || string.IsNullOrWhiteSpace(queue.ClaimedBy))
        {
            return false;
        }

        return string.Equals(queue.ClaimedBy, workerId.Trim(), StringComparison.OrdinalIgnoreCase);
    }

    private async Task<PrintingQueue?> GetPrintingQueueForUpdate(int printingQueueId)
    {
        return await db.PrintingQueues
            .FromSqlInterpolated($@"
                SELECT TOP(1) *
                FROM [PrintingQueues] WITH (UPDLOCK, ROWLOCK)
                WHERE [Id] = {printingQueueId}")
            .FirstOrDefaultAsync();
    }

    private async Task AddAttemptIfMissing(int printingQueueId, int tryNumber, bool isSuccess, string? errorMessage, DateTime createdAt)
    {
        var alreadyExists = await db.PrintingAttempts
            .AnyAsync(a => a.PrintingQueueId == printingQueueId && a.TryNumber == tryNumber);

        if (alreadyExists)
        {
            return;
        }

        await db.PrintingAttempts.AddAsync(new PrintingAttempt
        {
            PrintingQueueId = printingQueueId,
            TryNumber = tryNumber,
            IsSuccess = isSuccess,
            ErrorMessage = errorMessage,
            CreatedAt = createdAt
        });
    }
}
