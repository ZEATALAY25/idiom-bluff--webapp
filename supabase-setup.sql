-- ============================================================================
-- Idiom Bluff: Everyday Talk — Supabase Database & Leaderboard Setup
-- วิธีใช้: คัดลอกโค้ดทั้งหมดนี้ไปวางใน Supabase > SQL Editor > กดปุ่ม Run
-- ============================================================================

create table if not exists public.player_profiles (
  id text primary key,
  display_name text not null,
  is_guest boolean not null default true,
  total_stars integer not null default 0,
  cleared_count integer not null default 0,
  mastered_idioms_count integer not null default 0,
  zero_hint_count integer not null default 0,
  score integer not null default 0,
  progress_json jsonb not null default '{"cleared":{},"masteredIdioms":{}}'::jsonb,
  updated_at timestamptz not null default now()
);

-- สร้าง Index เพื่อให้ดึงอันดับ Leaderboard ได้รวดเร็ว
create index if not exists idx_player_profiles_leaderboard
  on public.player_profiles (score desc, total_stars desc, updated_at asc);

-- เปิด Row Level Security (RLS)
alter table public.player_profiles enable row level security;

-- ลบ Policy เก่า (กรณีรันซ้ำ)
drop policy if exists "Anyone can read leaderboard" on public.player_profiles;
drop policy if exists "Users and guests can insert own profile" on public.player_profiles;
drop policy if exists "Users and guests can update own profile" on public.player_profiles;

-- 1. ทุกคนสามารถดูตารางอันดับ (Leaderboard) ได้
create policy "Anyone can read leaderboard"
  on public.player_profiles
  for select
  using (true);

-- 2. สมาชิกที่ล็อกอินแล้วบันทึกข้อมูลของตัวเองได้ และ Guest บันทึกข้อมูล guest_ ของตัวเองได้
create policy "Users and guests can insert own profile"
  on public.player_profiles
  for insert
  with check (
    (auth.uid() is not null and id = auth.uid()::text and is_guest = false)
    or
    (is_guest = true and id like 'guest_%')
  );

-- 3. สมาชิกแก้ไขได้เฉพาะแถวของตัวเอง และ Guest อัปเดตแถว guest_ ของตัวเองได้
create policy "Users and guests can update own profile"
  on public.player_profiles
  for update
  using (
    (auth.uid() is not null and id = auth.uid()::text and is_guest = false)
    or
    (is_guest = true and id like 'guest_%')
  )
  with check (
    (auth.uid() is not null and id = auth.uid()::text and is_guest = false)
    or
    (is_guest = true and id like 'guest_%')
  );
