import test from "node:test";
import assert from "node:assert/strict";
import { daysUntil, expiryBand, parseBatch, parseBrazilianNumber, saveProduct, sortByExpiry, validateProduct } from "../src/domain.js";

test("daysUntil calculates calendar days without timezone drift", () => {
  assert.equal(daysUntil("2026-12-25", "2026-12-25"), 0);
  assert.equal(daysUntil("2026-12-24", "2026-12-25"), -1);
  assert.equal(daysUntil("2027-01-01", "2026-12-25"), 7);
  assert.equal(daysUntil("invalid", "2026-12-25"), null);
  assert.equal(daysUntil("2026-02-30", "2026-02-28"), null);
});

test("expiry bands use the requested inclusive thresholds", () => {
  assert.equal(expiryBand(-1), "expired");
  assert.equal(expiryBand(0), "critical");
  assert.equal(expiryBand(7), "critical");
  assert.equal(expiryBand(8), "high");
  assert.equal(expiryBand(15), "high");
  assert.equal(expiryBand(16), "medium");
  assert.equal(expiryBand(30), "medium");
  assert.equal(expiryBand(31), "safe");
});

test("Brazilian currency values parse with comma decimals and grouping", () => {
  assert.equal(parseBrazilianNumber("1.234,56"), 1234.56);
  assert.equal(parseBrazilianNumber("R$ 5,90"), 5.9);
  assert.equal(parseBrazilianNumber(""), Number.NaN);
});

test("batch import maps headed TSV and reports invalid rows", () => {
  const rows = parseBatch("Descrição\tEAN\tQuantidade\tPreço\tVencimento\tRebaixa\nArroz\t7891234567890\t2\t5,50\t25/12/2026\tSim\nFeijão\t\t0\t4,00\t2026-12-25\tNão");
  assert.equal(rows.length, 2);
  assert.equal(rows[0].expiry, "2026-12-25");
  assert.equal(rows[0].price, 5.5);
  assert.equal(rows[0].markdown, true);
  assert.deepEqual(rows[0].errors, []);
  assert.ok(rows[1].errors.some((error) => error.includes("Quantidade")));
});

test("product validation accepts valid products and sorts by expiration", () => {
  const product = { description: "Leite", ean: "7891234567890", quantity: 3, price: 4.5, expiry: "2026-12-30" };
  assert.deepEqual(validateProduct(product), []);
  assert.deepEqual(sortByExpiry([
    { id: "later", expiry: "2027-01-10" },
    { id: "soon", expiry: "2026-12-25" }
  ], "2026-12-20").map((item) => item.id), ["soon", "later"]);
  assert.ok(validateProduct({ ...product, price: "" }).some((error) => error.includes("preço")));
});

test("adding products never replaces an existing item when IDs collide", () => {
  const list = { products: [] };
  const ids = ["same-id", "same-id", "second-id"];
  const createId = () => ids.shift();

  assert.equal(saveProduct(list, { description: "Arroz" }, undefined, createId), false);
  assert.equal(saveProduct(list, { description: "Feijão" }, undefined, createId), false);

  assert.deepEqual(list.products, [
    { id: "same-id", description: "Arroz" },
    { id: "second-id", description: "Feijão" }
  ]);
});

test("editing a product updates only the explicitly selected item", () => {
  const list = { products: [{ id: "first", description: "Arroz" }, { id: "second", description: "Feijão" }] };

  assert.equal(saveProduct(list, { description: "Arroz integral" }, "first"), true);

  assert.deepEqual(list.products, [
    { id: "first", description: "Arroz integral" },
    { id: "second", description: "Feijão" }
  ]);
});
