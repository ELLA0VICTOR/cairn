# Cairn judge guide

About 6 minutes, each step under a minute. Demo data is included and removed with one button.

**You need:** a Jira Service Management Cloud site where you are a site admin, with an IT service management space (the template with Incidents and Problems). A free site works. Rovo is needed only for step 7.

---

### 1. Install (under 1 minute)
Open the install link from the Devpost page, choose your site, and accept the permissions.
**You should see:** "Cairn" under **Apps** in the left sidebar of your service space.

### 2. Save the entity profile (under 30 seconds)
In the service space, click **Apps → Cairn**. Scroll to **Entity profile**, keep the defaults (**DORA**, a payment institution in Germany, Europe/Berlin), and click **Save profile**.
**You should see:** "Profile saved."

### 3. Load the demo (under 1 minute)
On the same page, under **Demo scenario**, click **Load demo scenario**.
**You should see:** a green message. Cairn created 7 incidents and 2 Problems labelled `cairn-demo`, dated August to December 2026. Jira's created date cannot be backdated, so their dates live in Cairn's data.

### 4. Open the repeat group (under 1 minute)
Scroll up to **Recurring incidents**. The first card reads **Group meets DORA Art. 8(2)**: three "Payments API TLS handshake failures" incidents linked under one Problem. Click **How Cairn adds these up**.
**You should see:** each incident is "Not major on its own", but together critical services are affected, the incidents last 30 h 00 m (more than 24 h, Art. 9(3)(a)) and cost EUR 121 000 (more than EUR 100 000, Art. 9(6)). Two thresholds plus critical services make one major incident (Art. 8(1)(b)). The second card, "Statement export timeouts", does **not** meet Art. 8(2): only one threshold is crossed together.

Optional: click the newest TLS incident (28 Nov). Its panel says "Not major on its own" and "Part of a group that meets DORA Art. 8(2)."

### 5. Confirm and watch the clocks (under 1 minute)
Back on the group card, click **Confirm classification**.
**You should see:** "This group confirmed as a major incident. The reporting clocks are running." The **Initial notification** is due 4 hours after your confirmation (Art. 5(2): the group was first found on 1 Dec, more than 24 hours ago). Click **Mark as sent**, keep the time, and click **Save sent time**: the **Intermediate report** deadline appears, 72 hours later, moved to noon of the next working day if it lands on a weekend or listed holiday (Art. 5(4)).

### 6. One-click Problem (under 1 minute)
Open any "Payments API TLS handshake failures" incident and scroll to **Likely repeats** in the Cairn panel.
**You should see:** the other TLS incidents, each with its reason (shared words, same service) and whether it is within 6 months. The 20 Apr 2026 one is a likely repeat but falls outside the group's 6-month window. Ticking incidents and pressing **Link under one Problem** (or **Add to the group under ...**) links them; Cairn then checks the group again.

### 7. Ask Rovo (under 1 minute, optional)
On a TLS incident, click **Ask Rovo**, choose the **Cairn analyst** agent, and ask: `Find likely repeats of this incident`.
**You should see:** the likely repeats with their reasons, and the reminder that a person decides whether they share a root cause. You can also ask `Explain Cairn's verdict for this incident`.

### 8. Switch to NIS2 (under 1 minute)
On **Apps → Cairn**, under **Entity profile**, choose **NIS2**, click **Fill in the demo's NIS2 values** (a cloud computing service provider with EUR 2 000 000 turnover), and click **Save profile**. No second demo load is needed: the same incidents carry NIS2 inputs.
**You should see:** the TLS card now reads **Group meets NIS2 Art. 4 (2024/2690)**: together EUR 121 000 of direct financial loss exceeds the Art. 3(1)(a) limit for this entity, EUR 100 000 (5 % of turnover, lower than EUR 500 000). Your DORA confirmation is shown as no longer counting. Click **Confirm classification**: the **Early warning** is due 24 hours later and the **Incident notification** 72 hours later (Directive 2022/2555 Art. 23(4)), with no weekend move.

### 9. Clean up
Under **Demo scenario**, click **Remove demo data**. It deletes exactly the work items the demo created. Set the profile back to DORA if you like.

---

**Good to know**
- Every "Our reading R-xx" note marks an interpretation Cairn made where the law leaves a choice open; [INTERPRETATIONS.md](INTERPRETATIONS.md) explains each one.
- Cairn never sends anything to a regulator, and its output is not legal advice.
