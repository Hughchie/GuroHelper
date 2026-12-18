# GuroHelper — Landing Page Copy (`frontpage`)

> **Diagnosis:** Situation A (fresh landing page built from `.agents/product-marketing.md` and codebase facts). Voice: Warm Taglish for Filipino Grades 1–10 teachers. Palette: Filament Zinc Dark Mode (`#09090b`, `#18181b`, `#f59e0b` Gold, `#0f2b5b` Navy). Primary CTA: `https://guro-helper.vercel.app`.
> **Rules:** Zero fabricated user numbers/testimonials. Zero AI tells (no contrast reveals, no negation lists, no stock openers, no em dashes in short copy).

---

## Navigation
- **Brand:** `GuroHelper`
- **Links:** `Mga Feature` | `Paano Gumagana` | `Data Privacy` | `FAQ`
- **Nav CTA:** `Buksan ang App` -> `https://guro-helper.vercel.app`

---

## 1. Above-the-Fold Hero
- **Eyebrow:** `Para sa mga gurong Pilipino, Grades 1–10`
- **H1:** `Tapos na ang puyat sa E-Class Record.`
- **Subheadline:** `I-scan ang mga quiz paper kahit walang Wi-Fi, awtomatikong mag-compute ayon sa DepEd Order No. 015, s. 2026, at mag-export ng 5-sheet .xlsx mula sa phone o laptop mo.`
- **Primary CTA:** `Buksan ang GuroHelper` -> `https://guro-helper.vercel.app`
- **Micro-proof line below CTA:** `100% offline sa browser (IndexedDB). Walang account. Nakatago sa device mo.`

---

## 2. Trust / Proof Strip (Verifiable Facts Only)
- `DO 015, s. 2026 Ready`: Term 1–3 Trimester weights at parehong SY 2026–2027 at SY 2027–2028+ transmutation
- `Offline OMR + Vision AI`: Gumagana sa phone kahit zero signal, may Privacy Header Mask
- `5-Sheet .xlsx Export`: `TERM 1`, `TERM 2`, `TERM 3`, `FINAL GRADES`, at `HELPER` na may live Excel formulas
- `RA 10173 Local-First`: Nasa device mo lang ang pangalan, LRN, at grado ng mga bata

---

## 3. Problem -> Relief Band (No Negation Lists)
- **Heading:** `Ginawa para hindi ka na mag-copy-paste ng 45 na pangalan sa hatinggabi.`
- **Body:** `Madalas masira ang Excel formula kapag binubuksan sa maliit na screen ng phone, at lalong mabagal kung wala pang Wi-Fi sa faculty room. Sa GuroHelper, iisang tap lang ang setup ng klase at pag-check ng papel bago ka umuwi.`

---

## 4. Feature Walkthrough & Showcase Strip

### Feature 1
- **Eyebrow:** `DO 015 Trimester Class Record`
- **Headline:** `Tamang weights at transmutation sa bawat Term.`
- **Body:** `Built-in ang Core (20/50/30 kasama ang Makabansa), Applied (20/60/20), at GMRC/Values Education profiles para sa Grades 1–10. Kasama ang ST1 (30%), ST2 (30%), at TE (40%) sub-weights plus custom grading formulas kung kailangan ng section mo.`

### Feature 2
- **Eyebrow:** `Offline Smart Scan`
- **Headline:** `I-scan ang OMR o handwritten paper kahit walang signal.`
- **Body:** `Mag-print ng A4 bubble sheet PDF at i-check offline gamit ang camera ng phone. Agad nahuhuli ng scanner ang multi-shaded bubbles, pen cross-outs, at duplicate papers bago pumasok sa Class Record. May Manual Entry mode rin at optional BYOK Vision AI na may Privacy Header Mask.`

### Feature 3
- **Eyebrow:** `Multi-Subject Student Sync`
- **Headline:** `Mag-add ng estudyante nang isang beses para sa lahat ng subject.`
- **Body:** `Gawin ang buong Revised K-12 subject load ng section mo sa isang click, at i-sync ang class list nang may automatic alphabetical numbering (1..N) at deduplication sa LRN o pangalan.`

### Feature 4
- **Eyebrow:** `Student Insights at SF9 Remarks`
- **Headline:** `Makita agad ang nanganganib na grado at tapusin ang SF9.`
- **Body:** `May early-warning alerts, item analysis, DO 015 descriptors (Advancing hanggang Emerging), at bilingual English o Filipino SF9 report card remarks na handang i-review at i-copy.`

