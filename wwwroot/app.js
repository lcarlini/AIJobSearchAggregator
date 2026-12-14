const statusLabel = {
  new: "Nova",
  seen: "Vista",
  saved: "Salva",
  applied: "Candidatei-me",
  interview: "Entrevista",
  offer: "Proposta",
  rejected: "Recusada",
  hidden: "Oculta"
};

const workplaceLabel = {
  remote: "Remoto",
  hybrid: "Híbrido",
  onsite: "Presencial",
  unknown: "Não informado"
};

const flowStatus = {
  discover: "all",
  shortlist: "saved",
  apply: "saved",
  applied: "applied",
  interview: "interview",
  offer: "offer",
  closed: "rejected"
};

const flowTitle = {
  discover: "Descobrir",
  shortlist: "Salvas",
  apply: "Candidatar",
  applied: "Candidatadas",
  interview: "Entrevistas",
  offer: "Propostas",
  closed: "Encerradas"
};

const state = {
  jobs: [],
  jobsKey: "",
  selectedId: null,
  detail: null,
  detailLoading: false,
  profiles: [],
  meta: null,
  editingId: null,
  running: false,
  logCount: 0,
  filters: loadFilters(),
  flow: sessionStorage.getItem("vagas.flow") || "discover",
  detailTab: "review"
};

let selectToken = 0;
let pollTimer = 0;

function loadFilters() {
  const fallback = { q: "", status: "all", region: "all", workplace: "all", onlyRelevant: true, onlySalary: false, onlyEuropeHours: false };
  try {
    return { ...fallback, ...JSON.parse(sessionStorage.getItem("vagas.filters") || "{}") };
  } catch {
    return fallback;
  }
}

