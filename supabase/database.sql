-- CHANDAN RESTAURANT DATABASE

create extension if not exists pgcrypto;

-- Customer profiles
create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    full_name text,
    phone text,
    role text not null default 'customer'
        check (role in ('customer','admin')),
    created_at timestamptz default now()
);

-- Food categories
create table if not exists public.categories (
    id uuid primary key default gen_random_uuid(),
    name text not null unique,
    created_at timestamptz default now()
);

-- Food menu
create table if not exists public.menu_items (
    id uuid primary key default gen_random_uuid(),
    category_id uuid references public.categories(id) on delete set null,
    name text not null,
    description text,
    price numeric(10,2) not null check (price >= 0),
    image_url text,
    is_available boolean not null default true,
    created_at timestamptz default now()
);

-- Customer orders
create table if not exists public.orders (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null references auth.users(id),
    customer_name text not null,
    phone text not null,
    address text,
    total_amount numeric(10,2) not null check (total_amount >= 0),
    status text not null default 'pending'
        check (status in ('pending','confirmed','preparing','ready','completed','cancelled')),
    created_at timestamptz default now()
);

-- Order items
create table if not exists public.order_items (
    id uuid primary key default gen_random_uuid(),
    order_id uuid not null references public.orders(id) on delete cascade,
    menu_item_id uuid references public.menu_items(id) on delete set null,
    item_name text not null,
    quantity integer not null check (quantity > 0),
    unit_price numeric(10,2) not null check (unit_price >= 0)
);

-- Table reservations
create table if not exists public.reservations (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null references auth.users(id),
    customer_name text not null,
    phone text not null,
    reservation_date date not null,
    reservation_time time not null,
    guests integer not null check (guests between 1 and 30),
    special_request text,
    status text not null default 'pending'
        check (status in ('pending','confirmed','cancelled','completed')),
    created_at timestamptz default now()
);

-- Customer reviews
create table if not exists public.reviews (
    id uuid primary key default gen_random_uuid(),
    customer_id uuid not null references auth.users(id),
    customer_name text not null,
    rating integer not null check (rating between 1 and 5),
    comment text not null,
    is_approved boolean not null default false,
    created_at timestamptz default now()
);

-- Admin checking function
create or replace function public.is_admin()
returns boolean
language sql
security definer
set search_path = ''
stable
as $$
    select exists (
        select 1
        from public.profiles
        where id = (select auth.uid())
        and role = 'admin'
    );
$$;

-- Automatically create customer profile on signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, full_name, phone)
    values (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'full_name', ''),
        coalesce(new.raw_user_meta_data ->> 'phone', '')
    );
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;

create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

-- Enable Row Level Security
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.menu_items enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.reservations enable row level security;
alter table public.reviews enable row level security;

-- Remove previous policies before recreating
drop policy if exists "profile_read_own" on public.profiles;
drop policy if exists "profile_update_own" on public.profiles;
drop policy if exists "profile_admin_all" on public.profiles;
drop policy if exists "categories_public_read" on public.categories;
drop policy if exists "categories_admin_all" on public.categories;
drop policy if exists "menu_public_read" on public.menu_items;
drop policy if exists "menu_admin_all" on public.menu_items;
drop policy if exists "orders_read_own" on public.orders;
drop policy if exists "orders_insert_own" on public.orders;
drop policy if exists "orders_admin_all" on public.orders;
drop policy if exists "items_read_own" on public.order_items;
drop policy if exists "items_insert_own" on public.order_items;
drop policy if exists "items_admin_all" on public.order_items;
drop policy if exists "reservations_read_own" on public.reservations;
drop policy if exists "reservations_insert_own" on public.reservations;
drop policy if exists "reservations_admin_all" on public.reservations;
drop policy if exists "reviews_public_read" on public.reviews;
drop policy if exists "reviews_insert_own" on public.reviews;
drop policy if exists "reviews_admin_all" on public.reviews;

-- Profiles
create policy "profile_read_own"
on public.profiles for select to authenticated
using (id = (select auth.uid()));

create policy "profile_update_own"
on public.profiles for update to authenticated
using (id = (select auth.uid()))
with check (
    id = (select auth.uid())
    and role = 'customer'
);

create policy "profile_admin_all"
on public.profiles for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Categories
create policy "categories_public_read"
on public.categories for select to anon, authenticated
using (true);

create policy "categories_admin_all"
on public.categories for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Menu
create policy "menu_public_read"
on public.menu_items for select to anon, authenticated
using (is_available = true or public.is_admin());

create policy "menu_admin_all"
on public.menu_items for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Orders
create policy "orders_read_own"
on public.orders for select to authenticated
using (customer_id = (select auth.uid()) or public.is_admin());

create policy "orders_insert_own"
on public.orders for insert to authenticated
with check (customer_id = (select auth.uid()));

create policy "orders_admin_all"
on public.orders for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Order items
create policy "items_read_own"
on public.order_items for select to authenticated
using (
    exists (
        select 1 from public.orders o
        where o.id = order_id
        and (o.customer_id = (select auth.uid()) or public.is_admin())
    )
);

create policy "items_insert_own"
on public.order_items for insert to authenticated
with check (
    exists (
        select 1 from public.orders o
        where o.id = order_id
        and o.customer_id = (select auth.uid())
    )
);

create policy "items_admin_all"
on public.order_items for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Reservations
create policy "reservations_read_own"
on public.reservations for select to authenticated
using (customer_id = (select auth.uid()) or public.is_admin());

create policy "reservations_insert_own"
on public.reservations for insert to authenticated
with check (customer_id = (select auth.uid()));

create policy "reservations_admin_all"
on public.reservations for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Reviews
create policy "reviews_public_read"
on public.reviews for select to anon, authenticated
using (is_approved = true or customer_id = (select auth.uid()) or public.is_admin());

create policy "reviews_insert_own"
on public.reviews for insert to authenticated
with check (customer_id = (select auth.uid()));

create policy "reviews_admin_all"
on public.reviews for all to authenticated
using (public.is_admin())
with check (public.is_admin());

-- Explicit API permissions
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.menu_items, public.reviews to anon, authenticated;
grant select, insert on public.orders, public.order_items, public.reservations to authenticated;
grant select, insert on public.reviews to authenticated;
grant select on public.profiles to authenticated;
grant update (full_name, phone) on public.profiles to authenticated;
grant all on public.profiles, public.categories, public.menu_items,
    public.orders, public.order_items, public.reservations, public.reviews
to authenticated;

grant execute on function public.is_admin() to authenticated;
