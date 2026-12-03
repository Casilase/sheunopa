-- =====================================================================
-- Musika Hub — Supabase / Postgres schema
-- Run in the Supabase SQL editor (whole file). NOT yet run against a live
-- project: review, run on a fresh dev project first, fix any errors.
-- =====================================================================
create extension if not exists pgcrypto;

-- ---------- config tables ----------
create table plan_limits (
  plan text primary key,
  price numeric not null default 0,
  max_products int,            -- null = unlimited
  videos_per_day int,          -- null = unlimited
  promo_slots int not null default 0,
  rank int not null default 0
);
insert into plan_limits values
  ('Free',0,10,1,0,0),('Bronze',5,50,3,2,1),('Silver',15,200,10,10,2),('Gold',35,null,null,30,3);

create table app_settings (key text primary key, value text not null);
insert into app_settings values ('zwg_rate','26');

-- ---------- core tables ----------
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  name text, phone text, avatar_url text,
  is_admin boolean not null default false,
  lang text not null default 'en',
  sms_opt_in boolean not null default false,
  rating numeric(3,2) not null default 5, rating_count int not null default 0,
  created_at timestamptz not null default now()
);

create table shops (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references profiles(id) on delete cascade,
  name text not null,
  type text not null check (type in ('Local Shop','Local Wholesaler')),
  city text not null, suburb text, street text, phone text,
  lat float8, lng float8,
  logo_url text, cover_url text,
  plan text not null default 'Free' references plan_limits(plan),
  plan_ends timestamptz,
  trial_used boolean not null default false,
  rating numeric(3,2) not null default 5, rating_count int not null default 0,
  followers int not null default 0,
  created_at timestamptz not null default now()
);

create table products (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  title text not null,
  category text not null,
  description text,
  mode text not null default 'both' check (mode in ('both','retail','wholesale')),
  retail_price numeric not null default 0,
  moq int not null default 1,
  tiers jsonb not null default '[]',      -- [{"min":10,"price":4.5},{"min":50,"price":3.8}] ascending
  options jsonb not null default '{}',    -- {"Colour":["Red","Blue"]}
  images text[] not null default '{}',
  boost_until timestamptz,
  promoted boolean not null default false,
  hidden boolean not null default false,  -- set when over plan limit; never deleted
  created_at timestamptz not null default now()
);
create index on products (shop_id);
create index on products (category);

create table statuses (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  title text not null, price_text text, video_url text,
  created_at timestamptz not null default now()
);

create table reviews (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text, created_at timestamptz not null default now(),
  unique (shop_id, user_id)
);

create table follows (
  user_id uuid references profiles(id) on delete cascade,
  shop_id uuid references shops(id) on delete cascade,
  primary key (user_id, shop_id)
);
create table saved (
  user_id uuid references profiles(id) on delete cascade,
  product_id uuid references products(id) on delete cascade,
  price_at_save numeric,
  primary key (user_id, product_id)
);
create table product_views (
  id bigint generated always as identity primary key,
  product_id uuid references products(id) on delete cascade,
  shop_id uuid references shops(id) on delete cascade,
  viewer_id uuid, created_at timestamptz not null default now()
);

-- ---------- orders ----------
create table orders (
  id uuid primary key default gen_random_uuid(),
  buyer_id uuid not null references profiles(id),
  shop_id uuid not null references shops(id),
  status text not null default 'Placed',
  pay_method text not null default 'Cash',
  phone text, total numeric not null default 0,
  created_at timestamptz not null default now()
);
create table order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references orders(id) on delete cascade,
  product_id uuid references products(id) on delete set null,
  title text not null, qty int not null, unit_price numeric not null,
  mode text not null, options jsonb not null default '{}'
);
create table messages (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references shops(id) on delete cascade,
  buyer_id uuid not null references profiles(id) on delete cascade,
  sender_id uuid not null references profiles(id),
  body text not null, read boolean not null default false,
  created_at timestamptz not null default now()
);
create index on messages (shop_id, buyer_id, created_at);
create table alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id) on delete cascade,
  body text not null, link text, ref text, read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (user_id, ref)
);
create table payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles(id),
  kind text not null check (kind in ('plan','boost')),
  shop_id uuid references shops(id),
  product_id uuid references products(id),
  plan text references plan_limits(plan),
  period text check (period in ('m','y')),
  amount numeric not null, method text, reference text,
  status text not null default 'pending' check (status in ('pending','paid','failed')),
  created_at timestamptz not null default now()
);

