// Where each kind of event goes. AgenticWhale is the one door: sites and
// apps send here, and this table decides which app receives it.
//
//   lead          a person who wants to hear from the studio -> SalesPal
//   invoice.paid  (Proposed) SalesPal -> FinWhale, as a draft entry that
//                 waits in FinWhale's inbox for the owner's approval.
//                 See docs/03_ARCHITECTURE/LEAD_ROUTING.md.
export const ROUTES = {
  lead: {
    app: "salespal",
    secretName: "SALESPAL_INBOUND_SECRET",
    url: () => process.env.SALESPAL_INBOUND_URL || "https://salespal-alpha.vercel.app/api/inbound",
    secret: () => process.env.SALESPAL_INBOUND_SECRET || "",
  },
};

// Each site's own secret: AW_SITE_SECRET_<SITE>, e.g. AW_SITE_SECRET_UNTMD_SPORTS.
export const siteSecretName = (site) => `AW_SITE_SECRET_${site.toUpperCase().replace(/-/g, "_")}`;
export const siteSecret = (site) => process.env[siteSecretName(site)] || "";
