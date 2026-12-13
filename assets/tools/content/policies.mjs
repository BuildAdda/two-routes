// Draft legal policies (kind: 'policy'). Professional drafts for lawyer review.
// Every [square-bracket placeholder] must be filled by the client before launch.
// See research/market-research-v2.2.md §6 for the full list.

const EFFECTIVE = '2026-12-07';
const VERSION = '1.0';

const ENTITY = '[Legal entity name, e.g. TwoRoutes Logistics Private Limited]';
const CIN = '[CIN]';
const GSTIN = '[GSTIN]';
const REG_ADDR = '[Registered office address, City, State, PIN]';
const WAREHOUSE = '[Warehouse address, City, State, PIN]';
const SUPPORT_EMAIL = '[support@tworoutes.in]';
const PRIVACY_EMAIL = '[privacy@tworoutes.in]';
const GRIEVANCE = `<p><strong>Grievance Officer:</strong> [Full name], [Designation]<br>${ENTITY}, ${REG_ADDR}<br>Email: <a href="mailto:[grievance@tworoutes.in]">[grievance@tworoutes.in]</a> · Phone: [+91 XXXXX XXXXX]<br>Working hours: [Monday to Saturday, 10:00 to 18:00 IST]</p>`;
const CITY = '[City]';

const head = (title) =>
  `<p><strong>Version ${VERSION}</strong> · Effective from 7 December 2026 · Last updated 7 December 2026</p><p>This ${title} applies to the website tworoutes.in, its mobile pages and related services (together, the "<strong>Platform</strong>") operated by ${ENTITY} (CIN ${CIN}, GSTIN ${GSTIN}), registered office ${REG_ADDR} ("<strong>TwoRoutes</strong>", "<strong>we</strong>", "<strong>us</strong>").</p>`;

const policy = (slug, title, intro, html, seo) => ({
  slug,
  kind: 'policy',
  title,
  intro,
  version: VERSION,
  effectiveDate: EFFECTIVE,
  published: true,
  inSitemap: true,
  seo: { ...seo, noIndex: false },
  blocks: [{ id: 'body', type: 'richText', html }],
});