### Feature 5
- **Eyebrow:** `DepEd .xlsx Export at .json Backup`
- **Headline:** `Live-formula Excel at full backup sa isang tap.`
- **Body:** `I-export ang 5-sheet .xlsx E-Class Record direkta sa Android Downloads o iOS Share Sheet. May hiwalay na .json backup para sa buong database mo, at hindi kasama roon ang anumang API key.`

---

## 5. How It Works (3 Simple Steps)
- **Heading:** `Tatlong hakbang mula roster hanggang submission.`
1. **Piliin ang Grade Level at Section:** `Gumawa ng isang subject o lahat ng MATATAG subjects ng section sa isang tap.`
2. **I-scan o I-encode ang Scores:** `Gamitin ang offline OMR camera, Manual Entry, o privacy-masked Vision AI.`
3. **I-export ang `.xlsx` E-Class Record:** `I-download o i-share ang live-formula workbook pagkatapos ng Term.`

---

## 6. Privacy & Compliance (RA 10173 + DO No. 3, s. 2026)
- **Heading:** `Student data sa phone mo. Ikaw pa rin ang may hawak.`
- **Card 1 — Local-First IndexedDB (RA 10173):** `Nasa sariling browser storage (GuroHelperDB) ang lahat ng student records, LRN, at scores. Walang GuroHelper server na nag-iimbak ng class list mo.`
- **Card 2 — Privacy Header Mask sa Vision AI:** `Naka-off ang camera at AI by default. Kung gagamit ka ng sarili mong Gemini, OpenAI, o Ollama key, tinatakpan ng Privacy Header Mask ang pangalan ng bata at tinatanggal ang LRN bago ipadala ang cropped paper.`
- **Card 3 — Teacher Verification (DO No. 3, s. 2026):** `Pinapaalala ng app ang responsableng paggamit ng AI. Lahat ng scanned scores at AI-drafted SF9 remarks ay may verification step bago i-save sa opisyal mong record.`

---

## 7. Frequently Asked Questions (FAQ)
1. **Kailangan ba ng internet o load para magamit ang GuroHelper?**
   `Hindi. Kapag na-open at na-install mo na ang PWA sa Chrome o Safari, gumagana offline ang Class Record, OMR bubble scanner, Student Insights, at .xlsx export. Internet lang ang kailangan kung pipiliin mong gamitin ang optional BYOK Vision AI o cloud AI remarks.`
2. **Sumusunod ba ito sa DepEd Order No. 015, s. 2026?**
   `Oo. Naka-setup ang Term 1–3 Trimester weights (Core 20/50/30, Applied 20/60/20, GMRC 20/50/30), ST1/ST2/TE sub-weights, at parehong SY 2026–2027 Adjusted Table at SY 2027–2028+ Zero-Based transmutation. Independent tool ang GuroHelper at hindi opisyal na ineendorso ng DepEd, kaya siguraduhin pa ring i-review ang exported .xlsx file ayon sa template ng division ninyo.`
3. **Paano kung masira o magpalit ako ng phone?**
   `May Export .json Backup button sa Settings na puwede mong i-save sa Google Drive, USB, o email sa sarili mo, at i-restore sa bagong phone sa ilang segundo.`
4. **Ligtas ba ang pangalan at LRN ng mga bata kung gagamit ng Vision AI?**
   `Oo. Optional lang ang Vision AI (Bring Your Own Key). May per-photo Privacy Header Mask slider para takpan ang pangalan sa itaas ng papel, at inaalis ng app ang lahat ng student names at LRNs bago lumabas ang request.`
5. **Magkano ang GuroHelper?**
   `Libre gamitin ang buong offline Class Record, OMR scanner, Insights, at .xlsx export nang walang ads o account. Kung gagamit ka ng optional BYOK AI, sarili mong API key (tulad ng Google AI Studio free tier) ang ilalagay mo sa Settings.`

---

## 8. Closing CTA & Footer
- **Closing Headline:** `Subukan sa susunod mong quiz ngayong linggo.`
- **Closing Subtext:** `Walang sign-up at walang bayad para magsimula. Buksan sa Chrome o Safari at i-install sa home screen.`
- **Closing CTA:** `Buksan ang GuroHelper` -> `https://guro-helper.vercel.app`
- **Footer Disclaimer:** `Disclaimer: Ang GuroHelper ay isang independent teacher productivity tool at hindi opisyal na kaanib o ineendorso ng Department of Education (DepEd). Nananatiling nasa guro ang final verification ng lahat ng grado.`