function saveFilters() {
  sessionStorage.setItem("vagas.filters", JSON.stringify(state.filters));
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function setProblem(text) {
  document.querySelector("#problem").textContent = text || "";
}

function regionName(key) {
  return state.meta?.regions?.find(region => region.key === key)?.name || key;
}

function formatWhen(value) {
  if (!value) return "";
  const date = value.length <= 10 ? new Date(`${value}T12:00:00`) : new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("pt-BR", { day: "2-digit", month: "short" });
}

async function readJson(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Não foi possível concluir a ação.");
  return data;
}

function queryString() {
  const params = new URLSearchParams();
  if (state.filters.q) params.set("q", state.filters.q);
  if (state.filters.status !== "all") params.set("status", state.filters.status);
  if (state.filters.region !== "all") params.set("region", state.filters.region);
  if (state.filters.workplace !== "all") params.set("workplace", state.filters.workplace);
  params.set("onlyRelevant", String(state.filters.onlyRelevant));
  params.set("onlySalary", String(state.filters.onlySalary));
  params.set("onlyEuropeHours", String(state.filters.onlyEuropeHours));
  if (state.filters.status === "hidden") params.set("includeHidden", "true");
  return params.toString();
}

async function loadJobs() {
  const response = await fetch(`/api/jobs?${queryString()}`);
  state.jobs = await readJson(response);
  renderList();
}

async function loadProfiles() {
  state.profiles = await readJson(await fetch("/api/profiles"));
  renderProfiles();
}

async function loadMeta() {
  state.meta = await readJson(await fetch("/api/meta"));
  renderRegionControls();
  const help = document.querySelector("#cityHelp");
  help.replaceChildren();
  for (const region of state.meta.regions) {
    const title = el("p", null, `${region.name}. ${region.summary}`);
    help.append(title);
    if (region.cities?.length) help.append(el("p", null, region.cities.join(", ") + "."));
  }
}

function renderRegionControls() {
  const chips = document.querySelector("#regionChips");
  const boxes = document.querySelector("#regionBoxes");
  chips.replaceChildren(regionChip("all", "Todas", "Todas as regiões"));
  boxes.replaceChildren();
  for (const region of state.meta.regions) {
    chips.append(regionChip(region.key, region.remoteOnly ? "Remotas" : region.name.replace(/^Região de |^Grande /, ""), region.summary));
    const label = el("label", "check");
    const box = el("input");
    box.type = "checkbox";
    box.name = "region";
    box.value = region.key;
    box.checked = region.key === "remoto";
    boxes.append(label);
  }
  applyFilterChips();
}

function regionChip(value, label, tip) {
  const button = el("button", null, label);
  button.type = "button";
  button.dataset.value = value;
  button.dataset.tip = tip;
  return button;
}

function renderStats(stats) {
  const box = document.querySelector("#stats");
  box.replaceChildren();
  const items = [
    [stats?.newCount ?? 0, "não lidas"],
    [stats?.arrivedToday ?? 0, "chegaram hoje"],
    [stats?.saved ?? 0, "salvas"],
    [stats?.pipeline ?? 0, "processos"]
  ];
  const tips = {
    "não lidas": "Vagas que você ainda não abriu",
    "chegaram hoje": "Adicionadas à lista hoje",
    "salvas": "Guardadas para depois",
    "processos": "Candidatadas, em entrevista ou com proposta"
  };
  for (const [value, label] of items) {
    const block = el("div", "stat");
    block.dataset.tip = tips[label] || label;
    block.append(el("strong", null, String(value)), el("span", null, label));
    box.append(block);
  }
}

function renderLog(lines) {
  const log = document.querySelector("#log");
  if (lines.length < state.logCount) {
    log.replaceChildren();
    state.logCount = 0;
  }
  for (let index = state.logCount; index < lines.length; index++) {
    const line = el("div", lines[index].level, `[${lines[index].time}] ${lines[index].message}`);
    log.append(line);
  }
  if (lines.length !== state.logCount) {
    state.logCount = lines.length;
    log.scrollTop = log.scrollHeight;
  }
}

function renderList() {
  const list = document.querySelector("#list");
  const key = state.jobs.map(job => [job.id, job.status, job.salary, job.summary, (job.stack || []).join(), job.workplace, job.relevant].join("~")).join("|");
  document.querySelector("#listTitle").textContent = flowTitle[state.flow] || "Discover";
  document.querySelector("#listCount").textContent = state.jobs.length === 1 ? "1 vaga" : `${state.jobs.length} vagas`;
  if (key === state.jobsKey && list.childElementCount) {
    for (const card of list.querySelectorAll(".card"))
      card.classList.toggle("selected", Number(card.dataset.id) === state.selectedId);
    return;
  }

  state.jobsKey = key;
  const scroll = list.scrollTop;
  list.replaceChildren();
  if (!state.jobs.length) {
    const empty = el("div", "empty");
    empty.append(
      el("h2", null, "Nenhuma vaga com este filtro"),
      el("p", null, "Use Buscar agora para procurar no LinkedIn, ou ajuste os filtros. Vagas ocultas não aparecem nesta lista.")
    );
    list.append(empty);
    return;
  }

  for (const job of state.jobs) {
    const card = el("button", "card");
    card.type = "button";
    card.dataset.id = String(job.id);
    if (job.id === state.selectedId) card.classList.add("selected");

    if (job.logoUrl) {
      const img = el("img", "logo");
      img.src = job.logoUrl;
      img.alt = "";
      img.addEventListener("error", () => img.replaceWith(monogram(job.company)));
      card.append(img);
    } else {
      card.append(monogram(job.company));
    }

    const body = el("div");
    const top = el("div", "card-top");
    top.append(el("h2", null, job.title));
    top.append(el("span", `status status-${job.status}`, statusLabel[job.status] || job.status));
    body.append(top);
    const place = [job.company, job.location, workplaceLabel[job.workplace] || ""].filter(Boolean).join(" · ");
    body.append(el("div", "meta", place));
    const subParts = [job.listedAgo, job.seniority, job.employment, formatWhen(job.postedAt)].filter(Boolean);
    if (subParts.length) body.append(el("div", "sub", subParts.join(" · ")));
    const tags = el("div", "tags");
    if (job.salary) tags.append(el("span", "salary", job.salary));
    for (const region of job.regions || []) tags.append(el("span", "tag", regionName(region)));
    for (const skill of (job.stack || []).slice(0, 6)) tags.append(el("span", "tag", skill));
    if (job.insight) tags.append(el("span", "tag", job.insight));
    if (tags.childElementCount) body.append(tags);
    if (job.summary) body.append(el("p", "sub", job.summary));
    card.append(body);
    card.addEventListener("click", () => selectJob(job.id));
    list.append(card);
  }
  list.scrollTop = scroll;
}

function monogram(company) {
  return el("span", "monogram", (company || "?").trim().charAt(0).toUpperCase());
}

function renderDetail() {
  const pane = document.querySelector("#detail");
  const note = document.querySelector("#note");
  if (note && document.activeElement === note) return;
  pane.classList.toggle("open", Boolean(state.detail));
  if (!state.detail) {
    pane.replaceChildren();
    const empty = el("div", "empty-detail");
    const badge = el("span", "badge-ico");
    badge.innerHTML = `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="7" width="16" height="13" rx="2"/><path d="M8 7V6a4 4 0 0 1 8 0v1"/></svg>`;
    empty.append(
      badge,
      el("h2", null, "Escolha uma vaga"),
      el("p", null, "Local, salário, stack e o link para se candidatar aparecem aqui. Candidatar guia você pelo processo; Acompanhar move a vaga pelas etapas.")
    );
    pane.append(empty);
    return;
  }

  const job = state.detail;
  pane.replaceChildren();
  if (window.matchMedia("(max-width: 1100px)").matches) {
    const close = el("button", "ghost close-detail", "Fechar");
    close.dataset.tip = "Voltar para a lista";
    close.type = "button";
    close.addEventListener("click", () => {
      state.selectedId = null;
      state.detail = null;
      pane.classList.remove("open");
      renderDetail();
      renderList();
    });
    pane.append(close);
  }

  pane.append(el("p", "kicker", (job.regions || []).map(regionName).join(" · ") || "Região não definida"));
  pane.append(el("h2", null, job.title));
  const company = el("p", "company", job.company || "Empresa não informada");
  if (job.companyUrl) {
    const link = el("a", null, job.company);
    link.href = job.companyUrl;
    link.target = "_blank";
    link.rel = "noreferrer";
    company.replaceChildren(link);
  }
  pane.append(company);
  pane.append(detailTabs());
  if (state.detailTab === "apply") {
    renderApplyFlow(pane, job);
    return;
  }
  if (state.detailTab === "track") {
    renderTrack(pane, job);
    return;
  }

  const facts = el("div", "facts");
  fact(facts, "Onde", job.location || "Não informado");
  fact(facts, "Modalidade", workplaceLabel[job.workplace] || "Não informado");
  fact(facts, "Salário", job.salary || "Não divulgado");
  fact(facts, "Senioridade", job.seniority || "Não informado");
  fact(facts, "Contrato", job.employment || "Não informado");
  fact(facts, "Publicada", [job.listedAgo, formatWhen(job.postedAt)].filter(Boolean).join(" · ") || "Sem data");
  fact(facts, "Função", job.jobFunction || "Não informado");
  fact(facts, "Setor", job.industry || "Não informado");
  pane.append(facts);

  if ((job.stack || []).length) {
    const tags = el("div", "tags");
    for (const skill of job.stack) tags.append(el("span", "tag", skill));
    pane.append(tags);
  }

  const links = el("div", "links");
  if (job.applyUrl) links.append(linkButton(job.applyUrl.includes("linkedin.com") ? "Candidatar no LinkedIn" : "Candidatar no site da empresa", job.applyUrl, true));
  if (job.sourceUrl && job.sourceUrl !== job.applyUrl) links.append(linkButton("Ver no LinkedIn", job.sourceUrl, false));
  const copy = el("button", "ghost", "Copiar link");
  copy.dataset.tip = "Copiar o endereço para se candidatar";
  copy.type = "button";
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(job.applyUrl || job.sourceUrl || "");
    copy.textContent = "Link copiado";
  });
  links.append(copy);
  pane.append(links);

  const actions = el("div", "actions");
  actions.append(statusButton("Salva", "saved", "Guardar esta vaga para depois"));
  actions.append(statusButton("Candidatei-me", "applied", "Marcar que você se candidatou"));
  actions.append(statusButton("Entrevista", "interview", "Marcar uma entrevista"));
  actions.append(statusButton("Proposta", "offer", "Marcar uma proposta"));
  actions.append(statusButton("Recusada", "rejected", "Encerrar este processo"));
  actions.append(statusButton(
    job.status === "hidden" ? "Restaurar" : "Ocultar",
    job.status === "hidden" ? "seen" : "hidden",
    job.status === "hidden" ? "Devolver a vaga para a lista" : "Tirar da lista. Ela não volta como nova"
  ));
  pane.append(actions);

  if (job.appliedAt) pane.append(el("p", "muted", `Candidatura em ${formatWhen(job.appliedAt)}`));
  if (job.insight) pane.append(el("p", "muted", job.insight));

  const noteBox = el("div", "note-box");
  noteBox.append(el("span", "kicker", "Nota"));
  const area = el("textarea");
  area.id = "note";
  area.placeholder = "Onde parei, com quem falei, salário pedido";
  area.value = job.note || "";
  noteBox.append(area);
  const saveNote = el("button", "ghost", "Salvar nota");
  saveNote.type = "button";
  saveNote.addEventListener("click", () => patchJob(job.status));
  noteBox.append(saveNote);
  pane.append(noteBox);

  pane.append(el("h3", null, "Descrição"));
  if (state.detailLoading) pane.append(el("p", null, "Lendo o anúncio no LinkedIn…"));
  else pane.append(el("div", "description", job.description || job.summary || "A descrição pública ainda não chegou. O link para se candidatar acima continua funcionando."));
  pane.append(el("p", "muted", "Fonte: LinkedIn"));
}

