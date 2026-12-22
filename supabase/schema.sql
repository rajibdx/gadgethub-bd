-- ============================================================================
-- GadgetHub BD — Supabase schema
-- ----------------------------------------------------------------------------
-- HOW TO RUN
--   1. Open your Supabase project → SQL Editor → New query
--   2. Paste this whole file and press "Run"
--   3. Create your admin user in Authentication → Users → "Add user"
--      (email + password, tick "Auto Confirm User"), then promote them with:
--
--        insert into public.admin_users (user_id, email)
--        select id, email from auth.users where email = 'you@example.com'
--        on conflict (user_id) do nothing;
--
-- The script is idempotent: it is safe to run again after edits.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Extensions
-- ----------------------------------------------------------------------------
create extension if not exists pgcrypto;


-- ----------------------------------------------------------------------------
-- 1. Shared helper: keep updated_at fresh
-- ----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;


-- ----------------------------------------------------------------------------
-- 2. admin_users — who is allowed into /admin
--    A row here = that auth.users account is an admin.
--    Written only from the SQL editor / service role (no public policies).
-- ----------------------------------------------------------------------------
create table if not exists public.admin_users (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  email      text not null,
  created_at timestamptz not null default now()
);

alter table public.admin_users enable row level security;

drop policy if exists "Admins can read own admin row" on public.admin_users;
create policy "Admins can read own admin row"
  on public.admin_users for select
  to authenticated
  using (user_id = auth.uid());


-- Returns true when the caller (auth.uid()) is in admin_users.
-- SECURITY DEFINER so it can read admin_users without recursing through RLS.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_users where user_id = auth.uid()
  );
$$;

revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated, service_role;


-- ----------------------------------------------------------------------------
-- 3. products
-- ----------------------------------------------------------------------------
create table if not exists public.products (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(trim(name)) between 2 and 120),
  description    text not null default '',
  price          numeric(12, 2) not null check (price >= 0),          -- BDT (৳)
  category       text not null
                 check (category in ('earbuds', 'chargers', 'cables', 'screen-protectors')),
  compatibility  text not null
                 check (compatibility in ('android', 'iphone', 'universal')),
  stock          integer not null default 0 check (stock >= 0),
  in_stock       boolean not null default true,                       -- quick "Out of Stock" toggle
  is_active      boolean not null default true,                       -- published / hidden from storefront
  image_url      text not null default '',                            -- public Storage URL
  image_path     text,                                                -- object path inside the bucket (for deletes)
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on column public.products.in_stock  is 'Quick toggle from the admin table. A product is sellable only when is_active AND in_stock AND stock > 0.';
comment on column public.products.is_active is 'When false the product is hidden from the storefront but kept in the database.';
comment on column public.products.image_path is 'Path inside the "products" Storage bucket, e.g. "1712345678-earbuds.webp".';

create index if not exists products_category_idx        on public.products (category);
create index if not exists products_compatibility_idx   on public.products (compatibility);
create index if not exists products_storefront_idx      on public.products (is_active, created_at desc);

drop trigger if exists products_set_updated_at on public.products;
create trigger products_set_updated_at
  before update on public.products
  for each row execute function public.set_updated_at();