create or replace function is_admin() returns boolean
language sql security definer stable set search_path=public as $$
  select coalesce((select is_admin from profiles where id = auth.uid()), false)
$$;

create or replace function owns_shop(sid uuid) returns boolean
language sql security definer stable set search_path=public as $$
  select exists(select 1 from shops where id = sid and owner_id = auth.uid())
$$;

create or replace function eff_plan(p text, ends timestamptz) returns text
language sql immutable as $$
  select case when p <> 'Free' and ends is not null and ends < now() then 'Free' else p end
$$;

create or replace function plan_max(p text) returns int
language sql stable as $$
  select coalesce(max_products, 2147483647) from plan_limits where plan = p
$$;

-- "Over the limit" products are hidden, never deleted
create or replace function refresh_visibility(sid uuid) returns void
language plpgsql security definer set search_path=public as $$
declare s shops; lim int;
begin
  select * into s from shops where id = sid;
  if not found then return; end if;
  lim := plan_max(eff_plan(s.plan, s.plan_ends));
  update products p set hidden = (x.rn > lim)
  from (select id, row_number() over (order by created_at) rn from products where shop_id = sid) x
  where p.id = x.id and p.hidden is distinct from (x.rn > lim);
end$$;

create or replace function refresh_all_visibility() returns void
language plpgsql security definer set search_path=public as $$
declare r record;
begin for r in select id from shops loop perform refresh_visibility(r.id); end loop; end$$;

-- =====================================================================
-- triggers
-- =====================================================================
-- new auth user -> profile
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  insert into profiles(id, name, phone)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email,'@',1)), new.raw_user_meta_data->>'phone');
  return new;
end$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

-- protect privileged columns from client edits (service role / SQL editor / admins can change)
create or replace function protect_profile() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not is_admin() then
    new.is_admin := old.is_admin; new.rating := old.rating; new.rating_count := old.rating_count;
  end if; return new;
end$$;
create trigger t_protect_profile before update on profiles for each row execute function protect_profile();

create or replace function shop_before_insert() returns trigger language plpgsql as $$
begin  -- 14-day Silver trial for every new shop
  new.plan := 'Silver'; new.plan_ends := now() + interval '14 days'; new.trial_used := true;
  new.rating := 5; new.rating_count := 0; new.followers := 0;
  return new;
end$$;
create trigger t_shop_ins before insert on shops for each row execute function shop_before_insert();

create or replace function protect_shop() returns trigger language plpgsql as $$
begin
  if current_user in ('authenticated','anon') and not is_admin() then
    new.plan := old.plan; new.plan_ends := old.plan_ends; new.trial_used := old.trial_used;
    new.rating := old.rating; new.rating_count := old.rating_count; new.followers := old.followers;
  end if; return new;
end$$;
create trigger t_protect_shop before update on shops for each row execute function protect_shop();

create or replace function shop_plan_changed() returns trigger language plpgsql as $$
begin perform refresh_visibility(new.id); return new; end$$;
create trigger t_shop_plan after update of plan, plan_ends on shops for each row execute function shop_plan_changed();

-- plan limits on products / promoted / videos
create or replace function product_limit() returns trigger language plpgsql security definer set search_path=public as $$
declare s shops; lim int; promo int;
begin
  select * into s from shops where id = new.shop_id;
  lim := plan_max(eff_plan(s.plan, s.plan_ends));
  if (select count(*) from products where shop_id = new.shop_id) >= lim then
    raise exception 'Plan limit reached: upgrade your package to list more products';
  end if;
  return new;
end$$;
create trigger t_product_limit before insert on products for each row execute function product_limit();

