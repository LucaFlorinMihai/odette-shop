# Odette Confiserie — ghid pentru Code & Cookies 2026

Codul site-ului [odette-confiserie.ro](https://www.odette-confiserie.ro). Lucrați pe un fork și deschideți pull request-uri în branch-ul **`hackathon`**.

## Stack

- React 18 + React Router 7 (framework mode) pe Vite 7, cu `ssr: false`: fiecare pagină e pre-randată ca HTML static la build (`react-router.config.js`). Nu există server.
- Tailwind CSS 3. Culorile brandului: navy `#1e3a8a`, auriu `#d4af37`.
- Supabase: Postgres (catalogul), Storage (pozele, bucket-ul public `product-images`), Auth (doar contul de admin), Edge Functions (Deno), de exemplu `supabase/functions/submit-enquiry`.
- Vercel servește fișierele statice din `build/client`.
- Node 22 (`engines` în `package.json`).

## Rulare locală

1. `npm install`
2. Creați un fișier `.env` în rădăcina proiectului (e în `.gitignore`, nu-l adăugați în git) cu valorile proiectului vostru Supabase de hackathon (Project Settings → API):

   ```
   REACT_APP_SUPABASE_URL=https://<ref-proiect-hackathon>.supabase.co
   REACT_APP_SUPABASE_ANON_KEY=<cheia anon a proiectului de hackathon>
   ```

   Prefixul `REACT_APP_` a rămas de la Create React App; `vite.config.mjs` îl expune prin `envPrefix`.
3. `npm run dev` pornește site-ul pe http://localhost:3000.
4. `npm run build` citește catalogul din Supabase, pre-randează toate paginile în `build/client` și verifică fiecare pagină de produs (`scripts/check-product-pages.mjs`). Fără `.env` sau fără date în baza de date, build-ul eșuează. `npm run preview` servește build-ul local.

## Unde sunt lucrurile

| Ce | Unde |
| --- | --- |
| Harta URL → pagină | `src/routes.js` |
| Modulele de rută (`meta`, `loader` rulat la build, componenta paginii) | `src/routes/` |
| Componentele paginilor | `src/components/` |
| Tot accesul la Supabase | `src/services/` (clientul unic: `src/config/supabaseClient.js`) |
| Textele în română și engleză | `src/data/translations.js` |
| Datele firmei (adresă, program, taxe de livrare) | `src/data/siteConfig.js` |
| Edge Functions | `supabase/functions/` |
| Baza de date pentru hackathon | `supabase/hackathon/` |

- Limba e un prop `language` (`'ro'` sau `'en'`), luat în rute cu `useAppState()`. Nu există o bibliotecă i18n: orice text nou are o variantă RO și una EN în `src/data/translations.js`.
- O pagină nouă înseamnă: o rută în `src/routes.js`, un modul în `src/routes/` și calea adăugată în `src/seo/sitePages.js` (`INDEXABLE_PAGES` sau `NOINDEX_PAGES`), altfel nu e pre-randată.
- `supabase/sql/` e istoricul modificărilor făcute de mână pe baza de producție. Nu rulați acele fișiere pe proiectul vostru; folosiți `supabase/hackathon/`.

## Baza de date

Proiectul Supabase de hackathon e separat de producție: aceeași structură de tabele, dar doar datele publice din catalog. Pozele rămân în bucket-urile publice ale producției (link-urile din coloanele `image_url`, `images` și `imageURL`).

Ca să creați baza într-un proiect Supabase nou: SQL Editor → rulați `supabase/hackathon/01_schema.sql`, apoi `supabase/hackathon/02_seed.sql`. Apoi, ca în producție: Authentication → Sign In / Providers → dezactivați „Allow new users to sign up”. Comentariile de la începutul fiecărui fișier spun ce conține și ce lipsește.

Ca să o refaceți de la zero: rulați din nou `01_schema.sql` (șterge și recreează cele 8 tabele, cu tot ce era în ele, și readuce `is_admin()` la placeholder), apoi `02_seed.sql` și fișierele voastre `03_...sql`. `02_seed.sql` refuză să ruleze peste tabele care au deja date.

Baza are 8 tabele:

- `products`, `nutritional_info`, `categories`: catalogul. Cheia anon citește doar produsele active (`"isActive" = true`); scrie doar adminul.
- `gallery_images`, `image_settings`: galeria și încadrarea pozelor (punct focal, zoom), setată din `/admin`.
- `special_days`: zilele cu program special (folosite de „Deschis acum / Închis”).
- `contact_submissions`: formularul de contact scrie aici doar prin funcția `submit-enquiry` (cu service role). Tipul `custom_cake` există deja pentru cererile de tort personalizat.
- `newsletter_subscribers`: nefolosit de site.

`contact_submissions` și `newsletter_subscribers` sunt goale în copie. Lipsesc și produsele inactive (ciornele).

Nu există încă tabele pentru comenzi, plăți sau configuratorul de torturi. Atenție la `src/services/utilityServices.js` și `src/services/authService.js`: `customOrderService`, `reviewService`, profilurile, adresele și wishlist-urile sunt cod vechi, scris pentru tabele (`custom_order_requests`, `reviews`, `profiles`, `addresses`, `wishlists`, `site_settings`) și bucket-uri (`custom-order-images`, `review-images`) care nu există în baza de date. Puteți porni de la el, dar tabelele trebuie create de voi.

SQL nou (de exemplu tabelele pentru comenzi și plăți): un fișier nou în `supabase/hackathon/` (`03_...sql`), care rulează după `01` și `02`, inclus în pull request. Orice tabel nou din schema `public` primește automat RLS activat, ca în producție, deci fără politici nimeni nu îl poate citi sau scrie prin API: scrieți politicile în același fișier. Dacă vă trebuie upload de poze din browser (de exemplu inspirația pentru tort), creați tot acolo bucket-ul și politicile pe `storage.objects`; producția nu are politici de upload.

### Cum deveniți admin

`/admin` e o pagină de login cu email și parolă (nu apare în meniu). În browser, orice utilizator logat e tratat ca admin (`src/hooks/useSupabaseSession.js`), dar scrierile în baza de date sunt permise doar de RLS, prin funcția `public.is_admin()`. În `01_schema.sql` ea compară emailul cu un placeholder, `CHANGE_ME_ADMIN_EMAIL`.

1. Supabase → Authentication → Users → Add user (email, parolă, Auto Confirm User).
2. SQL Editor, cu emailul acelui utilizator:

   ```sql
   create or replace function public.is_admin()
   returns boolean
   language sql
   stable
   set search_path = ''
   as $$
     select coalesce(auth.jwt() ->> 'email', '') = 'emailul-adminului@exemplu.ro'
   $$;
   ```

### Funcția `submit-enquiry` (opțional)

Formularul de contact apelează Edge Function-ul `submit-enquiry`. Până nu-l publicați în proiectul vostru, formularul afișează o eroare; e normal. Dacă îl publicați, setați secretul `ENQUIRY_TO` la adresa voastră: altfel emailurile pleacă la magazin (`odette.confiserie@gmail.com` e valoarea implicită). Fără `RESEND_API_KEY` mesajele se salvează, dar nu se trimit pe email.

## Plata cu cardul (Netopia)

Site-ul e static, deci partea de plată care are nevoie de chei rulează în Supabase Edge Functions, ca `supabase/functions/submit-enquiry`.

- **Pornirea plății.** Browserul trimite comanda către o funcție (de exemplu `create-payment`). Funcția recalculează totalul din prețurile din baza de date (niciodată din ce trimite browserul), salvează comanda cu status „în așteptare”, cere plata la API-ul Netopia și întoarce browserului adresa paginii de plată.
- **Notificarea de plată (IPN).** Netopia trimite rezultatul la `notifyUrl`, o a doua funcție (de exemplu `netopia-ipn`). Ea verifică semnătura cu cheia publică Netopia și abia apoi actualizează statusul comenzii (plătită, respinsă etc.). Pagina la care se întoarce clientul (`redirectUrl`) doar afișează statusul din baza de date; nu îl decide.
- Netopia apelează funcția IPN fără token Supabase: publicați-o cu `npx supabase functions deploy netopia-ipn --no-verify-jwt` (sau `verify_jwt = false` pentru ea în `supabase/config.toml`).
- **Doar sandbox:** `https://secure.sandbox.netopia-payments.com`, cu carduri de test. Documentația: https://doc.netopia-payments.com.
- **Cheile Netopia sunt doar secrete ale funcțiilor:** Supabase → Edge Functions → Secrets sau `npx supabase secrets set NETOPIA_API_KEY=...`. Nu le puneți niciodată în codul din `src/`, în `.env` cu prefix `REACT_APP_` / `VITE_` (acestea ajung în JavaScript-ul public) sau în git. `SUPABASE_URL` și `SUPABASE_SERVICE_ROLE_KEY` sunt disponibile automat în funcții.
- Pentru teste, urmați modelul `submit-enquiry`: funcția exportă `handle(req, deps)` cu `fetch` și ora injectate, iar `src/test/submit-enquiry.test.js` o testează cu Vitest, fără rețea.

## Cum contribuiți

1. Faceți fork la `Sehige/odette-shop`. Debifați „Copy the `master` branch only”: `master` e o versiune veche, branch-ul vostru de pornire e `hackathon`.
2. Lucrați pe un branch pornit din `hackathon`.
3. Înainte de pull request: `npm test` (Vitest; are nevoie și el de `.env`, pentru că clientul Supabase se creează la import), `npm run build`, apoi `npm run test:e2e` (verifică build-ul în Chrome headless; are nevoie de Chrome sau Edge instalat, sau de `CHROME_PATH`).
4. Deschideți pull request-ul cu baza **`hackathon`** (GitHub propune implicit `master`; schimbați-o).

## Ce nu aveți voie

- Nicio cheie a proiectului de producție. Nu vă trebuie și nu o primiți; lucrați doar pe proiectul de hackathon.
- Niciun pull request sau push spre alt branch decât `hackathon`. Un push pe `production` publică site-ul live.
- Nicio cheie în git, în pull request sau în codul din `src/`: nici cheile Supabase ale proiectului de hackathon, nici cele Netopia. `.env` rămâne local.
- Fără carduri reale: doar cardurile de test din sandbox-ul Netopia.
