# Configuratorul de tort: ce am făcut, cum funcționează și cum îl configurați

Ghid pentru echipa Odette Confiserie și pentru cine preia codul. Acoperă pagina
**/configurator-tort**, comanda online și plata, poza comestibilă și tot ce se poate
schimba fără programator (prețuri, arome) sau cu foarte puțin cod (decoruri, limite).

Proiectul de bază (stack, rulare locală, reguli) e descris în [`HACKATHON.md`](../HACKATHON.md).
Aici e doar configuratorul.

---

## 1. Ce face, pe scurt

Clientul își construiește tortul în 3D, vede prețul pe loc și îl comandă și plătește online.

1. **Alege tortul în 5 pași:**
   1. Forma și mărimea: rotund, dreptunghiular sau inimă; mic, mediu sau mare.
   2. Numărul de niveluri.
   3. Aroma.
   4. Stilul și culoarea cremei.
   5. Decorurile.
2. **Vede tortul în 3D:** îl poate roti, îl poate privi de sus și vede felia scoasă, cu interiorul aromei alese: blat, cremă și bucăți de fructe.
3. **Vede prețul și rezumatul:** prețul se recalculează la fiecare alegere. Rezumatul se poate printa.
4. **Comandă și plătește cu cardul.** Torturile etajate (2–3 niveluri) nu se plătesc online: pentru ele clientul cere o ofertă.
5. **Primește confirmarea.** Cofetăria și clientul primesc câte un e-mail. Cofetăria primește și poza comestibilă, dacă există, atașată.

### Ce conține

| Zona | Ce conține |
| --- | --- |
| Forme | Rotund, Dreptunghiular, Inimă (+30 lei) |
| Mărimi | Mic Ø 18 cm (~1,5 kg, 10–12 porții), Mediu Ø 22 cm (~2,3 kg, 16–20), Mare Ø 26 cm (~3,2 kg, 25–30) |
| Niveluri | 1, 2 sau 3 (2 și 3 doar la rotund și doar prin cerere de ofertă) |
| Arome | Torturile din catalog vândute la kg (categoria „torturi”), cu prețul lor pe kg |
| Stil cremă | Naked (semi-naked, cu cremă răzuită), Simplu / Neted, Cu aveline / Texturat (+40 lei) |
| Culoare cremă | 6 culori (nu se aplică la Naked) |
| Decoruri | Chocolate Drip, Caramel Drip, Sprinkles, Cireșe confiate, Bucăți / Tablete de ciocolată, Fructe proaspete, Macarons, Pișcoturi cu fundă, Figurină personalizată, Poză comestibilă |
| Mesaj pe tort | Cel mult 25 / 35 / 45 de caractere pentru tortul mic / mediu / mare |
| Livrare | Ridicare din laborator, livrare în Cluj sau în afara orașului (gratuită peste un prag) |
| Limbi | Română și engleză (butonul din header) |

### Regulile tortului

Sunt aplicate și în browser și pe server:

- Etajatele (2–3 niveluri) există doar la forma rotundă. Dacă alegi altă formă, tortul revine la 1 nivel.
- Un tort are cel mult o glazură prelinsă, ciocolată sau caramel: rămâne cea aleasă ultima.
- Poza comestibilă și figurina stau amândouă în centru, deci se exclud: rămâne cea aleasă ultima.
- Cea mai devreme dată de livrare este peste 2 zile.

---

## 2. Cum am făcut-o

### Principiul de bază: prețul nu vine niciodată din browser

Site-ul e static (pagini HTML pre-randate, fără server). Tot ce ține de bani rulează în
**Supabase Edge Functions**, cu cheia `service_role`, care nu ajunge niciodată în browser:

```
Browser (configurator)                      Supabase
─────────────────────                       ────────────────────────────────────────────
alege tortul, vede prețul   ──comanda──▶    create-payment
(calculat cu aceleași                         • validează comanda (același cod ca site-ul)
 prețuri din baza de date)                    • RECALCULEAZĂ totalul din baza de date
                                              • verifică și salvează poza (dacă e)
                                              • salvează comanda „pending” în cake_orders
                            ◀──link plată──   • pornește plata (Stripe sau Netopia)
pagina de plată (Stripe / Netopia)
                                            stripe-webhook / netopia-ipn
                                              • verifică SEMNĂTURA procesatorului
                                              • abia atunci comanda devine „paid”
                                              • trimite e-mailurile (Resend)
revine pe /configurator-tort?comanda=ID ──▶ create-payment (action: status)
(doar afișează statusul, nu îl decide)
```

