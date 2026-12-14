namespace AIJobSearchAggregator;

/// <summary>Vagas encontradas e quantas páginas de busca realmente foram pedidas ao site.</summary>
public sealed record SearchResult(IReadOnlyList<JobDraft> Jobs, int PagesFetched);

/// <summary>
/// Uma fonte de vagas. LinkedIn é a primeira. Para somar outra, implemente esta interface e registre em Program.cs.
/// </summary>
public interface IJobSource
{
    string Key { get; }
    string DisplayName { get; }
    Task<SearchResult> SearchAsync(SearchRequest request, CancellationToken cancellationToken);
    Task<bool> TryFillDetailAsync(JobDraft job, CancellationToken cancellationToken);
}
