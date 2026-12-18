// Single source of truth for the portfolio index.
// Edit a case here: title, tagline, tags, platform, status, Figma link, cover.
// status: "ready" (case finished in Figma) · "wip" (in progress) · "planned"
// cover: path relative to the site root, or null → a styled placeholder is shown.
// accent: placeholder colour only; each case page uses its own tokens.
// kind: product type for the index filter: patient · clinician · ops (care operations) · ai
// metric: the headline result shown on the index card (real outcome, client work under NDA)
// demo: path of the interactive demo inside the case folder
// studio: true → the card opens Case Studio (needs cases/<slug>/manifest.json); otherwise the stub page.
window.CASES = [
  {
    n: "01", slug: "01-rosterline", title: "Rosterline",
    kind: ["ops","clinician"], metric: { v: "120 → 35 min", l: "to rebook a provider’s sick day" }, demo: "demo/",
    tagline: "Rebook a sick day in 35 minutes, not two hours.",
    tags: ["Healthcare SaaS", "Provider scheduling"],
    platform: "Web SaaS + iOS", status: "ready",
    figma: "https://www.figma.com/design/Xpl0Fa7f8VpRiwWe2F6znZ",
    cover: "cases/01-rosterline/cover.webp", accent: "#3B4CCA"
  },
  {
    n: "02", slug: "02-attest", title: "Attest",
    kind: ["ai","clinician"], metric: { v: "61% → 91%", l: "of notes signed the same day" }, demo: "demo/",
    tagline: "A note you review in 3 minutes — with proof.",
    tags: ["Healthcare AI", "Ambient scribe"],
    platform: "iOS · Apple Watch · Web", status: "ready",
    figma: "https://www.figma.com/design/36fjAO68F9iPxaKCT7K50i",
    cover: "cases/02-attest/cover.webp", accent: "#5B3FD9"
  },
  {
    n: "03", slug: "03-visitready", title: "VisitReady",
    coverX: 0, kind: ["patient"], metric: { v: "8 → 2 min", l: "at the front desk per patient" }, demo: "demo/",
    tagline: "Check in from the couch, not the waiting room.",
    tags: ["Patient app", "Digital check-in", "Telehealth"],
    platform: "iOS · Android · mobile web", status: "ready",
    figma: "https://www.figma.com/design/YxaZkKeULhsAPNH6qI1GjX",
    cover: "cases/03-visitready/cover.webp", accent: "#0F5E63"
  },
  {
    n: "04", slug: "04-baseline-rpm", title: "Baseline RPM",
    kind: ["clinician","patient"], metric: { v: "180 → 45", l: "alerts a day across the program" }, demo: "demo/",
    tagline: "From 180 alerts a day to the 6 patients who need a call.",
    tags: ["Clinician tools", "RPM", "Patient app"],
    platform: "Web console · iOS", status: "ready", figma: null, cover: "cases/04-baseline-rpm/cover.webp", accent: "#003198"
  },
  {
    n: "05", slug: "05-titra", title: "Titra",
    kind: ["patient","clinician"], metric: { v: "6 → 3 min", l: "of clinician time per dose decision" }, demo: "demo/",
    tagline: "A GLP-1 program patients stay on.",
    tags: ["Patient app", "Chronic care"],
    platform: "iOS · web queue", status: "ready", figma: null, cover: "cases/05-titra/cover.webp", accent: "#B4532A"
  },
  {
    n: "06", slug: "06-carefill", title: "Carefill",
    kind: ["ops"], metric: { v: "45 → 20 min", l: "to fill a caregiver call-out" }, demo: "demo/",
    tagline: "Fill a caregiver call-out in 20 minutes.",
    tags: ["Home care", "Workforce"],
    platform: "Web + mobile", status: "ready", figma: null, cover: null, accent: "#7A4FA3"
  },
  {
    n: "07", slug: "07-enamel", title: "Enamel",
    tagline: "AI X-ray findings patients understand — and treatment they accept.",
    tags: ["Dental", "Healthcare AI"],
    platform: "Web + tablet", status: "planned", figma: null, cover: null, accent: "#2B6CB0"
  },
  {
    n: "08", slug: "08-clearlane", title: "Clearlane",
    tagline: "Referrals and prior authorization without the fax loop.",
    tags: ["Revenue cycle", "Ops SaaS"],
    platform: "Web", status: "planned", figma: null, cover: null, accent: "#2F7D6D"
  },
  {
    n: "09", slug: "09-baton", title: "Baton",
    tagline: "Shift handoff (I-PASS) and nurse workload in one view.",
    tags: ["Clinician tools", "Nursing"],
    platform: "Tablet + web", status: "planned", figma: null, cover: null, accent: "#C2410C"
  },
  {
    n: "10", slug: "10-readout", title: "Readout",
    tagline: "At-home lab tests with results people can actually read.",
    tags: ["Patient app", "Diagnostics"],
    platform: "Mobile", status: "planned", figma: null, cover: null, accent: "#0E7490"
  },
  {
    n: "11", slug: "11-rounds", title: "Rounds",
    kind: ["ai","clinician"], metric: { v: "$285 → $308", l: "take-home per hour on a locum" }, demo: "demo/",
    tagline: "Take-home up from $285 to $308 an hour.",
    tags: ["Healthcare staffing", "Mobile app"],
    platform: "iOS 26 · 157 screens", status: "ready",
    figma: "https://www.figma.com/design/WJLm1lMxLmretjcMmGhqRy",
    cover: "cases/11-rounds/cover.webp", accent: "#1E3A5F", studio: false
  }
];