### Același cod pe site și pe server

Modelul tortului (opțiuni, reguli, calculul prețului) și validarea comenzii sunt scrise o singură dată,
în `supabase/functions/_shared/`, și folosite de ambele părți:

- **Site-ul:** le importă prin `src/configurator/types/cake.ts` și `src/configurator/lib/order.ts`.
- **Funcțiile:** le importă direct.

Așa, prețul afișat și prețul încasat nu pot diverge.

### Unde sunt lucrurile

| Ce | Unde |
| --- | --- |
| Ruta și prețurile citite la build | `src/routes/configurator.jsx` |
| Pagina (stare, modale) | `src/configurator/CakeConfigurator.tsx` |
| Cei 5 pași (panoul din dreapta) | `src/configurator/components/ConfiguratorPanel.tsx` |
| Scena 3D și camera | `src/configurator/components/CakeCanvas.tsx` |
| Tortul 3D (straturi, cremă, decoruri, poză, texturi) | `src/configurator/components/CakeModel.tsx` |
| Culorile și ingredientele din interiorul fiecărei arome | `src/configurator/flavorColors.ts` |
| Rezumatul, formularul de comandă, cererea de ofertă | `src/configurator/components/SummaryModal.tsx`, `CheckoutModal.tsx`, `QuoteRequestForm.tsx` |
| Pregătirea pozei în browser (micșorare, JPEG) | `src/configurator/lib/photo.ts` |
| Textele RO / EN ale configuratorului | `src/data/translations.js` → `configurator` |
| Opțiuni, reguli, calculul prețului, limite | `supabase/functions/_shared/cake.ts` |
| Validarea comenzii, livrarea, totalul | `supabase/functions/_shared/order.ts` |
| Baza de date, e-mailuri, ștergerea pozelor vechi | `supabase/functions/_shared/payments.ts` |
| Verificarea pozei pe server | `supabase/functions/_shared/photo.ts` |
| Stripe / Netopia | `supabase/functions/_shared/stripe.ts`, `_shared/netopia.ts` |
| Funcțiile | `supabase/functions/create-payment`, `stripe-webhook`, `netopia-ipn` |
| Apelurile din browser către funcții | `src/services/cakeOrderService.ts`, `src/services/cakePriceService.js` |
| Tabelele, prețurile, bucket-ul pozelor | `supabase/hackathon/03_configurator.sql` |
| Teste | `src/configurator/**/*.test.ts`, `src/test/create-payment.test.js`, `stripe-webhook.test.js`, `netopia-ipn.test.js` |

### Tortul 3D

- Tortul e desenat din cod, cu three.js și react-three-fiber, fără modele 3D descărcate. Scena se încarcă separat, doar în browser, ca să nu încetinească pagina.
- **Felia:**
  - Fiecare nivel e desenat în două părți: corpul tortului și felia. Când felia iese, se vede interiorul.
  - Granițele dintre straturi sunt ușor ondulate, la fel pe tort și pe felie.
- **Texturile** sunt desenate în cod, pe `<canvas>`, fără fișiere de imagine:
  - blat poros;
  - cremă de unt cu urme de spatulă;
  - cremă răzuită la stilul Naked;
  - mousse cu bule de aer și bucăți de fructe sau nuci, după aromă.
- **Interiorul fiecărei arome** (culoarea blatului, crema, ce bucăți are) e ales după pozele din catalog și scris în `flavorColors.ts`.

### Poza comestibilă

1. Clientul alege o poză: JPEG, PNG sau WebP, de cel mult 25 MB.
2. Browserul o micșorează la cel mult 1600 px și o transformă în JPEG de cel mult 1,6 MB.
3. Poza apare imediat pe tort, cu forma tortului. Rămâne **doar în browser** până la comandă.
4. La comandă:
   - Clientul trebuie să confirme că are dreptul să folosească poza.
   - Poza pleacă împreună cu comanda.
