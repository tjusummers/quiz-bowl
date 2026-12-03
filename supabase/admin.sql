-- Quiz Bowl Playground: admin tools for managing students.
-- Run once AFTER schema.sql: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Safe to run again.
--
-- How it stays safe on a static site:
--   * Who is an admin lives in public.admins. Nobody can read or change that table
--     from the website (row-level security is on and there are no policies). Only the
--     site owner, in the SQL Editor, can add or remove admins.
--   * Every admin action is a function that runs with database-owner rights
--     ("security definer") but first checks that the caller is in public.admins.
--     A student who calls one gets "not allowed".
--   * The website only ever uses the public (anon / publishable) key.

create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  added_at timestamptz not null default now()
);
alter table public.admins enable row level security;
-- No policies on purpose: the table is invisible to the website.
revoke all on table public.admins from anon, authenticated;

-- True when the signed-in user is an admin. The website uses it to show the Admin page.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- Stops the function unless the caller is an admin.
create or replace function public.assert_admin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'not allowed: admins only' using errcode = '42501';
  end if;
end;
$$;

-- Every account with its username, sign-in times and saved progress.
create or replace function public.admin_list_students()
returns table (
  id uuid,
  username text,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  disabled boolean,
  is_admin boolean,
  progress jsonb,
  progress_updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  return query
    select
      u.id,
      coalesce(pr.username, u.raw_user_meta_data ->> 'username', split_part(u.email, '@', 1))::text,
      u.created_at,
      u.last_sign_in_at,
      coalesce(u.banned_until > now(), false),
      exists (select 1 from public.admins a where a.user_id = u.id),
      p.data,
      p.updated_at
    from auth.users u
    left join public.profiles pr on pr.id = u.id
    left join public.progress p on p.user_id = u.id
    order by 2;
end;
$$;

-- Sets a new password and signs the student out on every computer.
create or replace function public.admin_set_password(target uuid, new_password text)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if new_password is null or length(new_password) < 6 then
    raise exception 'Passwords need at least 6 characters.' using errcode = '22023';
  end if;
  update auth.users
    set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf')),
        updated_at = now()
    where id = target;
  if not found then
    raise exception 'No such account.' using errcode = 'P0002';
  end if;
  delete from auth.sessions where user_id = target;
end;
$$;

-- Turns sign-in off (disabled = true) or back on for an account. Progress is kept.
create or replace function public.admin_set_disabled(target uuid, disabled boolean)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if target = auth.uid() then
    raise exception 'You can''t disable your own account.' using errcode = '22023';
  end if;
  update auth.users
    set banned_until = case when disabled then now() + interval '100 years' else null end,
        updated_at = now()
    where id = target;
  if not found then
    raise exception 'No such account.' using errcode = 'P0002';
  end if;
  if disabled then
    delete from auth.sessions where user_id = target;
  end if;
end;
$$;

-- Deletes an account and everything saved with it. Can't be undone.
create or replace function public.admin_delete_student(target uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
begin
  perform public.assert_admin();
  if target = auth.uid() then
    raise exception 'You can''t delete your own account here.' using errcode = '22023';
  end if;
  if exists (select 1 from public.admins where user_id = target) then
    raise exception 'That account is an admin. Remove it from public.admins first.' using errcode = '22023';
  end if;
  delete from auth.users where id = target;
end;
$$;

-- Only signed-in users may call these; each one checks for admin itself.
revoke all on function public.is_admin() from public, anon;
revoke all on function public.assert_admin() from public, anon, authenticated;
revoke all on function public.admin_list_students() from public, anon;
revoke all on function public.admin_set_password(uuid, text) from public, anon;
revoke all on function public.admin_set_disabled(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_student(uuid) from public, anon;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.admin_list_students() to authenticated;
grant execute on function public.admin_set_password(uuid, text) to authenticated;
grant execute on function public.admin_set_disabled(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_student(uuid) to authenticated;

-- Make yourself an admin: sign up on the site first, then run this with YOUR username
-- (remove the two dashes at the start of the line):
-- insert into public.admins (user_id) select id from public.profiles where username = 'your_username' on conflict do nothing;
