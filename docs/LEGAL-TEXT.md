# Legal text used by Cairn

Copied on 15 Dec 2026 from the official EUR-Lex pages:
- Commission Delegated Regulation (EU) 2024/1772 (DORA RTS on classification), http://data.europa.eu/eli/reg_del/2024/1772/oj
- Commission Delegated Regulation (EU) 2025/301 (DORA RTS on reporting time limits), http://data.europa.eu/eli/reg_del/2025/301/oj
- Commission Implementing Regulation (EU) 2024/2690 (NIS2, significant incidents), http://data.europa.eu/eli/reg_impl/2024/2690/oj

The DORA sections below are verbatim. The NIS2 section is a close paraphrase and must be checked word for word against EUR-Lex before any NIS2 fixture is trusted.
Rule for the build: every threshold in code cites one line of this file, and this file is checked again against EUR-Lex before Phase 1 is called done.

---

## Regulation (EU) 2024/1772

### Article 1: Clients, financial counterparts and transactions
1. The number of clients affected by the incident as referred to in Article 18(1), point (a), of Regulation (EU) 2022/2554, shall reflect the number of all affected clients, whether natural or legal persons, that are or were unable to make use of the service provided by the financial entity during the incident or that were adversely impacted by the incident. That number shall also include third parties explicitly covered by the contractual agreement between the financial entity and the client as beneficiaries of the affected service.
2. The number of financial counterparts affected by the incident as referred to in Article 18(1), point (a), of Regulation (EU) 2022/2554 shall reflect the number of all affected financial counterparts that have concluded a contractual arrangement with the financial entity.
3. In relation to the relevance of clients and financial counterparts affected by the incident as referred to in Article 18(1), point (a), of Regulation (EU) 2022/2554, the financial entity shall take into account the extent to which the impact on a client or a financial counterpart will affect the implementation of the business objectives of the financial entity, as well as the potential impact of the incident on market efficiency.
4. In relation to the amount or number of transactions affected by the incident as referred to in Article 18(1), point (a), of Regulation (EU) 2022/2554, the financial entity shall take into account all affected transactions involving a monetary amount where at least one part of the transaction is carried out in the Union.
5. Where the actual number of clients or financial counterparts affected or the actual number or amount of transactions affected cannot be determined, the financial entity shall estimate those numbers or amounts based on available data from comparable reference periods.

### Article 2: Reputational impact
1. For the purposes of determining the reputational impact of the incident as referred to in Article 18(1), point (a), of Regulation (EU) 2022/2554, financial entities shall consider that a reputational impact has occurred where at least one of the following criteria is met:
(a) the incident has been reflected in the media;
(b) the incident has resulted in repetitive complaints from different clients or financial counterparts on client-facing services or critical business relationships;
(c) the financial entity will not be able to or is likely not to be able to meet regulatory requirements as a result of the incident;
(d) the financial entity will or is likely to lose clients or financial counterparts with a material impact on its business as a result of the incident.
2. When assessing the reputational impact of the incident, financial entities shall take into account the level of visibility that the incident has gained or is likely to gain in relation to each criterion listed in paragraph 1.

### Article 3: Duration and service downtime
1. Financial entities shall measure the duration of an incident as referred to in Article 18(1), point (b), of Regulation (EU) 2022/2554, from the moment the incident occurs until the moment when it is resolved.
Where financial entities are unable to determine the moment when the incident occurred, they shall measure the duration of the incident from the moment it was detected. Where financial entities become aware that the incident occurred prior to its detection, they shall measure the duration from the moment the incident is recorded in network or system logs or other data sources.
Where financial entities do not yet know when the incident will be resolved or are unable to verify records in logs or other data sources, they shall apply estimates.
2. Financial entities shall measure the service downtime of an incident as referred to in Article 18(1), point (b), of Regulation (EU) 2022/2554, from the moment the service is fully or partially unavailable to clients, financial counterparts or other internal or external users to the moment when regular activities or operations have been restored to the level of service that was provided prior to the incident. Where the service downtime causes a delay in the provision of service after regular activities or operations have been restored, the downtime shall be measured from the start of the incident to the moment when that delayed service is fully provided.
Where financial entities are unable to determine the moment when the service downtime started, they shall measure the service downtime from the moment it was detected.

### Article 4: Geographical spread
For the purpose of determining the geographical spread with regard to the areas affected by the incident as referred to in Article 18(1), point (c), of Regulation (EU) 2022/2554, financial entities shall assess whether the incident has or had an impact in other Member States, and in particular the significance of the impact in relation to any of the following:
(a) clients and financial counterparts in other Member States;
(b) branches or other financial entities within the group carrying out activities in other Member States;
(c) financial market infrastructures or third-party providers, which may affect financial entities in other Member States to which they provide services, to the extent such information is available.