-- ----------------------------------------------------------------------------
-- 4. orders
-- ----------------------------------------------------------------------------
create table if not exists public.orders (
  id                uuid primary key default gen_random_uuid(),
  order_number      text not null unique,                             -- e.g. GH-261222-A1B2C3
  customer_name     text not null check (char_length(trim(customer_name)) between 2 and 120),
  customer_phone    text not null check (customer_phone ~ '^(\+?880|0)1[3-9][0-9]{8}$'),
  delivery_address  text not null check (char_length(trim(delivery_address)) >= 10),
  delivery_zone     text not null check (delivery_zone in ('inside_dhaka', 'outside_dhaka')),
  delivery_fee      numeric(10, 2) not null default 0 check (delivery_fee >= 0),
  subtotal          numeric(12, 2) not null default 0 check (subtotal >= 0),
  total             numeric(12, 2) not null default 0 check (total >= 0),
  payment_method    text not null check (payment_method in ('cod', 'bkash', 'nagad', 'stripe')),
  payment_status    text not null default 'pending'
                    check (payment_status in ('pending', 'paid', 'failed', 'refunded')),
  payment_ref       text,                                             -- gateway paymentID / session id / trxID
  order_status      text not null default 'pending'
                    check (order_status in ('pending', 'confirmed', 'shipped', 'delivered', 'cancelled')),
  notes             text,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

comment on column public.orders.payment_ref is 'Identifier returned by the gateway (bKash paymentID, Nagad orderId, Stripe session id, etc.).';
comment on column public.orders.subtotal    is 'Always recomputed from DB prices inside create_order() — never trusted from the client.';

create index if not exists orders_created_at_idx      on public.orders (created_at desc);
create index if not exists orders_order_status_idx    on public.orders (order_status);
create index if not exists orders_payment_status_idx  on public.orders (payment_status);

drop trigger if exists orders_set_updated_at on public.orders;
create trigger orders_set_updated_at
  before update on public.orders
  for each row execute function public.set_updated_at();


-- ----------------------------------------------------------------------------
-- 5. order_items — price/name/image snapshotted at purchase time
-- ----------------------------------------------------------------------------
create table if not exists public.order_items (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid not null references public.orders (id) on delete cascade,
  product_id    uuid references public.products (id) on delete set null,  -- keep history if product is deleted
  product_name  text not null,
  product_image text not null default '',
  unit_price    numeric(12, 2) not null check (unit_price >= 0),
  quantity      integer not null check (quantity > 0),
  line_total    numeric(14, 2) generated always as (unit_price * quantity) stored
);

create index if not exists order_items_order_id_idx   on public.order_items (order_id);
create index if not exists order_items_product_id_idx on public.order_items (product_id);


-- ----------------------------------------------------------------------------
-- 6. Row Level Security
--    - Storefront (anon): can only read active products.
--    - Admin (authenticated + is_admin()): full access.
--    - Orders: written ONLY by the server (service role / create_order RPC).
-- ----------------------------------------------------------------------------
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- products -------------------------------------------------------------------
drop policy if exists "Anyone can view active products" on public.products;
create policy "Anyone can view active products"
  on public.products for select
  to anon, authenticated
  using (is_active = true);

drop policy if exists "Admins can view all products" on public.products;
create policy "Admins can view all products"
  on public.products for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can insert products" on public.products;
create policy "Admins can insert products"
  on public.products for insert
  to authenticated
  with check (public.is_admin());

drop policy if exists "Admins can update products" on public.products;
create policy "Admins can update products"
  on public.products for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Admins can delete products" on public.products;
create policy "Admins can delete products"
  on public.products for delete
  to authenticated
  using (public.is_admin());

-- orders ---------------------------------------------------------------------
drop policy if exists "Admins can view orders" on public.orders;
create policy "Admins can view orders"
  on public.orders for select
  to authenticated
  using (public.is_admin());

drop policy if exists "Admins can update orders" on public.orders;
create policy "Admins can update orders"
  on public.orders for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- order_items ----------------------------------------------------------------
drop policy if exists "Admins can view order items" on public.order_items;
create policy "Admins can view order items"
  on public.order_items for select
  to authenticated
  using (public.is_admin());


-- ----------------------------------------------------------------------------
-- 7. create_order() — atomic, tamper-proof order placement
--    Called from /api/checkout/* with the service-role key.
--    - Validates the delivery zone and every line item
--    - Reads prices from the products table (client prices are ignored)
--    - Locks product rows (FOR UPDATE), checks stock, decrements stock
--    - Inserts the order + order_items and returns the finished order row
--
--    Delivery fees live here as the source of truth. Keep them in sync with
--    DELIVERY_FEES in src/lib/constants.ts.
-- ----------------------------------------------------------------------------
create or replace function public.create_order(
  p_customer_name    text,
  p_customer_phone   text,
  p_delivery_address text,
  p_delivery_zone    text,
  p_payment_method   text,
  p_items            jsonb,                 -- [{ "product_id": "<uuid>", "quantity": 2 }, ...]
  p_payment_ref      text default null,
  p_payment_status   text default 'pending',
  p_notes            text default null
)
returns public.orders
language plpgsql
security definer
set search_path = public
as $$
declare
  v_order        public.orders;
  v_item         jsonb;
  v_product      public.products;
  v_qty          integer;
  v_subtotal     numeric(12, 2) := 0;
  v_fee          numeric(10, 2);
  v_order_number text;
begin
  -- Delivery zone + fee ------------------------------------------------------
  if p_delivery_zone = 'inside_dhaka' then
    v_fee := 60;
  elsif p_delivery_zone = 'outside_dhaka' then
    v_fee := 120;
  else
    raise exception 'INVALID_ZONE';
  end if;

  -- Payment method -----------------------------------------------------------
  if p_payment_method not in ('cod', 'bkash', 'nagad', 'stripe') then
    raise exception 'INVALID_PAYMENT_METHOD';
  end if;

  if p_payment_status not in ('pending', 'paid', 'failed', 'refunded') then
    raise exception 'INVALID_PAYMENT_STATUS';
  end if;

  -- Cart ---------------------------------------------------------------------
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 then
    raise exception 'EMPTY_CART';
  end if;

  -- Human-friendly, hard-to-guess order number: GH-YYMMDD-XXXXXX -------------
  v_order_number := 'GH-'
    || to_char(now() at time zone 'Asia/Dhaka', 'YYMMDD')
    || '-'
    || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  -- Create the order shell first so we have an id for order_items -----------
  insert into public.orders (
    order_number, customer_name, customer_phone, delivery_address,
    delivery_zone, delivery_fee, subtotal, total,
    payment_method, payment_status, payment_ref, notes
  )
  values (
    v_order_number, trim(p_customer_name), trim(p_customer_phone), trim(p_delivery_address),
    p_delivery_zone, v_fee, 0, v_fee,
    p_payment_method, p_payment_status, p_payment_ref, nullif(trim(coalesce(p_notes, '')), '')
  )
  returning * into v_order;

  -- Line items: ordered by product_id so concurrent orders lock rows in the
  -- same sequence and cannot deadlock each other.
  for v_item in
    select value
    from jsonb_array_elements(p_items)
    order by value ->> 'product_id'
  loop
    begin
      v_qty := (v_item ->> 'quantity')::integer;
    exception when others then
      raise exception 'INVALID_QUANTITY';
    end;

    if v_qty is null or v_qty <= 0 or v_qty > 100 then
      raise exception 'INVALID_QUANTITY';
    end if;

    begin
      select * into v_product
      from public.products
      where id = (v_item ->> 'product_id')::uuid
      for update;
    exception when invalid_text_representation then
      raise exception 'PRODUCT_UNAVAILABLE:%', v_item ->> 'product_id';
    end;

    if not found then
      raise exception 'PRODUCT_UNAVAILABLE:%', v_item ->> 'product_id';
    end if;

    if not v_product.is_active or not v_product.in_stock then
      raise exception 'PRODUCT_UNAVAILABLE:%', v_product.name;
    end if;

    if v_product.stock < v_qty then
      raise exception 'INSUFFICIENT_STOCK:%', v_product.name;
    end if;

    update public.products
       set stock = stock - v_qty
     where id = v_product.id;

    insert into public.order_items (
      order_id, product_id, product_name, product_image, unit_price, quantity
    )
    values (
      v_order.id, v_product.id, v_product.name, v_product.image_url, v_product.price, v_qty
    );

    v_subtotal := v_subtotal + (v_product.price * v_qty);
  end loop;

  -- Final totals -------------------------------------------------------------
  update public.orders
     set subtotal = v_subtotal,
         total    = v_subtotal + v_fee
   where id = v_order.id
  returning * into v_order;

  return v_order;
end;
$$;

-- Only the server (service role) may call this. Anyone else would be able to
-- create orders without going through the checkout API.
revoke all on function public.create_order(text, text, text, text, text, jsonb, text, text, text) from public;
revoke all on function public.create_order(text, text, text, text, text, jsonb, text, text, text) from anon, authenticated;
grant execute on function public.create_order(text, text, text, text, text, jsonb, text, text, text) to service_role;


-- ----------------------------------------------------------------------------
-- 7b. restock_product() — atomic stock increment used when an admin cancels an
--     order. A single UPDATE ... SET stock = stock + n avoids the lost-update
--     race a read-modify-write from the API would have.
-- ----------------------------------------------------------------------------
create or replace function public.restock_product(p_product_id uuid, p_quantity integer)
returns void
language sql
security definer
set search_path = public
as $$
  update public.products
     set stock = stock + greatest(p_quantity, 0)
   where id = p_product_id;
$$;

revoke all on function public.restock_product(uuid, integer) from public;
revoke all on function public.restock_product(uuid, integer) from anon, authenticated;
grant execute on function public.restock_product(uuid, integer) to service_role;


-- ----------------------------------------------------------------------------
-- 8. Storage — public "products" bucket for product images
--    Uploads/deletes happen server-side through /api/admin/products with the
--    service-role key (after verifying the caller is an admin). The policies
--    below are defence-in-depth so an admin session can also manage objects
--    directly from the browser if ever needed.
-- ----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'products', 'products', true,
  5 * 1024 * 1024,                                            -- 5 MB max
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update
  set public             = excluded.public,
      file_size_limit    = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Public can view product images" on storage.objects;
create policy "Public can view product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'products');

drop policy if exists "Admins can upload product images" on storage.objects;
create policy "Admins can upload product images"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins can update product images" on storage.objects;
create policy "Admins can update product images"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'products' and public.is_admin())
  with check (bucket_id = 'products' and public.is_admin());

drop policy if exists "Admins can delete product images" on storage.objects;
create policy "Admins can delete product images"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'products' and public.is_admin());