const privacy = policy(
  'privacy',
  'Privacy Policy',
  'How we collect, use, share and protect your personal data, and how you can use your rights under Indian law.',
  `${head('Privacy Policy')}
<p>This is our privacy notice under the Digital Personal Data Protection Act, 2023 (the "<strong>DPDP Act</strong>"), the Digital Personal Data Protection Rules, 2025, and the Information Technology Act, 2000 and rules made under it. It explains, in plain language, what personal data we process, why, and how you can control it. We are the "Data Fiduciary" for the personal data described here.</p>

<h2>1. Personal data we collect</h2>
<table>
<thead><tr><th>Category</th><th>Examples</th><th>Source</th></tr></thead>
<tbody>
<tr><td>Identity and contact</td><td>Name, email address, mobile number, country, preferred currency</td><td>You, at sign-up and in your profile</td></tr>
<tr><td>Delivery addresses</td><td>Names, addresses and phone numbers of you and the people you ship to</td><td>You</td></tr>
<tr><td>Know-your-customer (KYC) data</td><td>Copy of passport or government ID and address proof, where courier or customs rules require it for export</td><td>You</td></tr>
<tr><td>Parcel and shipment data</td><td>Store name, tracking numbers, contents, declared value, invoices, weight, size, photos of parcels, customs declarations</td><td>You, Indian sellers, couriers and our warehouse</td></tr>
<tr><td>Payment data</td><td>Amount, currency, payment status, transaction and refund references, wallet balance. <em>We do not see or store your full card number, CVV or UPI PIN — these are handled by our payment gateway, Razorpay.</em></td><td>You and Razorpay</td></tr>
<tr><td>Support and communications</td><td>Chat, email, WhatsApp and phone messages, call notes, feedback</td><td>You</td></tr>
<tr><td>Consent records</td><td>What you agreed to, the policy version, date and time, IP address, browser/device and where you agreed</td><td>Our systems</td></tr>
<tr><td>Technical and usage data</td><td>IP address, device and browser type, pages visited, log-in times, cookies (see our <a href="/cookie-policy">Cookie Policy</a>)</td><td>Our systems</td></tr>
</tbody>
</table>
<p>We do not ask for sensitive data such as health, religion, caste or biometric data. Please do not send it to us. If a parcel contains medicines, we only record what customs requires.</p>

<h2>2. Why we use your data (purposes)</h2>
<ul>
<li><strong>To provide the service you sign up for</strong> — create your account and Suite ID, receive, photograph, store, consolidate and ship your parcels, prepare customs paperwork, and deliver to the address you choose.</li>
<li><strong>Payments</strong> — calculate quotes, take payments, issue GST invoices, process refunds and wallet credits.</li>
<li><strong>Notifications</strong> — tell you about parcel arrivals, storage reminders, shipment status and account security by email, SMS and WhatsApp. These service messages are part of the service.</li>
<li><strong>Support</strong> — answer questions and resolve complaints.</li>
<li><strong>Safety and legal compliance</strong> — prevent fraud and misuse, check for prohibited items, meet customs, tax, export and law-enforcement requirements, and protect our rights.</li>
<li><strong>Improving the Platform</strong> — understand how the Platform is used, fix errors and improve features (using aggregated or de-identified data where possible).</li>
<li><strong>Marketing (only with your separate consent)</strong> — offers, festival reminders and news by email or WhatsApp. This is optional and you can stop it at any time.</li>
</ul>

<h2>3. Legal basis</h2>
<p>We process your personal data on the basis of your <strong>consent</strong>, which you give when you create an account and accept this Privacy Policy and our <a href="/terms">Terms &amp; Conditions</a>, and separately for marketing. We may also process data for <strong>legitimate uses</strong> allowed by Section 7 of the DPDP Act, for example where you voluntarily give us data for a specific purpose, to comply with law or court orders, or in a medical emergency.</p>

<h2>4. Who we share data with</h2>
<p>We share only what is needed for each purpose, under contracts that require the recipient to protect it:</p>
<ul>
<li><strong>Courier and logistics partners</strong> in India and abroad (name, delivery address, phone, parcel contents and value) to transport and deliver your shipment.</li>
<li><strong>Customs and government authorities</strong> in India and the destination country, as required for export and import clearance.</li>
<li><strong>Payment gateway</strong> — Razorpay Software Private Limited — to process payments and refunds.</li>
<li><strong>Service providers (Data Processors)</strong> that host or run parts of the Platform for us: [cloud hosting provider], [database provider], Google (Workspace/Drive for files), [email provider], [WhatsApp Business solution provider], [SMS provider], [analytics provider, if enabled].</li>
<li><strong>Professional advisers</strong> (auditors, lawyers) and, if our business is reorganised or sold, the new owner, who must respect this policy.</li>
<li><strong>Law enforcement</strong> when required by law.</li>
</ul>
<p>We do <strong>not</strong> sell your personal data.</p>

<h2>5. Transfers outside India</h2>
<p>Because we ship to other countries, your delivery data must be shared with couriers and customs authorities in the destination country. Some of our service providers may also store data outside India. We transfer data abroad only as permitted under Section 16 of the DPDP Act and never to a country restricted by the Government of India.</p>

<h2>6. How long we keep data</h2>
<ul>
<li><strong>Account data</strong> — while your account is active, and for [3 years] after your last activity or account closure, unless you ask us to erase it earlier.</li>
<li><strong>Orders, chats and records in your account</strong> — visible in your account for 60 days after they close; we then send reminders for 30 days, give a final 7-day download window and remove them from your account. A secure, compressed archive copy is kept for the periods below and restored only on request.</li>
<li><strong>Invoices, payment and tax records</strong> — for at least 8 years, as required by GST and income-tax law.</li>
<li><strong>Customs and shipping records</strong> — as required by customs and courier regulations (typically [5] years).</li>
<li><strong>Logs and traffic data</strong> — at least one year, as required by the DPDP Rules and CERT-In directions.</li>
<li><strong>Consent records</strong> — for as long as needed to prove consent, and at least [7] years.</li>
</ul>
<p>When the purpose is served and no law requires us to keep the data, we erase it or make it anonymous. If you have not used your account for a long time, we will give you at least 48 hours' notice before erasing your data, as the DPDP Rules require.</p>

<h2>7. How we protect your data</h2>
<p>We use reasonable security safeguards, including encryption in transit (HTTPS), encrypted passwords, role-based staff access with audit logs, restricted access to KYC documents, regular backups and monitoring for unauthorised access. Payment card data is handled only by our PCI-DSS compliant payment gateway. No system is completely secure; please keep your password private and tell us immediately if you suspect misuse.</p>

<h2>8. If there is a data breach</h2>
<p>If a personal data breach affects you, we will inform you without delay, in plain language, with what happened, the likely consequences, what we are doing about it, what you can do to protect yourself, and whom to contact. We will also report it to the Data Protection Board of India and, where required, to CERT-In within the time limits set by law.</p>

<h2>9. Your rights</h2>
<p>Under the DPDP Act you have the right to:</p>
<ul>
<li><strong>Access</strong> — get a summary of the personal data we process about you, the processing activities, and the identities of other Data Fiduciaries and Processors we have shared it with.</li>
<li><strong>Correction, completion and updating</strong> — most details can be changed directly in your account.</li>
<li><strong>Erasure</strong> — ask us to delete your data, unless we must keep it by law (for example, tax invoices).</li>
<li><strong>Withdraw consent</strong> — at any time, as easily as you gave it. Marketing consent can be switched off in <em>Account → Profile → Communication preferences</em> or by replying STOP on WhatsApp or using the unsubscribe link in emails. Withdrawing consent for the core service means we can no longer provide it, and we may need to close your account after any shipments in progress are completed. Withdrawal does not affect processing already done.</li>
<li><strong>Grievance redressal</strong> — complain to us (see section 11) and get a response.</li>
<li><strong>Nominate</strong> a person to exercise your rights if you die or become incapable.</li>
</ul>
<p>To use any right, email <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a> from your registered email address or use the in-account request option. We may need to verify your identity. We respond as soon as possible and within the time required by law (and in any case within 90 days).</p>
<p>You may also manage your consent through a Consent Manager registered with the Data Protection Board of India, once such services are available.</p>
<p>Your duties: under Section 15 of the DPDP Act you must give accurate information, not impersonate anyone and not file false or frivolous complaints.</p>

<h2>10. Children</h2>
<p>The Platform is meant for adults. You must be 18 or older to create an account. We do not knowingly process the personal data of children (under 18) or track or target advertising at them. If you believe a child has given us data, contact us and we will delete it.</p>

<h2>11. Contact, grievances and complaints</h2>
<p><strong>Questions about your data:</strong> [Name of contact person / Data Protection contact], email <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>.</p>
${GRIEVANCE}
<p>We acknowledge complaints within 24 hours (48 hours at the latest) and resolve them within 15 days, and in any case within the time limits set by the DPDP Rules, the IT Rules 2021 and the Consumer Protection (E-Commerce) Rules 2020. If you are not satisfied with our response, you may complain to the <strong>Data Protection Board of India</strong> through its official website, after first using our grievance process.</p>

<h2>12. Languages</h2>
<p>You may ask us for this notice in any language listed in the Eighth Schedule to the Constitution of India by writing to ${PRIVACY_EMAIL}.</p>

<h2>13. Changes to this policy</h2>
<p>We may update this policy. The version number and effective date at the top will change. If a change materially affects how we use your data, we will tell you by email or in your account and, where required, ask you to accept the new version before you continue.</p>`,
  {
    title: 'Privacy Policy',
    description: 'How TwoRoutes collects, uses, shares and protects your personal data under the DPDP Act 2023, and how to exercise your rights or raise a grievance.',
  },
);

