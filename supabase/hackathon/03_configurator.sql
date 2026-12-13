-- Odette Confiserie — baza de date pentru hackathon, pasul 3: configuratorul de tort
--
-- Rulați DOAR în proiectul Supabase de hackathon, după 01_schema.sql și 02_seed.sql:
-- SQL Editor → lipiți tot fișierul → Run. Fișierul refuză să ruleze în producție.
--
-- Ce adaugă:
--   * cake_option_prices   prețurile suplimentelor din configurator (/configurator-tort): formă,
--                          niveluri, decor, toppinguri, livrare. Oricine le citește, doar
--                          adminul le modifică. Site-ul le citește la build și în browser;
--                          funcția de plată recalculează totalul tot din ele, niciodată din
--                          ce trimite browserul.
--   Aromele NU sunt aici: sunt torturile din catalog (products, categoria „torturi”, vândute
--   la kg), cu prețul lor pe kg. Un tort nou adăugat din admin apare singur în configurator.
--   * cake_orders          comenzile din configurator. Niciun acces din browser (nici citire,
--                          nici scriere): le scrie doar funcția de plată, cu service role.
--                          Adminul le vede în Table Editor sau logat pe site.
--   * cake_payment_events  fiecare notificare primită de la procesatorul de plăți, păstrată
--                          ca atare (pentru verificări și reclamații). Tot doar admin.
--   * cake-photos          bucket PRIVAT de Storage pentru pozele comestibile. Fără nicio
--                          politică: nimeni nu le citește sau încarcă din browser; le scrie și
--                          le citește doar funcția de plată (service role). Se șterg singure
--                          la 30 de zile după data tortului (tot funcția de plată).
--
-- PREȚURILE SUPLIMENTELOR SUNT PROVIZORII, inventate pentru hackathon: de confirmat cu
-- Odette. Excepții, luate din oferta lor de evenimente: figurina personalizată (200 lei)
-- și macarons (8 lei bucata, deci 48 lei pentru cele 6 de pe tort). Taxele de livrare sunt
-- cele reale (aceleași ca în src/data/siteConfig.js), iar prețul pe kg vine din catalog.
--
-- Se poate rula de mai multe ori: nu suprascrie prețurile deja modificate (doar le adaugă
-- pe cele care lipsesc). Ce șterge, doar din versiuni mai vechi ale fișierului: rândurile
-- flavor_per_kg (aromele inventate, înlocuite de torturile din catalog) și forma „square”
-- (devenită „rectangle”, cu același preț).

begin;

do $$
begin
  if to_regclass('private.site_rebuild') is not null
     or coalesce((select pg_get_functiondef(p.oid) like '%odette.confiserie@gmail.com%'
                  from pg_proc p
                  where p.oid = to_regprocedure('public.is_admin()')), false) then
    raise exception 'Aceasta pare baza de PRODUCȚIE. Rulați fișierul doar în proiectul de hackathon.';
  end if;
  if to_regprocedure('public.update_updated_at_column()') is null then
    raise exception 'Rulați întâi 01_schema.sql.';
  end if;
end $$;


-- ---------------------------------------------------------------------------------------
-- Prețurile configuratorului
-- ---------------------------------------------------------------------------------------
-- Un rând pe opțiune. option_id e id-ul din cod (src/configurator/types/cake.ts).
--   shape, tiers, frosting_style, frosting_color, topping
--                    suplimente fixe, în lei (0 = inclus)
--   delivery         free_over (livrare gratuită peste suma asta), cluj, outside
-- Prețul tortului = greutate × prețul pe kg al tortului ales din catalog + aceste suplimente.
-- Site-ul refuză să afișeze configuratorul (build-ul eșuează) dacă lipsește vreun rând.

create table if not exists public.cake_option_prices (
  category text not null,
  option_id text not null,
  price numeric(10,2) not null,
  updated_at timestamp with time zone not null default now(),
  constraint cake_option_prices_pkey primary key (category, option_id),
  constraint cake_option_prices_price_check check (price >= 0)
);

-- Aromele inventate dintr-o versiune mai veche a acestui fișier: acum vin din catalog
delete from public.cake_option_prices where category = 'flavor_per_kg';
-- Forma pătrată a devenit dreptunghiulară (cu prețul păstrat, dacă fusese modificat)
update public.cake_option_prices set option_id = 'rectangle'
  where category = 'shape' and option_id = 'square'
    and not exists (select 1 from public.cake_option_prices where category = 'shape' and option_id = 'rectangle');
delete from public.cake_option_prices where category = 'shape' and option_id = 'square';
alter table public.cake_option_prices drop constraint if exists cake_option_prices_category_check;
alter table public.cake_option_prices add constraint cake_option_prices_category_check
  check (category = any (array['shape', 'tiers', 'frosting_style', 'frosting_color', 'topping', 'delivery']));
comment on table public.cake_option_prices is 'Prețurile configuratorului de tort (/configurator-tort), în lei';

drop trigger if exists cake_option_prices_updated_at on public.cake_option_prices;
create trigger cake_option_prices_updated_at
  before update on public.cake_option_prices
  for each row execute function public.update_updated_at_column();