function detailTabs() {
  const tabs = el("div", "detail-tabs");
  for (const [value, label, tip] of [
    ["review", "Resumo", "Fatos, stack e a vaga completa"],
    ["apply", "Candidatar", "Ler, abrir o formulário e confirmar"],
    ["track", "Acompanhar", "Mover a vaga pelo processo"]
  ]) {
    const button = el("button", state.detailTab === value ? "on" : "", label);
    button.type = "button";
    button.dataset.tip = tip;
    button.addEventListener("click", () => {
      state.detailTab = value;
      renderDetail();
    });
    tabs.append(button);
  }
  return tabs;
}

function applyProgress(id) {
  const fallback = { read: false, opened: false, submitted: false };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(`vagas.apply.${id}`) || "{}") };
  } catch {
    return fallback;
  }
}

function saveApplyProgress(id, patch) {
  const next = { ...applyProgress(id), ...patch };
  localStorage.setItem(`vagas.apply.${id}`, JSON.stringify(next));
  return next;
}

function renderApplyFlow(pane, job) {
  const progress = applyProgress(job.id);
  const steps = el("ol", "steps");
  steps.append(applyStep("1", "Revisar a vaga", progress.read, "Local, salário e stack estão no Resumo.", () => {
    saveApplyProgress(job.id, { read: true });
    state.detailTab = "review";
    renderDetail();
  }, progress.read ? "Revisada" : "Abrir resumo"));
  const open = el("button", "primary", progress.opened ? "Candidatura aberta" : "Abrir candidatura");
  open.type = "button";
  open.dataset.tip = "Abre a vaga e marca esta etapa";
  open.addEventListener("click", () => {
    saveApplyProgress(job.id, { read: true, opened: true });
    const url = job.applyUrl || job.sourceUrl;
    if (url) window.open(url, "_blank", "noopener");
    renderDetail();
  });
  const second = el("li", progress.opened ? "done" : "");
  second.append(el("strong", null, "2. Abrir a candidatura"), el("p", null, "Isso sai do app e abre o LinkedIn ou o site da empresa."), open);
  steps.append(second);
  const confirm = el("button", "primary", job.status === "applied" || progress.submitted ? "Marcada como candidatada" : "Eu me candidatei");
  confirm.type = "button";
  confirm.dataset.tip = "Salva a data e move a vaga para Candidatadas";
  confirm.addEventListener("click", async () => {
    saveApplyProgress(job.id, { read: true, opened: true, submitted: true });
    await patchJob("applied");
    state.flow = "applied";
    sessionStorage.setItem("vagas.flow", "applied");
    state.filters.status = "applied";
    saveFilters();
    applyFilterChips();
    paintFlow();
  });
  const third = el("li", progress.submitted || job.status === "applied" ? "done" : "");
  third.append(el("strong", null, "3. Confirmar a candidatura"), el("p", null, "Escreva uma nota se quiser e confirme. A vaga vai para Candidatadas."));
  const noteBox = el("div", "note-box");
  const area = el("textarea");
  area.id = "note";
  area.placeholder = "Para quem escreveu, salário pedido, data de retorno";
  area.value = job.note || "";
  noteBox.append(area);
  third.append(noteBox, confirm);
  steps.append(third);
  pane.append(steps);
}

