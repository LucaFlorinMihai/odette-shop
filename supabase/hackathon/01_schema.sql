-- Odette Confiserie — baza de date pentru hackathon, pasul 1 din 2: structura
--
-- Rulați DOAR în proiectul Supabase de hackathon: SQL Editor → lipiți tot fișierul → Run.
-- Apoi rulați 02_seed.sql. Fișierul refuză să ruleze dacă recunoaște baza de producție.
--
-- Ce conține: structura bazei de producție, citită pe 12 decembrie 2026: aceleași 8 tabele
-- din schema public, cu aceleași coloane, constrângeri, indexuri, funcții, triggere și
-- politici RLS (row level security).
--
-- Ce lipsește față de producție:
--   * reconstruirea automată a site-ului după o editare (schema private, funcțiile
--     mark_site_changed și request_site_rebuild, triggerele site_changed, jobul cron
--     site-rebuild și secretul din Vault);
--   * funcțiile generate_order_number() și track_order_status_change(): rămășițe care se
--     referă la tabele care nu există (orders, order_status_history);
--   * bucket-urile de Storage: pozele rămân în bucket-urile publice ale producției
--     (product-images, category-images). Producția nu are politici pe storage.objects; dacă
--     vă trebuie upload din browser, creați bucket-ul și politicile într-un fișier 03_...sql;
--   * adminul: public.is_admin() compară emailul cu placeholder-ul CHANGE_ME_ADMIN_EMAIL,
--     deci nimeni nu e admin până nu o schimbați (vezi HACKATHON.md, „Cum deveniți admin”).
--
-- După prima rulare, setați ca în producție: Authentication → Sign In / Providers →
-- dezactivați „Allow new users to sign up”.
--
-- Re-rulare: fișierul șterge și recreează cele 8 tabele, deci datele lor se pierd și
-- is_admin() revine la placeholder. Rulați apoi 02_seed.sql și fișierele voastre 03_...sql.
-- Totul rulează într-o singură tranzacție: ori se aplică tot, ori nimic.

begin;

do $$
begin
  if to_regclass('private.site_rebuild') is not null
     or coalesce((select pg_get_functiondef(p.oid) like '%odette.confiserie@gmail.com%'
                  from pg_proc p
                  where p.oid = to_regprocedure('public.is_admin()')), false) then
    raise exception 'Aceasta pare baza de PRODUCȚIE. Rulați fișierul doar în proiectul de hackathon.';
  end if;
end $$;

create extension if not exists moddatetime with schema extensions;
create extension if not exists "uuid-ossp" with schema extensions;

drop table if exists
  public.newsletter_subscribers,
  public.contact_submissions,
  public.special_days,
  public.image_settings,
  public.gallery_images,
  public.nutritional_info,
  public.products,
  public.categories
  cascade;


-- ---------------------------------------------------------------------------------------
-- Funcții
-- ---------------------------------------------------------------------------------------

-- Cine e admin pentru RLS. În producție: emailul magazinului.
create or replace function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'email', '') = 'CHANGE_ME_ADMIN_EMAIL'
$$;