insert into public.cake_option_prices (category, option_id, price) values
  ('shape', 'round', 0),
  ('shape', 'rectangle', 0),
  ('shape', 'heart', 30),
  ('tiers', '1', 0),
  ('tiers', '2', 60),
  ('tiers', '3', 120),
  ('frosting_style', 'naked', 0),
  ('frosting_style', 'smooth', 0),
  ('frosting_style', 'textured', 40),
  ('frosting_color', 'butter', 0),
  ('frosting_color', 'pink', 0),
  ('frosting_color', 'blue', 0),
  ('frosting_color', 'sage', 0),
  ('frosting_color', 'chocolate', 0),
  ('frosting_color', 'lavender', 0),
  ('topping', 'drip', 35),
  ('topping', 'sprinkles', 20),
  ('topping', 'cherries', 40),
  ('topping', 'chocolateShards', 35),
  ('topping', 'freshFruit', 45),
  ('topping', 'macarons', 48),
  ('topping', 'ladyfingers', 50),
  ('topping', 'caramelDrip', 35),
  ('topping', 'figurine', 200),
  ('topping', 'photo', 50),
  ('delivery', 'free_over', 250),
  ('delivery', 'cluj', 15),
  ('delivery', 'outside', 25)
on conflict (category, option_id) do nothing;


-- ---------------------------------------------------------------------------------------
-- Comenzile
-- ---------------------------------------------------------------------------------------
-- status: pending (așteaptă plata) → paid → refunded, sau pending → failed.
-- Tranzițiile le decide funcția de plată (o plată confirmată nu mai poate deveni failed).

create table if not exists public.cake_orders (
  id text not null,                                   -- ex.: ODT-7KQ2M9XH, arătat clientului
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now(),
  status text not null default 'pending',
  language text not null default 'ro',

  customer_name text not null,
  customer_phone text not null,
  customer_email text not null,

  fulfillment text not null,
  address text not null default '',
  pickup_date date not null,
  inscription text not null default '',
  notes text not null default '',

  config jsonb not null,                              -- tortul ales (CakeConfig)
  quote jsonb not null,                               -- bonul calculat pe server, cu prețurile de atunci
  total_lei numeric(10,2) not null,

  payment_provider text not null,                     -- test (plată simulată) | netopia
  provider_payment_id text,                           -- NETOPIA: ntpID
  provider_status integer,                            -- ultimul cod de status primit
  payment_updated_at timestamp with time zone,
  emailed_at timestamp with time zone,                -- când s-au trimis e-mailurile de confirmare

  constraint cake_orders_pkey primary key (id),
  constraint cake_orders_status_check check (status = any (array['pending', 'paid', 'failed', 'refunded'])),
  constraint cake_orders_fulfillment_check check (fulfillment = any (array['pickup', 'deliveryCluj', 'deliveryOutside'])),
  constraint cake_orders_language_check check (language = any (array['ro', 'en'])),
  constraint cake_orders_total_check check (total_lei > 0)
);
-- Poza comestibilă: calea în bucket-ul cake-photos (null = fără poză sau deja ștearsă)
alter table public.cake_orders add column if not exists photo_path text;

create index if not exists cake_orders_status_pickup_date_idx on public.cake_orders using btree (status, pickup_date);
create index if not exists cake_orders_created_at_idx on public.cake_orders using btree (created_at desc);
comment on table public.cake_orders is 'Comenzile din configuratorul de tort; scrise doar de funcția de plată (service role)';

drop trigger if exists cake_orders_updated_at on public.cake_orders;
create trigger cake_orders_updated_at
  before update on public.cake_orders
  for each row execute function public.update_updated_at_column();

create table if not exists public.cake_payment_events (
  id bigint generated always as identity,
  received_at timestamp with time zone not null default now(),
  order_id text references public.cake_orders (id) on delete set null,
  provider text not null,
  provider_status integer,
  amount numeric(10,2),
  accepted boolean not null,                          -- false = semnătură invalidă / sumă greșită
  note text,
  payload jsonb,
  constraint cake_payment_events_pkey primary key (id)
);
create index if not exists cake_payment_events_order_idx on public.cake_payment_events using btree (order_id, received_at);


-- ---------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------
--   cake_option_prices                → oricine citește; scrie doar adminul
--   cake_orders, cake_payment_events  → doar adminul (funcția de plată folosește
--                                       service role, care ocolește RLS)

alter table public.cake_option_prices enable row level security;
alter table public.cake_orders enable row level security;
alter table public.cake_payment_events enable row level security;

drop policy if exists cake_option_prices_public_read on public.cake_option_prices;
create policy cake_option_prices_public_read on public.cake_option_prices
  for select to anon, authenticated using (true);
drop policy if exists cake_option_prices_admin_all on public.cake_option_prices;
create policy cake_option_prices_admin_all on public.cake_option_prices
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists cake_orders_admin_all on public.cake_orders;
create policy cake_orders_admin_all on public.cake_orders
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists cake_payment_events_admin_all on public.cake_payment_events;
create policy cake_payment_events_admin_all on public.cake_payment_events
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Drepturi: prețurile, ca restul catalogului. Comenzile și plățile nu sunt deloc accesibile
-- cu cheia anon (date personale), nici măcar dacă o politică ar fi greșită.
grant select on table public.cake_option_prices to anon;
grant all on table public.cake_option_prices to authenticated, service_role;

revoke all on table public.cake_orders, public.cake_payment_events from anon;
grant all on table public.cake_orders, public.cake_payment_events to authenticated, service_role;
grant usage, select on sequence public.cake_payment_events_id_seq to authenticated, service_role;


-- ---------------------------------------------------------------------------------------
-- Pozele comestibile (Storage)
-- ---------------------------------------------------------------------------------------
-- Bucket privat, doar JPEG (browserul micșorează și convertește poza), cel mult 1,6 MB.
-- Nu adăugați politici pe storage.objects pentru el: pozele sunt date personale.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cake-photos', 'cake-photos', false, 1600000, array['image/jpeg'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

commit;

-- API-ul REST (PostgREST) vede imediat tabelele noi.
notify pgrst, 'reload schema';