function applyStep(number, title, done, text, action, actionLabel) {
  const item = el("li", done ? "done" : "");
  item.append(el("strong", null, `${number}. ${title}`), el("p", null, text));
  const button = el("button", "ghost", actionLabel);
  button.type = "button";
  button.addEventListener("click", action);
  item.append(button);
  return item;
}

function renderTrack(pane, job) {
  const trail = el("div", "trail");
  for (const [status, label] of [["saved", "Salva"], ["applied", "Candidatada"], ["interview", "Entrevista"], ["offer", "Proposta"]]) {
    const button = el("button", job.status === status ? "primary" : "ghost", label);
    button.type = "button";
    button.dataset.tip = `Mover esta vaga para ${label}`;
    button.addEventListener("click", () => patchJob(status));
    trail.append(button);
  }
  pane.append(el("p", "kicker", "Etapas"), trail);
  if (job.appliedAt) pane.append(el("p", "muted", `Candidatura em ${formatWhen(job.appliedAt)}`));
  const noteBox = el("div", "note-box");
  noteBox.append(el("span", "kicker", "Nota"));
  const area = el("textarea");
  area.id = "note";
  area.placeholder = "Horário da entrevista, entrevistador, próximo passo";
  area.value = job.note || "";
  noteBox.append(area);
  const saveNote = el("button", "ghost", "Salvar nota");
  saveNote.type = "button";
  saveNote.addEventListener("click", () => patchJob(job.status));
  noteBox.append(saveNote);
  pane.append(noteBox);
  const actions = el("div", "actions");
  actions.append(statusButton("Recusada", "rejected", "Encerrar este processo"));
  actions.append(statusButton(job.status === "hidden" ? "Restaurar" : "Ocultar", job.status === "hidden" ? "seen" : "hidden", "Tirar da lista"));
  pane.append(actions);
}