const terms = policy(
  'terms',
  'Terms & Conditions',
  'The agreement between you and TwoRoutes when you use our address, storage and shipping services.',
  `${head('Terms & Conditions')}
<p>By creating an account or using the Platform you agree to these Terms, our <a href="/privacy">Privacy Policy</a>, <a href="/shipping-policy">Shipping Policy</a>, <a href="/refund-policy">Refund Policy</a>, <a href="/cancellation-policy">Cancellation Policy</a> and <a href="/cookie-policy">Cookie Policy</a>. If you do not agree, please do not use the Platform.</p>

<h2>1. Who can use TwoRoutes</h2>
<ul><li>You must be at least 18 years old and able to enter a binding contract under Indian law.</li><li>You must give true, complete details and keep them up to date.</li><li>You are responsible for everything done through your account. Keep your password safe and tell us at once about any unauthorised use.</li><li>One account per person. Accounts cannot be transferred.</li></ul>

<h2>2. Our service</h2>
<p>TwoRoutes provides a parcel-forwarding service. We give you a personal delivery address at our warehouse in India with a unique Suite ID; receive parcels you buy from sellers in India; photograph, weigh, measure and store them; consolidate and repack them on request; prepare export documents with you; and arrange international delivery through our courier partners to the destinations shown on the Platform.</p>
<p>We are <strong>not</strong> the seller of the goods you buy. Your purchase contract is with the store or seller. We are not responsible for the quality, authenticity, warranty, description or legality of goods supplied by sellers, or for sellers' delays, cancellations and refunds.</p>

<h2>3. Your Indian address and Suite ID</h2>
<ul><li>Always include your Suite ID on every order. Parcels that arrive without a Suite ID or with an incorrect one may be delayed. We will try to identify the owner; unidentified parcels are held for [30] days and may then be returned to the seller or disposed of.</li><li>The address may be used only for your own personal shopping and gifts, not for commercial resale, unless we agree otherwise in writing.</li><li>We may refuse delivery of parcels that are damaged, leaking, cash-on-delivery, or appear to contain prohibited items.</li></ul>

<h2>4. Inspection, photos and storage</h2>
<ul><li>We photograph and weigh parcels as they arrive. We may open parcels to verify contents, repack, comply with law or courier rules, or check for prohibited items. We do not test products or check whether they work.</li><li>Each parcel is stored <strong>free for 30 days</strong> from the day it is checked in. After that a storage fee of [₹X per parcel per day] applies, as shown in your account.</li><li>If parcels remain unpaid or unclaimed for [90] days after free storage ends and after at least [two] reminders, we may treat them as abandoned and dispose of, donate or sell them to recover charges, as permitted by law.</li></ul>

<h2>5. Prohibited and restricted items</h2>
<p>You must not send items that are illegal in India or the destination country, banned by our courier partners or airlines, or listed on our <a href="/prohibited-items">Prohibited Items</a> page. This includes weapons, explosives, flammable items, narcotics, counterfeit goods, currency, and items that need export licences we do not hold. If we find such an item we may hold it, return it to the seller at your cost, hand it to the authorities or dispose of it. You are responsible for any fines, costs or losses caused by prohibited or wrongly declared items.</p>

<h2>6. Customs declarations, duties and taxes</h2>
<ul><li>You must describe contents and their value truthfully on the customs form. False or under-declared values are illegal and can lead to seizure, fines or prosecution.</li><li>Import duties, taxes and clearance charges in the destination country are the receiver's responsibility unless you choose a duties-paid option where available. Estimates we show are for guidance only; final amounts are set by customs.</li><li>We may need KYC documents (ID and address proof) to export your shipment. Shipments cannot leave India without them where they are required.</li></ul>

<h2>7. Prices, payment and invoices</h2>
<ul><li>Shipping is charged on chargeable weight (the higher of actual and volumetric weight, rounded up to the next 0.5 kg), plus any surcharges, optional services and GST, as shown before you pay. All charges are displayed before you confirm. Prices may change; the price you confirm at payment applies to that shipment.</li><li>Prices can be shown in Indian Rupees (₹) or US Dollars ($). Payments are processed in [INR] by Razorpay; any currency conversion by your bank or card issuer is outside our control.</li><li>If the final packed weight is lower than the weight you paid for, the difference is credited to your TwoRoutes wallet. If it is higher, we will ask you to pay the difference before dispatch.</li><li>We issue a GST tax invoice for every payment.</li><li>Wallet balance can be used for TwoRoutes services and can be withdrawn as described in our <a href="/refund-policy">Refund Policy</a>. It does not earn interest.</li></ul>

<h2>8. Delivery and liability</h2>
<ul><li>Delivery times are estimates, not guarantees. Customs checks, weather, strikes, holidays and courier capacity can cause delays. See our <a href="/shipping-policy">Shipping Policy</a>.</li><li>We take reasonable care of your parcels while they are in our warehouse. Our liability for loss of or damage to a parcel in our custody, or a shipment in transit, is limited to the lower of (a) the declared value of the affected goods and (b) [₹X / US$Y] per shipment, unless you bought shipment insurance, in which case the insurance terms apply.</li><li>We are not liable for indirect or consequential loss, loss of profit or loss of opportunity; for perishable goods; for damage caused by poor seller packaging that we could not reasonably detect; for items confiscated by customs; or for events beyond our reasonable control (force majeure).</li><li>Claims for loss or damage must be raised within [7] days of delivery (or of the expected delivery date for lost shipments) with photos and packaging retained.</li><li>Nothing in these Terms limits liability that cannot be limited under Indian law, including under the Consumer Protection Act, 2019.</li></ul>

<h2>9. Acceptable use</h2>
<p>You must not misuse the Platform: no fraud, money laundering, illegal goods, chargeback abuse, impersonation, hacking, scraping, uploading harmful code, or content that is unlawful, obscene, defamatory, infringes intellectual property or threatens the unity, integrity or security of India, as described in Rule 3(1)(b) of the IT Rules, 2021. We may suspend or close accounts that break these Terms, after notice where reasonable. You may stop using the Platform and close your account at any time.</p>

<h2>10. Intellectual property</h2>
<p>The TwoRoutes name, logo, website design and content belong to us or our licensors. Store names shown on the Platform belong to their owners and are used only to identify where you can shop; we are not affiliated with or endorsed by them.</p>

<h2>11. Communication</h2>
<p>By creating an account you agree to receive service messages about your account, parcels, payments and shipments by email, SMS and WhatsApp. Marketing messages are sent only if you opt in and can be stopped at any time.</p>

<h2>12. Grievance redressal</h2>
<p>For any complaint, first contact support at <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. If unresolved, write to our Grievance Officer:</p>
${GRIEVANCE}
<p>We acknowledge complaints within 48 hours and resolve them within one month of receipt (and within 15 days where the IT Rules, 2021 apply). You may also approach the National Consumer Helpline (1915 or consumerhelpline.gov.in) or the appropriate Consumer Commission.</p>

<h2>13. Changes</h2>
<p>We may change these Terms. We will show the new version number and date, and tell you about important changes in advance by email or in your account. If you keep using the Platform after the change takes effect, the new Terms apply. Where required, we will ask you to accept them again.</p>

<h2>14. Governing law and disputes</h2>
<p>These Terms are governed by the laws of India. Subject to your rights as a consumer to approach a Consumer Commission, the courts at ${CITY}, India have exclusive jurisdiction.</p>

<h2>15. Company details</h2>
<p>${ENTITY}<br>CIN: ${CIN} · GSTIN: ${GSTIN}<br>Registered office: ${REG_ADDR}<br>Warehouse: ${WAREHOUSE}<br>Customer support: <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> · [+91 XXXXX XXXXX] (calls and WhatsApp)</p>`,
  {
    title: 'Terms & Conditions',
    description: 'Terms for using TwoRoutes: your Indian address, storage, consolidation, customs declarations, prices, liability, prohibited items and grievances.',
  },
);