create or replace function promo_limit() returns trigger language plpgsql security definer set search_path=public as $$
declare s shops; slots int;
begin
  if new.promoted and (tg_op='INSERT' or not old.promoted) then
    select * into s from shops where id = new.shop_id;
    select promo_slots into slots from plan_limits where plan = eff_plan(s.plan, s.plan_ends);
    if (select count(*) from products where shop_id=new.shop_id and promoted and id <> new.id) >= slots then
      raise exception 'Promoted slots used up for your package';
    end if;
  end if; return new;
end$$;
create trigger t_promo_limit before insert or update of promoted on products for each row execute function promo_limit();

create or replace function status_limit() returns trigger language plpgsql security definer set search_path=public as $$
declare s shops; lim int; day_start timestamptz;
begin
  select * into s from shops where id = new.shop_id;
  select videos_per_day into lim from plan_limits where plan = eff_plan(s.plan, s.plan_ends);
  day_start := date_trunc('day', now() at time zone 'Africa/Harare') at time zone 'Africa/Harare';
  if lim is not null and (select count(*) from statuses where shop_id=new.shop_id and created_at >= day_start) >= lim then
    raise exception 'Daily status video limit reached for your package';
  end if; return new;
end$$;
create trigger t_status_limit before insert on statuses for each row execute function status_limit();

-- followers + shop rating
create or replace function follows_count() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if tg_op='INSERT' then update shops set followers=followers+1 where id=new.shop_id;
  else update shops set followers=greatest(0,followers-1) where id=old.shop_id; end if;
  return null;
end$$;
create trigger t_follows after insert or delete on follows for each row execute function follows_count();

create or replace function apply_review() returns trigger language plpgsql security definer set search_path=public as $$
begin
  update shops set
    rating = (select round(avg(rating)::numeric,2) from reviews where shop_id=new.shop_id),
    rating_count = (select count(*) from reviews where shop_id=new.shop_id)
  where id = new.shop_id;
  return null;
end$$;
create trigger t_review after insert or update on reviews for each row execute function apply_review();

-- alerts
create or replace function a_new_order() returns trigger language plpgsql security definer set search_path=public as $$
begin
  insert into alerts(user_id, body, link)
  select owner_id, 'New order #'||upper(right(new.id::text,5))||' — '||new.total::text||' USD', '/orders/sell' from shops where id=new.shop_id;
  return null;
end$$;
create trigger t_a_order after insert on orders for each row execute function a_new_order();

create or replace function a_new_message() returns trigger language plpgsql security definer set search_path=public as $$
declare v_owner uuid;
begin
  select owner_id into v_owner from shops where id=new.shop_id;
  insert into alerts(user_id, body, link)
  values (case when new.sender_id = v_owner then new.buyer_id else v_owner end, 'New message', '/messages');
  return null;
end$$;
create trigger t_a_message after insert on messages for each row execute function a_new_message();

-- payments marked paid -> apply plan / boost
create or replace function payment_paid() returns trigger language plpgsql security definer set search_path=public as $$
begin
  if new.status='paid' and old.status <> 'paid' then
    if new.kind='plan' then
      update shops set plan = new.plan,
        plan_ends = greatest(coalesce(plan_ends, now()), now()) + (case when new.period='y' then interval '365 days' else interval '30 days' end)
      where id = new.shop_id;
      insert into alerts(user_id, body, link) values (new.user_id, new.plan||' package is now active. Thank you!', '/packages');
    elsif new.kind='boost' then
      update products set boost_until = greatest(coalesce(boost_until, now()), now()) + interval '7 days' where id=new.product_id;
      insert into alerts(user_id, body, link) values (new.user_id, 'Your product boost is live for 7 days.', '/post');
    end if;
  end if; return null;
end$$;
create trigger t_payment after update of status on payments for each row execute function payment_paid();