function fact(parent, label, value) {
  const box = el("div");
  box.append(el("span", null, label), document.createTextNode(value));
  parent.append(box);
}

function linkButton(label, href, primary) {
  const link = el("a", primary ? "btn primary" : "btn ghost", label);
  link.href = href;
  link.target = "_blank";
  link.rel = "noreferrer";
  link.dataset.tip = primary ? "Abrir a página para se candidatar" : "Abrir o anúncio no LinkedIn";
  return link;
}

function statusButton(label, status, tip) {
  const button = el("button", state.detail?.status === status ? "primary" : "ghost", label);
  button.type = "button";
  button.dataset.tip = tip;
  button.addEventListener("click", () => patchJob(status));
  return button;
}

async function selectJob(id) {
  const token = ++selectToken;
  state.selectedId = id;
  if (state.flow === "apply") state.detailTab = "apply";
  state.detailLoading = false;
  renderList();
  try {
    const job = await readJson(await fetch(`/api/jobs/${id}?markSeen=true`));
    if (token !== selectToken) return;
    state.detail = job;
    renderDetail();
    if (!job.hasDescription) {
      state.detailLoading = true;
      renderDetail();
      const response = await fetch(`/api/jobs/${id}/detail`, { method: "POST" });
      if (token !== selectToken) return;
      state.detailLoading = false;
      if (response.ok) state.detail = await response.json();
      else setProblem("A descrição não carregou. O link para se candidatar continua disponível.");
      renderDetail();
    }
    await loadJobs();
    await refreshStatus();
  } catch (error) {
    if (token === selectToken) setProblem(error.message);
  }
}