const refund = policy(
  'refund-policy',
  'Refund Policy',
  'When and how you get money back for TwoRoutes charges.',
  `${head('Refund Policy')}
<p>This policy covers charges you pay to TwoRoutes (shipping, storage, consolidation, insurance and other services). <strong>Refunds for goods you bought from Indian stores are handled by those stores</strong> under their own policies; we will help by returning items to sellers inside India where possible (see section 5).</p>

<h2>1. When you are entitled to a refund</h2>
<table>
<thead><tr><th>Situation</th><th>Refund</th></tr></thead>
<tbody>
<tr><td>You cancel a paid shipment before it leaves our warehouse</td><td>Full shipping charge, less any service already performed (for example, packing or consolidation, as shown in your account)</td></tr>
<tr><td>Final packed weight is lower than the weight you paid for</td><td>Difference credited to your wallet automatically</td></tr>
<tr><td>We cannot ship your box (for example, a destination or service becomes unavailable, or an item is not allowed and you choose not to ship the rest)</td><td>Full shipping charge for the part not shipped</td></tr>
<tr><td>Duplicate or failed payment where money was deducted</td><td>Full amount</td></tr>
<tr><td>Shipment lost or damaged in transit</td><td>As per the claims process and liability limits in our <a href="/terms">Terms</a> and any insurance you bought</td></tr>
<tr><td>Service not delivered as described because of our error</td><td>Refund or credit of the affected charge</td></tr>
</tbody>
</table>

<h2>2. When refunds are not available</h2>
<ul><li>Once a shipment has been handed to the courier, shipping charges are not refundable because the service has started, except under section 1 (loss, damage or our error).</li><li>Delays caused by customs, weather, strikes or other events outside our control.</li><li>Shipments held, returned or destroyed by customs because of incorrect declarations, prohibited items or unpaid duties.</li><li>Import duties and taxes paid in the destination country (contact the courier or customs office about duty refunds).</li><li>Storage fees for days already used.</li></ul>

<h2>3. How to request a refund</h2>
<p>Use <em>Account → Payments → Request refund</em> or email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> with your Suite ID, shipment number and reason. Claims for loss or damage must be made within [7] days with photos.</p>

<h2>4. How and when you are paid</h2>
<ul><li><strong>Wallet credit:</strong> instant once approved. You can use it for future shipments.</li><li><strong>Back to your original payment method:</strong> we start the refund within <strong>[7] working days</strong> of approval through Razorpay. Your bank or card issuer usually credits it within 5–10 working days after that. International cards may take longer and the amount you receive may differ slightly because of exchange rates and bank charges outside our control.</li><li><strong>Wallet withdrawal:</strong> you may ask to withdraw unused wallet balance to the original payment method at any time. [No fee applies.]</li><li>Failed or duplicate payments are reversed within the timelines set by the Reserve Bank of India.</li></ul>
<p>Refunds are made in the currency of the original payment. We do not refund in cash.</p>

<h2>5. Returning goods to Indian sellers</h2>
<p>If an item that arrives at our warehouse is wrong, damaged or not what you ordered, tell us within your free storage period. We can hand it back to the seller's courier or send it to the seller's return address in India for a [domestic return fee] shown before you confirm. The seller decides on your product refund.</p>

<h2>6. Contact and grievances</h2>
<p>If you are not happy with a refund decision, contact our Grievance Officer:</p>
${GRIEVANCE}
<p>See also our <a href="/cancellation-policy">Cancellation Policy</a>.</p>`,
  {
    title: 'Refund Policy',
    description: 'When TwoRoutes refunds shipping, storage and service charges, how to request a refund, and how long refunds take to reach your account.',
  },
);

