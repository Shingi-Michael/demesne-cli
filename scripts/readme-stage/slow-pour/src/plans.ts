export interface Plan {
  name: string;
  every: "month" | "year";
  pounds: number;
  note: string;
}

export const monthly: Plan = { name: "Monthly", every: "month", pounds: 18, note: "Stop any time" };
export const yearly: Plan = { name: "Yearly", every: "year", pounds: 180, note: "One payment, twelve bags" };
export const plans = [monthly, yearly];

export const perYear = (plan: Plan) => plan.every === "month" ? plan.pounds * 12 : plan.pounds;
