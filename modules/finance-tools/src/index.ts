import type { ToolEntry } from "@platform/core";

const common: Omit<ToolEntry, "id" | "name" | "route" | "description" | "keywords" | "knownLimitations"> = {
  privacy: "local-only", offline: true, status: "available", category: "finance",
  formats: { input: [], output: [] }, processing: "Instant, on this device", browserRequirements: [], dependencies: [],
};
const NOT_ADVICE = "Arithmetic on the numbers you enter: not financial advice and not a guaranteed outcome.";

export const tools: ToolEntry[] = [
  { ...common, id: "emi-calculator", name: "EMI and Loan Repayment Calculator", route: "/emi-calculator",
    description: "Monthly instalment, total interest and a month-by-month repayment schedule for a fixed-rate loan, with optional extra payments. Download the schedule as CSV.",
    keywords: ["emi", "loan", "mortgage", "repayment", "instalment", "installment", "amortization", "amortisation", "home loan", "car loan", "student loan", "interest"],
    formats: { input: [], output: ["csv"] },
    knownLimitations: [NOT_ADVICE, "Fixed rate only. Lender fees, insurance, rate changes and their rounding rules are not modelled."] },
  { ...common, id: "interest-calculator", name: "Compound and Simple Interest Calculator", route: "/interest-calculator",
    description: "See how savings grow with compound interest (yearly to daily) and optional monthly deposits, year by year, or work out simple interest.",
    keywords: ["compound interest", "simple interest", "interest", "savings", "fixed deposit", "fd", "investment", "growth", "returns"],
    knownLimitations: [NOT_ADVICE, "Uses one fixed rate for the whole period. Taxes, fees and inflation are not included."] },
  { ...common, id: "savings-planner", name: "Savings Goal Planner", route: "/savings-planner",
    description: "How much to save each month to reach a goal by a date, or how long a monthly amount takes to get there.",
    keywords: ["savings", "goal", "plan", "save", "monthly", "target", "emergency fund", "deposit"],
    knownLimitations: [NOT_ADVICE, "Interest is compounded monthly at the rate you enter; real returns vary."] },
  { ...common, id: "bill-splitter", name: "Bill Splitter", route: "/bill-splitter",
    description: "Split one bill and tip evenly or by shares, or track a group's shared expenses: who paid, each person's balance and the fewest payments to settle up. Up to 50 people.",
    keywords: ["split", "split bills", "bill", "tip", "share", "restaurant", "roommates", "flatmates", "expenses", "shared expenses", "group expenses", "trip", "who owes", "settle up", "iou", "divide"],
    formats: { input: ["json"], output: ["csv", "json"] },
    knownLimitations: ["Amounts are rounded to 2 decimal places (cents, paise, pence); currencies without cents are shown with them.", "One currency per group; no exchange rates are used.", "Shared expenses are kept only for this tab unless you tick \"Remember this group on this device\"."] },
  { ...common, id: "wage-calculator", name: "Salary, Hourly Wage and Overtime Calculator", route: "/wage-calculator",
    description: "Convert pay between hourly, daily, weekly, monthly and yearly from your working pattern, and estimate a week's overtime with your own threshold and multiplier.",
    keywords: ["salary", "hourly", "wage", "pay", "overtime", "annual", "monthly", "part-time", "income", "rate"],
    knownLimitations: ["Before tax and deductions.", "Overtime and minimum-wage rules depend on your location and contract; none are assumed."] },
  { ...common, id: "budget-planner", name: "Monthly Budget Planner", route: "/budget-planner",
    description: "List monthly income and expenses, see what is left and where money goes by group, and download a CSV. Kept only if you choose to remember it.",
    keywords: ["budget", "expenses", "expense tracker", "spending", "monthly", "money", "planner", "student budget", "newcomer"],
    formats: { input: [], output: ["csv"] },
    knownLimitations: ["One currency per budget; no exchange rates are used.", "Not saved unless you tick \"Remember this budget on this device\"."] },
];