const shipping = policy(
  'shipping-policy',
  'Shipping & Delivery Policy',
  'How we receive, store, pack and ship your parcels from India, and what to expect on delivery.',
  `${head('Shipping & Delivery Policy')}

<h2>1. Where we ship from and to</h2>
<p>We currently ship <strong>from India</strong> to the destination countries shown in our calculator and on our <a href="/ship-to">countries page</a>. Some destinations are available only on request; we will give you a quote before you pay. We do not deliver within India.</p>

<h2>2. Receiving your parcels</h2>
<ul><li>Our warehouse receives parcels on [Monday to Saturday], except public holidays.</li><li>Parcels are usually checked in, photographed and added to your locker within [1 working day] of arrival. You get an email and WhatsApp alert.</li><li>Each parcel is stored free for 30 days. See our <a href="/terms">Terms</a> for storage fees after that.</li></ul>

<h2>3. Shipping options and delivery times</h2>
<table>
<thead><tr><th>Option</th><th>Typical delivery time after dispatch</th><th>Tracking</th></tr></thead>
<tbody>
<tr><td>Express</td><td>4–6 working days</td><td>Full door-to-door tracking</td></tr>
<tr><td>Standard</td><td>7–10 working days</td><td>Full tracking</td></tr>
<tr><td>Economy</td><td>12–15 working days</td><td>Tracking may be limited in some countries</td></tr>
</tbody>
</table>
<p>Times are estimates for most major destinations (for example the USA, UK, UAE, Canada and Australia). Remote areas, customs inspections, public holidays, peak festival seasons, weather and courier disruptions can add time. We dispatch paid shipments within <strong>[1–2 working days]</strong> after payment and receipt of any documents we need.</p>

<h2>4. Packing</h2>
<p>We pack each shipment in a sturdy box with protective material. When you choose consolidation, we combine your parcels and may remove bulky outer store packaging to reduce weight, unless you ask us to keep original boxes. Fragile items get extra protection on request.</p>

<h2>5. Price and chargeable weight</h2>
<p>Shipping is charged on chargeable weight: the higher of actual weight and volumetric weight (length × width × height in cm ÷ 5000), rounded up to the next 0.5 kg. The final price is confirmed after packing. See our <a href="/rates">rates and calculator</a>.</p>

<h2>6. Customs, duties and documents</h2>
<ul><li>You complete a customs declaration (item description, quantity and value) for every shipment. We help you with this and prepare the commercial or gift invoice.</li><li>Import duties and taxes are set by the destination country and are normally paid by the receiver to the courier or customs. Our estimates are for guidance only.</li><li>Customs may ask the receiver for ID, a tax number, invoices or other documents. Please respond quickly to avoid delays or return charges.</li><li>Items refused by customs, or shipments refused by the receiver, may be returned to India or destroyed. Return shipping and any charges are payable by you.</li></ul>

<h2>7. Tracking and delivery</h2>
<p>You get a tracking number as soon as your shipment is handed to the courier. The courier will attempt delivery at the address you gave. If delivery fails, the courier may leave a note, try again or hold the parcel for collection. Please check your address and phone number carefully; changing an address after dispatch may not be possible and may cost extra.</p>

<h2>8. Damage, loss and claims</h2>
<p>If your box arrives damaged, please note it with the courier if possible, take photos before opening, keep all packaging and tell us within [7] days of delivery. If a shipment has not arrived [10 working days] after the latest expected delivery date, contact us and we will open an investigation with the courier. Compensation is as described in our <a href="/terms">Terms</a> and <a href="/refund-policy">Refund Policy</a>.</p>

<h2>9. Contact</h2>
<p>Questions about a shipment? Email <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a> or message us on WhatsApp from the <a href="/contact">contact page</a>.</p>`,
  {
    title: 'Shipping & Delivery Policy',
    description: 'How TwoRoutes receives, stores, packs and ships parcels from India: delivery times, chargeable weight, customs duties, tracking and claims.',
  },
);

