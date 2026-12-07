export interface Scenario {
  id: string;
  title: string;
  text: string;
}

// Sample OCR text. Shown clearly as sample data in the UI.
export const SCENARIOS: Scenario[] = [
  {
    id: "trial",
    title: "Free trial",
    text: "Start your 14-day free trial today. Your free trial automatically converts to an annual subscription of $149.99 unless you cancel before day 14. Cancel anytime in your account settings.",
  },
  {
    id: "promo",
    title: "Promo with extras",
    text: "Save 40% today only! The advertised price excludes a $25 booking fee and applicable taxes. Conditions apply. Only 3 left at this price.",
  },
  {
    id: "gym",
    title: "Gym membership",
    text: "Join for $19 a month. 12-month minimum contract. Cancellation is only permitted in person during the first 30 days. A cancellation fee of $75 applies. Membership fees are non-refundable.",
  },
  {
    id: "rental",
    title: "Rental deposit",
    text: "The security deposit of $800 is non-refundable if the unit is left in unclean condition. The deposit may be deducted for any damage found at move-out.",
  },
  {
    id: "clean",
    title: "Clean price tag",
    text: "Organic apples, 1 lb. $2.49. Sold by weight at the checkout counter.",
  },
];
