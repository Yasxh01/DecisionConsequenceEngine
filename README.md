# Decision Consequence Engine

> **Codegeist 2026 — Team Code Blooded**  
> **Track:** Apps for Software Teams &nbsp;|&nbsp; **Bonus:** Best Rovo Agent &nbsp;|&nbsp; **Runs on Atlassian** Eligible  
> *"Detecting the consequences of forgotten decisions."*

---

## Links
* **Public Forge Installation Link (Jira & Confluence):**  
  👉 **[Install Decision Consequence Engine](https://developer.atlassian.com/console/install/40022a10-acb6-433c-9f2f-e24f734b7478?signature=AYABeCKxaYQt5GbOe0VIWa4S%2F7gAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBcI1oNJdrvRIPmEky71%2F8owAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDJm2HdOhk%2Flo6hVdFAIBEIA7tC3gxtOK3MIfdjS9BlRTw%2BfGDLFKf5NmTTZOW4aIxhE5UN%2FghFD05ZkVssIdgc65oQtFW0jkX32NQZ4AB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgE6L4vNoS88e62ve8u2Zy6mAAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQM%2B2MCZEwoRFpqFzNqAgEQgDu90H0OwAWkqYfJGIqUZfFrII8YMnHyEUPCUp4kUDgJlnj%2BRUmCDAbRSdmMT921Ud5ZqikwIrID1i6hlQAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAbpdFj6HRvkjtS859SF%2FYPIAAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAzCumwWmtNrSHo6My4CARCAO0XEQY%2Bcm5PDq4vLAExf%2BuNbgflDFWhlWq5wmTELPoFV73ZDvX3iOSKIciplG9ivieovtVEzOHWBTGQnAgAAAAAMAAAQAAAAAAAAAAAAAAAAAAdBbgmANuDEFmnqNHU8Nmv%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADIN9zLhQJleIRwRcd2cmwElp%2Bi2JwxrE2%2Bv9VPgCAVgEmQBS0B1hIGhLNR3G9%2FtVyL7XSbuTv6b1G3vSPA4KLs3waE%3D&product=confluence&product=jira)**
* **Source Code Repository:** [github.com/Yasxh01/DecisionConsequenceEngine](https://github.com/Yasxh01/DecisionConsequenceEngine)
* **Devpost Hackathon Page:** [codegeist2026.devpost.com](https://codegeist2026.devpost.com/)

---

## What This Project Is All About
Software teams agree on technical and product decisions in **Confluence** (e.g., *"Use Stripe for checkout"*), then execute them across dozens of **Jira** tasks. Weeks later, someone updates the Confluence doc (*"Switch payment provider from Stripe to Adyen"*). The doc is updated, everyone assumes the team is aligned—yet active Jira tasks are still building the old plan, and updated tasks are silently blocked by legacy dependencies.

**Decision Consequence Engine** connects Confluence decision history directly to Jira execution. Built 100% natively on **Atlassian Forge**, it detects changed decisions in Confluence, builds a **3-hop Decision-to-Execution Graph** across Jira tasks and `issuelinks`, quantifies **Decision Drift**, and lets teams **flag and realign** outdated work directly from Jira or **Rovo Chat**.

---

## What Makes It Different & Why It Is Better
| Existing Solutions | What They Miss | How Decision Consequence Engine Is Better |
| :--- | :--- | :--- |
| **ADR / Decision Log Apps** (*Decision Studio, Decisions Helper*) | Only document static ADRs and approvals inside Confluence. They never check Jira to see if engineers updated their work. | Automatically connects Confluence `v-1 → v` changes to live Jira tasks and dependency chains. |
| **Generic AI Summarizers** | Summarize a single Confluence page or Jira ticket in isolation. They miss *what changed* between versions and what broke downstream. | Extracts **transition phrases** (`from Stripe to Adyen`), shows **Original vs. Changed** side-by-side, and computes a live **Decision Drift Score**. |
| **Basic Keyword / JQL Search** | Sees a downstream task mentions the new term (`Adyen`) and assumes it's safe. | Traverses up to **3 hops** of `issuelinks` (`blocks`, `relates to`) and `subtasks` to catch **Legacy Dependencies**—tasks that look updated on the surface but are blocked by an outdated task. |
| **Manual Triage** | Leads have to manually hunt down stale tickets and rewrite summaries/descriptions. | Provides 1-click **Flag in Jira** (`Flagged ✓`), **Flag All At-Risk**, 1-click **Realign** (updates both Summary & Description), and a **Rovo Copilot** (`Analyze`, `Flag`, `Realign`). |

---

## Key Features
1. **Confluence v2 Version-Diff Engine (`avi:confluence:updated:page`):**  
   Compares `v-1` vs. `v` of a Confluence decision page via Confluence REST API v2, extracts exclusive old vs. new terms (preserving transition phrases like `from X to Y`), and displays them side-by-side.
2. **3-Hop Decision-to-Execution Graph (Interactive SVG):**  
   Maps Confluence decisions → directly referenced/matched Jira tasks → downstream blocked tasks up to 3 hops using word-root/stem matching, color-coded as **Aligned** (Green), **Outdated** (Red), **Legacy Dependency** (Amber), and **Done** (Blue).
3. **Decision Drift Score, Affected Owners & Batch Actions:**  
   Displays the **Decision Drift Score** gauge, **Implementation Coverage %**, **Affected Owners** strip, **Confluence Page Picker** dropdown, **Recent Decisions** switcher, **Copy Summary** (Markdown export), **Flag in Jira** (`Flagged ✓`), and **Realign** (drops Drift to `0%`).
4. **Multi-Surface Atlassian UX:**  
   * `jira:projectPage` (**Decision Consequence Engine** Radar)
   * `jira:issuePanel` (**Decision Drift Alert** inside individual Jira issues with mini diff + `Flag` / `Realign`)
   * `confluence:contentBylineItem` (**Decision Impact** badge on Confluence pages)
5. **Rovo Agent (`Decision Consequence Copilot`):**  
   Exposes `analyze-decision-drift`, `flag-outdated-ticket`, and `realign-jira-ticket` Forge actions in Rovo Chat.

---

## Architecture (`manifest.yml`)
* **Runtime:** Atlassian Forge `nodejs22.x` (**Runs on Atlassian** eligible — zero external servers or third-party LLM keys required)
* **Storage:** Forge Key-Value Store (`@forge/kvs`)
* **Frontend:** React + Vite Custom UI (`static/main`) with `@forge/bridge` (`invoke`, `router`, `view`)

---

## Local Development & Deployment
```bash
# Install backend & UI dependencies
npm install
cd static/main && npm install && npm run build
cd ../..

# Validate, deploy, and install
forge lint
forge deploy
forge install -s <your-site>.atlassian.net -p jira
forge install -s <your-site>.atlassian.net -p confluence
```

## Judge Testing Guide
1. Install the app onto your Jira + Confluence Cloud site using the installation link above.
2. In **Confluence**, publish a page (e.g., *ADR-014: Checkout Payment Provider Migration*) with `Decision: We will use Stripe for checkout.`
3. Edit and republish the page (`v2`) to `Decision: Switch payment provider from Stripe to Adyen for checkout.`
4. In **Jira**, create 3 tasks: one referencing `Adyen` (**Aligned**), one referencing `Stripe` (**Outdated**), and one referencing `Adyen` linked as **blocked by** the `Stripe` task (**Legacy Dependency**).
5. Open **Decision Consequence Engine** in the Jira project tabs (or pick the Confluence page from the dropdown) to inspect the **Decision Drift Score**, **Side-by-Side Diff**, and **Decision-to-Execution Graph**.
6. Click **Flag in Jira** or **Realign** (or ask **Decision Consequence Copilot** in Rovo) to see Drift drop to `0%`.
