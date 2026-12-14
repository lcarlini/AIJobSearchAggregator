using AIJobSearchAggregator;
using Microsoft.Data.Sqlite;

namespace AIJobSearchAggregator.Tests;

public class JobRepositoryTests : IDisposable
{
    private readonly string _directory = Path.Combine(Path.GetTempPath(), "vagas-tests-" + Guid.NewGuid());
    private readonly Database _db;
    private readonly JobRepository _repository;

    public JobRepositoryTests()
    {
        _db = new Database(Path.Combine(_directory, "jobs.db"));
        _db.Initialize();
        _repository = new JobRepository(_db);
    }

    public void Dispose()
    {
        SqliteConnection.ClearAllPools();
        Directory.Delete(_directory, true);
    }

    [Fact]
    public void Europe_hours_filter_keeps_only_postings_that_name_european_time()
    {
        Insert("Overlap CET", "Remote .NET role with daily overlap until 17h CET.");
        Insert("Europe zone", "Work on Europe/Lisbon hours.");
        Insert("Brazil hours", "Remote .NET role, 9h to 18h BRT.");

        var titles = _repository.List(Query(onlyEuropeHours: true)).Select(job => job.Title).OrderBy(t => t).ToArray();

        Assert.Equal(new[] { "Europe zone", "Overlap CET" }, titles);
        Assert.Equal(3, _repository.List(Query(onlyEuropeHours: false)).Count);
    }

    [Fact]
    public void Only_relevant_filter_hides_jobs_not_confirmed_as_dotnet()
    {
        InsertWithRelevance("Confirmed .NET", 1);
        InsertWithRelevance("Not .NET", 0);
        InsertWithRelevance("Unknown", null);

        var titles = _repository.List(Query(onlyRelevant: true)).Select(job => job.Title).ToArray();

        Assert.Equal(new[] { "Confirmed .NET" }, titles);
    }

    private static JobQuery Query(bool onlyEuropeHours = false, bool onlyRelevant = false) =>
        new(null, null, null, null, IncludeHidden: false, OnlyRelevant: onlyRelevant, OnlySalary: false, OnlyEuropeHours: onlyEuropeHours);

    private void InsertWithRelevance(string title, int? relevant)
    {
        using var connection = _db.Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO jobs (source, external_id, title, description, first_seen_at, last_seen_at, relevant)
            VALUES ('linkedin', $id, $title, '', '2025-01-01T00:00:00', '2025-01-01T00:00:00', $relevant);
            """;
        command.Parameters.AddWithValue("$id", title);
        command.Parameters.AddWithValue("$title", title);
        command.Parameters.AddWithValue("$relevant", relevant.HasValue ? relevant.Value : DBNull.Value);
        command.ExecuteNonQuery();
    }

    private void Insert(string title, string description)
    {
        using var connection = _db.Open();
        using var command = connection.CreateCommand();
        command.CommandText = """
            INSERT INTO jobs (source, external_id, title, description, first_seen_at, last_seen_at)
            VALUES ('linkedin', $id, $title, $description, '2025-01-01T00:00:00', '2025-01-01T00:00:00');
            """;
        command.Parameters.AddWithValue("$id", title);
        command.Parameters.AddWithValue("$title", title);
        command.Parameters.AddWithValue("$description", description);
        command.ExecuteNonQuery();
    }
}
