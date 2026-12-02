# Admin page: managing student accounts

The site has an **Admin** page (`#/admin`) where the site owner, or any teacher you make an admin, can:

- see every student account with its sign-up date, last activity, lessons studied, quiz rounds, best score and accuracy
- open one student to see their progress and recent quiz rounds
- **set a new password** for a student who forgot theirs (they are signed out everywhere and use the new one)
- **turn off sign-in** for an account, and turn it back on later (their progress is kept)
- **delete** an account and all of its progress (you type the username to confirm; this can't be undone)

Only admins see the **Admin** link in the header. Everyone else, including a student who types the address, is turned away.

## How it stays safe

The site is static, so the browser talks to Supabase directly with the public (anon / publishable) key, just like before.
No secret key is added anywhere, and nothing new needs to be deployed besides the website.

- The list of admins is a database table, `public.admins`, that the website can't read or change. Only you can edit it, in the Supabase SQL Editor.
- Each admin action is a database function (in [`supabase/admin.sql`](../supabase/admin.sql)) that first checks the signed-in
  user is in `public.admins`. A student calling one gets "not allowed", even if they write their own code.
- Admins can't turn off or delete their own account, and can't delete another admin from the page.

## One-time setup (about 5 minutes)

Do this after the normal account setup in [ACCOUNTS.md](ACCOUNTS.md) is working.

1. **Create your own account on the site.** Open the site, click **Sign in → Create account**, and pick a username for yourself
   (for example `coach_zhao`). Remember the username.
2. **Install the admin tools in the database.** In the Supabase dashboard, open **SQL Editor → New query**, paste all of
   [`supabase/admin.sql`](../supabase/admin.sql), and click **Run**. It should say "Success. No rows returned".
   (It is safe to run again later.)
3. **Make yourself an admin.** In a new SQL Editor query, run this, with your username from step 1 in place of `your_username`:

   ```sql
   insert into public.admins (user_id)
   select id from public.profiles where username = 'your_username'
   on conflict do nothing;
   ```

   It should say "1 row affected" (or "0 rows" if you were already an admin). If it says 0 rows the first time, check the
   spelling: usernames are lowercase.
4. **Reload the site** and sign in (or sign out and back in). An **Admin** link appears in the header.

### Adding another teacher as an admin

Have them create an account on the site, then run step 3 with their username.

### Removing an admin

```sql
delete from public.admins
where user_id = (select id from public.profiles where username = 'their_username');
```

### Seeing who is an admin

```sql
select p.username, a.added_at from public.admins a join public.profiles p on p.id = a.user_id;
```

## Things to know

- Turning off sign-in signs the student out the next time their session refreshes (within about an hour at most);
  a password reset does the same.
- Passwords you set must be at least 6 characters. You see the password as you type it so you can read it to the student.
- Students can still delete their own accounts from **My progress**.