async function patchJob(status) {
  if (!state.detail) return;
  const note = document.querySelector("#note")?.value ?? state.detail.note ?? "";
  try {
    state.detail = await readJson(await fetch(`/api/jobs/${state.detail.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, note })
    }));
    if (status === "hidden" && state.filters.status !== "hidden") {
      state.selectedId = null;
      state.detail = null;
    }
    setProblem("");
    renderDetail();
    await loadJobs();
    await refreshStatus();
  } catch (error) {
    setProblem(error.message);
  }
}

function renderProfiles() {
  const list = document.querySelector("#profileList");
  list.replaceChildren();
  for (const profile of state.profiles) {
    const item = el("li", "profile");
    item.append(el("b", null, profile.name));
    const row = el("div", "row");
    const toggle = el("button", null, profile.enabled ? "Ativa" : "Pausada");
    toggle.type = "button";
    toggle.addEventListener("click", () => saveProfile({ ...profile, enabled: !profile.enabled }, profile.id));
    const edit = el("button", null, "Editar");
    edit.type = "button";
    edit.addEventListener("click", () => startEdit(profile));
    const remove = el("button", null, "Excluir");
    remove.type = "button";
    remove.addEventListener("click", () => removeProfile(profile));
    row.append(toggle, edit, remove);
    item.append(row);
    const where = (profile.regions || []).map(regionName).join(", ");
    const language = profile.filters?.language === "en" ? "Inglês" : "Português";
    item.append(el("small", null, `${profile.keywords} · ${where} · ${recencyLabel(profile.recency)} · ${language} · ${profile.pages} página(s)`));
    list.append(item);
  }
}

function recencyLabel(value) {
  if (value === "day") return "24 horas";
  if (value === "month") return "último mês";
  if (value === "any") return "qualquer data";
  return "última semana";
}

function checkedValues(form, name) {
  return [...form.querySelectorAll(`input[name=${name}]:checked`)].map(box => box.value);
}

function setChecked(form, name, values) {
  const selected = new Set(values || []);
  for (const box of form.querySelectorAll(`input[name=${name}]`))
    box.checked = selected.has(box.value);
}

function startEdit(profile) {
  const form = document.querySelector("#profileForm");
  form.elements.name.value = profile.name;
  form.elements.keywords.value = profile.keywords;
  form.elements.recency.value = profile.recency;
  form.elements.pages.value = profile.pages;
  form.elements.enabled.checked = profile.enabled;
  for (const box of form.querySelectorAll("input[name=region]"))
    box.checked = profile.regions.includes(box.value);
  const filters = profile.filters || {};
  setChecked(form, "experience", filters.experience);
  setChecked(form, "jobType", filters.jobTypes);
  setChecked(form, "workplaceSearch", filters.workplaces);
  form.elements.easyApply.checked = Boolean(filters.easyApply);
  form.elements.sort.value = filters.sort || "DD";
  form.elements.salary.value = filters.salary || "";
  form.elements.language.value = filters.language || "pt";
  state.editingId = profile.id;
  document.querySelector("#profileHeading").textContent = "Editar busca";
  document.querySelector("#profileSave").textContent = "Salvar";
  document.querySelector("#profileCancel").hidden = false;
}

function resetForm() {
  document.querySelector("#profileForm").reset();
  document.querySelector("#profileForm").elements.enabled.checked = true;
  for (const box of document.querySelectorAll("#profileForm input[name=region]")) box.checked = box.value === "remoto";
  state.editingId = null;
  document.querySelector("#profileHeading").textContent = "Nova busca";
  document.querySelector("#profileSave").textContent = "Adicionar";
  document.querySelector("#profileCancel").hidden = true;
}

function formProfile() {
  const form = document.querySelector("#profileForm");
  return {
    name: form.elements.name.value.trim(),
    keywords: form.elements.keywords.value.trim(),
    enabled: form.elements.enabled.checked,
    recency: form.elements.recency.value,
    pages: Number(form.elements.pages.value),
    regions: [...form.querySelectorAll("input[name=region]:checked")].map(box => box.value),
    filters: {
      experience: checkedValues(form, "experience"),
      jobTypes: checkedValues(form, "jobType"),
      workplaces: checkedValues(form, "workplaceSearch"),
      easyApply: form.elements.easyApply.checked,
      sort: form.elements.sort.value,
      salary: form.elements.salary.value,
      language: form.elements.language.value
    }
  };
}

async function saveProfile(profile, id) {
  const response = await fetch(id ? `/api/profiles/${id}` : "/api/profiles", {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile)
  });
  await readJson(response);
  await loadProfiles();
}

async function removeProfile(profile) {
  if (!confirm(`Excluir a busca "${profile.name}"? As vagas já salvas continuam na lista.`)) return;
  const response = await fetch(`/api/profiles/${profile.id}`, { method: "DELETE" });
  if (!response.ok && response.status !== 204) await readJson(response);
  if (state.editingId === profile.id) resetForm();
  await loadProfiles();
}

async function refreshStatus() {
  const status = await readJson(await fetch("/api/status"));
  state.running = status.running;
  document.querySelector("#searchNow").disabled = status.running;
  document.querySelector("#searchLabel").textContent = status.running ? "Buscando…" : "Buscar agora";
  renderStats(status.stats);
  renderLog(status.log || []);
  const latest = status.runs?.[0];
  document.querySelector("#runLine").textContent = latest?.message || (status.running ? "Buscando no LinkedIn…" : "Pronto para buscar.");
  return status;
}

function schedule(delay) {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(poll, delay);
}

async function poll() {
  try {
    const status = await refreshStatus();
    if (status.running) await loadJobs();
    schedule(status.running ? 1500 : 8000);
  } catch {
    schedule(8000);
  }
}

function applyFilterChips() {
  for (const group of document.querySelectorAll(".chips")) {
    const name = group.dataset.filter;
    for (const button of group.querySelectorAll("button"))
      button.classList.toggle("on", button.dataset.value === state.filters[name]);
  }
  document.querySelector("#q").value = state.filters.q;
  document.querySelector("#onlyRelevant").checked = state.filters.onlyRelevant;
  document.querySelector("#onlySalary").checked = state.filters.onlySalary;
  document.querySelector("#onlyEuropeHours").checked = state.filters.onlyEuropeHours;
}

function exportCsv() {
  const header = ["titulo", "empresa", "local", "modalidade", "salario", "senioridade", "contrato", "stack", "status", "regioes", "link", "nota"];
  const lines = [header.join(";")];
  for (const job of state.jobs) {
    const cells = [
      job.title, job.company, job.location, workplaceLabel[job.workplace] || "", job.salary, job.seniority,
      job.employment, (job.stack || []).join(", "), statusLabel[job.status] || job.status,
      (job.regions || []).map(regionName).join(", "), job.applyUrl || job.sourceUrl, job.note
    ].map(value => `"${String(value ?? "").replaceAll('"', '""')}"`);
    lines.push(cells.join(";"));
  }
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `jobs-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(link.href);
}

document.querySelectorAll(".chips").forEach(group => {
  group.addEventListener("click", async event => {
    const button = event.target.closest("button");
    if (!button) return;
    state.filters[group.dataset.filter] = button.dataset.value;
    if (group.dataset.filter === "status") syncFlowFromStatus(button.dataset.value);
    if (window.matchMedia("(max-width: 860px)").matches) document.body.classList.remove("side-open");
    saveFilters();
    applyFilterChips();
    state.jobsKey = "";
    await loadJobs();
  });
});

let queryTimer = 0;
document.querySelector("#q").addEventListener("input", event => {
  clearTimeout(queryTimer);
  queryTimer = setTimeout(async () => {
    state.filters.q = event.target.value.trim();
    saveFilters();
    state.jobsKey = "";
    await loadJobs();
  }, 250);
});

for (const id of ["onlyRelevant", "onlySalary", "onlyEuropeHours"]) {
  document.querySelector("#" + id).addEventListener("change", async event => {
    state.filters[id] = event.target.checked;
    saveFilters();
    state.jobsKey = "";
    await loadJobs();
  });
}

document.querySelector("#searchNow").addEventListener("click", async () => {
  setProblem("");
  document.querySelector("#searchNow").disabled = true;
  await fetch("/api/search", { method: "POST" });
  schedule(200);
});

document.querySelector("#export").addEventListener("click", exportCsv);
document.querySelector("#consoleToggle").addEventListener("click", () => {
  document.body.classList.toggle("console-collapsed");
  document.querySelector("#consoleLabel").textContent = document.body.classList.contains("console-collapsed") ? "Mostrar" : "Ocultar";
});

document.querySelector("#filtersToggle").addEventListener("click", () => {
  document.body.classList.toggle("side-open");
});

document.querySelector("#scrim").addEventListener("click", () => {
  document.body.classList.remove("side-open");
});

const tip = document.querySelector("#tip");
function placeTip(host) {
  const text = host?.dataset?.tip;
  if (!text) {
    tip.hidden = true;
    return;
  }
  tip.textContent = text;
  tip.hidden = false;
  const rect = host.getBoundingClientRect();
  const width = tip.offsetWidth;
  const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
  const below = rect.bottom + 8;
  tip.style.left = `${left}px`;
  tip.style.top = `${below + tip.offsetHeight > window.innerHeight - 8 ? Math.max(8, rect.top - tip.offsetHeight - 8) : below}px`;
}

document.addEventListener("pointerdown", () => { tip.hidden = true; });
document.addEventListener("pointerover", event => placeTip(event.target.closest("[data-tip]")));
document.addEventListener("focusin", event => placeTip(event.target.closest("[data-tip]")));
document.addEventListener("pointerout", event => {
  if (event.target.closest("[data-tip]")) tip.hidden = true;
});
document.addEventListener("focusout", () => { tip.hidden = true; });
document.addEventListener("scroll", () => { tip.hidden = true; }, true);

document.querySelector("#profileForm").addEventListener("submit", async event => {
  event.preventDefault();
  try {
    await saveProfile(formProfile(), state.editingId);
    resetForm();
    setProblem("");
  } catch (error) {
    setProblem(error.message);
  }
});

document.querySelector("#profileCancel").addEventListener("click", resetForm);

function paintFlow() {
  for (const button of document.querySelectorAll("#flowTabs button"))
    button.classList.toggle("on", button.dataset.flow === state.flow);
}

function syncFlowFromStatus(status) {
  const match = Object.entries(flowStatus).find(([, value]) => value === status);
  if (!match) return;
  state.flow = match[0];
  sessionStorage.setItem("vagas.flow", state.flow);
  paintFlow();
}

async function setFlow(flow) {
  state.flow = flow;
  sessionStorage.setItem("vagas.flow", flow);
  state.filters.status = flowStatus[flow] || "all";
  if (flow === "apply" && state.detail) state.detailTab = "apply";
  saveFilters();
  applyFilterChips();
  paintFlow();
  state.jobsKey = "";
  await loadJobs();
  renderDetail();
}

document.querySelector("#flowTabs").addEventListener("click", event => {
  const button = event.target.closest("button");
  if (button) setFlow(button.dataset.flow);
});

state.filters.status = flowStatus[state.flow] || "all";
applyFilterChips();
paintFlow();
loadMeta().then(loadProfiles).then(loadJobs).then(poll).catch(error => setProblem(error.message));