const cancellation = policy(
  'cancellation-policy',
  'Cancellation Policy',
  'How to cancel a shipment request, an optional service or your TwoRoutes account.',
  `${head('Cancellation Policy')}

<h2>1. Cancelling a shipment request</h2>
<table>
<thead><tr><th>When you cancel</th><th>What happens</th></tr></thead>
<tbody>
<tr><td>Before payment</td><td>Cancel any time in your account. No charge. Parcels go back to your locker.</td></tr>
<tr><td>After payment, before packing starts</td><td>Cancel from your account or ask support. Full refund to your wallet or original payment method.</td></tr>
<tr><td>After packing or consolidation, before handover to the courier</td><td>Ask support. We refund the shipping charge, less the packing or consolidation fee for work already done, as shown in your account.</td></tr>
<tr><td>After handover to the courier</td><td>Cannot be cancelled. The courier may be able to return the shipment to India at your cost.</td></tr>
</tbody>
</table>
<p>We do not charge any cancellation fee other than for work already done. If <strong>we</strong> cancel a paid shipment (for example, because a service is no longer available), you receive a full refund of the charges for that shipment.</p>

<h2>2. Cancelling optional services</h2>
<p>Requests for photos, repacking, consolidation or insurance can be cancelled free of charge until the work starts. Insurance cannot be cancelled after the shipment has been handed to the courier.</p>

<h2>3. Orders placed with Indian stores</h2>
<p>To cancel a purchase you made on a store's website, contact that store. If the item has already reached our warehouse, we can help return it to the seller within India (see our <a href="/refund-policy">Refund Policy</a>).</p>

<h2>4. Closing your account</h2>
<p>You can ask us to close your account at any time from <em>Account → Profile</em> or by emailing <a href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>. Before we close it, you must ship, collect or ask us to dispose of any parcels in your locker and pay any outstanding charges. Unused wallet balance is refunded to your original payment method. We will keep records that the law requires us to keep, as explained in our <a href="/privacy">Privacy Policy</a>.</p>

<h2>5. How refunds are paid</h2>
<p>Refunds for cancellations follow the timelines in our <a href="/refund-policy">Refund Policy</a>: wallet credits are instant; refunds to your original payment method are started within [7] working days of approval.</p>

<h2>6. Contact and grievances</h2>
${GRIEVANCE}`,
  {
    title: 'Cancellation Policy',
    description: 'How to cancel a TwoRoutes shipment request, optional service or account, what it costs at each stage and how cancellation refunds are paid.',
  },
);

