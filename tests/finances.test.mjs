import test from "node:test";
import assert from "node:assert/strict";
import { receivedInMonth, summarizeCosts } from "../src/lib/studio-finances.ts";

test("separa consumo, compras e despesas sem somar a reposição no lucro operacional", () => {
  const costs = summarizeCosts([
    { status: "completed", productCostCents: 1000, extraCostCents: 500, paymentFeeCents: 200 },
    { status: "cancelled", productCostCents: 900, extraCostCents: 500, paymentFeeCents: 200 },
  ], [
    { category: "Reposição de estoque", amountCents: 6000 },
    { category: "Equipamentos", amountCents: 9000 },
    { category: "Produtos e materiais", amountCents: 400 },
    { category: "Transporte", amountCents: 300 },
  ]);
  assert.deepEqual(costs, {
    productConsumption: 1000,
    purchases: 15400,
    otherCosts: 1000,
    registeredExpenses: 15700,
    operatingCosts: 2000,
    cashOutflows: 16400,
  });
});

test("um sinal de dezembro para um atendimento de janeiro entra no mês do pagamento", () => {
  const appointments = [{
    serviceDate: "2027-01-10",
    payments: [
      { paidAt: "2026-12-14", amountCents: 5000 },
      { paidAt: "2027-01-10", amountCents: 10000 },
    ],
  }, {
    serviceDate: "2026-12-19",
    payments: [{ paidAt: "2026-12-19", amountCents: 7500 }],
  }];

  assert.equal(receivedInMonth(appointments, "2026-12"), 12500);
  assert.equal(receivedInMonth(appointments, "2027-01"), 10000);
  assert.equal(receivedInMonth(appointments, "2026-11"), 0);
});
