// Seed blog posts (blogPostSchema). Facts about customs rules were checked in
// December 2026 (see research/market-research-v2.2.md) — re-check every 6 months.

const cover = (file) => `media:blog/${file}`;
const SIGNUP_P = '<p><a href="/signup"><strong>Get your free Indian address</strong></a> and ship your first box in minutes.</p>';

export const BLOG = [
  {
    slug: 'how-to-ship-from-india-to-usa',
    title: 'How to shop from India and ship to the USA: a simple 2026 guide',
    excerpt: 'Buy from Indian stores that do not deliver abroad and get everything shipped to the USA: address, costs, delivery times and the new US duty rules explained.',
    category: 'Country guides',
    tags: ['usa', 'shipping', 'customs', 'guide'],
    coverImage: cover('blog-cover-ship-india-to-usa.webp'),
    seo: {
      title: 'How to Ship from India to the USA (2026 Guide)',
      description: 'Shop Indian stores and ship to the USA: how a forwarding address works, costs, delivery times and the 2025 change to US duty-free imports.',
    },
    published: true,
    body: `<p>Missing your favourite kurta brand, a particular masala or Indian books in the USA? Most Indian online stores only deliver inside India. A parcel-forwarding service such as TwoRoutes solves this: you get an Indian address, shop as if you lived in India, and we ship your orders to your door in the USA.</p>
<h2>Step 1: Get your Indian address</h2>
<p><a href="/signup">Sign up free</a> and you instantly receive a personal address at our warehouse in India with a unique <strong>Suite ID</strong>. Copy it from <em>My Indian Address</em> in your account and use it at checkout on any Indian website. Always include the Suite ID so we can match the parcel to you.</p>
<h2>Step 2: Shop and let your orders arrive</h2>
<p>Order from as many Indian stores as you like. Each parcel is photographed, weighed and placed in your locker, and you get an email and WhatsApp alert. Storage is free for 30 days, so there is no rush.</p>
<h2>Step 3: Combine and ship</h2>
<p>When everything has arrived, select the parcels and create one shipment. Combining several small parcels into one box and removing bulky store packaging can cut your shipping bill by up to 70%. Choose:</p>
<ul><li><strong>Express</strong> — typically 4–6 working days after dispatch</li><li><strong>Standard</strong> — typically 7–10 working days</li><li><strong>Economy</strong> — typically 12–15 working days</li></ul>
<p>Use our <a href="/rates">shipping calculator</a> to compare prices in ₹ or $.</p>
<h2>What changed for US imports in 2025</h2>
<p>Until August 2025 the USA let most low-value parcels (up to US$800) in without duty. That exemption, often called "de minimis", was withdrawn for all countries from 29 August 2025. Today almost every commercial and personal shipment to the USA can attract import duty, whatever its value. India Post paused US parcel services for a few weeks in 2025 and then resumed with duties collected in advance; courier services continued.</p>
<p>What this means for you:</p>
<ul><li>Expect to pay some duty on most shipments. The rate depends on the product type and current US tariffs.</li><li>Declare contents and values honestly. Under-declaring is illegal and can lead to seizure or fines.</li><li>Keep store invoices — they help customs assess your parcel quickly.</li></ul>
<p>We show an estimate of duties before you pay, but the final amount is decided by US Customs and Border Protection. Read our <a href="/blog/customs-duty-guide-shipping-from-india">customs duty guide</a> for more.</p>
<h2>What you can and cannot send to the USA</h2>
<p>Clothes, shoes, jewellery (non-precious), books, home décor, toys, cosmetics without alcohol and most packaged snacks ship without problems. Be careful with:</p>
<ul><li><strong>Food:</strong> factory-sealed, labelled snacks and spices are usually fine. Meat, ghee and other dairy, fresh fruit, seeds and homemade food are restricted.</li><li><strong>Ayurvedic and other medicines:</strong> the US FDA may stop products that are not approved in the USA. Personal quantities are allowed only at the FDA's discretion. See our <a href="/blog/ship-ayurveda-food-medicines-from-india">food, Ayurveda and medicines guide</a>.</li><li><strong>Batteries:</strong> devices with built-in batteries are fine by courier; loose lithium batteries and power banks are not.</li></ul>
<p>Check our full <a href="/prohibited-items">prohibited items list</a> before you buy.</p>
<h2>Tips to save money</h2>
<ul><li>Wait until all your orders arrive, then ship them together.</li><li>Ask us to remove shoe boxes and bulky outer packaging.</li><li>Choose Standard or Economy when you are not in a hurry.</li><li>Pre-alert your parcels with tracking numbers so check-in is faster.</li></ul>
${SIGNUP_P}`,
  },
  {
    slug: 'volumetric-weight-explained',
    title: 'Volumetric weight explained: why a light box can cost more to ship',
    excerpt: 'Couriers charge by size as well as weight. Learn how volumetric weight is calculated, see worked examples and get simple tips to pay less.',
    category: 'Saving money',
    tags: ['pricing', 'volumetric weight', 'tips'],
    coverImage: cover('blog-cover-volumetric-weight.webp'),
    seo: {
      title: 'Volumetric Weight Explained (With Examples)',
      description: 'How couriers calculate volumetric weight (L × W × H ÷ 5000), why big light boxes cost more, and easy ways to cut your shipping bill from India.',
    },
    published: true,
    body: `<p>You ordered a cushion cover that weighs 300 grams, yet the shipping quote looks like you are sending 2 kg. The reason is <strong>volumetric weight</strong> (also called dimensional weight). Here is how it works and how to keep it low.</p>
<h2>Why couriers charge by size</h2>
<p>Aircraft space is limited by volume as much as by weight. A large, light box takes space that could carry heavier parcels, so international couriers charge for whichever is higher: the real weight or the space the box takes up.</p>
<h2>The formula</h2>
<p><strong>Volumetric weight (kg) = length × width × height (in cm) ÷ 5000</strong></p>
<p>Your <strong>chargeable weight</strong> is the higher of the actual weight and the volumetric weight, rounded up to the next 0.5 kg.</p>
<h2>Worked examples</h2>
<table><thead><tr><th>Box</th><th>Actual weight</th><th>Volumetric weight</th><th>Chargeable weight</th></tr></thead>
<tbody>
<tr><td>30 × 25 × 6 cm (folded kurta)</td><td>0.8 kg</td><td>0.9 kg</td><td>1.0 kg</td></tr>
<tr><td>40 × 30 × 20 cm (mixed items)</td><td>3.2 kg</td><td>4.8 kg</td><td>5.0 kg</td></tr>
<tr><td>50 × 40 × 30 cm (cushions, soft toys)</td><td>2.0 kg</td><td>12.0 kg</td><td>12.0 kg</td></tr>
<tr><td>30 × 20 × 15 cm (books)</td><td>6.0 kg</td><td>1.8 kg</td><td>6.0 kg</td></tr>
</tbody></table>
<p>Notice how the soft items are charged at six times their real weight, while the heavy books are charged by their actual weight.</p>
<h2>Five ways to pay less</h2>
<ol><li><strong>Combine parcels.</strong> One well-packed box is almost always cheaper than several small ones. TwoRoutes customers save up to 70% this way.</li><li><strong>Remove extra packaging.</strong> Shoe boxes and oversized store cartons add air, not value. Ask us to remove them.</li><li><strong>Mix heavy and light items.</strong> Books and soft clothes in the same box balance real and volumetric weight.</li><li><strong>Vacuum or fold soft items</strong> when you can (we can repack on request).</li><li><strong>Check before you buy.</strong> Use our <a href="/rates">calculator</a> with estimated dimensions to see if a bulky item is worth shipping.</li></ol>
<h2>What happens if the final box is lighter?</h2>
<p>You pay based on the weight shown in your quote. After we pack your box we weigh and measure it again. If the chargeable weight is lower, we credit the difference to your TwoRoutes wallet. If it is higher, we ask you to pay the difference before dispatch, so there are no surprises.</p>
${SIGNUP_P}`,
  },
  {
    slug: 'send-diwali-gifts-abroad-from-india',
    title: 'Sending Diwali gifts abroad from India: dates, ideas and packing tips',
    excerpt: 'Plan your festive parcels to family in the USA, UK, UAE, Canada and Australia: when to order, what ships well, what to avoid and how to beat the rush.',
    category: 'Festivals & gifts',
    tags: ['diwali', 'gifts', 'festivals'],
    coverImage: cover('blog-cover-diwali-gifts-abroad.webp'),
    seo: {
      title: 'Send Diwali Gifts Abroad from India: Full Guide',
      description: 'When to order, what to send and what to avoid when shipping Diwali gifts and sweets from India to family abroad. Tips for on-time delivery.',
    },
    published: true,
    body: `<p>Diwali is the busiest time of the year for parcels leaving India. Couriers fill up, customs queues grow and stores run late. A little planning makes sure your gifts arrive before the diyas are lit.</p>
<h2>When to order</h2>
<ul><li><strong>4 weeks before Diwali:</strong> place your online orders with Indian stores. Sellers often take 3–7 days to dispatch during sale season.</li><li><strong>2–3 weeks before:</strong> make sure everything has reached your TwoRoutes locker and create your shipment.</li><li><strong>10 days before:</strong> last safe point for <strong>Express</strong> to most countries. Standard and Economy need more time.</li></ul>
<p>We publish festival cut-off dates in the announcement bar at the top of our website every year.</p>
<h2>Gift ideas that travel well</h2>
<ul><li>Clothes: kurtas, sarees, lehengas, kids' ethnic wear</li><li>Artificial jewellery, bangles and potli bags</li><li>Decor: torans, fabric rangoli, brass and wooden items (with invoice)</li><li>Books, calendars, greeting cards</li><li>Factory-sealed sweets and dry snacks with labels and expiry dates</li><li>Tea, packaged spices and dry fruits in sealed packs</li></ul>
<h2>What to avoid</h2>
<ul><li><strong>Fireworks, sparklers and matches</strong> — never allowed on aircraft.</li><li><strong>Diyas with oil, ghee, liquid wax or candles with fuel</strong> — use empty clay diyas instead.</li><li><strong>Homemade sweets, milk-based mithai and ghee</strong> — restricted in the USA, Canada, Australia and New Zealand and they spoil quickly.</li><li><strong>Cash, gold coins and precious jewellery</strong> — not accepted.</li></ul>
<p>See the full <a href="/prohibited-items">prohibited items list</a> and our <a href="/blog/ship-ayurveda-food-medicines-from-india">food guide</a>.</p>
<h2>Gifts and customs</h2>
<p>Declare gifts honestly, with a realistic value. Some countries give a small allowance for genuine personal gifts, but many do not — and the USA no longer has a general duty-free threshold. The receiver usually pays any duty. Read our <a href="/blog/customs-duty-guide-shipping-from-india">customs duty guide</a>.</p>
<h2>Packing tips</h2>
<ul><li>Ask us to combine all your gift parcels into one box to save on shipping.</li><li>Request bubble wrap for glass, brass or clay items.</li><li>Keep sweets and snacks separate from clothes inside the box (we bag them for you).</li><li>Add a gift note in your shipment instructions and we will place it inside.</li></ul>
<h2>Same tips work for other festivals</h2>
<p>Rakhi, Eid, Pongal, Onam, Christmas and wedding season all follow the same plan: order early, combine, choose Express if the date matters.</p>
${SIGNUP_P}`,
  },
  {
    slug: 'ship-ayurveda-food-medicines-from-india',
    title: 'Can I ship Ayurvedic products, food and medicines from India?',
    excerpt: 'What usually passes customs and what does not: packed food, spices, pickles, ghee, Ayurvedic products and prescription medicines, by country.',
    category: 'Customs & rules',
    tags: ['ayurveda', 'food', 'medicines', 'customs'],
    coverImage: cover('blog-cover-ayurveda-food-rules.webp'),
    seo: {
      title: 'Ship Ayurveda, Food & Medicines from India',
      description: 'Can you ship Ayurvedic products, snacks, spices, pickles, ghee or medicines from India? Simple rules for the USA, UK, UAE, Canada and Australia.',
    },
    published: true,
    body: `<p>Indian snacks, spices and Ayurvedic products are some of the most requested items our customers buy. They can usually be shipped — but food and medicines are checked closely by customs and biosecurity officers in almost every country. Here are the simple rules we follow. <em>Rules change often; this guide reflects our understanding in December 2026 and is not legal advice.</em></p>
<h2>Food: the golden rules</h2>
<ul><li><strong>Factory-sealed and labelled</strong> with ingredients, manufacturer and expiry date.</li><li><strong>Shelf-stable</strong> — no fridge needed.</li><li><strong>Personal quantities</strong> — a few packets, not cartons.</li><li><strong>Declared honestly</strong> on the customs form (for example "packaged snacks, 6 packets").</li></ul>
<h3>Usually fine</h3>
<p>Packaged namkeen and biscuits, sealed spices and masalas, tea and coffee, sealed dry fruits, ready-to-eat meals in retort pouches (most countries), sealed pickles in plastic jars (check oil and liquid limits).</p>
<h3>Usually restricted</h3>
<ul><li>Homemade food of any kind</li><li>Meat, fish and egg products</li><li>Ghee, paneer, milk powder and other dairy — especially for Australia, New Zealand, the USA and Canada</li><li>Fresh fruit, vegetables, leaves, seeds, grains for planting and soil</li><li>Honey and some herbs in Australia and New Zealand</li></ul>
<h2>Ayurvedic and herbal products</h2>
<p>Ayurvedic oils, soaps, shampoos and creams sold as <strong>cosmetics</strong> generally ship like other beauty products (watch for alcohol-based or flammable items). Ayurvedic <strong>medicines</strong> (tablets, churnas, bhasmas, asavas) are treated as drugs or supplements in many countries:</p>
<ul><li><strong>USA:</strong> the FDA does not have a category for Ayurvedic medicine. Products not approved in the USA may be refused. Small personal quantities (often described as up to a 90-day supply) are allowed only at the FDA's discretion. Products containing metals are high risk.</li><li><strong>Australia:</strong> the TGA and biosecurity rules apply. Many herbal medicines need to be for personal use, in limited quantities, and some ingredients are banned.</li><li><strong>UK, EU, Canada, UAE:</strong> personal quantities of non-prescription products are often allowed, but some ingredients are banned and customs may hold the parcel.</li></ul>
<h2>Prescription medicines</h2>
<p>We can ship personal prescription medicines only where the destination allows it, with a copy of the prescription and the pharmacy invoice, in limited quantities (usually up to 3 months' supply). Controlled medicines (strong painkillers, sleeping pills, some ADHD and anxiety medicines) are not accepted.</p>
<h2>Liquids</h2>
<p>Hair oils, rose water and sealed sauces can travel if well packed, within courier limits. Alcohol-based perfumes, aerosols and anything flammable cannot fly.</p>
<h2>How TwoRoutes helps</h2>
<ul><li>We check items against our <a href="/prohibited-items">prohibited items list</a> when they arrive and contact you if something cannot go.</li><li>We help you describe food and Ayurvedic products correctly on the customs form.</li><li>We pack liquids in sealed bags and separate food from clothes.</li></ul>
<p>Not sure about an item? <a href="/contact">Ask us before you buy</a>.</p>`,
  },
  {
    slug: 'indian-online-stores-that-ship-abroad',
    title: 'How to shop Indian online stores from abroad (even if they do not ship internationally)',
    excerpt: 'Most Indian stores only deliver within India. Here is how to shop them from anywhere: addresses, payments, phone numbers, returns and the best categories to buy.',
    category: 'Shopping tips',
    tags: ['shopping', 'stores', 'tips'],
    coverImage: cover('blog-cover-indian-stores-abroad.webp'),
    seo: {
      title: 'Shop Indian Online Stores from Abroad: How-to',
      description: 'Shop Indian websites that do not ship abroad: use an Indian address, pay with international cards, handle OTPs and returns, and ship it all home.',
    },
    published: true,
    body: `<p>India has thousands of great online stores — fashion labels, handloom co-operatives, beauty brands, publishers and snack makers. Most of them deliver only within India. With a forwarding address you can shop them from anywhere in the world.</p>
<h2>1. Use your Indian address at checkout</h2>
<p>Sign up with TwoRoutes and copy your personal address with your Suite ID. Paste it into the delivery address on the store website. Put the Suite ID in address line 1 or next to your name.</p>
<h2>2. Paying from abroad</h2>
<ul><li><strong>International cards:</strong> many large Indian marketplaces and brand sites accept Visa, Mastercard and American Express issued abroad. Some smaller stores do not.</li><li><strong>UPI:</strong> if you have an NRE/NRO account with UPI enabled on an international mobile number, many stores accept UPI.</li><li><strong>PayPal:</strong> a few Indian stores offer PayPal at checkout.</li><li>If a payment is declined, try another card, a different store, or contact the store — international card payments sometimes need a one-time password from your own bank.</li></ul>
<h2>3. Indian mobile number and OTPs</h2>
<p>Many stores ask for an Indian phone number for delivery updates. Use the phone number shown with your TwoRoutes address — our warehouse team receives the courier's calls. Account login OTPs, however, are sent to the number you register with the store, so sign up with your own number or email where possible.</p>
<h2>4. Categories worth buying from India</h2>
<ul><li><strong>Fashion:</strong> ethnic wear, handloom, kids' festive wear</li><li><strong>Beauty:</strong> Ayurvedic skincare, hair oils, Indian beauty brands</li><li><strong>Books:</strong> Indian-language books, textbooks, exam guides</li><li><strong>Home:</strong> bedsheets, block-print textiles, brass and decor</li><li><strong>Food:</strong> packaged snacks, spices, tea (see our <a href="/blog/ship-ayurveda-food-medicines-from-india">food guide</a>)</li><li><strong>Electronics accessories:</strong> check voltage and plug type first</li></ul>
<p>Browse popular stores by category on our <a href="/stores">stores page</a>.</p>
<h2>5. Returns and exchanges</h2>
<p>If something arrives wrong or damaged, tell us during your 30 days of free storage. Returning to an Indian seller is quick and cheap inside India; once a parcel has left the country, returns become expensive. We can hand items back to the seller's courier for you.</p>
<h2>6. Ship it all together</h2>
<p>Wait for all your orders, combine them into one box and choose Express, Standard or Economy. Check prices with our <a href="/rates">calculator</a>.</p>
${SIGNUP_P}`,
  },
  {
    slug: 'customs-duty-guide-shipping-from-india',
    title: 'Customs duty when shipping from India: what you will pay in the USA, UK, UAE, Canada and Australia',
    excerpt: 'A plain-English guide to import duty and taxes on parcels from India: who pays, typical thresholds, documents and how to avoid delays.',
    category: 'Customs & rules',
    tags: ['customs', 'duty', 'tax', 'usa', 'uk', 'canada', 'australia', 'uae'],
    coverImage: cover('blog-cover-customs-duty-guide.webp'),
    seo: {
      title: 'Customs Duty on Parcels from India: 2026 Guide',
      description: 'Who pays import duty on parcels from India, typical thresholds for the USA, UK, Canada, Australia and UAE, and how to avoid customs delays.',
    },
    published: true,
    body: `<p>Every international parcel passes through customs in the destination country. Customs decides whether import duty and taxes are due. Here is what to expect. <em>Thresholds below are a general guide as of December 2026 and can change at short notice; always check your country's official customs website.</em></p>
<h2>Who pays?</h2>
<p>Import duty and taxes are set by the destination country and are normally paid by the <strong>receiver</strong>, either to the courier on delivery or online before delivery. TwoRoutes shows an estimate before you pay for shipping, but the final amount is decided by customs.</p>
<h2>Country guide</h2>
<table><thead><tr><th>Country</th><th>What to expect</th></tr></thead>
<tbody>
<tr><td>USA</td><td>The US$800 duty-free allowance ended for all countries on 29 August 2025. Most parcels can now attract duty regardless of value. Rates depend on product type and current tariffs.</td></tr>
<tr><td>United Kingdom</td><td>VAT (usually 20%) applies to most goods. Customs duty usually applies only above £135. Genuine gifts between individuals have a small allowance.</td></tr>
<tr><td>Canada</td><td>Low thresholds for parcels from India — duty and GST/HST can apply to small values. Check CBSA guidance.</td></tr>
<tr><td>Australia</td><td>Most goods up to A$1,000 are duty-free, but 10% GST may apply. Strict biosecurity rules on food, wood and plant products.</td></tr>
<tr><td>UAE</td><td>Personal shipments below a set value are usually cleared without duty; above it, 5% duty plus 5% VAT is typical. Check UAE customs for the current threshold.</td></tr>
</tbody></table>
<p>Your country's page in our <a href="/ship-to">countries list</a> shows the latest customs note we have.</p>
<h2>Documents customs may ask for</h2>
<ul><li>A clear description of each item and its value (we prepare this with you from the customs form)</li><li>Store invoices</li><li>The receiver's ID or tax number (for example in some EU countries and the UAE)</li><li>Prescriptions for medicines</li></ul>
<h2>How to avoid delays</h2>
<ul><li><strong>Describe items precisely:</strong> "cotton kurta, women" is better than "clothes".</li><li><strong>Declare real values.</strong> Under-declaring is illegal and is the most common reason parcels are held.</li><li><strong>Avoid restricted items</strong> — check our <a href="/prohibited-items">prohibited items list</a>.</li><li><strong>Answer customs or courier messages quickly</strong> — unanswered requests can lead to the parcel being returned.</li></ul>
<h2>Gifts</h2>
<p>Marking a parcel as a gift does not automatically make it duty-free. Some countries give a small gift allowance for parcels from one individual to another; the USA no longer has a general duty-free value. Declare gifts honestly with a fair value.</p>
<p>Want to see the total cost before you buy? Try our <a href="/rates">shipping calculator</a>.</p>`,
  },
];