5. `create-payment` o verifică din nou, după conținut: trebuie să fie un JPEG întreg, de cel mult 1,6 MB. Apoi o salvează în bucket-ul **privat** `cake-photos`, cu numele `ODT-XXXXXXXX.jpg`.
6. Bucket-ul nu are nicio politică de acces, deci nimeni nu-l poate citi din browser.
7. **După plată:** e-mailul pentru cofetărie are poza atașată. Clientul nu o primește înapoi.
8. **Ștergerea:** fiecare comandă nouă șterge pozele torturilor a căror dată a trecut de **30 de zile** (date personale).

### Securitate (pe scurt)

- **Prețurile:** totalul e recalculat pe server, din baza de date.
- **Statusul plății:** îl schimbă doar notificarea semnată de procesator, niciodată adresa la care revine clientul.
- **Accesul la date:**
  - `cake_orders` și `cake_payment_events`: nicio citire sau scriere cu cheia publică (anon). Le scriu doar funcțiile.
  - `cake_option_prices`: oricine îl citește; doar adminul îl modifică.
- **Limite de comenzi:** cel mult 5 pe oră de pe același telefon și 60 pe oră în total.
- **Cheile:** sunt doar secrete ale funcțiilor (Supabase → Edge Functions → Secrets). Nu apar niciodată în `src/`, în `.env` cu prefix `REACT_APP_` / `VITE_` sau în git.

---

## 3. Instalarea într-un proiect Supabase

Pașii de mai jos se fac o singură dată, în proiectul Supabase al firmei.

### 3.1 Baza de date

În **SQL Editor**, rulați în ordine:

1. `supabase/hackathon/01_schema.sql` și `02_seed.sql`. Sunt catalogul; vezi `HACKATHON.md`.
2. `supabase/hackathon/03_configurator.sql`.

`03_configurator.sql` creează:

- `cake_option_prices`, cu toate prețurile configuratorului;
- `cake_orders`, comenzile, inclusiv coloana `photo_path`;
- `cake_payment_events`, toate notificările de plată, păstrate pentru verificări;
- bucket-ul privat `cake-photos`;
- regulile de acces de mai sus.

Fișierul se poate rula de mai multe ori:
- prețurile deja modificate nu sunt suprascrise; se adaugă doar cele care lipsesc;
- refuză să ruleze pe baza de producție.

> Dacă lipsește un preț, build-ul site-ului eșuează intenționat, cu mesajul
> „Missing cake prices: … Run supabase/hackathon/03_configurator.sql”. Configuratorul nu
> afișează niciodată prețuri inventate.

### 3.2 Funcțiile

```bash
npx supabase functions deploy create-payment --project-ref <ref-proiect> --use-api
npx supabase functions deploy stripe-webhook --project-ref <ref-proiect> --use-api --no-verify-jwt
npx supabase functions deploy netopia-ipn    --project-ref <ref-proiect> --use-api --no-verify-jwt
```

- **De ce `--no-verify-jwt`:** `stripe-webhook` și `netopia-ipn` sunt apelate de Stripe și Netopia, fără token Supabase. Siguranța lor vine din verificarea semnăturii. Setarea e și în `supabase/config.toml`.
- **Când republicați:** după **orice** modificare în `supabase/functions/_shared/`, republicați toate trei funcțiile, pentru că toate folosesc codul comun.

### 3.3 Secretele

Se setează în Supabase → Edge Functions → Secrets.