### Article 5: Data losses
For the purpose of determining the data losses that the incident entails as referred to in Article 18(1), point (d), of Regulation (EU) 2022/2554, financial entities shall take into account the following:
(a) in relation to the availability of data, whether the incident has rendered the data on demand by the financial entity, its clients or its counterparts temporarily or permanently inaccessible or unusable;
(b) in relation to the authenticity of data, whether the incident has compromised the trustworthiness of the source of data;
(c) in relation to the integrity of data, whether the incident has resulted in non-authorised modification of data that has rendered it inaccurate or incomplete;
(d) in relation to the confidentiality of data, whether the incident has resulted in data having been accessed by or disclosed to an unauthorised party or system.

### Article 6: Criticality of services affected
For the purpose of determining the criticality of the services affected as referred to in Article 18(1), point (e), of Regulation (EU) 2022/2554, financial entities shall assess whether the incident:
(a) affects or has affected ICT services or network and information systems that support critical or important functions of the financial entity;
(b) affects or has affected financial services provided by the financial entity that require authorisation, registration or that are supervised by competent authorities;
(c) constitutes or has constituted a successful, malicious and unauthorised access to the network and information systems of the financial entity.

### Article 7: Economic impact
1. For the purpose of determining the economic impact of the incident as referred to in Article 18(1), point (f), of Regulation (EU) 2022/2554, financial entities shall, without accounting for financial recoveries, take into account the following types of direct and indirect costs and losses which they have incurred as a result of the incident:
(a) expropriated funds or financial assets for which they are liable, including assets lost to theft;
(b) costs for replacement or relocation of software, hardware or infrastructure;
(c) staff costs, including costs associated with replacement or relocation of staff, recruitment of extra staff, remuneration of overtime and recovery of lost or impaired skills;
(d) fees due to non-compliance with contractual obligations;
(e) costs for redress and compensation to customers;
(f) losses due to forgone revenues;
(g) costs associated with internal and external communication;
(h) advisory costs, including costs associated with legal counselling, forensic services and remediation services.
2. Costs and losses referred to in paragraph 1 shall not include costs that are necessary for the day-to-day operation of the business, in particular the following:
(a) costs for general maintenance of infrastructure, equipment, hardware and software, and costs for keeping skills of staff up to date;
(b) internal or external costs to enhance the business after the incident, including upgrades, improvements and risk assessment initiatives;
(c) insurance premiums.
3. Financial entities shall calculate the amounts of costs and losses based on data available at the time of reporting. Where the actual amounts of costs and losses cannot be determined, financial entities shall estimate those amounts.
4. When assessing the economic impact of the incident, financial entities shall sum up the costs and losses referred to in paragraph 1.

### Article 8: Major incidents
1. An incident shall be considered a major incident for the purposes of Article 19(1) of Regulation (EU) 2022/2554 where it has affected critical services as referred to in Article 6 and where either of the following conditions is fulfilled:
(a) the materiality threshold referred to in Article 9(5), point (b), is met;
(b) two or more of the other materiality thresholds referred to in Articles 9(1) to (6) are met.
2. Recurring incidents that individually are not considered a major incident in accordance with paragraph 1 shall be considered as one major incident where they meet all of the following conditions:
(a) they have occurred at least twice within 6 months;
(b) they have the same apparent root cause as referred to in Article 20, first subparagraph, point (b) of Regulation (EU) 2022/2554;
(c) they collectively fulfil the criteria for being considered a major incident set out in paragraph 1.
Financial entities shall assess the existence of recurring incidents on a monthly basis.
This paragraph does not apply to microenterprises and to financial entities listed in Article 16(1) of Regulation (EU) 2022/2554.

