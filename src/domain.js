export const STORAGE_KEY = "clickdate.v1";

export function localDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function daysUntil(expiry, baseDate) {
  if (!expiry || !baseDate) return null;
  const toUtcDay = (value) => {
    const [year, month, day] = value.split("-").map(Number);
    const timestamp = Date.UTC(year, month - 1, day);
    const parsed = new Date(timestamp);
    return parsed.getUTCFullYear() === year && parsed.getUTCMonth() === month - 1 && parsed.getUTCDate() === day
      ? timestamp
      : null;
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry) || !/^\d{4}-\d{2}-\d{2}$/.test(baseDate)) return null;
  const expiryDay = toUtcDay(expiry);
  const baseDay = toUtcDay(baseDate);
  if (expiryDay === null || baseDay === null) return null;
  return Math.round((expiryDay - baseDay) / 86_400_000);
}

export function expiryBand(days) {
  if (days === null || days === undefined) return "unknown";
  if (days < 0) return "expired";
  if (days <= 7) return "critical";
  if (days <= 15) return "high";
  if (days <= 30) return "medium";
  return "safe";
}

export function parseBrazilianNumber(value) {
  if (typeof value === "number") return Number.isFinite(value) ? value : NaN;
  const cleaned = String(value ?? "").trim().replace(/[R$\s]/g, "");
  if (!cleaned) return NaN;
  const normalized = cleaned.includes(",")
    ? cleaned.replace(/\./g, "").replace(",", ".")
    : cleaned;
  return Number(normalized);
}

export function parseBatch(text) {
  const lines = String(text ?? "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return [];
  const first = lines[0];
  const separator = first.includes("\t") ? "\t" : first.includes(";") ? ";" : ",";
  const split = (line) => line.split(separator).map((cell) => cell.trim().replace(/^["']|["']$/g, ""));
  const headings = split(first).map((cell) => cell.toLocaleLowerCase("pt-BR"));
  const hasHeader = headings.some((cell) => /descri|produto|ean|c[oó]digo|quant|pre[cç]o|venc|validade|rebaix/.test(cell));
  const columns = hasHeader
    ? {
        description: headings.findIndex((cell) => /descri|produto/.test(cell)),
        ean: headings.findIndex((cell) => /\bean\b|c[oó]digo/.test(cell)),
        quantity: headings.findIndex((cell) => /quant/.test(cell)),
        price: headings.findIndex((cell) => /pre[cç]o|valor/.test(cell)),
        expiry: headings.findIndex((cell) => /venc|validade/.test(cell)),
        markdown: headings.findIndex((cell) => /rebaix/.test(cell))
      }
    : { description: 0, ean: 1, quantity: 2, price: 3, expiry: 4, markdown: 5 };
  return lines.slice(hasHeader ? 1 : 0).map((line, index) => {
    const cells = split(line);
    const read = (key, fallback) => columns[key] >= 0 ? (cells[columns[key]] ?? "") : fallback;
    const rawExpiry = read("expiry", "");
    const normalizedExpiry = /^\d{2}\/\d{2}\/\d{4}$/.test(rawExpiry)
      ? `${rawExpiry.slice(6)}-${rawExpiry.slice(3, 5)}-${rawExpiry.slice(0, 2)}`
      : rawExpiry;
    const markdown = read("markdown", "").toLocaleLowerCase("pt-BR");
    const product = {
      description: read("description", ""),
      ean: read("ean", ""),
      quantity: parseBrazilianNumber(read("quantity", "")),
      price: parseBrazilianNumber(read("price", "")),
      expiry: normalizedExpiry,
      markdown: ["sim", "s", "yes", "1"].includes(markdown)
    };
    product.errors = validateProduct(product);
    product.sourceLine = index + (hasHeader ? 2 : 1);
    return product;
  });
}

export function validateProduct(product) {
  const errors = [];
  if (!String(product.description ?? "").trim()) errors.push("Informe a descrição.");
  if (product.ean && !/^\d{8,14}$/.test(String(product.ean).replace(/\D/g, ""))) errors.push("EAN deve ter de 8 a 14 dígitos.");
  const quantity = parseBrazilianNumber(product.quantity);
  const price = parseBrazilianNumber(product.price);
  if (String(product.quantity ?? "").trim() === "" || !Number.isFinite(quantity) || quantity <= 0) errors.push("Quantidade deve ser maior que zero.");
  if (String(product.price ?? "").trim() === "" || !Number.isFinite(price) || price < 0) errors.push("Informe um preço válido, maior ou igual a zero.");
  if (daysUntil(product.expiry, product.expiry) === null) errors.push("Informe um vencimento válido.");
  return errors;
}

export function sortByExpiry(products, baseDate) {
  return [...products].sort((a, b) =>
    (daysUntil(a.expiry, baseDate) ?? Infinity) - (daysUntil(b.expiry, baseDate) ?? Infinity)
  );
}

export function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

export function saveProduct(list, product, editingId, createId = makeId) {
  if (editingId) {
    const index = list.products.findIndex((item) => item.id === editingId);
    if (index === -1) throw new Error(`Produto para edição não encontrado: ${editingId}`);
    list.products[index] = { ...list.products[index], ...product, id: editingId };
    return true;
  }

  let id = createId();
  while (list.products.some((item) => item.id === id)) id = createId();
  list.products.push({ ...product, id });
  return false;
}

export function blankList() {
  const now = new Date();
  return {
    id: makeId(),
    store: "",
    month: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
    promoter: "",
    company: "",
    baseDate: localDateString(now),
    margin: 30,
    products: [],
    updatedAt: new Date().toISOString()
  };
}

export function loadData() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
    if (parsed && Array.isArray(parsed.lists) && Array.isArray(parsed.catalog)) return parsed;
  } catch (error) {
    console.error("Não foi possível recuperar os dados salvos do ClickDate.", error);
  }
  return { lists: [], catalog: [] };
}

export function saveData(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    return true;
  } catch (error) {
    console.error("Não foi possível salvar os dados do ClickDate.", error);
    return false;
  }
}