| Secret | Ce e | Obligatoriu |
| --- | --- | --- |
| `PAYMENT_MODE` | `test` (plată simulată în pagină), `stripe` sau `netopia`. Fără el, plata online e **oprită**: clientul vede un mesaj și nicio comandă nu se salvează. | da |
| `STRIPE_SECRET_KEY` | Cheia secretă Stripe. Codul acceptă **doar chei de test** (`sk_test_…`). | cu `stripe` |
| `STRIPE_WEBHOOK_SECRET` | Secretul webhook-ului (`whsec_…`), vezi 3.4 | cu `stripe` |
| `NETOPIA_API_KEY` | Cheia API din contul Netopia | cu `netopia` |
| `NETOPIA_POS_SIGNATURE` | Semnătura punctului de vânzare | cu `netopia` |
| `NETOPIA_PUBLIC_KEY` | Certificatul sau cheia publică Netopia (PEM), pentru verificarea notificărilor | cu `netopia` |
| `NETOPIA_BASE_URL` | Implicit sandbox-ul `https://secure.sandbox.netopia-payments.com` | nu |
| `RESEND_API_KEY` | Cheia [Resend](https://resend.com) pentru e-mailuri. Fără ea, comenzile se salvează, dar nu pleacă e-mailuri. | recomandat |
| `ENQUIRY_TO` | Adresa cofetăriei care primește comenzile plătite (și cererile de ofertă) | recomandat |
| `ENQUIRY_FROM` | Expeditorul, ex. `Odette Confiserie <comenzi@domeniul-vostru.ro>` | recomandat |

`SUPABASE_URL` și `SUPABASE_SERVICE_ROLE_KEY` sunt puse automat de Supabase.

> **E-mailurile către clienți:** expeditorul implicit, `onboarding@resend.dev`, e doar pentru teste. Resend
> trimite de pe el doar spre adresa contului Resend. Pentru e-mailuri către clienți, verificați
> domeniul firmei în Resend și setați `ENQUIRY_FROM` cu o adresă de pe acel domeniu.

### 3.4 Stripe (plata cu cardul, mod test)

1. În Stripe (Sandbox), copiați cheia secretă din Developers → API keys în `STRIPE_SECRET_KEY`.
2. Mergeți la Developers → Webhooks → Add endpoint:
   - **URL:** `https://<ref-proiect>.supabase.co/functions/v1/stripe-webhook`
   - **Evenimente:** `checkout.session.completed`, `checkout.session.expired`,
     `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`,
     `payment_intent.payment_failed`
3. Puneți secretul afișat acolo (`whsec_…`) în `STRIPE_WEBHOOK_SECRET`.
4. Setați `PAYMENT_MODE=stripe`.

### 3.5 Netopia (alternativa)

1. Puneți cheile din contul Netopia (sandbox) în secretele de mai sus.
2. Setați `PAYMENT_MODE=netopia`.

Adresa de notificare (`…/functions/v1/netopia-ipn`) e trimisă automat de `create-payment` la fiecare plată, deci nu trebuie setată nicăieri.

### 3.6 Domeniul site-ului

Funcțiile răspund doar site-urilor cunoscute și trimit clientul înapoi pe site-ul de pe care a comandat.
Lista e în `supabase/functions/_shared/payments.ts`:

- `ORIGINS`: odette-confiserie.ro, preview-urile Vercel, localhost;
- `SITE_URL`.

La un domeniu nou, adăugați-l acolo și republicați funcțiile.

---

## 4. Ce poate schimba firma, fără programator

### Prețurile (decoruri, forme, niveluri, livrare)

Supabase → **Table Editor → `cake_option_prices`**: editați coloana `price`. Site-ul nu are (încă) o pagină de admin pentru ele; politica de acces permite deja scrierea adminului, dacă se face una.

| `category` | `option_id` | Ce e |
| --- | --- | --- |
| `shape` | `round`, `rectangle`, `heart` | supliment formă |
| `tiers` | `1`, `2`, `3` | supliment niveluri |
| `frosting_style` | `naked`, `smooth`, `textured` | supliment stil |
| `frosting_color` | `butter`, `pink`, `blue`, `sage`, `chocolate`, `lavender` | supliment culoare |
| `topping` | `drip`, `caramelDrip`, `sprinkles`, `cherries`, `chocolateShards`, `freshFruit`, `macarons`, `ladyfingers`, `figurine`, `photo` | prețul decorului |
| `delivery` | `free_over`, `cluj`, `outside` | pragul de livrare gratuită și taxele |

- **Ce înseamnă valorile:** sunt în lei; 0 înseamnă „inclus”.
- **Când se văd schimbările:**
  - Site-ul reîncarcă prețurile în browser, deci se văd imediat, fără build nou.
  - Plata folosește mereu prețurile din tabel.
  - La următorul build, și HTML-ul pre-randat are prețurile noi.
- **Nu ștergeți rânduri.** Un preț lipsă oprește build-ul și comenzile.

> **Prețuri provizorii, de confirmat:** toate suplimentele au fost propuse pentru hackathon, în afară
> de figurină (200 lei) și macarons (8 lei/buc., deci 48 lei pentru 6), care vin din oferta
> de evenimente Odette. Taxele de livrare sunt cele reale.

### Aromele

Aromele sunt **torturile din catalog**, adică produsele active din categoria „torturi”, vândute la kg.

- **Tort nou:** adăugați-l din admin, în categoria „torturi”, cu preț pe kg, și apare singur în configurator.
- **Prețul pe kg:** se schimbă din produs.
- **Ce nu apare:** un tort vândut la bucată nu devine aromă (ex.: Doboșul).
- **Cum arată în 3D:** un tort nou primește culori implicite, iar interiorul lui se potrivește în `flavorColors.ts`, vezi mai jos.

### Prețul tortului

```
preț = greutatea tortului × prețul pe kg al aromei
     + forma + nivelurile + stilul + culoarea + decorurile
total de plată = preț + livrare (gratuită peste pragul free_over)
```

Greutatea vine din mărime (1,5 / 2,3 / 3,2 kg) și crește cu nivelurile.

### Comenzile

| Unde | Ce găsiți |
| --- | --- |
| Table Editor → `cake_orders` | Toate comenzile: client, dată, livrare, mesaj, tortul ales (`config`), bonul calculat pe server (`quote`), totalul, statusul |
| Table Editor → `cake_payment_events` | Fiecare notificare primită de la procesator, cu suma și dacă a fost acceptată |
| Storage → `cake-photos` | Pozele comestibile, `ODT-XXXXXXXX.jpg` |
| E-mailul `ENQUIRY_TO` | Fiecare comandă plătită, cu tot ce trebuie pentru tort și poza atașată |

**Statusuri:**

```
pending ─▶ paid ─▶ refunded
pending ─▶ failed
```

- O comandă plătită nu mai poate deveni `failed` din cauza unei notificări întârziate.
- Dacă suma plătită diferă de total, comanda rămâne `pending`, ca să fie verificată manual.

---

## 5. Ce se schimbă cu puțin cod

| Ce | Unde | Valoare acum |
| --- | --- | --- |
| Limita mesajului pe tort | `inscriptionMax` în `SIZE_OPTIONS`, `_shared/cake.ts` | 25 / 35 / 45 (provizoriu) |
| Mărimi, diametre, greutăți, porții | `SIZE_OPTIONS`, `_shared/cake.ts` | vezi secțiunea 1 |
| Cea mai devreme dată | `EARLIEST_DELIVERY_DAYS`, `_shared/cake.ts` | 2 zile |
| Cât se păstrează pozele | `PHOTO_KEEP_DAYS`, `_shared/photo.ts` | 30 de zile |
| Mărimea maximă a pozei | `PHOTO_MAX_BYTES`, `_shared/photo.ts` (și `file_size_limit` din SQL) | 1,6 MB |
| Limite anti-abuz | `MAX_PER_PHONE_HOUR`, `MAX_PER_HOUR`, `create-payment/index.ts` | 5 / 60 pe oră |
| Interiorul unei arome în 3D | `flavorColors.ts` | vezi mai jos |
| Textele | `src/data/translations.js` → `configurator` (RO și EN, aceleași chei) | — |

După orice modificare în `supabase/functions/_shared/`:
1. rulați testele;
2. republicați cele 3 funcții;
3. faceți un build nou al site-ului.

### Interiorul unei arome (`flavorColors.ts`)

Cheia e slug-ul produsului din catalog:

```ts
'tort-mango-vanilie': {
  sponge: '#F3E3B5',          // culoarea blatului
  filling: '#F7F0DE',         // crema dintre blaturi
  filling2: '#…',             // opțional: al doilea strat de cremă, alt fel
  inclusions: {               // opțional: ce se vede în cremă
    kind: 'cubes',            // cubes | berries | bits | nuts
    colors: ['#F6B024', '#F2A33A'],
    amount: 1,                // opțional: mai puțin (0.5) sau mai mult (1.5)
  },
  streaks: '#C8264A',         // opțional: dâre de sos / curd în cremă
},
```

| `kind` | Ce înseamnă |
| --- | --- |
| `cubes` | fruct tăiat cuburi (mango, ananas) |
| `berries` | fructe de pădure întregi, cu suc |
| `bits` | zmeură zdrobită, cu semințe |
| `nuts` | nucă, arahide |

### Un decor nou

1. **Opțiunea:** în `supabase/functions/_shared/cake.ts`, adăugați id-ul în `ToppingId` și o intrare în `TOPPING_OPTIONS`, cu numele și descrierea în română și engleză.
2. **Iconița:** în `ConfiguratorPanel.tsx`, în `TOPPING_ICONS`, puneți o iconiță lucide.
3. **Desenul 3D:** în `CakeModel.tsx`, faceți componenta decorului și afișați-o în `Tier`, ca celelalte.
4. **Prețul:** adăugați un rând `('topping', '<id>', <preț>)` în `03_configurator.sql` și **rulați-l în Supabase înainte** de build și de publicarea funcțiilor. Altfel lipsește prețul.
5. **Regulile:** dacă decorul se exclude cu altul (ca glazurile sau poza și figurina), adăugați-l într-un grup din `EXCLUSIVE_TOPPINGS`.
6. **Testele, funcțiile și build-ul:** rulați testele, republicați funcțiile și faceți build-ul.

---

## 6. Testare

```bash
npm test            # testele unitare (Vitest): reguli, prețuri, validare, funcțiile de plată fără rețea
npm run build       # citește prețurile din Supabase și pre-randează paginile
npm run test:e2e    # deschide build-ul în Chrome headless și verifică toate paginile
```

### Cardurile de test Stripe

Merg doar pe pagina de plată în **Sandbox**:

| Ce testați | Card |
| --- | --- |
| Plată reușită | `4242 4242 4242 4242` (Visa), `5555 5555 5555 4444` (Mastercard) |
| Card refuzat | `4000 0000 0000 0002` |
| Fonduri insuficiente | `4000 0000 0000 9995` |
| 3D Secure | `4000 0025 0000 3155` |

- **Data expirării:** orice dată din viitor.
- **CVC:** orice 3 cifre.
- **Netopia:** are cardurile ei de test, în [documentația Netopia](https://doc.netopia-payments.com).

### Ce verifică testele automate

- **Prețul:**
  - totalul e recalculat pe server, iar o schimbare de preț în baza de date se vede la comandă;
  - un preț lipsă oprește site-ul.
- **Validarea:**
  - erorile sunt explicate câmp cu câmp, în română și engleză;
  - limita mesajului pe tort ține cont de mărime;
  - fără `PAYMENT_MODE` nu se salvează nicio comandă.
- **Plata:**
  - semnăturile Stripe și Netopia sunt verificate;
  - o sumă greșită nu confirmă comanda;
  - o comandă plătită rămâne plătită.
- **Poza:**
  - se acceptă doar un JPEG întreg și mic;
  - se salvează privat;
  - ajunge ca atașament doar la cofetărie;
  - se șterge după 30 de zile.

### O problemă cunoscută, fără legătură cu configuratorul

`npm run test:e2e` trece 86 din 88 de verificări. Cele 2 care pică vin de la poza produsului „Bagel cu șuncă de curcan”, pe care serverul de imagini o refuză (HTTP 400).

---

## 7. Înainte de lansarea reală

Configuratorul e făcut și testat în **modul de test**. Pentru plăți reale, firma trebuie să:

1. **Confirme prețurile:**
   - toate suplimentele din `cake_option_prices`;
   - poza comestibilă, 50 lei provizoriu;
   - limitele mesajului, 25 / 35 / 45.
2. **Verifice domeniul în Resend** și să seteze `ENQUIRY_FROM` și `ENQUIRY_TO`.
3. **Aleagă procesatorul**, Stripe sau Netopia, și să facă contul de producție.
   - **Stripe:** codul refuză intenționat cheile reale (`isStripeTestKey` din `_shared/stripe.ts`). Trecerea la chei live e o modificare de cod făcută conștient și revizuită, nu doar un secret schimbat.
   - **Netopia:** `NETOPIA_BASE_URL` se schimbă spre adresa de producție a Netopia.
4. **Ruleze `03_configurator.sql` în proiectul de producție** și să publice funcțiile acolo. Fișierul refuză acum producția; trecerea se face împreună cu cei care administrează producția.
5. **Șteargă comenzile și pozele de test** din proiectul de test, dacă îl păstrează pentru demo-uri.