### Article 9: Materiality thresholds for determining major incidents
1. The materiality threshold for the criterion 'clients, financial counterparts and transactions' is met where any of the following conditions are fulfilled:
(a) the number of affected clients is higher than 10 % of all clients using the affected service;
(b) the number of affected clients using the affected service is higher than 100 000;
(c) the number of affected financial counterparts is higher than 30 % of all financial counterparts carrying out activities related to the provision of the affected service;
(d) the number of affected transactions is higher than 10 % of the daily average number of transactions carried out by the financial entity related to the affected service;
(e) the amount of affected transactions is higher than 10 % of the daily average value of transactions carried out by the financial entity related to the affected service;
(f) clients or financial counterparts which have been identified as relevant in accordance with Article 1(3) have been affected.
Where the actual number of clients or financial counterparts affected or the actual number or amount of transactions affected cannot be determined, the financial entity shall estimate those numbers or amounts based on available data from comparable reference periods.
2. The materiality threshold for the criterion 'reputational impact' is met where any of the conditions set out in Article 2, points (a) to (d), are fulfilled.
3. The materiality threshold for the criterion 'duration and service downtime' is met where any of the following conditions are fulfilled:
(a) the duration of the incident is longer than 24 hours;
(b) the service downtime is longer than 2 hours for ICT services that support critical or important functions.
4. The materiality threshold for the criterion 'geographical spread' is met where the incident has an impact in two or more Member States in accordance with Article 4.
5. The materiality threshold for the criterion 'data losses' is met where any of the following conditions are fulfilled:
(a) any impact as referred to in Article 5 on the availability, authenticity, integrity or confidentiality of data has or will have an adverse impact on the implementation of the business objectives of the financial entity or on its ability to meet regulatory requirements;
(b) any successful, malicious and unauthorised access not covered by point (a) occurs to network and information systems, where such access may result in data losses.
6. The materiality threshold for the criterion 'economic impact' is met where the costs and losses incurred by the financial entity due to the incident have exceeded or are likely to exceed 100 000 euro.

---

## Regulation (EU) 2025/301

### Article 5: Time limits for the initial notification, and for the intermediate and final reports
1. Financial entities shall submit the initial notification and the intermediate and final reports as referred to in Article 19(4), points (a), (b) and (c), of Regulation (EU) 2022/2554 within the following time limits:
(a) for the initial report: as early as possible, but in any case, within four hours from the classification of the ICT-related incident as a major ICT-related incident and no later than 24 hours from the moment the financial entity has become aware of the ICT-related incident;
(b) for the intermediate report: at the latest within 72 hours from the submission of the initial notification, even where the status or the handling of the incident have not changed as referred to in Article 19(4), point (b), of Regulation (EU) 2022/2554. Financial entities shall submit an updated intermediate report without undue delay, and in any case when the regular activities have been recovered;
(c) for the final report: no later than one month after either the submission of the intermediate report, or, where applicable, after the latest updated intermediate report.
2. Where the financial entity has not classified an ICT-related incident as major within 24 hours from the moment the financial entity has become aware of the ITC-related incident but classifies that ICT-related incident as major at a later stage, the financial entity shall submit the initial notification within four hours from the classification of the ICT-related incident as a major incident.
3. Financial entities that are unable to submit the initial notification, intermediate report, or final report within the time limits set out in paragraph 1, shall inform the competent authority thereof without undue delay, but no later than the respective time limits for the submission of the notification or report, and shall explain the reasons for the delay.
4. Where the time limit for the submission of an initial notification, intermediate report, or a final report falls on a weekend day or a bank holiday in the Member State of the reporting financial entity, the financial entity may submit the initial notification, intermediate or final reports by noon of the next working day.
5. Paragraph 4 shall not apply for the submission of an initial notification or an intermediate report by credit institutions, central counterparties, operators of trading venues, and other financial entities identified as essential or important entities pursuant to Article 3 of Directive (EU) 2022/2555.
6. Competent authorities may decide that paragraph 4 shall not apply for the submission of an initial notification or an intermediate report by financial entities, other than those referred to in paragraph 5, which are significant or have a systemic character for the financial sector at national or Union level. Competent authorities shall notify their decision to the identified financial entities. The decision of the competent authority shall only apply in respect of incidents reported after the date of notification of the decision by the competent authority to the identified financial entities.

---

## Regulation (EU) 2024/2690 (NIS2). PARAPHRASE: verify word for word before use

- Article 1 (scope): applies only to DNS service providers, TLD name registries, cloud computing service providers, data centre service providers, content delivery network providers, managed service providers, managed security service providers, providers of online marketplaces, online search engines and social networking services platforms, and trust service providers.
- Article 3(1) (general criteria): an incident is significant where one or more of these apply: (a) it caused or is capable of causing direct financial loss exceeding EUR 500 000 or 5 % of the entity's total annual turnover in the preceding financial year, whichever is lower; (b) it caused or is capable of causing exfiltration of trade secrets; (c) it caused or is capable of causing the death of a natural person; (d) it caused or is capable of causing considerable damage to a natural person's health. Articles 5 to 14 add provider-specific criteria (not implemented by Cairn).
- Article 4 (recurring incidents): incidents that individually are not significant are considered collectively as one significant incident where they occurred at least twice within 6 months, have the same apparent root cause, and collectively meet the criterion in Article 3(1), point (a).
- Recital 31: the entity is aware of a significant incident when, after an initial assessment, it has a reasonable degree of certainty that one occurred.
- Directive (EU) 2022/2555 Article 23(4) deadlines: early warning within 24 hours of becoming aware, incident notification within 72 hours of becoming aware, final report within one month after the incident notification.