const cookie = policy(
  'cookie-policy',
  'Cookie Policy',
  'What cookies and similar technologies we use and how you can control them.',
  `${head('Cookie Policy')}

<h2>1. What cookies are</h2>
<p>Cookies are small text files stored on your device when you visit a website. We also use similar technologies such as local storage. They help the Platform work, keep you signed in and, if you allow it, help us understand how the Platform is used.</p>

<h2>2. Cookies we use</h2>
<table>
<thead><tr><th>Type</th><th>Purpose</th><th>Examples</th><th>Can you turn it off?</th></tr></thead>
<tbody>
<tr><td>Strictly necessary</td><td>Sign-in sessions, security (fraud and bot protection, CSRF), load balancing, remembering your cookie choice</td><td>[session cookie name], [csrf cookie name]</td><td>No — the Platform cannot work without them</td></tr>
<tr><td>Preferences</td><td>Remember your currency (₹ or $), last country chosen in the calculator and display settings</td><td>[currency preference key]</td><td>Yes, but you will need to choose again each visit</td></tr>
<tr><td>Analytics (optional)</td><td>Count visits and see which pages are useful, so we can improve them. Data is aggregated.</td><td>[Google Analytics 4 (_ga, _ga_*) — only if enabled]</td><td>Yes — only set with your consent</td></tr>
<tr><td>Payment</td><td>Set by Razorpay during checkout to process payments securely and prevent fraud</td><td>Razorpay checkout cookies</td><td>Needed only when you pay</td></tr>
<tr><td>Support chat</td><td>Keep your chat conversation open while you browse</td><td>[chat widget cookie]</td><td>Needed only if you use chat</td></tr>
</tbody>
</table>
<p>We do not use advertising or cross-site tracking cookies. [Update this section if marketing pixels are added in future.]</p>

<h2>3. Your choices</h2>
<ul><li>When you first visit, you can accept or reject optional cookies. You can change your choice at any time using the <em>Cookie settings</em> link in the footer.</li><li>You can also block or delete cookies in your browser settings. Blocking strictly necessary cookies will stop sign-in and checkout from working.</li></ul>

<h2>4. How long cookies last</h2>
<p>Session cookies are deleted when you close your browser. Other cookies last from a few hours up to [13 months], after which we ask for your consent again.</p>

<h2>5. More information</h2>
<p>Personal data collected through cookies is handled as described in our <a href="/privacy">Privacy Policy</a>. Questions? Email <a href="mailto:${PRIVACY_EMAIL}">${PRIVACY_EMAIL}</a>.</p>`,
  {
    title: 'Cookie Policy',
    description: 'Which cookies TwoRoutes uses for sign-in, security, preferences, payments and optional analytics, and how you can accept, reject or delete them.',
  },
);

export const POLICIES = [privacy, terms, refund, shipping, cancellation, cookie];
