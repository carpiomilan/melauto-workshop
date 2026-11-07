# Database backups

Every night at about 3:20am (Sydney time) GitHub makes a full copy of the database,
encrypts it, and stores it in Cloudflare R2. Backups are kept for 90 days and can't be
deleted by anyone for their first 30 days. If a backup fails, an email goes to the
business GitHub account (`milan@melautocare.com.au`). If nothing arrives, it worked.

| Piece | Where |
|---|---|
| The job | GitHub repo `carpiomilan/melauto-workshop` → **Actions → Nightly database backup** |
| The backups | Cloudflare → **R2 → `melautocare-db-backups`** → `db/<year>/<month>/` |
| Decryption key | Business password manager, entry "Backup decryption key" |
| R2 storage setup | `docs/backups-r2-setup.md` |

## What's in a backup

Supabase's documented backup set: database roles, structure, all data (including
staff login accounts), and migration history. **Not included:** uploaded files in
Supabase Storage. We don't use Storage yet. Add it here when we do.

## One-off setup

Do these as the **business** GitHub account (`carpiomilan`) unless it says otherwise.

### 1. Make the encryption key (on the Mac, once)

```bash
age-keygen -o ~/Desktop/melautocare-backup-key.txt
```

It prints `Public key: age1...`. Then:

- Open the file and copy **everything** in it into the business password manager as
  "Backup decryption key". Without it, no backup can ever be read.
- Send the **public key** (`age1...`) to whoever is setting up the job. It isn't
  secret: it can only lock backups, not unlock them.
- Keep the file on the Desktop until the first restore test is done, then delete it.

### 2. Add the three secrets to GitHub

Repo → **Settings → Secrets and variables → Actions → New repository secret**:

| Name | Value |
|---|---|
| `SUPABASE_DB_PASSWORD` | The Supabase database password |
| `R2_ACCESS_KEY_ID` | From the password manager (R2 token) |
| `R2_SECRET_ACCESS_KEY` | From the password manager (R2 token) |

GitHub hides secrets once saved. Nobody, including us, can read them back.

### 3. Make failure emails go to the business

GitHub emails a failed nightly run to whoever last edited the schedule line. So, as
the business account:

1. Open `.github/workflows/backup.yml` in the repo on GitHub and click the pencil.
2. Change `cron: "23 16 * * *"` to `cron: "27 16 * * *"` (3:27am instead of 3:23am).
3. **Commit changes** straight to `main`.
4. Check https://github.com/settings/notifications → **Actions** has email turned on
   for failed workflows.

### 4. Run it once by hand

Repo → **Actions → Nightly database backup → Run workflow**. It takes a few minutes.
A green tick, plus a new file under `db/` in the R2 bucket, means it works.

## Restore test (do this now, then every 3 months, and before go-live)

This proves a backup can actually be brought back. It restores into a throwaway copy on
the Mac and never touches the live database.

1. In Cloudflare → R2 → `melautocare-db-backups`, open the newest file under `db/` and
   **Download** it.
2. Start Docker Desktop.
3. In the project folder:
   ```bash
   scripts/restore-test.sh ~/Downloads/<backup-file>.tar.gz.age ~/Desktop/melautocare-backup-key.txt
   ```
4. It should end with `RESTORE TEST PASSED`. It prints how many login accounts, staff
   and migrations came back, and confirms the access rules are intact.

If the key file is no longer on the Mac, paste it from the password manager into a new
file, run the test, then delete the file.

The test reads the live project's auth and storage versions (from `.env.local`) and
starts the throwaway copy on the same versions, because a backup from a newer live
project won't load into older ones. The first run after Supabase upgrades live
downloads new images, so it can take 10+ minutes.

First passed against a real backup on 2026-11-08 (`backup-20261107T125349Z`).

## When a "Run failed" email arrives

1. Open the link in the email. The red step says what broke.
2. Common causes:
   - **Dump database** failed with a password error → the Supabase database password
     was changed. Update the `SUPABASE_DB_PASSWORD` secret.
   - **Upload to R2** failed with "Access Denied" → the R2 token was deleted or
     expired. Make a new one (`docs/backups-r2-setup.md` step 4) and update both R2
     secrets.
   - **BACKUP CHECK FAILED** → the dump looked wrong (e.g. missing staff data). Don't
     ignore this. Get the developer to look.
3. After fixing, use **Run workflow** to confirm it goes green.

## Restoring for real (disaster recovery)

Only if the live database is lost or badly damaged. Get the developer if possible.

1. Create a new Supabase project in the business organisation (Sydney region).
2. **Before restoring anything**, run `scripts/restore-prep.sql` in its SQL editor.
   This keeps tables locked down. Without it, a restore silently gives anonymous
   visitors access to staff data. The restore test caught exactly that.
3. Download and decrypt the backup:
   `age -d -i <key file> <backup>.tar.gz.age | tar -xzf - -C <empty folder>`
4. Remove the `GRANT SET ON PARAMETER ...` lines from `roles.sql`. Those are Supabase
   platform grants that every new project already has, and only Supabase can issue
   them, so they make the restore fail.
5. Restore in this order with `psql` (Supabase's documented method): `roles.sql`,
   `schema.sql`, then `SET session_replication_role = replica`, then `data.sql`, then
   `history_schema.sql` and `history_data.sql`. `scripts/restore-test.sh` shows the
   exact commands.
6. Point the app at the new project (Vercel env vars `NEXT_PUBLIC_SUPABASE_URL` and
   `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`) and redeploy.
