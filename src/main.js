import {
  blankList, daysUntil, expiryBand, loadData, makeId, parseBatch,
  parseBrazilianNumber, saveData, sortByExpiry, validateProduct
} from "./domain.js";
import { Capacitor } from "@capacitor/core";
import { BarcodeFormat, BarcodeScanner } from "@capacitor-mlkit/barcode-scanning";

const $ = (selector, root = document) => root.querySelector(selector);
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));
const money = (value) => new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(Number(value) || 0);
const dateBR = (value) => value ? new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${value}T00:00:00Z`)) : "—";

const app = $("#app");
const data = loadData();
if (!data.lists.length) data.lists.push(blankList());
let activeId = data.lists[0].id;
let searchTerm = "";
let batchPreview = null;
let editingCatalog = false;
let editingCatalogEan = null;
let catalogSearchTerm = "";
let scannerStream = null;
let scannerTimer = null;
let scannerStarting = false;
let scannerNativeActive = false;
let scannerNativeListener = null;
let toastTimer = null;

const currentList = () => data.lists.find((list) => list.id === activeId) ?? data.lists[0];
const persist = () => {
  const saved = saveData(data);
  const status = $("#save-status");
  if (status) status.textContent = saved ? "Salvo neste dispositivo" : "Falha ao salvar";
  return saved;
};
const notify = (message) => {
  const toast = $("#toast");
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2800);
};

function render() {
  const list = currentList();
  if (!list) return;
  const visibleLists = data.lists.filter((item) =>
    [item.store, item.company, item.promoter, item.baseDate, item.month].join(" ").toLocaleLowerCase("pt-BR").includes(searchTerm.toLocaleLowerCase("pt-BR"))
  );
  app.innerHTML = `
    <header class="topbar">
      <a class="brand" href="#" aria-label="ClickDate início">
        <span class="brand-mark" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M10 12v24M15 12v24M21 12v24M28 12v24M33 12v24M38 12v24"/><path class="check" d="M8 41h32"/></svg></span>
        <span><strong>ClickDate</strong><small>Controle de Data Crítica</small></span>
      </a>
      <div class="top-actions"><span id="save-status" class="save-status">Salvo neste dispositivo</span><button class="icon-button" id="install-button" hidden title="Instalar ClickDate">⇩ <span>Instalar</span></button></div>
    </header>
    <main class="layout">
      <aside class="sidebar">
        <div class="sidebar-heading"><div><span class="eyebrow">ESPAÇO DE TRABALHO</span><h2>Minhas listas</h2></div><button class="button button-small button-primary" id="new-list" aria-label="Criar lista">＋ Nova</button></div>
        <label class="search-box"><span aria-hidden="true">⌕</span><input id="list-search" type="search" placeholder="Buscar loja, empresa..." value="${escapeHtml(searchTerm)}" aria-label="Buscar listas"></label>
        <div class="list-items">${visibleLists.length ? visibleLists.map((item) => `
          <button class="list-item ${item.id === activeId ? "selected" : ""}" data-list="${escapeHtml(item.id)}">
            <span class="list-icon">▤</span><span class="list-copy"><strong>${escapeHtml(item.store || "Nova lista")}</strong><small>${escapeHtml(item.company || "Sem empresa")} · ${item.products.length} produtos</small></span>
            <span class="list-chevron">›</span>
          </button>`).join("") : `<div class="empty-search">Nenhuma lista encontrada.</div>`}</div>
        <div class="sidebar-bottom"><button class="text-button" id="catalog-button">▦ Catálogo de produtos</button><p>Seus dados ficam salvos neste dispositivo.</p></div>
      </aside>
      <section class="workspace">
        <div class="page-heading">
          <div><div class="breadcrumb">Listas <span>›</span> <span>${escapeHtml(list.store || "Nova lista")}</span></div><h1>${escapeHtml(list.store || "Nova lista")}</h1><p>Organize os vencimentos e priorize a venda dos produtos.</p>
            <div class="print-meta">Empresa: ${escapeHtml(list.company || "—")} · Promotor: ${escapeHtml(list.promoter || "—")} · Data-base: ${dateBR(list.baseDate)} · Mês: ${escapeHtml(list.month || "—")}</div>
          </div>
          <div class="heading-actions">          <button class="button button-outline" id="duplicate-list">⧉ <span>Duplicar</span></button><button class="button button-outline" id="save-list">✓ <span>Salvar lista atual</span></button><button class="button button-danger-outline" id="delete-list" title="Excluir lista">Excluir</button></div>
        </div>
        <div class="alert-banner"><span class="alert-icon">!</span><span><strong>Produtos com vencimento próximo. Priorizar a venda</strong><small>Confira os itens em vermelho, laranja e amarelo abaixo.</small></span></div>
        <section class="card list-details">
          <div class="section-title"><div><span class="eyebrow">IDENTIFICAÇÃO</span><h2>Dados da lista</h2></div><span class="autosave-label"><i></i> Salvamento automático ativo</span></div>
          <div class="form-grid">
            <label>Loja<input name="store" value="${escapeHtml(list.store)}" placeholder="Ex.: Supermercado Central"></label>
            <label>Mês de referência<input name="month" type="month" value="${escapeHtml(list.month)}"></label>
            <label>Promotor<input name="promoter" value="${escapeHtml(list.promoter)}" placeholder="Nome do promotor"></label>
            <label>Empresa<input name="company" value="${escapeHtml(list.company)}" placeholder="Nome da empresa"></label>
            <label>Data-base<input name="baseDate" type="date" value="${escapeHtml(list.baseDate)}"></label>
            <label>Margem (%)<input name="margin" type="number" min="0" max="100" step="0.1" value="${escapeHtml(list.margin)}"><small class="field-note">Informativa; não gera preço sugerido.</small></label>
          </div>
        </section>
        ${renderMetrics(list)}
        <section class="card products-card">
          <div class="section-title products-title"><div><span class="eyebrow">ACOMPANHAMENTO</span><h2>Produtos <span class="count-badge">${list.products.length}</span></h2></div>
            <div class="report-actions"><button class="button button-outline" id="export-image">▧ <span>Imagem</span></button><button class="button button-outline" id="export-pdf">▤ <span>PDF / Imprimir</span></button></div>
          </div>
          <div class="table-toolbar"><div class="legend"><span><i class="dot red"></i>Até 7 dias</span><span><i class="dot orange"></i>8–15 dias</span><span><i class="dot yellow"></i>16–30 dias</span><span><i class="dot green"></i>Acima de 30</span></div>
            <button class="button button-primary" id="add-product">＋ Adicionar produto</button></div>
          ${renderProductForm()}
          ${renderBatchPanel()}
          ${renderProducts(list)}
          <div class="table-footer"><span>${list.products.length} ${list.products.length === 1 ? "produto cadastrado" : "produtos cadastrados"}</span><strong>Total da lista: ${money(list.products.reduce((sum, product) => sum + Number(product.quantity) * Number(product.price), 0))}</strong></div>
        </section>
        <footer class="app-footer"><span>© ClickDate · Controle de Data Crítica</span><span>Dados armazenados localmente · <a href="/README.md" target="_blank" rel="noreferrer">Sobre o app</a></span></footer>
      </section>
    </main>
    <div id="toast" class="toast" role="status" aria-live="polite"></div>
    <dialog id="catalog-dialog" class="modal"><div id="catalog-content"></div></dialog>`;
  bindEvents();
  persist();
}

function summarize(list) {
  const bands = { expired: 0, critical: 0, high: 0, medium: 0, safe: 0 };
  let units = 0;
  let value = 0;
  let exposed = 0;
  let markdownDone = 0;
  let markdownPending = 0;
  for (const product of list.products) {
    const days = daysUntil(product.expiry, list.baseDate);
    const band = expiryBand(days);
    if (bands[band] !== undefined) bands[band] += 1;
    const total = Number(product.quantity) * Number(product.price);
    units += Number(product.quantity);
    value += total;
    if (days !== null && days <= 30) exposed += total;
    if (product.markdown) markdownDone += 1;
    else if (days !== null && days <= 30) markdownPending += 1;
  }
  return { bands, units, value, exposed, markdownDone, markdownPending };
}

function renderMetrics(list) {
  const totals = summarize(list);
  const cards = [
    ["Produtos", list.products.length, "itens cadastrados", "▤", "purple"],
    ["Unidades", totals.units, "unidades na lista", "▦", "gold"],
    ["Valor total", money(totals.value), "valor dos produtos", "R$", "purple"],
    ["Exposição estimada", money(totals.exposed), "vencidos ou até 30 dias", "◷", "orange"]
  ];
  const bars = [
    ["Vencidos", totals.bands.expired, "expired"], ["0–7 dias", totals.bands.critical, "critical"],
    ["8–15 dias", totals.bands.high, "high"], ["16–30 dias", totals.bands.medium, "medium"], ["+30 dias", totals.bands.safe, "safe"]
  ];
  return `<section class="metrics-grid">${cards.map(([title, value, note, icon, tone]) => `<article class="metric-card"><div class="metric-top"><span>${title}</span><span class="metric-icon ${tone}">${icon}</span></div><strong>${value}</strong><small>${note}</small></article>`).join("")}</section>
  <section class="summary-row"><article class="card distribution"><div class="section-title compact"><div><span class="eyebrow">RESUMO</span><h2>Faixas de vencimento</h2></div></div><div class="distribution-content">${bars.map(([label, value, band]) => `<div class="bar-row"><span>${label}</span><div class="bar-track"><i class="bar-${band}" style="width:${list.products.length ? Math.max(value ? 7 : 0, value / list.products.length * 100) : 0}%"></i></div><strong>${value}</strong></div>`).join("")}</div></article>
  <article class="card markdown-summary"><div class="section-title compact"><div><span class="eyebrow">REBAIXAS</span><h2>Controle de rebaixa</h2></div></div><div class="markdown-numbers"><div><strong>${totals.markdownDone}</strong><span>Realizadas</span></div><div><strong>${totals.markdownPending}</strong><span>Pendentes</span></div></div><p>Margem informativa: ${escapeHtml(list.margin)}%. Preços sugeridos não são calculados.</p></article></section>`;
}

function renderProductForm() {
  return `<form id="product-form" class="product-entry" hidden>
    <div class="entry-heading"><div><strong>Novo produto</strong><small>Quantidade e vencimento são definidos para esta lista.</small></div><button type="button" class="close-entry" id="close-entry" aria-label="Fechar">×</button></div>
    <div class="entry-grid">
      <label class="ean-field">Código EAN<div class="input-with-action"><input name="ean" inputmode="numeric" autocomplete="off" placeholder="Digite ou leia o código"><button type="button" class="scan-button" id="scan-button" title="Ler código com a câmera" aria-label="Ler código de barras"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5v14M6 5v14M9 5v14M13 5v14M16 5v14M18 5v14M21 5v14" fill="none" stroke="currentColor" stroke-width="1.7"/></svg></button></div><small class="catalog-hint" id="ean-hint">EAN pode ser informado manualmente.</small></label>
      <label class="description-field">Descrição<input name="description" required placeholder="Nome do produto"></label>
      <label>Quantidade<input name="quantity" type="number" min="0.001" step="any" required placeholder="0"></label>
      <label>Preço unitário<input name="price" inputmode="decimal" required placeholder="0,00"></label>
      <label>Vencimento<input name="expiry" type="date" required></label>
      <label>Rebaixa<select name="markdown"><option value="false">Não</option><option value="true">Sim</option></select></label>
    </div><div class="camera-container" id="camera-container" hidden><video id="scanner-video" playsinline></video><p id="camera-message">Aponte a câmera para o código de barras.</p></div>
    <div class="entry-footer"><button type="button" class="button button-outline" id="paste-batch">Colar lista em lote</button><button class="button button-primary" type="submit">Adicionar produto</button></div>
  </form>`;
}

function renderBatchPanel() {
  return `<section class="batch-panel" id="batch-panel" hidden><div class="entry-heading"><div><strong>Adicionar produtos em lote</strong><small>Colunas: descrição, EAN, quantidade, preço, vencimento e rebaixa. Datas: AAAA-MM-DD ou DD/MM/AAAA.</small></div><button type="button" class="close-entry" id="close-batch">×</button></div>
    <textarea id="batch-text" rows="5" placeholder="Descrição&#9;EAN&#9;Quantidade&#9;Preço&#9;Vencimento&#9;Rebaixa&#10;Leite integral&#9;7891234567890&#9;12&#9;5,99&#9;25/12/2026&#9;Não"></textarea>
    <div class="entry-footer"><button type="button" class="button button-outline" id="preview-batch">Conferir prévia</button></div><div id="batch-preview"></div></section>`;
}

function renderProducts(list) {
  if (!list.products.length) return `<div class="empty-products"><div class="empty-illustration">▤</div><strong>Nenhum produto nesta lista</strong><span>Adicione produtos individualmente ou importe uma lista em lote.</span><button class="button button-primary" id="empty-add">＋ Adicionar primeiro produto</button></div>`;
  const products = sortByExpiry(list.products, list.baseDate);
  return `<div class="table-wrap"><table><thead><tr><th>Produto</th><th>EAN</th><th>Qtd.</th><th>Preço un.</th><th>Vencimento</th><th>Dias</th><th>Rebaixa</th><th>Total</th><th><span class="sr-only">Ações</span></th></tr></thead><tbody>${products.map((product) => {
    const days = daysUntil(product.expiry, list.baseDate);
    const band = expiryBand(days);
    const sunday = product.expiry && new Date(`${product.expiry}T00:00:00`).getDay() === 0;
    const dayLabel = days < 0 ? `${Math.abs(days)} d vencido` : days === 0 ? "Hoje" : `${days} dias`;
    return `<tr class="product-row band-${band}" data-product="${escapeHtml(product.id)}">
      <td><span class="product-description">${escapeHtml(product.description)}</span>${product.ean ? `<small class="mobile-ean">${escapeHtml(product.ean)}</small>` : ""}</td>
      <td class="muted-cell">${escapeHtml(product.ean || "—")}</td><td>${escapeHtml(product.quantity)}</td><td>${money(product.price)}</td>
      <td>${dateBR(product.expiry)} ${sunday ? `<span class="sunday-badge">DOMINGO</span>` : ""}</td>
      <td><span class="days-badge badge-${band}">${dayLabel}</span></td><td><span class="markdown-badge ${product.markdown ? "done" : ""}">${product.markdown ? "Sim" : "Não"}</span></td>
      <td><strong>${money(Number(product.quantity) * Number(product.price))}</strong></td><td><button class="row-action edit-product" title="Editar produto">✎</button><button class="row-action remove-product" title="Excluir produto">×</button></td>
    </tr>`;
  }).join("")}</tbody></table></div>`;
}

function bindEvents() {
  $("#new-list").addEventListener("click", () => {
    const list = blankList();
    data.lists.unshift(list);
    activeId = list.id;
    render();
    notify("Nova lista criada.");
  });
  $("#list-search").addEventListener("input", (event) => { searchTerm = event.target.value; const cursor = event.target.selectionStart; render(); const input = $("#list-search"); input.focus(); input.setSelectionRange(cursor, cursor); });
  document.querySelectorAll("[data-list]").forEach((button) => button.addEventListener("click", () => { activeId = button.dataset.list; render(); }));
  document.querySelectorAll(".list-details input").forEach((input) => input.addEventListener("input", () => {
    const list = currentList();
    list[input.name] = input.name === "margin" ? Number(input.value) : input.value;
    list.updatedAt = new Date().toISOString();
    persist();
    const title = $(".page-heading h1");
    if (input.name === "store" && title) title.textContent = input.value || "Nova lista";
  }));
  document.querySelectorAll(".list-details input").forEach((input) => input.addEventListener("change", render));
  $("#save-list").addEventListener("click", () => { persist(); notify("Lista salva neste dispositivo."); });
  $("#duplicate-list").addEventListener("click", () => {
    const copy = structuredClone(currentList());
    copy.id = makeId();
    copy.store = `${copy.store || "Nova lista"} (cópia)`;
    copy.products = copy.products.map((product) => ({ ...product, id: makeId() }));
    copy.updatedAt = new Date().toISOString();
    data.lists.unshift(copy); activeId = copy.id; render(); notify("Lista duplicada.");
  });
  $("#delete-list").addEventListener("click", () => {
    if (!confirm(`Excluir a lista “${currentList().store || "Nova lista"}” e seus produtos?`)) return;
    if (data.lists.length === 1) data.lists = [blankList()];
    else data.lists = data.lists.filter((item) => item.id !== activeId);
    activeId = data.lists[0].id; render(); notify("Lista excluída.");
  });
  $("#add-product").addEventListener("click", showProductForm);
  $("#empty-add")?.addEventListener("click", showProductForm);
  $("#close-entry").addEventListener("click", () => { stopScanner(); $("#product-form").hidden = true; });
  $("#product-form").addEventListener("submit", submitProduct);
  $("#product-form [name=ean]").addEventListener("input", fillFromCatalog);
  $("#product-form [name=ean]").addEventListener("keydown", (event) => { if (event.key === "Enter") { event.preventDefault(); fillFromCatalog(); } });
  $("#paste-batch").addEventListener("click", () => { $("#batch-panel").hidden = false; $("#batch-text").focus(); });
  $("#close-batch").addEventListener("click", () => { $("#batch-panel").hidden = true; batchPreview = null; });
  $("#preview-batch").addEventListener("click", showBatchPreview);
  $("#export-pdf").addEventListener("click", () => window.print());
  $("#export-image").addEventListener("click", exportImage);
  $("#scan-button").addEventListener("click", toggleScanner);
  $("#catalog-button").addEventListener("click", openCatalog);
  $("#install-button").addEventListener("click", installApp);
  document.querySelectorAll(".edit-product").forEach((button) => button.addEventListener("click", () => editProduct(button.closest("tr").dataset.product)));
  document.querySelectorAll(".remove-product").forEach((button) => button.addEventListener("click", () => removeProduct(button.closest("tr").dataset.product)));
}

function showProductForm(product) {
  const form = $("#product-form");
  form.hidden = false;
  $("#batch-panel").hidden = true;
  form.reset();
  if (product) {
    for (const key of ["ean", "description", "quantity", "price", "expiry"]) form.elements[key].value = product[key] ?? "";
    form.elements.markdown.value = String(Boolean(product.markdown));
    form.dataset.editing = product.id;
    $(".entry-heading strong", form).textContent = "Editar produto";
    $("button[type=submit]", form).textContent = "Salvar alterações";
  } else {
    delete form.dataset.editing;
    $(".entry-heading strong", form).textContent = "Novo produto";
    $("button[type=submit]", form).textContent = "Adicionar produto";
  }
  form.scrollIntoView({ behavior: "smooth", block: "center" });
  form.elements.ean.focus();
}

function fillFromCatalog() {
  const ean = $("#product-form [name=ean]").value.replace(/\D/g, "");
  const product = data.catalog.find((item) => item.ean === ean);
  const hint = $("#ean-hint");
  if (product) {
    $("#product-form [name=description]").value = product.description;
    $("#product-form [name=price]").value = String(product.price).replace(".", ",");
    hint.textContent = "Produto reconhecido no catálogo; quantidade e vencimento serão informados para esta lista.";
    hint.classList.add("recognized");
    playBeep();
  } else {
    hint.textContent = ean.length >= 8 ? "EAN novo; ao salvar, descrição e preço serão memorizados." : "EAN pode ser informado manualmente.";
    hint.classList.remove("recognized");
  }
}

function submitProduct(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const fields = Object.fromEntries(new FormData(form).entries());
  const product = {
    id: form.dataset.editing || makeId(),
    description: fields.description.trim(),
    ean: fields.ean.replace(/\D/g, ""),
    quantity: parseBrazilianNumber(fields.quantity),
    price: parseBrazilianNumber(fields.price),
    expiry: fields.expiry,
    markdown: fields.markdown === "true"
  };
  const errors = validateProduct(product);
  if (errors.length) { notify(errors.join(" ")); return; }
  const list = currentList();
  const index = list.products.findIndex((item) => item.id === product.id);
  if (index >= 0) list.products[index] = product;
  else list.products.push(product);
  rememberInCatalog(product);
  list.updatedAt = new Date().toISOString();
  render();
  notify(index >= 0 ? "Produto atualizado." : "Produto adicionado.");
}

function rememberInCatalog(product) {
  if (!product.ean) return;
  const item = { ean: product.ean, description: product.description, price: product.price };
  const index = data.catalog.findIndex((entry) => entry.ean === item.ean);
  if (index >= 0) data.catalog[index] = item;
  else data.catalog.push(item);
}

function editProduct(id) {
  const product = currentList().products.find((item) => item.id === id);
  if (product) showProductForm(product);
}

function removeProduct(id) {
  const product = currentList().products.find((item) => item.id === id);
  if (!product || !confirm(`Excluir “${product.description}” desta lista?`)) return;
  currentList().products = currentList().products.filter((item) => item.id !== id);
  render();
  notify("Produto excluído.");
}

function showBatchPreview() {
  batchPreview = parseBatch($("#batch-text").value);
  const target = $("#batch-preview");
  if (!batchPreview.length) { target.innerHTML = `<p class="validation-error">Cole ao menos uma linha de produto.</p>`; return; }
  target.innerHTML = `<div class="preview-heading"><strong>Prévia de importação</strong><span>${batchPreview.filter((item) => !item.errors.length).length} válidos · ${batchPreview.filter((item) => item.errors.length).length} com erro</span></div>
    <div class="table-wrap"><table class="preview-table"><thead><tr><th>Linha</th><th>Descrição</th><th>EAN</th><th>Qtd.</th><th>Preço</th><th>Vencimento</th><th>Rebaixa</th><th>Validação</th></tr></thead><tbody>${batchPreview.map((item, index) => `<tr class="${item.errors.length ? "invalid-row" : ""}"><td>${item.sourceLine}</td><td><input data-preview="${index}" data-field="description" value="${escapeHtml(item.description)}"></td><td><input data-preview="${index}" data-field="ean" value="${escapeHtml(item.ean)}"></td><td><input data-preview="${index}" data-field="quantity" value="${escapeHtml(item.quantity)}"></td><td><input data-preview="${index}" data-field="price" value="${escapeHtml(item.price)}"></td><td><input data-preview="${index}" data-field="expiry" placeholder="AAAA-MM-DD" value="${escapeHtml(item.expiry)}"></td><td><select data-preview="${index}" data-field="markdown"><option value="false" ${item.markdown ? "" : "selected"}>Não</option><option value="true" ${item.markdown ? "selected" : ""}>Sim</option></select></td><td class="${item.errors.length ? "validation-error" : "validation-ok"}">${item.errors.length ? escapeHtml(item.errors.join(" ")) : "Pronto"}</td></tr>`).join("")}</tbody></table></div>
    <div class="entry-footer"><button type="button" class="button button-primary" id="commit-batch" ${batchPreview.some((item) => item.errors.length) ? "disabled" : ""}>Adicionar ${batchPreview.filter((item) => !item.errors.length).length} produtos</button></div>`;
  target.querySelectorAll("[data-preview]").forEach((input) => input.addEventListener("input", () => {
    const item = batchPreview[Number(input.dataset.preview)];
    item[input.dataset.field] = input.dataset.field === "markdown" ? input.value === "true" : input.value;
    item.errors = validateProduct(item);
    const row = input.closest("tr");
    row.classList.toggle("invalid-row", item.errors.length > 0);
    const status = row.lastElementChild;
    status.className = item.errors.length ? "validation-error" : "validation-ok";
    status.textContent = item.errors.length ? item.errors.join(" ") : "Pronto";
    const validCount = batchPreview.filter((entry) => !entry.errors.length).length;
    const commit = $("#commit-batch");
    commit.disabled = validCount === 0 || validCount !== batchPreview.length;
    commit.textContent = `Adicionar ${validCount} produtos`;
  }));
  target.querySelectorAll("[data-field=markdown]").forEach((select) => select.addEventListener("change", () => {
    const item = batchPreview[Number(select.dataset.preview)];
    item.markdown = select.value === "true";
  }));
  $("#commit-batch")?.addEventListener("click", commitBatch);
}

function commitBatch() {
  const valid = batchPreview.filter((item) => !validateProduct(item).length);
  if (!valid.length) return;
  const list = currentList();
  for (const item of valid) {
    const { sourceLine, errors, ...product } = item;
    product.id = makeId();
    product.quantity = parseBrazilianNumber(product.quantity);
    product.price = parseBrazilianNumber(product.price);
    list.products.push(product);
    rememberInCatalog(product);
  }
  list.updatedAt = new Date().toISOString();
  render();
  notify(`${valid.length} produtos adicionados; os anteriores foram mantidos.`);
}

async function toggleScanner() {
  if (Capacitor.isNativePlatform()) {
    if (scannerNativeActive || scannerStarting) return;
    scannerStarting = true;
    try {
      await startNativeScanner();
    } finally {
      scannerStarting = false;
    }
    return;
  }
  if (scannerStream) { stopScanner(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !("BarcodeDetector" in window)) {
    $("#camera-container").hidden = false;
    $("#camera-message").textContent = "Leitura de código indisponível neste navegador. Digite o EAN manualmente.";
    notify("Leitor indisponível; use a digitação manual do EAN.");
    return;
  }
  try {
    const detector = new BarcodeDetector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
    scannerStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" } } });
    const video = $("#scanner-video");
    video.srcObject = scannerStream;
    $("#camera-container").hidden = false;
    $("#camera-message").textContent = "Aponte a câmera para o código de barras.";
    await video.play();
    scannerTimer = setInterval(async () => {
      if (!scannerStream || video.readyState < 2) return;
      try {
        const codes = await detector.detect(video);
        if (codes.length) {
          $("#product-form [name=ean]").value = codes[0].rawValue;
          fillFromCatalog();
          if (!data.catalog.some((item) => item.ean === codes[0].rawValue)) playBeep();
          $("#camera-message").textContent = `Código reconhecido: ${codes[0].rawValue}`;
          stopScanner();
        }
      } catch (error) {
        console.error("Falha ao ler código de barras.", error);
      }
    }, 350);
  } catch (error) {
    console.error("Não foi possível iniciar a câmera.", error);
    $("#camera-container").hidden = false;
    $("#camera-message").textContent = "Não foi possível acessar a câmera. Verifique a permissão ou digite o EAN manualmente.";
    notify("Câmera indisponível. Digite o EAN manualmente.");
    stopScanner();
  }
}

async function startNativeScanner() {
  try {
    const { camera } = await BarcodeScanner.requestPermissions();
    if (camera !== "granted") {
      $("#camera-container").hidden = false;
      $("#camera-message").textContent = "Permita o acesso à câmera para ler o código de barras ou digite o EAN manualmente.";
      notify("Permissão da câmera não concedida.");
      return;
    }

    scannerNativeListener = await BarcodeScanner.addListener("barcodesScanned", async ({ barcodes }) => {
      const ean = barcodes.find((barcode) => barcode.rawValue)?.rawValue;
      if (!ean) return;
      $("#product-form [name=ean]").value = ean;
      fillFromCatalog();
      if (!data.catalog.some((item) => item.ean === ean)) playBeep();
      await stopScanner();
      $("#camera-container").hidden = false;
      $("#camera-message").textContent = `Código reconhecido: ${ean}`;
    });
    scannerNativeActive = true;
    document.documentElement.classList.add("barcode-scanner-active");
    document.body.classList.add("barcode-scanner-active");
    await BarcodeScanner.startScan({ formats: [BarcodeFormat.Ean13, BarcodeFormat.Ean8, BarcodeFormat.UpcA, BarcodeFormat.UpcE] });
  } catch (error) {
    console.error("Não foi possível iniciar o leitor nativo.", error);
    await stopScanner();
    $("#camera-container").hidden = false;
    $("#camera-message").textContent = "Não foi possível iniciar a câmera. Verifique a permissão ou digite o EAN manualmente.";
    notify("Leitor indisponível. Digite o EAN manualmente.");
  }
}

async function stopScanner() {
  clearInterval(scannerTimer);
  scannerTimer = null;
  if (scannerStream) scannerStream.getTracks().forEach((track) => track.stop());
  scannerStream = null;
  if (scannerNativeActive) {
    scannerNativeActive = false;
    try {
      await BarcodeScanner.stopScan();
    } catch (error) {
      console.error("Não foi possível encerrar a câmera nativa.", error);
      notify("Não foi possível encerrar a câmera. Feche o leitor e tente novamente.");
    }
  }
  if (scannerNativeListener) {
    try {
      await scannerNativeListener.remove();
    } catch (error) {
      console.error("Não foi possível encerrar a escuta do leitor.", error);
    }
    scannerNativeListener = null;
  }
  document.documentElement.classList.remove("barcode-scanner-active");
  document.body.classList.remove("barcode-scanner-active");
  const video = $("#scanner-video");
  if (video) video.srcObject = null;
}

function playBeep() {
  try {
    const context = new AudioContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.frequency.value = 880;
    gain.gain.value = 0.06;
    oscillator.connect(gain); gain.connect(context.destination);
    oscillator.start(); oscillator.stop(context.currentTime + 0.12);
    oscillator.onended = () => context.close();
  } catch (error) {
    console.info("Áudio de confirmação indisponível.", error);
  }
}

function openCatalog() {
  const dialog = $("#catalog-dialog");
  const renderCatalog = () => {
    const matches = data.catalog.filter((item) => `${item.description} ${item.ean}`.toLocaleLowerCase("pt-BR").includes(catalogSearchTerm.toLocaleLowerCase("pt-BR")));
    const editingItem = data.catalog.find((item) => item.ean === editingCatalogEan);
    $("#catalog-content").innerHTML = `<div class="modal-heading"><div><span class="eyebrow">MEMÓRIA POR EAN</span><h2>Catálogo de produtos</h2><p>Descrição e preço são memorizados. Quantidade e vencimento são informados por lista.</p></div><button class="close-entry" id="close-catalog">×</button></div>
    ${editingCatalog ? `<form id="catalog-form" class="catalog-form"><label>EAN<input name="ean" inputmode="numeric" required pattern="\\d{8,14}" placeholder="789..." value="${escapeHtml(editingItem?.ean || "")}"></label><label>Descrição<input name="description" required value="${escapeHtml(editingItem?.description || "")}"></label><label>Preço unitário<input name="price" required inputmode="decimal" value="${escapeHtml(editingItem ? String(editingItem.price).replace(".", ",") : "")}"></label><button class="button button-primary">Salvar produto</button></form>` : ""}
    <div class="catalog-toolbar"><input id="catalog-search" type="search" placeholder="Buscar descrição ou EAN..." value="${escapeHtml(catalogSearchTerm)}" aria-label="Buscar no catálogo"><span>${matches.length} de ${data.catalog.length} produtos</span><button class="button button-primary button-small" id="add-catalog">＋ Novo produto</button></div>
    ${matches.length ? `<div class="catalog-list">${matches.map((item) => `<div class="catalog-item"><div><strong>${escapeHtml(item.description)}</strong><small>EAN ${escapeHtml(item.ean)}</small></div><strong>${money(item.price)}</strong><button class="row-action catalog-edit" data-ean="${escapeHtml(item.ean)}" aria-label="Editar">✎</button><button class="row-action catalog-delete" data-ean="${escapeHtml(item.ean)}" aria-label="Excluir">×</button></div>`).join("")}</div>` : `<div class="empty-search">${data.catalog.length ? "Nenhum produto corresponde à busca." : "O catálogo será preenchido conforme você cadastra produtos com EAN."}</div>`}`;
    $("#close-catalog").addEventListener("click", () => { editingCatalog = false; dialog.close(); });
    $("#catalog-search").addEventListener("input", (event) => {
      catalogSearchTerm = event.target.value;
      const cursor = event.target.selectionStart;
      renderCatalog();
      const input = $("#catalog-search"); input.focus(); input.setSelectionRange(cursor, cursor);
    });
    $("#add-catalog").addEventListener("click", () => { editingCatalog = true; editingCatalogEan = null; renderCatalog(); });
    $("#catalog-form")?.addEventListener("submit", (event) => {
      event.preventDefault();
      const fields = Object.fromEntries(new FormData(event.currentTarget).entries());
      const ean = fields.ean.replace(/\D/g, "");
      const price = parseBrazilianNumber(fields.price);
      if (!/^\d{8,14}$/.test(ean) || !fields.description.trim() || !Number.isFinite(price) || price < 0) { notify("Confira EAN, descrição e preço."); return; }
      if (editingCatalogEan && editingCatalogEan !== ean) data.catalog = data.catalog.filter((item) => item.ean !== editingCatalogEan);
      rememberInCatalog({ ean, description: fields.description.trim(), price });
      editingCatalog = false; editingCatalogEan = null; persist(); renderCatalog(); notify("Produto salvo no catálogo.");
    });
    document.querySelectorAll(".catalog-edit").forEach((button) => button.addEventListener("click", () => {
      editingCatalog = true; editingCatalogEan = button.dataset.ean; renderCatalog();
    }));
    document.querySelectorAll(".catalog-delete").forEach((button) => button.addEventListener("click", () => {
      if (!confirm(`Excluir EAN ${button.dataset.ean} do catálogo?`)) return;
      data.catalog = data.catalog.filter((item) => item.ean !== button.dataset.ean);
      persist(); renderCatalog();
    }));
  };
  editingCatalog = false; editingCatalogEan = null; catalogSearchTerm = "";
  renderCatalog();
  dialog.showModal();
}

function reportRows(list) {
  return sortByExpiry(list.products, list.baseDate).map((product) => {
    const days = daysUntil(product.expiry, list.baseDate);
    const band = expiryBand(days);
    return `<tr class="report-band-${band}"><td>${escapeHtml(product.description)}</td><td>${escapeHtml(product.ean || "—")}</td><td>${escapeHtml(product.quantity)}</td><td>${money(product.price)}</td><td>${dateBR(product.expiry)}</td><td>${days < 0 ? `${Math.abs(days)} d vencido` : days === 0 ? "Hoje" : `${days} dias`}</td><td>${product.markdown ? "Sim" : "Não"}</td><td>${money(product.quantity * product.price)}</td></tr>`;
  }).join("");
}

function exportImage() {
  const list = currentList();
  const totals = summarize(list);
  const rows = sortByExpiry(list.products, list.baseDate);
  const canvas = document.createElement("canvas");
  const scale = 2;
  const width = 1200;
  const rowHeight = 48;
  const height = 310 + Math.max(rows.length, 1) * rowHeight + 80;
  canvas.width = width * scale; canvas.height = height * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.fillStyle = "#ffffff"; context.fillRect(0, 0, width, height);
  context.fillStyle = "#54278f"; context.fillRect(0, 0, width, 105);
  context.fillStyle = "#fff"; context.font = "700 34px system-ui"; context.fillText("ClickDate", 42, 50);
  context.font = "16px system-ui"; context.fillStyle = "#eadcf8"; context.fillText("Controle de Data Crítica", 42, 78);
  context.textAlign = "right"; context.fillStyle = "#f5d785"; context.fillText("RELATÓRIO DE VENCIMENTOS", width - 42, 58); context.textAlign = "left";
  context.fillStyle = "#222"; context.font = "700 22px system-ui"; context.fillText(list.store || "Lista sem nome", 42, 145);
  context.font = "15px system-ui"; context.fillStyle = "#555";
  context.fillText(`Empresa: ${list.company || "—"}    Promotor: ${list.promoter || "—"}    Data-base: ${dateBR(list.baseDate)}`, 42, 176);
  context.fillText(`Produtos: ${list.products.length}    Unidades: ${totals.units}    Valor total: ${money(totals.value)}    Exposição estimada: ${money(totals.exposed)}`, 42, 202);
  context.fillStyle = "#f8f6fa"; context.fillRect(32, 226, width - 64, 42);
  const cols = [42, 420, 585, 665, 785, 895, 995, 1095];
  const headings = ["PRODUTO", "EAN", "QTD", "PREÇO", "VENCIMENTO", "DIAS", "REBAIXA", "TOTAL"];
  context.fillStyle = "#54278f"; context.font = "700 12px system-ui";
  headings.forEach((heading, index) => context.fillText(heading, cols[index], 252));
  rows.forEach((product, index) => {
    const y = 298 + index * rowHeight;
    const days = daysUntil(product.expiry, list.baseDate);
    const band = expiryBand(days);
    const colors = { expired: "#fee2e2", critical: "#fee2e2", high: "#ffedd5", medium: "#fef9c3", safe: "#dcfce7" };
    context.fillStyle = colors[band] || "#f4f4f5";
    context.fillRect(32, y - 22, width - 64, rowHeight);
    context.fillStyle = "#222"; context.font = "14px system-ui";
    const values = [product.description, product.ean || "—", String(product.quantity), money(product.price), dateBR(product.expiry), days < 0 ? `${Math.abs(days)} vencido` : `${days} dias`, product.markdown ? "Sim" : "Não", money(product.quantity * product.price)];
    values.forEach((value, column) => context.fillText(value.length > (column === 0 ? 42 : 16) ? `${value.slice(0, column === 0 ? 39 : 13)}…` : value, cols[column], y + 3));
  });
  context.fillStyle = "#777"; context.font = "12px system-ui";
  context.fillText("Cores: vermelho até 7 dias ou vencido · laranja 8–15 · amarelo 16–30 · verde acima de 30.", 42, height - 35);
  canvas.toBlob(async (blob) => {
    if (!blob) { notify("Não foi possível gerar a imagem."); return; }
    const file = new File([blob], "clickdate-relatorio.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file], title: `ClickDate — ${list.store || "Relatório"}` }); return; }
      catch (error) { if (error.name === "AbortError") return; console.error("Compartilhamento indisponível.", error); }
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a"); link.href = url; link.download = "clickdate-relatorio.png"; link.click();
    URL.revokeObjectURL(url); notify("Imagem do relatório baixada.");
  }, "image/png");
}

let deferredInstallPrompt = null;
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault(); deferredInstallPrompt = event;
  const button = $("#install-button"); if (button) button.hidden = false;
});
async function installApp() {
  if (!deferredInstallPrompt) { notify("Use o menu do navegador e escolha “Instalar aplicativo”."); return; }
  deferredInstallPrompt.prompt();
  await deferredInstallPrompt.userChoice;
  deferredInstallPrompt = null;
  $("#install-button").hidden = true;
}

if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch((error) => console.error("Falha ao registrar modo offline.", error)));
}

render();
