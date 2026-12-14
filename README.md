# Vagas

Página do projeto: https://lcarlini.github.io/AIJobSearchAggregator/

Busca local de vagas remotas de .NET para o Brasil, com horário europeu. Ao abrir, consulta a listagem pública do LinkedIn e mostra o resultado numa tela, com local, salário, stack e link para se candidatar.

As vagas ficam num SQLite em `data/jobs.db`. Ocultar uma vaga impede que ela volte como nova. Dá para marcar salva, candidatura, entrevista, oferta ou recusa, e escrever uma nota.

## Como abrir

```powershell
./run.ps1
```

Ou:

```powershell
dotnet run --urls http://localhost:5088
```

O navegador abre em http://localhost:5088. A janela do console mostra o andamento da busca.

Para abrir pelo Menu Iniciar (atualiza o código com `git pull` e já sobe o programa), use o atalho `Vagas`. Ele está em `%APPDATA%\Microsoft\Windows\Start Menu\Programs`. O ícone fica em `assets\vagas.ico`; para trocar, substitua esse arquivo ou aponte o atalho para outro `.ico`.

A busca padrão cobre vagas remotas de .NET no Brasil, na última semana. Os termos e as regiões podem ser editados na lateral. O filtro "Horário europeu" mostra só as vagas que citam CET, CEST, GMT+1, Europe/ ou horário europeu no texto do anúncio. Como o LinkedIn não tem filtro de fuso, é uma heurística.

## Outra fonte

Implemente `IJobSource` e registre a classe em `Program.cs`, do mesmo jeito que `LinkedInGuestSource`.