-- =====================================================================
-- RPCs (all business rules that clients must not decide)
-- =====================================================================
create or replace function place_order(p_shop uuid, p_items jsonb, p_pay text, p_phone text)
returns uuid language plpgsql security definer set search_path=public as $$
declare oid uuid; it jsonb; prod products; q int; unit numeric; v_total numeric := 0; t jsonb;
begin
  if auth.uid() is null then raise exception 'Sign in required'; end if;
  if p_pay not in ('Cash','EcoCash','Swipe') then raise exception 'Bad payment method'; end if;
  insert into orders(buyer_id, shop_id, pay_method, phone)
  values (auth.uid(), p_shop, p_pay, p_phone)
  returning id into oid;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into prod from products where id = (it->>'product_id')::uuid and shop_id = p_shop and not hidden;
    if not found then raise exception 'A product is no longer available'; end if;
    q := (it->>'qty')::int;
    if q < 1 then raise exception 'Bad quantity'; end if;
    unit := prod.retail_price;
    if it->>'mode' = 'wholesale' then
      if prod.mode = 'retail' then raise exception '% is retail only', prod.title; end if;
      if q < prod.moq then raise exception 'Minimum order for % is % pcs', prod.title, prod.moq; end if;
      for t in select * from jsonb_array_elements(prod.tiers) loop
        if q >= (t->>'min')::int then unit := (t->>'price')::numeric; end if;
      end loop;
    elsif prod.mode = 'wholesale' then raise exception '% is wholesale only', prod.title;
    end if;
    insert into order_items(order_id, product_id, title, qty, unit_price, mode, options)
    values (oid, prod.id, prod.title, q, unit, it->>'mode', coalesce(it->'options','{}'::jsonb));
    v_total := v_total + unit*q;
  end loop;
  update orders set total = v_total where id = oid;
  return oid;
end$$;

create or replace function set_order_status(p_order uuid, p_status text) returns void
language plpgsql security definer set search_path=public as $$
declare o orders; me uuid := auth.uid();
begin
  select * into o from orders where id = p_order;
  if not found then raise exception 'Order not found'; end if;
  if exists(select 1 from shops where id=o.shop_id and owner_id=me) then
    if p_status not in ('Placed','Confirmed','Preparing','Ready','Out for delivery','Delivered','Cancelled') then
      raise exception 'Bad status'; end if;
  elsif o.buyer_id = me then
    if p_status <> 'Cancelled' or o.status not in ('Placed','Confirmed') then raise exception 'Not allowed'; end if;
  else raise exception 'Not allowed'; end if;
  update orders set status = p_status where id = p_order;
  if me <> o.buyer_id then
    insert into alerts(user_id, body, link) values (o.buyer_id, 'Order #'||upper(right(p_order::text,5))||' is now: '||p_status, '/orders');
  end if;
end$$;

create or replace function shop_stats(p_shop uuid) returns json
language plpgsql security definer stable set search_path=public as $$
begin
  if not owns_shop(p_shop) and not is_admin() then raise exception 'Not allowed'; end if;
  return json_build_object(
    'views', (select count(*) from product_views where shop_id=p_shop and created_at > now()-interval '30 days'),
    'orders', (select count(*) from orders where shop_id=p_shop and created_at > now()-interval '30 days'),
    'followers', (select followers from shops where id=p_shop),
    'best_sellers', coalesce((select json_agg(x) from (
        select oi.title, sum(oi.qty) qty from order_items oi join orders o on o.id=oi.order_id
        where o.shop_id=p_shop group by oi.title order by sum(oi.qty) desc limit 5) x), '[]'::json));
end$$;

-- =====================================================================
-- Row Level Security
-- =====================================================================
alter table plan_limits enable row level security;
alter table app_settings enable row level security;
alter table profiles enable row level security;
alter table shops enable row level security;
alter table products enable row level security;
alter table statuses enable row level security;
alter table reviews enable row level security;
alter table follows enable row level security;
alter table saved enable row level security;
alter table product_views enable row level security;
alter table orders enable row level security;
alter table order_items enable row level security;
alter table messages enable row level security;
alter table alerts enable row level security;
alter table payments enable row level security;

