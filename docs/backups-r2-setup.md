# Backup storage setup: Cloudflare R2

One-off setup for where the nightly database backups are stored. Do this as the
business, not as a person: sign up with `milan@melautocare.com.au`.

Checked against Cloudflare's docs on 2026-11-07. If a button is named differently,
look for the closest match. The dashboard wording changes from time to time.

## 1. Create the account and turn on R2

1. Sign up at https://dash.cloudflare.com/sign-up with `milan@melautocare.com.au`.
   Use a strong password and turn on two-factor authentication.
2. In the dashboard, open **R2 object storage** and turn it on ("purchase" R2).
   Cloudflare asks for a payment card even though our usage will sit inside the free
   allowance (10 GB a month). Use the business card.

## 2. Create the bucket

1. **R2 object storage → Create bucket**.
2. Name: `melautocare-db-backups`
3. **Location:** choose **Oceania**. This is only honoured when the bucket is first
   created, so set it now.
4. Leave the storage class as **Standard** (the free allowance only covers Standard).
5. **Create bucket**.

## 3. Set the two safety rules on the bucket

Open the bucket → **Settings**.

1. **Bucket lock rules → Add rule**
   - Name: `keep-30-days`
   - Prefix: leave empty (applies to everything)
   - Retention: **30 days**
   - Save. Every backup now can't be deleted or overwritten by anyone for 30 days,
     even with a stolen key.
2. **Object lifecycle rules → Add rule**
   - Name: `delete-after-90-days`
   - Prefix: leave empty
   - Delete objects after **90 days**
   - Save. Old backups clean themselves up, so storage stays small and free.

The lock (30 days) must stay shorter than the delete rule (90 days), or the delete
rule can't remove anything.

## 4. Create the key the backup job will use

1. **R2 object storage → Account Details → API Tokens → Manage**.
2. Choose **Create Account API token**, not "User API token". Account tokens belong
   to the business account and keep working if a person's login is removed.
3. Name: `nightly-db-backup`
4. Permissions: **Object Read & Write**
5. Apply to **specific buckets only** → `melautocare-db-backups`
6. Expiry (TTL): **Forever**
7. Create it. Cloudflare shows the **Access Key ID**, the **Secret Access Key** and
   the **S3 endpoint** (`https://<account-id>.r2.cloudflarestorage.com`).

## 5. Store the key safely

- Save the Access Key ID and Secret Access Key in the business password manager now.
  Cloudflare shows the secret only once.
- **Don't** paste them into chat, email or a document. They go straight into the
  backup job's secret settings in the next step of B1c.
- The **S3 endpoint** and the **bucket name** aren't secret. Send those to whoever is
  setting up the job.

## If something goes wrong later

- **Lost the secret:** create a new token (step 4), update the job's secret, then
  delete the old token.
- **Key may have leaked:** delete the token in **API Tokens**. The 30-day lock means
  nobody could have deleted recent backups with it.
