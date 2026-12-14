export const PURCHASE_CATEGORIES = ["Reposição de estoque", "Equipamentos"] as const;
const purchaseCategories = new Set<string>([...PURCHASE_CATEGORIES, "Produtos e materiais"]);

export function summarizeCosts(
  appointments: ReadonlyArray<{ status: string; productCostCents: number; extraCostCents: number; paymentFeeCents: number }>,
  expenses: ReadonlyArray<{ category: string; amountCents: number }>,
) {
  let productConsumption = 0;
  let otherServiceCosts = 0;
  let purchases = 0;
  let operatingExpenses = 0;

  for (const appointment of appointments) {
    if (appointment.status === "cancelled") continue;
    productConsumption += appointment.productCostCents;
    otherServiceCosts += appointment.extraCostCents + appointment.paymentFeeCents;
  }
  for (const expense of expenses) {
    if (purchaseCategories.has(expense.category)) purchases += expense.amountCents;
    else operatingExpenses += expense.amountCents;
  }

  const otherCosts = otherServiceCosts + operatingExpenses;
  return {
    productConsumption,
    purchases,
    otherCosts,
    registeredExpenses: purchases + operatingExpenses,
    operatingCosts: productConsumption + otherCosts,
    cashOutflows: purchases + otherCosts,
  };
}

export function receivedInMonth(
  appointments: ReadonlyArray<{ payments: ReadonlyArray<{ paidAt: string; amountCents: number }> }>,
  month: string,
) {
  const prefix = `${month}-`;
  return appointments.reduce((total, appointment) => total + appointment.payments.reduce(
    (received, payment) => received + (payment.paidAt.startsWith(prefix) ? payment.amountCents : 0), 0,
  ), 0);
}