create policy "cfg read" on plan_limits for select using (true);
create policy "cfg admin" on plan_limits for all using (is_admin()) with check (is_admin());
create policy "set read" on app_settings for select using (true);
create policy "set admin" on app_settings for all using (is_admin()) with check (is_admin());

create policy "profiles read" on profiles for select to authenticated using (true);
create policy "profiles insert" on profiles for insert to authenticated with check (id = auth.uid());
create policy "profiles update" on profiles for update to authenticated using (id = auth.uid() or is_admin());

create policy "shops read" on shops for select using (true);
create policy "shops insert" on shops for insert to authenticated with check (owner_id = auth.uid());
create policy "shops update" on shops for update to authenticated using (owner_id = auth.uid() or is_admin());
create policy "shops delete" on shops for delete to authenticated using (owner_id = auth.uid() or is_admin());

create policy "products read" on products for select using (not hidden or owns_shop(shop_id) or is_admin());
create policy "products insert" on products for insert to authenticated with check (owns_shop(shop_id));
create policy "products update" on products for update to authenticated using (owns_shop(shop_id) or is_admin());
create policy "products delete" on products for delete to authenticated using (owns_shop(shop_id) or is_admin());

create policy "statuses read" on statuses for select using (true);
create policy "statuses insert" on statuses for insert to authenticated with check (owns_shop(shop_id));
create policy "statuses delete" on statuses for delete to authenticated using (owns_shop(shop_id) or is_admin());

create policy "reviews read" on reviews for select using (true);
create policy "reviews insert" on reviews for insert to authenticated with check (user_id = auth.uid());
create policy "reviews update" on reviews for update to authenticated using (user_id = auth.uid());

create policy "follows own" on follows for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "saved own" on saved for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "views insert" on product_views for insert with check (true);
create policy "views read" on product_views for select to authenticated using (owns_shop(shop_id) or is_admin());
create or replace function is_order_party(oid uuid) returns boolean
language sql security definer stable set search_path=public as $$
  select exists(select 1 from orders o where o.id = oid and (o.buyer_id = auth.uid() or owns_shop(o.shop_id)))
$$;
create policy "orders read" on orders for select to authenticated
  using (buyer_id = auth.uid() or owns_shop(shop_id) or is_admin());
create policy "items read" on order_items for select to authenticated
  using (is_order_party(order_id) or is_admin());

create policy "msgs read" on messages for select to authenticated using (buyer_id = auth.uid() or owns_shop(shop_id));
create policy "msgs insert" on messages for insert to authenticated
  with check (sender_id = auth.uid() and (buyer_id = auth.uid() or owns_shop(shop_id)));
create policy "msgs update" on messages for update to authenticated using (buyer_id = auth.uid() or owns_shop(shop_id));

create policy "alerts own" on alerts for select to authenticated using (user_id = auth.uid());
create policy "alerts update" on alerts for update to authenticated using (user_id = auth.uid());
create policy "alerts delete" on alerts for delete to authenticated using (user_id = auth.uid());

create policy "pay read" on payments for select to authenticated using (user_id = auth.uid() or is_admin());
create policy "pay insert" on payments for insert to authenticated with check (user_id = auth.uid() and status = 'pending');
create policy "pay admin" on payments for update to authenticated using (is_admin());

-- =====================================================================
-- Storage: public 'media' bucket (photos and status videos)
-- =====================================================================
insert into storage.buckets (id, name, public) values ('media','media',true) on conflict do nothing;

create policy "media read" on storage.objects for select using (bucket_id = 'media');
create policy "media upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and (storage.foldername(name))[1] = auth.uid()::text);

-- =====================================================================
-- Realtime
-- =====================================================================
alter publication supabase_realtime add table messages, alerts, orders;

-- =====================================================================
-- Scheduled jobs (enable the pg_cron extension in Dashboard > Database > Extensions)
-- =====================================================================
-- select cron.schedule('plan-downgrade', '0 * * * *', $$ select refresh_all_visibility() $$);

-- Make yourself admin (after signing up):
-- update profiles set is_admin = true where id = (select id from auth.users where email = 'you@example.com');
