SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRANSACTION;

IF (
    SELECT COUNT(*)
    FROM dbo.Roles WITH (UPDLOCK, HOLDLOCK)
    WHERE LTRIM(RTRIM(Name)) COLLATE Latin1_General_100_CI_AS = N'TakeAway'
) > 1
BEGIN
    THROW 51000, 'Multiple TakeAway role records already exist. No changes were made.', 1;
END;

IF NOT EXISTS (
    SELECT 1
    FROM dbo.Roles WITH (UPDLOCK, HOLDLOCK)
    WHERE LTRIM(RTRIM(Name)) COLLATE Latin1_General_100_CI_AS = N'TakeAway'
)
BEGIN
    INSERT INTO dbo.Roles (Name)
    VALUES (N'TakeAway');
END;

COMMIT TRANSACTION;

SELECT Id, Name
FROM dbo.Roles
WHERE LTRIM(RTRIM(Name)) COLLATE Latin1_General_100_CI_AS = N'TakeAway';