create or replace function public.slugify(value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(both '-' from regexp_replace(
    lower(translate(coalesce(value, ''),
      'ĂÂÎȘŞȚŢăâîșşțţáàäéèëíìïóòöőúùüűçñÁÀÄÉÈËÍÌÏÓÒÖŐÚÙÜŰÇÑ',
      'aaissttaaissttaaaeeeiiioooouuuucnaaaeeeiiioooouuuucn')),
    '[^a-z0-9]+', '-', 'g'))
$$;

-- Completează slug-ul (adresa /produse/<slug>, /<slug-categorie>) din name_ro dacă lipsește.
create or replace function public.set_slug_from_name()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  base text;
  candidate text;
  taken boolean;
  n int := 2;
begin
  if new.slug is null or new.slug = '' then
    base := coalesce(nullif(public.slugify(new.name_ro), ''), 'pagina');
    candidate := base;
    loop
      execute format('select exists (select 1 from %I.%I where slug = $1 and id <> $2)',
                     tg_table_schema, tg_table_name)
        into taken using candidate, new.id;
      exit when not taken;
      candidate := base || '-' || n;
      n := n + 1;
    end loop;
    new.slug := candidate;
  end if;
  return new;
end $$;

create or replace function public.update_updated_at_column()
returns trigger
language plpgsql
as $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

create or replace function public.update_nutritional_info_updated_at()
returns trigger
language plpgsql
as $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- Ca în producție: orice tabel nou din schema public primește RLS activat automat
-- (event trigger-ul ensure_rls). Dacă proiectul îl are deja, nu se atinge.
do $outer$
begin
  if exists (select 1 from pg_event_trigger where evtname = 'ensure_rls') then
    return;
  end if;

  execute $fn$
    create or replace function public.rls_auto_enable()
    returns event_trigger
    language plpgsql
    security definer
    set search_path = pg_catalog
    as $body$
    declare
      cmd record;
    begin
      for cmd in
        select *
        from pg_event_trigger_ddl_commands()
        where command_tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
          and object_type in ('table', 'partitioned table')
      loop
        if cmd.schema_name is not null and cmd.schema_name in ('public') then
          begin
            execute format('alter table if exists %s enable row level security', cmd.object_identity);
            raise log 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
          exception
            when others then
              raise log 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
          end;
        else
          raise log 'rls_auto_enable: skip % (schema %)', cmd.object_identity, cmd.schema_name;
        end if;
      end loop;
    end;
    $body$
  $fn$;

  execute $et$
    create event trigger ensure_rls on ddl_command_end
      when tag in ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      execute function public.rls_auto_enable()
  $et$;
exception
  when insufficient_privilege then
    raise notice 'ensure_rls nu a putut fi creat (%). Activați RLS de mână pe fiecare tabel nou.', sqlerrm;
end $outer$;


-- ---------------------------------------------------------------------------------------
-- Catalog: categories, products, nutritional_info
-- ---------------------------------------------------------------------------------------

create table public.categories (
  id uuid not null default gen_random_uuid(),
  name_ro text,
  name_en text,
  "isFeatured" boolean default false,
  "imageURL" text default ''::text,
  "isEasterFeatured" boolean default false,
  order_index bigint not null default '1000'::bigint,
  slug text,
  intro_ro text,
  intro_en text,
  seo_title text,
  seo_description text,
  constraint categories_pkey primary key (id),
  constraint categories_name_en_unique unique (name_en)
);
create unique index categories_slug_key on public.categories using btree (slug);
comment on column public.categories.order_index is 'the order in  which the products will appear in the products page';

create trigger categories_set_slug
  before insert or update of slug on public.categories
  for each row execute function public.set_slug_from_name();

-- Ordinea coloanelor e cea din producție.
create table public.products (
  name_en text not null,
  price numeric(10,2),
  best_seller_flag boolean default false,
  image_url text,
  stock_quantity integer default 0,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  "isVegetarian" boolean default false,
  name_ro text,
  category uuid,
  id uuid not null default gen_random_uuid(),
  "isActive" boolean not null default false,
  quantity text,
  ingredients_ro text,
  ingredients_en text,
  allergens_ro text,
  allergens_en text,
  description_ro text,
  description_en text,
  price_unit character varying(20) default null,
  images text[] default '{}'::text[],
  order_index bigint not null default '1000'::bigint,
  slug text not null,
  constraint products_pkey primary key (id),
  constraint products_name_en_unique unique (name_en),
  constraint products_category_fkey foreign key (category) references public.categories (id)
);
create index idx_products_best_seller on public.products using btree (best_seller_flag);
create unique index products_slug_key on public.products using btree (slug);
comment on column public.products.ingredients_en is 'Ingredients list in English';
comment on column public.products.ingredients_ro is 'Ingredients list in Romanian';
comment on column public.products.order_index is 'the order in  which the products will appear in the products page';
comment on column public.products.quantity is 'Product quantity/weight (e.g., 100g, 1kg, 6 pieces)';

create trigger products_set_slug
  before insert or update of slug on public.products
  for each row execute function public.set_slug_from_name();
create trigger products_updated_at
  before update on public.products
  for each row execute function extensions.moddatetime('updated_at');

create table public.nutritional_info (
  id bigint generated by default as identity,
  product_id uuid not null,
  energy_kcal numeric(6,2),
  fat_g numeric(6,2),
  saturated_fat_g numeric(6,2),
  carbohydrates_g numeric(6,2),
  sugars_g numeric(6,2),
  protein_g numeric(6,2),
  salt_g numeric(6,2),
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint nutritional_info_pkey primary key (id),
  constraint nutritional_info_product_unique unique (product_id),
  constraint nutritional_info_product_fkey foreign key (product_id) references public.products (id) on delete cascade,
  constraint check_energy_positive check (energy_kcal is null or energy_kcal >= 0),
  constraint check_fat_positive check (fat_g is null or fat_g >= 0),
  constraint check_saturated_fat_positive check (saturated_fat_g is null or saturated_fat_g >= 0),
  constraint check_carbs_positive check (carbohydrates_g is null or carbohydrates_g >= 0),
  constraint check_sugars_positive check (sugars_g is null or sugars_g >= 0),
  constraint check_protein_positive check (protein_g is null or protein_g >= 0),
  constraint check_salt_positive check (salt_g is null or salt_g >= 0)
);
create index idx_nutritional_info_product_id on public.nutritional_info using btree (product_id);
comment on table public.nutritional_info is 'Nutritional information per 100g for products';
comment on column public.nutritional_info.product_id is 'Foreign key to products.id (UUID)';
comment on column public.nutritional_info.energy_kcal is 'Energy in kcal per 100g';
comment on column public.nutritional_info.fat_g is 'Total fat in grams per 100g';
comment on column public.nutritional_info.saturated_fat_g is 'Saturated fat in grams per 100g';
comment on column public.nutritional_info.carbohydrates_g is 'Total carbohydrates in grams per 100g';
comment on column public.nutritional_info.sugars_g is 'Sugars in grams per 100g';
comment on column public.nutritional_info.protein_g is 'Protein in grams per 100g';
comment on column public.nutritional_info.salt_g is 'Salt in grams per 100g';

create trigger trigger_update_nutritional_info_timestamp
  before update on public.nutritional_info
  for each row execute function public.update_nutritional_info_updated_at();


-- ---------------------------------------------------------------------------------------
-- Pozele și programul: gallery_images, image_settings, special_days
-- ---------------------------------------------------------------------------------------

create table public.gallery_images (
  id uuid not null default gen_random_uuid(),
  image_url text not null,
  category_id uuid,
  title_ro text,
  title_en text,
  order_index integer not null default 0,
  "isActive" boolean not null default true,
  created_at timestamp with time zone default now(),
  constraint gallery_images_pkey primary key (id),
  constraint gallery_images_category_id_fkey foreign key (category_id) references public.categories (id) on delete cascade
);
create index gallery_images_category_idx on public.gallery_images using btree (category_id, order_index);

-- Încadrarea pozelor (punct focal și zoom), setată din /admin.
create table public.image_settings (
  element_key text not null,
  focal_x numeric not null default 50,
  focal_y numeric not null default 50,
  zoom numeric not null default 1,
  updated_at timestamp with time zone default now(),
  constraint image_settings_pkey primary key (element_key),
  constraint image_settings_focal_x_check check (focal_x >= 0 and focal_x <= 100),
  constraint image_settings_focal_y_check check (focal_y >= 0 and focal_y <= 100),
  constraint image_settings_zoom_check check (zoom >= 1 and zoom <= 3)
);

-- Zile cu program special: opens și closes goale = închis toată ziua.
create table public.special_days (
  day date not null,
  opens time without time zone,
  closes time without time zone,
  note text,
  constraint special_days_pkey primary key (day),
  constraint special_days_check check ((opens is null) = (closes is null)),
  constraint special_days_check1 check (opens is null or opens < closes)
);


-- ---------------------------------------------------------------------------------------
-- Date de la clienți (goale în copie): contact_submissions, newsletter_subscribers
-- ---------------------------------------------------------------------------------------

-- Scrise doar de Edge Function-ul submit-enquiry, cu service role (care ocolește RLS).
create table public.contact_submissions (
  id uuid not null default gen_random_uuid(),
  name text not null,
  email text,
  phone text,
  subject text,
  message text not null,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  kind text not null default 'contact'::text,
  event_date date,
  guests integer,
  details jsonb,
  spam boolean not null default false,
  emailed_at timestamp with time zone,
  constraint contact_submissions_pkey primary key (id),
  constraint contact_submissions_kind_check check (kind = any (array['contact'::text, 'custom_cake'::text, 'event'::text]))
);
create index contact_submissions_created_at_idx on public.contact_submissions using btree (created_at);
create index contact_submissions_email_created_at_idx on public.contact_submissions using btree (email, created_at);
create index contact_submissions_phone_created_at_idx on public.contact_submissions using btree (phone, created_at);
create index idx_contact_submissions_created_at on public.contact_submissions using btree (created_at desc);
create index idx_contact_submissions_email on public.contact_submissions using btree (email);

create trigger update_contact_submissions_updated_at
  before update on public.contact_submissions
  for each row execute function public.update_updated_at_column();

-- Nefolosit de site.
create table public.newsletter_subscribers (
  id uuid not null default extensions.uuid_generate_v4(),
  email character varying(255) not null,
  name character varying(255) not null,
  language character varying(5) not null default 'ro'::character varying,
  subscribed_at timestamp with time zone default now(),
  is_active boolean default true,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  constraint newsletter_subscribers_pkey primary key (id),
  constraint newsletter_subscribers_email_key unique (email)
);
create index idx_newsletter_email on public.newsletter_subscribers using btree (email);
create index idx_newsletter_subscribed_at on public.newsletter_subscribers using btree (subscribed_at desc);
comment on table public.newsletter_subscribers is 'Stores email newsletter subscriptions with names and language preferences';


-- ---------------------------------------------------------------------------------------
-- Row level security: exact politicile din producție
-- ---------------------------------------------------------------------------------------
--   products                 → oricine citește doar produsele active; scrie doar adminul
--   categories, nutritional_info, image_settings, special_days
--                            → oricine citește; scrie doar adminul
--   gallery_images           → oricine citește pozele active; scrie doar adminul
--   contact_submissions, newsletter_subscribers
--                            → doar adminul (formularul scrie prin submit-enquiry)

alter table public.categories enable row level security;
alter table public.products enable row level security;
alter table public.nutritional_info enable row level security;
alter table public.gallery_images enable row level security;
alter table public.image_settings enable row level security;
alter table public.special_days enable row level security;
alter table public.contact_submissions enable row level security;
alter table public.newsletter_subscribers enable row level security;

create policy categories_public_read on public.categories
  for select to public using (true);
create policy categories_admin_all on public.categories
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy products_public_read on public.products
  for select to public using ("isActive" = true);
create policy products_admin_all on public.products
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy nutritional_info_public_read on public.nutritional_info
  for select to public using (true);
create policy nutritional_info_admin_all on public.nutritional_info
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy gallery_images_public_read on public.gallery_images
  for select to public using ("isActive" = true);
create policy gallery_images_admin_write on public.gallery_images
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy image_settings_public_read on public.image_settings
  for select to public using (true);
create policy image_settings_admin_write on public.image_settings
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy special_days_public_read on public.special_days
  for select to anon, authenticated using (true);
create policy special_days_admin_all on public.special_days
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy contact_submissions_admin_all on public.contact_submissions
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

create policy newsletter_subscribers_admin_all on public.newsletter_subscribers
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Aceleași drepturi ca în producție (cele implicite din Supabase). Ce poate face fiecare
-- rol de fapt decid politicile RLS de mai sus.
grant all on table
  public.categories,
  public.products,
  public.nutritional_info,
  public.gallery_images,
  public.image_settings,
  public.special_days,
  public.contact_submissions,
  public.newsletter_subscribers
  to anon, authenticated, service_role;
grant all on sequence public.nutritional_info_id_seq to anon, authenticated, service_role;

commit;

-- API-ul REST (PostgREST) vede imediat tabelele noi.
notify pgrst, 'reload schema';
