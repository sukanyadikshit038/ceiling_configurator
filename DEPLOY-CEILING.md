# Ceiling Configurator at configurator.univicoustic.com/ceiling

What has to be set up, and changed, on the **wall configurator's side**, its
CloudFront distribution, its AWS account and the UniVicoustic CDN, so that

```
https://configurator.univicoustic.com/          → the wall configurator (unchanged)
https://configurator.univicoustic.com/ceiling/  → the ceiling configurator
```

**Proposed on 23 November ([section 14](#14-the-wall-configurator-at-wall-and-a-chooser-at-)):**
the wall configurator moves to `/wall/` and the root becomes a chooser between
the two. The ceiling side's half is ready.

The ceiling configurator is a React + three.js app with a small Node API
(accounts, sessions, saved drafts). Its own code changes are listed in
[section 10](#10-what-changes-on-the-ceiling-side-for-reference); everything
else here is infrastructure.

This repository is public: **no secrets in this file or anywhere in the repo.**
Values in `<ANGLE_BRACKETS>` are placeholders.

> **21 December 2026: the wall configurator moved to `/wall/`, and the root
> is the chooser between the two** ([section 14](#14-the-wall-configurator-at-wall-and-a-chooser-at-),
> "Done" there says how). The 403/404 error pages are gone with it.

> **Deployed 17 December 2026: the ceiling configurator is live at
> `https://configurator.univicoustic.com/ceiling/`, on its own; the wall app
> stays at `/` ("for now, just launch /ceiling/ alone, we will do the wall
> thing later").** What was done:
>
> - **The code:** branch `release/ceiling-launch`. For this release the app's
>   "Wall configurator" link goes to `/` (`WALL_APP_URL`), and the API takes
>   `CATALOG_BUILD=off`: it serves the catalogue as uploaded and never builds
>   it (option B of [6.6](#66-open-decision-where-the-catalogue-is-built)).
> - **The files and the app:** `npm run upload-files -- --go` (715 files,
>   766 MB, in `univicoustic-ceiling/ceiling/files/`) and
>   `npm run deploy -- --go`.
> - **The API, on the wall app's server** ([6.7](#67-alternative-share-the-wall-configurators-api-server)),
>   which was resized from 1 GB to 2 GB (t3.micro to t3.small, a minute's
>   stop and start; its disk was already 16 GB):
>   - Node 24 from Amazon Linux's own `nodejs24` package (`/usr/bin/node-24`);
>   - the branch checked out at `/srv/ceiling`, run by systemd as
>     `ceiling-api` (user `ceiling`, `API_PORT=5180`, `MemoryMax=256M`);
>   - the database at `/var/lib/ceiling/univ.db`, starting empty;
>   - the nine catalogue documents, built on the upload machine, at
>     `/srv/ceiling-files`;
>   - `ORIGIN_SECRET` in `/etc/ceiling/env` (root only, never in git);
>   - nginx: `location ^~ /ceiling/api/` added to the server block of the
>     wall API's hostname, before its `location /` (its own certificate;
>     drafts up to 4 MB). A copy of the file before the change is kept
>     outside `conf.d`.
> - **CloudFront:** the two origins and four behaviours of [5.1](#51-origins-add-two)
>   and [5.2](#52-behaviours-add-four-in-this-order-above-the-default), the
>   function `ceiling-paths` ([5.3](#53-the-cloudfront-function-ceiling-paths)),
>   a new Origin Access Control, and the bucket policy of [4.1](#41-bucket-policy-ceiling_bucket)
>   for `ceiling/*` alone. The `/ceiling/api/*` behaviour uses its own origin
>   request policy, `ceiling-api-viewer`: cookies, the query string, and the
>   headers `CloudFront-Viewer-Address`, `If-None-Match`, `Content-Type`,
>   `Accept`, `User-Agent`, `Origin` and `Referer`. Without
>   `CloudFront-Viewer-Address` every visitor would share one login
>   throttle. The wall app's behaviour, origin and error pages are
>   unchanged.
>
> **Not done yet:**
> - **[5.4](#54-replace-distribution-wide-error-pages-only-if-present), the
>   error pages.** They change the wall app's behaviour, so they were left
>   for the `/wall` move ([section 14](#14-the-wall-configurator-at-wall-and-a-chooser-at-)),
>   which removes them anyway. Until then a ceiling 403 or 404 (a missing
>   file, a deleted draft) comes back as the wall's `index.html`.
> - **Backups** ([6.5](#65-backups)).
> - **Releases from GitHub Actions** ([7.3](#73-deploy-access-iam)).
>
> **Updating it:**
> - **The app:** `npm run deploy -- --go`.
> - **New or changed files:** `npm run upload-files -- --go`, then copy the
>   nine catalogue documents to `/srv/ceiling-files` again.
> - **The API:** `cd /srv/ceiling && sudo git pull && sudo systemctl restart
>   ceiling-api`.
>
> **Updated 27 November 2026.** **The Fly's layout presets are not in use
> for now.** The app's Fly no longer offers its layout presets: the five
> arrangements and the thirteen designs (Flower, 2 and 3 Formation, Random,
> Large and Small Round, Flow Wave Full and Half, 2 Ring Rounded, 2 Ring Small
> Rounded, 2 Module Chandelier, Sunflower). They are hidden in the app, not
> deleted. The Fly's Statement Solution colours are still in use.
>
> - **Their sources** were put in `helper/` first and then moved to
>   `fixed_presets/`. Both folders were already left out of the upload, so
>   nothing changes there.
> - **The finished files made from those sources** are not loaded by the app
>   now either: 12 models (53 MB) and 20 texture files (5 MB). The upload
>   command and the 773 MB figure still include them.
> - **Upload them anyway:** they are needed again when the presets come back,
>   and by a saved ceiling that already has one of these designs on it.
>   [7.2](#72-the-files-when-models-or-textures-change) lists them, with the
>   flags to leave them out instead.
>
> **Updated 23 November 2026.** The upload numbers and the list of what to
> leave out were measured again against the asset folder:
>
> - **The files to upload** are **773 MB in 686 files** (830 MB / ~700 on
>   19 November). The difference is the room model, `models/rooms/` (92 MB):
>   the app's room is drawn in code now and the GLB room cannot be picked, so
>   it is no longer uploaded, although the catalogue still lists it.
> - **Also left out now:** `helper/` (206 MB, back in the folder: the logo and
>   source models and textures) and `inspiration/` (0.3 MB, not loaded by the
>   app). [7.2](#72-the-files-when-models-or-textures-change) has the full
>   list and the updated sync command.
> - **The built app** is unchanged at 2.1 MB in 12 files.
> - **Two buckets, not three, and both now exist** (created 23 November in
>   `ap-south-1`, private, encrypted): `univicoustic-ceiling` holds the app
>   *and* its files, so the distribution gains one S3 origin instead of two,
>   and `univicoustic-ceiling-backups` (versioned) holds the database backups.
>   The 686 files are uploaded to `univicoustic-ceiling/ceiling/files/`.
>   Nothing is served yet: no bucket policy and no CloudFront change so far.
> - **Checks 3.2, 3.5 and 3.6 are answered** from the distribution's settings
>   ([section 3](#3-check-these-first)). 3.2 is a yes, so [5.4](#54-replace-distribution-wide-error-pages-only-if-present)
>   is required.
>
> **Updated 19 November 2026.** Written on 5 November; checked against the
> code and the asset folder as they were then. The architecture has not changed:
> one domain, two S3 buckets, one small API server. What changed:
>
> - **The files to upload** were about **830 MB in about 700 files** (were
>   ~750 MB / ~620). The asset folder itself is **2.4 GB** (was 1.7 GB;
>   4.1 GB until the original FBX models were removed on 19 November),
>   but the growth is almost all source material that is never uploaded: the
>   sources the Fly and Pebble designs are built from (now `fixed_presets/`), the original
>   landing-page pictures, and the Pebble print sources. [7.2](#72-the-files-when-models-or-textures-change)
>   now lists exactly what to leave out.
> - **The built app** is 2.1 MB in 12 files (was 1.9 MB).
> - **A Pebble print lab** (`/api/pebble-designs`) was added for in-house use.
>   It writes into the asset folder, so it is **off in production** and must
>   stay off: leave `PEBBLE_LAB` unset ([6.2](#62-software)). Its page is not
>   in the build.
> - **The API port** is read from `API_PORT` only. `PORT` is ignored on
>   purpose ([6.2](#62-software)).
> - **Two catalogue lists** (the Colour Core textures) moved from the app into
>   the asset folder, so they are uploaded with the files now.
> - **New: sharing the wall configurator's server** for the ceiling API, instead
>   of a new one, is written up in [6.7](#67-alternative-share-the-wall-configurators-api-server).
>   It works only with catalogue option B.
> - **Still the same:** every ceiling-side change in [section 10](#10-what-changes-on-the-ceiling-side-for-reference)
>   is still to do, the catalogue decision in [6.6](#66-open-decision-where-the-catalogue-is-built)
>   is still open, and the largest model is still uncompressed.

---

## 1. The end state

```
                    https://configurator.univicoustic.com
                                   │
                   existing CloudFront distribution (one domain)
                                   │
   ┌───────────────────┬───────────┴──────────┬────────────────────┬──────────────┐
/ceiling/api/*     /ceiling/files/*        /ceiling/*            /ceiling       everything else
   │                   │                      │                    │              │
API server         S3: <CEILING_BUCKET>   S3: <CEILING_BUCKET> 301 → /ceiling/   existing wall
(Node, SQLite)     ceiling/files/…        ceiling/…            (edge function)   app bucket
not cached         models + textures      the built app, 2.1 MB                  (untouched)
                   ~775 MB, cached        index.html never cached
```

`/ceiling/files/*` and `/ceiling/*` are two behaviours on **one** bucket and
one origin: the app and its files live side by side in `<CEILING_BUCKET>`.

**Why everything sits under `/ceiling/`.** The domain is shared. Root paths
such as `/api` and `/assets` would be claimed for the whole site, and
`/assets/*` is where most build tools (Vite included) put a site's own
JavaScript. The ceiling app keeps to `/ceiling/` entirely. Its own built
JavaScript is at `/ceiling/assets/`, so its models and textures go at
`/ceiling/files/`.

**Why one domain.** Sign-in uses an httpOnly session cookie. Keeping the app
and its API on the same origin means no CORS rules, no third-party-cookie
issues, and no tokens in the browser.

---

## 2. Values to fill in

| Placeholder | What | Example |
|---|---|---|
| `<ACCOUNT_ID>` | AWS account that owns the distribution | `123456789012` |
| `<DISTRIBUTION_ID>` | the existing distribution for configurator.univicoustic.com | `E1ABCDEF234567` |
| `<REGION>` | region for the new buckets and the API server | `ap-south-1` (Mumbai) |
| `<CEILING_BUCKET>` | new bucket for the built app and the models and textures it loads | `univicoustic-ceiling` (created 23 November) |
| `<BACKUP_BUCKET>` | new bucket for database backups | `univicoustic-ceiling-backups` (created 23 November) |
| `<API_HOST>` | hostname CloudFront uses to reach the API server (visitors never see it) | `ceiling-api.univicoustic.com` |
| `<ORIGIN_SECRET>` | random string CloudFront sends to the API, so only CloudFront gets in | generate: `openssl rand -hex 32` — keep it in Secrets Manager / SSM, never in git |

---

## 3. Check these first

Each one can quietly break either app. Please answer them before changing
anything.

| # | Check | Why it matters | If yes |
|---|---|---|---|
| 3.1 | Is the distribution managed by **Terraform / CDK / CloudFormation / Amplify**? | A manual console change is reverted by the next infrastructure deploy. | Make every change in sections 4–6 in that code instead. |
| 3.2 | Does it have **custom error responses** (403/404 → `/index.html`)? | They apply to the **whole distribution**. The ceiling API's 404 replies, and any missing ceiling file, would be swapped for the wall app's `index.html`. | **Required:** move the fallback into an edge function ([5.4](#54-replace-distribution-wide-error-pages-only-if-present)). |
| 3.3 | Does the wall app use any path under **`/ceiling`**? | Two apps cannot both own it. | Rename the wall app's path. |
| 3.4 | Does the wall app register a **service worker** with scope `/`? | It controls `/ceiling/` too and may answer ceiling pages from its own cache (Workbox `navigateFallback`). | Exclude `/ceiling` ([section 8](#8-changes-in-the-wall-configurator-app)). |
| 3.5 | Is **AWS WAF** attached to the distribution? | The AWS Common Rule Set's `SizeRestrictions_BODY` blocks request bodies over 8 KB. Saving a ceiling draft sends up to about 3 MB (the design plus its picture). | Exempt `/ceiling/api/drafts` from that one rule ([5.5](#55-aws-waf-only-if-attached)). |
| 3.6 | Does the default behaviour already have a **viewer-request CloudFront Function**? | Only one function per event per behaviour. | Nothing to do for the ceiling behaviours. They get their own. Only matters for 5.4. |

**Answered 23 November**, read from the distribution's settings (nothing was
changed):

- **3.2: yes.** 403 and 404 both answer `/index.html` with status 200, so
  [5.4](#54-replace-distribution-wide-error-pages-only-if-present) is required.
- **3.5: no.** No WAF is attached, so 5.5 does not apply.
- **3.6: no.** The default behaviour has no function, so 5.4's function can be
  attached as it is.
- The distribution has one origin (the wall app's bucket), one behaviour (the
  default) and nothing under `/ceiling` yet.
- **3.1, 3.3 and 3.4 are still open.** They need the wall app's owner.

---

## 4. New S3 buckets

Two new buckets in `<REGION>`, both with **Block Public Access ON**, no static
website hosting, and default encryption (SSE-S3). **Both were created on
23 November** (ACLs off, tagged `project=ceiling-configurator`).

Use **new buckets, not a folder in one of the wall app's buckets.**
- If the wall app deploys with `aws s3 sync … --delete`, which is common, its
  next deploy would delete the ceiling app.
- The wall app's image bucket has versioning off, so a mistaken ceiling upload
  there could not be undone.
- That bucket sits behind a different distribution, so using it would still
  mean adding it as an origin here and editing its live policy.

| Bucket | Holds | Key layout |
|---|---|---|
| `<CEILING_BUCKET>` | the built front end (`app/dist/`) **and** the files it loads: models, textures, previews, catalogue lists (773 MB, 686 files) | `ceiling/index.html`, `ceiling/assets/…`, `ceiling/brand/…` and `ceiling/files/models/…`, `ceiling/files/textures/…` |
| `<BACKUP_BUCKET>` | continuous copy of the API's SQLite database | written by Litestream ([6.5](#65-backups)) |

**Keys start with the URL path.** CloudFront forwards the full path, so
`/ceiling/files/models/x.glb` is read from key `ceiling/files/models/x.glb`.

**The files sit inside the app's prefix**, so never sync the app to `ceiling/`
with `--delete` unless it also has `--exclude "files/*"`. Without that, one
release deletes every model. The commands in 7.1 do not use `--delete`.

**Versioning** is on for `<BACKUP_BUCKET>` and off for `<CEILING_BUCKET>`.
Everything in that one can be uploaded again from the asset folder and the
build.

### 4.1 Bucket policy, `<CEILING_BUCKET>`

Readable by this one distribution only, through Origin Access Control (OAC).
`ceiling/*` covers both the app and its files; `home/*` is the chooser at the
domain's root ([section 14](#14-the-wall-configurator-at-wall-and-a-chooser-at-)). **Not applied yet:** add it
together with the CloudFront origin in 5.1, which is when the distribution ID
it names is in use.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CeilingReadByCloudFront",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": ["arn:aws:s3:::<CEILING_BUCKET>/ceiling/*", "arn:aws:s3:::<CEILING_BUCKET>/home/*"],
      "Condition": {
        "StringEquals": {
          "AWS:SourceArn": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/<DISTRIBUTION_ID>"
        }
      }
    }
  ]
}
```

Without `s3:ListBucket`, a missing file answers **403**, not 404. That is
expected (see the checks in [section 11](#11-verification)).

---

## 5. Changes to the existing CloudFront distribution

### 5.1 Origins: add two

| Origin | Domain | Settings |
|---|---|---|
| `ceiling-s3` | `<CEILING_BUCKET>.s3.<REGION>.amazonaws.com` | Origin access: **OAC** (create one, "sign requests"). No origin path. |
| `ceiling-api` | `<API_HOST>` | Custom origin. Protocol **HTTPS only**, port 443, minimum TLS 1.2. **Custom header** `X-Origin-Verify: <ORIGIN_SECRET>`. Response timeout 30 s. |

### 5.2 Behaviours: add four, in this order, above the default

CloudFront takes the **first** pattern that matches, so `/ceiling/api/*` and
`/ceiling/files/*` must come before `/ceiling/*`.

| Order | Path pattern | Origin | Allowed methods | Cache policy | Origin request policy | Compress | Function (viewer request) |
|---|---|---|---|---|---|---|---|
| 1 | `/ceiling/api/*` | `ceiling-api` | GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE | **CachingDisabled** `4135ea2d-6df8-44a3-9df3-4b5a84be39ad` | **AllViewerExceptHostHeader** `b689b0a8-53d0-40ab-baf2-68738e2966ac` | — | none |
| 2 | `/ceiling/files/*` | `ceiling-s3` | GET, HEAD | **CachingOptimized** `658327ea-f89d-4fab-a63d-7e88639e58f6` | none | Yes | none |
| 3 | `/ceiling/*` | `ceiling-s3` | GET, HEAD | CachingOptimized | none | Yes | `ceiling-paths` |
| 4 | `/ceiling` | `ceiling-s3` | GET, HEAD | CachingOptimized | none | Yes | `ceiling-paths` |
| — | Default `*` | unchanged | | | | | |

All four: **viewer protocol policy "Redirect HTTP to HTTPS"**, no response
headers policy needed (see 8.5).

Why these policies:

- **API, `CachingDisabled`.** Every reply is per-account. AWS documents that
  CloudFront then does not cache error replies either, so a "signed out" 401
  never sticks.
- **API, `AllViewerExceptHostHeader`.** Passes cookies, query strings and all
  headers, including `CloudFront-Viewer-Address`, the visitor's real IP, which
  the API's login throttle needs. It replaces `Host` with `<API_HOST>`, which
  the server's TLS certificate is for.
- **Files and app, `CachingOptimized`.** Gzip/Brotli at the edge, and the TTL
  comes from each file's own `Cache-Control`, set at upload ([section 7](#7-deploying-uploads-and-cache-headers)).
  CloudFront compresses files up to 10 MB only. The few larger models are
  served as they are.

### 5.3 The CloudFront Function `ceiling-paths`

Create it (runtime **cloudfront-js-2.0**), publish it, and attach it as
**viewer request** to behaviours 3 and 4.

```js
// ceiling-paths: viewer request on /ceiling and /ceiling/*.
function handler(event) {
  var request = event.request;
  var uri = request.uri;

  // /ceiling → /ceiling/ so the app's relative paths resolve.
  // Share links keep their data after '#', which browsers carry across a
  // redirect, so nothing is lost.
  if (uri === '/ceiling') {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: '/ceiling/' } },
    };
  }

  // S3 (behind OAC) has no directory index: /ceiling/ means /ceiling/index.html.
  if (uri.charAt(uri.length - 1) === '/') {
    request.uri = uri + 'index.html';
  }
  return request;
}
```

The ceiling app has no page routes of its own (one page, state after `#`), so
it needs no "unknown path → index.html" fallback.

### 5.4 Replace distribution-wide error pages (only if present)

Only if check 3.2 found custom error responses mapping 403/404 to
`/index.html` for the wall app's client-side routes.

1. Add this function as **viewer request on the default behaviour** (merge it
   into the existing function if there is one, see 3.6):

   ```js
   // wall-app-routes: a path whose last segment has no file extension is one
   // of the wall app's pages, so answer it with the app's index.html.
   function handler(event) {
     var request = event.request;
     var last = request.uri.split('/').pop();
     if (last.indexOf('.') === -1) request.uri = '/index.html';
     return request;
   }
   ```

2. Test the wall app's deep links. Then **delete the 403 and 404 custom error
   responses**.

The wall app behaves the same for its pages. A genuinely missing file now
answers 403/404 instead of the index page, which is more correct anyway.

### 5.5 AWS WAF (only if attached)

If the web ACL uses `AWSManagedRulesCommonRuleSet`, set the rule
**`SizeRestrictions_BODY`** to **Count** for requests whose URI starts with
`/ceiling/api/drafts`. The simplest way is a scope-down statement on the rule
group, or a rule override plus a separate size rule elsewhere.

Everything else in the rule set can stay as it is. The API enforces its own
body limits: 4 KB for sign-in, about 3 MB for a draft.

---

## 6. The API server

One small Linux server running the ceiling API. It's one long-running process
with a local SQLite database, which is why it's a server and not Lambda.

### 6.1 Size and placement

- **EC2 `t4g.small`** (2 GB RAM) in `<REGION>`, Amazon Linux 2023 or Ubuntu
  24.04, 20 GB gp3. A Lightsail 2 GB instance also works (see the firewall
  note in 6.3).
- **Disk:** if the catalogue decision ([6.6](#66-open-decision-where-the-catalogue-is-built))
  is option A, add about 1 GB for a copy of the uploaded files (773 MB).
- **Elastic/static IP**, with a DNS **A record** `<API_HOST>` → that IP.
- **An instance role** allowing write access to `<BACKUP_BUCKET>` only, plus
  `AmazonSSMManagedInstanceCore` for shell access without SSH.

### 6.2 Software

- **Node.js 24** (the API uses Node's built-in `node:sqlite`; it is developed
  on 24.14).
- **The repository** checked out at e.g. `/srv/ceiling`, then `npm ci` in
  `app/`. The API's catalogue builder uses the app's three.js.
- **A systemd unit** running `node --no-warnings server/index.mjs` as an
  unprivileged user, `Restart=always`, with this environment:

  | Variable | Value |
  |---|---|
  | `NODE_ENV` | `production` (makes the cookie `Secure`; required) |
  | `API_PORT` | `5180` (localhost only, behind the proxy). The only port setting the API reads; a stray `PORT` in the environment is ignored on purpose (`server/ports.mjs`) |
  | `DB_FILE` | `/var/lib/ceiling/univ.db` (outside the checkout, so a redeploy never touches it) |
  | `ASSET_DIR` | `/srv/ceiling-files` (option A only) |
  | `ORIGIN_SECRET` | `<ORIGIN_SECRET>`, loaded from SSM / Secrets Manager at start; never in the unit file in git |
  | `PEBBLE_LAB` | **leave unset.** The Pebble print lab saves designs into the asset folder; with `NODE_ENV=production` it is off and `/api/pebble-designs` answers 404. Setting `PEBBLE_LAB=1` would let any signed-in account write files into the catalogue |

  **systemd, not pm2.** systemd already starts the API on boot, restarts it,
  keeps its log in the journal and caps its memory. pm2 would add a daemon of
  its own (~40 MB), log files that grow unless rotated, and a cluster mode that
  must not be used here: SQLite and the login throttle expect one process. The
  unit, `/etc/systemd/system/ceiling-api.service`:

  ```ini
  [Unit]
  Description=Ceiling configurator API
  After=network-online.target
  Wants=network-online.target

  [Service]
  User=ceiling
  Group=ceiling
  WorkingDirectory=/srv/ceiling
  # node:sqlite still prints an experimental warning; --no-warnings keeps the log clean
  ExecStart=/usr/bin/node --no-warnings server/index.mjs
  Environment=NODE_ENV=production
  Environment=API_PORT=5180
  Environment=DB_FILE=/var/lib/ceiling/univ.db
  # ORIGIN_SECRET=… lives here: root-owned, chmod 600, never in git
  EnvironmentFile=/etc/ceiling/env
  Restart=always
  RestartSec=2
  MemoryMax=256M
  # locked down: it may write its database and nothing else
  NoNewPrivileges=true
  ProtectSystem=strict
  ProtectHome=true
  PrivateTmp=true
  StateDirectory=ceiling
  ReadWritePaths=/var/lib/ceiling

  [Install]
  WantedBy=multi-user.target
  ```

  `/usr/bin/node` is where a packaged Node goes; use the real path if Node is
  unpacked elsewhere (`command -v node`). `ProtectSystem=strict` assumes
  catalogue option B: with option A the API also writes into `ASSET_DIR`, which
  would need adding to `ReadWritePaths`. Then:

  ```bash
  sudo useradd --system --no-create-home --shell /sbin/nologin ceiling
  sudo systemctl daemon-reload && sudo systemctl enable --now ceiling-api
  systemctl status ceiling-api          # running?
  journalctl -u ceiling-api -f          # its log, live
  sudo systemctl restart ceiling-api    # after an update (6.4)
  ```

- **A reverse proxy for TLS** on 443 → `127.0.0.1:5180`. Either:
  - **Caddy**, with a Let's Encrypt certificate for `<API_HOST>`. Use the
    **DNS challenge** (Route 53 plugin), because the firewall below keeps
    Let's Encrypt's HTTP check out; or
  - an **ALB with an ACM certificate** in front of the instance (simpler
    certificates, about $18/month more).

  CloudFront requires the origin's certificate to be valid for `<API_HOST>`
  and issued by a public CA.

### 6.3 Firewall

- **EC2:** the security group allows inbound **443 only from the AWS-managed
  prefix list `com.amazonaws.global.cloudfront.origin-facing`**. No port 22;
  use SSM Session Manager.
- **Lightsail:** its firewall cannot use that prefix list. Allow 443 from
  anywhere and rely on the `X-Origin-Verify` check. The API refuses any
  request without the right value.

Either way the API also checks `X-Origin-Verify`. That is a ceiling-side code
change; see section 10.

### 6.4 Updating it

With option B (the API builds nothing), it needs no packages at all, so an
update is just:

```bash
cd /srv/ceiling && git pull && sudo systemctl restart ceiling-api
```

With option A, add `(cd app && npm ci)` before the restart: the catalogue
builder needs the app's three.js. Not on a 1 GB server (6.7).

Later this can run from GitHub Actions through SSM. It is fine by hand to
start with.

### 6.5 Backups

**Litestream** runs as a second systemd service and continuously replicates
`/var/lib/ceiling/univ.db` to `s3://<BACKUP_BUCKET>/univ.db`. A lost server
then costs seconds of data, not every account and saved draft.

**Test a restore once** before go-live:

```bash
litestream restore -o /tmp/test.db s3://<BACKUP_BUCKET>/univ.db
```

### 6.6 Open decision: where the catalogue is built

The API builds the list of available models and textures (the catalogue) by
measuring the actual files.

- **Option A:** the API server keeps a copy of the files (`aws s3 sync` from
  `<CEILING_BUCKET>/ceiling/files` every few minutes) and builds as it does today. There is no
  code change, but it needs the extra disk and three.js on the server, and
  anything synced goes live.
- **Option B (recommended by the ceiling side):** the catalogue is built on
  the machine that uploads the files and uploaded with them. The API server
  needs no files at all.

The CloudFront setup above is the same for both.

**As of 19 November** the code still works as option A: the API watches its
asset folder and rebuilds three of the catalogue's nine lists when a model or
tile texture changes (`server/catalog.mjs`). The other six are read as they
are, and include the two Colour Core lists that used to ship inside the app.
The new Fly and Pebble designs need nothing extra here: their models are
built on the ceiling side, before upload, into `models/pebble/simplified/`,
and the catalogue picks them up like any other model.

### 6.7 Alternative: share the wall configurator's API server

Instead of a new server (6.1), the ceiling API can run on the server that
already runs the wall configurator's backend. Checked against that server on
19 November: Amazon Linux 2023, 2 vCPUs, about 1 GB of RAM with ~590 MB
available, 2 GB swap, nginx already terminating TLS on 443 in front of the
wall backend, no Node installed, and **1.9 GB free of an 8 GB disk**.

**Only with option B** ([6.6](#66-open-decision-where-the-catalogue-is-built)).
Measured on the ceiling side:

| | Memory | Disk |
|---|---|---|
| The ceiling API | ~65 MB | the `server/` folder (4.5 MB), `app/scripts/model-files.mjs` and `app/src/lab/` — not the app's `node_modules` |
| Litestream | ~30 MB | the binary, ~40 MB |
| Node.js 24 | | ~200 MB |
| The catalogue builder (option A only) | **3.6 GB at peak** for ~20 s, on every model change | ~1 GB of files, plus the app's `node_modules` |

The builder cannot run on a 1 GB server. It would push the machine into swap
and could get the wall backend killed by the out-of-memory killer. With option
B the API never builds, so the ceiling side needs about 100 MB of memory.

**How, if chosen:**

- **Its own systemd unit and its own Linux user,** with a hard memory limit so
  it can never starve the wall backend:

  ```ini
  [Service]
  User=ceiling
  MemoryMax=256M
  Restart=always
  ```

  The same environment as 6.2, `API_PORT` on a free localhost port (5180 is
  free there), and its own `DB_FILE`.
- **No new server, DNS name or certificate.** Add one `location` to the nginx
  server block that already serves the wall backend (it already has a valid
  certificate for its hostname), and use that hostname as the origin of the
  `/ceiling/api/*` behaviour (5.2) instead of a new `<API_HOST>`. Add it as an
  origin in CloudFront if the distribution does not already have it:

  ```nginx
  location /ceiling/api/ {
      proxy_pass http://127.0.0.1:5180;   # no trailing path: /ceiling/api/... is passed as is
      proxy_set_header Host $host;
      client_max_body_size 4m;            # drafts are up to ~3 MB; nginx refuses over 1 MB by default
  }
  ```

  Then `sudo nginx -t && sudo systemctl reload nginx`. A reload does not drop
  the wall backend's connections.
- **The `X-Origin-Verify` secret still applies.** CloudFront adds it on the
  ceiling behaviour, and the API checks it.
- **Node 24:** `dnf list available 'nodejs*'` shows whether Amazon Linux
  offers it as a package. Otherwise use the official Linux binary from
  nodejs.org, unpacked under `/opt`.
- **Grow the disk first.** 1.9 GB free is enough to install, but drafts (up to
  ~3 MB each), logs and the wall app's own growth eat into it, and a full disk
  stops both apps. EBS volumes grow online: raise the volume to e.g. 16 GB
  in the console, then `sudo growpart /dev/nvme0n1 1 && sudo xfs_growfs -d /`.
  The cost is under a dollar a month.
- **Backups:** Litestream needs the instance role to allow writing to
  `<BACKUP_BUCKET>` (6.5).

**The trade-off:** one server for both apps. If it goes down, or is restarted
for an update, both configurators are down together. In return there is no
second server to pay for or look after.

---

## 7. Deploying: uploads and cache headers

### 7.1 The app (on every release)

**`npm run deploy -- --go`** in `app/` does all of this
(`app/scripts/deploy-app.mjs`; without `--go` it is a dry run). Set
`CEILING_DISTRIBUTION_ID` so it can clear the cache. By hand:

```bash
cd app && VITE_ASSET_BASE=/ceiling/files npm run build

# hashed files: cached for a year, never change under the same name.
# No --delete: a tab opened before the release still asks for the previous
# release's files (the 3D loaders are fetched on demand). Prune old ones now
# and then, not on every deploy.
aws s3 sync dist/assets s3://<CEILING_BUCKET>/ceiling/assets \
  --cache-control "public, max-age=31536000, immutable"

# everything else except index.html: a day. (Never add --delete here without
# --exclude "files/*": the models live under ceiling/files/ in this bucket.)
aws s3 sync dist s3://<CEILING_BUCKET>/ceiling \
  --exclude "assets/*" --exclude "index.html" --exclude "files/*" \
  --cache-control "public, max-age=86400"

# index.html: always checked, so a release shows at once
aws s3 cp dist/index.html s3://<CEILING_BUCKET>/ceiling/index.html \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"

aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> \
  --paths "/ceiling/" "/ceiling/index.html"
```

### 7.2 The files (when models or textures change)

**`npm run upload-files -- --go`** in `app/` uploads exactly the list below
(`app/scripts/upload-files.mjs`). Without `--go` it is a dry run that compares
what would go up, what should, and what the bucket holds. It was used for the
first upload on 23 November.

These are run from the machine that has the asset folder, since the assets are
not in git. Only the files the app actually loads are uploaded: **773 MB in
686 files, of the 2.4 GB folder** (measured 23 November):

| Uploaded | Files | Size |
|---|---|---|
| `models/`: the models the catalogue lists, except `rooms/` | 45 | 265 MB |
| `textures/`, except `textures/pebble/statement_solution/` | 513 | 506 MB |
| `previews/` (the tile previews) | 116 | 1 MB |
| `landing_selectors/web/` (the product-choice pictures) | 10 | 1 MB |
| `colour-core-textures.json`, `flat-colour-core-ombre-textures.json` | 2 | — |

**Left out** (sources and unused files, kept on the ceiling side, never loaded
by the app):

| Folder or files | Size | What it is |
|---|---|---|
| `fixed_presets/` | 190 MB | the sources the Fly and Pebble designs are built from: their lighter models and the textures as supplied. The finished models the app loads are in `models/pebble/simplified/`. |
| `helper/` | 206 MB | the logo and more source models and textures |
| `landing_selectors/` except `landing_selectors/web/` | 398 MB | the product-choice pictures as supplied. The app loads the 0.6 MB web versions |
| `textures/pebble/statement_solution/` | 397 MB | the Pebble print sources. `textures/pebble/statement/` (48 MB), made from them, is what the app loads |
| `models/rooms/` | 92 MB | the GLB room. The app's room is drawn in code and the GLB one cannot be picked, but `models/manifest.json` still lists it, so the upload script must skip `rooms/` by name |
| `inspiration/` | 0.3 MB | ten photographs the app does not load |
| model files the catalogue does not list | 314 MB, 10 files | FBX originals beside the GLBs the app loads, and older copies |

All but the last are whole folders, so a plain sync can skip them. The last one
cannot be skipped by pattern: 21 of the models the app loads are FBX too, so
`npm run upload-files` excludes them one by one. Without it, on a machine with
only the AWS CLI, this plain sync uploads about 1.1 GB, including 314 MB of
unused originals. That is harmless, just storage:

```bash
aws s3 sync <assets-folder> s3://<CEILING_BUCKET>/ceiling/files \
  --exclude "fixed_presets/*" --exclude "helper/*" --exclude "inspiration/*" \
  --exclude "models/rooms/*" \
  --exclude "landing_selectors/*" --include "landing_selectors/web/*" \
  --exclude "textures/pebble/statement_solution/*" \
  --exclude "*Thumbs.db" --exclude "*.md" \
  --cache-control "public, max-age=86400"
```

(The `--include` after the `--exclude` is deliberate: in `aws s3 sync` the
later filter wins, so `landing_selectors/web/` goes up and the rest of that
folder does not.)

`npm run upload-files` uploads exactly the model files `models/manifest.json`
lists under `file`, except `rooms/`, plus the folders in the first table: the
773 MB.

**The Fly's layout presets: not in use for now (27 November 2026).** The
app's Fly offers no layout presets for now. Its five arrangements and thirteen
designs are hidden, not deleted (`PRESET_BARS_HIDDEN` in
`app/src/lib/presets.js`).

- **Sources:** the designs' supplied models and textures went into `helper/`
  first and then `fixed_presets/`. Both are already in the "Left out" table
  above.
- **Finished files:** the files made from those sources are still listed in
  `models/manifest.json` and the statement-texture manifest, so both the
  plain sync and `npm run upload-files` upload them, but the app does not load
  them while the presets are hidden.
- **Keep uploading them** (58 MB): they are needed again the day the presets
  come back, and a saved ceiling with one of these designs already on it
  still opens and draws it.

| Not in use for now | Files | Size |
|---|---|---|
| `models/pebble/simplified/`: `Flower.glb`, `2 Formation.glb`, `3 Formation.glb`, `Random.glb`, `Large Round.glb`, `Small Round.glb`, `Flow Wave - Full.glb`, `Flow Wave - Half.glb`, `2 Ring Rounded.glb`, `2 Ring - Small Rounded.glb`, `2 Module Chandelier.glb`, `Sunflower.glb` | 12 | 52.8 MB |
| `textures/pebble/statement/fabrics/` and `thumbs/`: `TP-BL-01`, `TP-BL-03`, `FB1_Green_6`, `FB1_Grey_1`, `FB3_Green_4`, `FB5_Blue_2`, `FB5_Rust_1`, `SR-NC-05`, `WP-RD-01`, `FB-PT-61` (`.jpg`, one of each in each folder) | 20 | 5.3 MB |

The two other models the catalogue lists in `models/pebble/simplified/` are
still in use: `Pebble.glb` and `Way Flow - Full.glb`. So are the other
textures these designs wear, because the Fly's Statement Solution colours or
the Pebble's designs use them too. Upload all of those as before.

<details>
<summary>To leave the 32 files out of the plain sync instead</summary>

Add these flags to the `aws s3 sync` above. They apply to the plain sync only:
`npm run upload-files` uploads whatever the manifests list.

```bash
  --exclude "models/pebble/simplified/Flower.glb"   --exclude "models/pebble/simplified/2 Formation.glb"   --exclude "models/pebble/simplified/3 Formation.glb"   --exclude "models/pebble/simplified/Random.glb"   --exclude "models/pebble/simplified/Large Round.glb"   --exclude "models/pebble/simplified/Small Round.glb"   --exclude "models/pebble/simplified/Flow Wave - Full.glb"   --exclude "models/pebble/simplified/Flow Wave - Half.glb"   --exclude "models/pebble/simplified/2 Ring Rounded.glb"   --exclude "models/pebble/simplified/2 Ring - Small Rounded.glb"   --exclude "models/pebble/simplified/2 Module Chandelier.glb"   --exclude "models/pebble/simplified/Sunflower.glb"   --exclude "textures/pebble/statement/*/TP-BL-01.jpg"   --exclude "textures/pebble/statement/*/TP-BL-03.jpg"   --exclude "textures/pebble/statement/*/FB1_Green_6.jpg"   --exclude "textures/pebble/statement/*/FB1_Grey_1.jpg"   --exclude "textures/pebble/statement/*/FB3_Green_4.jpg"   --exclude "textures/pebble/statement/*/FB5_Blue_2.jpg"   --exclude "textures/pebble/statement/*/FB5_Rust_1.jpg"   --exclude "textures/pebble/statement/*/SR-NC-05.jpg"   --exclude "textures/pebble/statement/*/WP-RD-01.jpg"   --exclude "textures/pebble/statement/*/FB-PT-61.jpg" ```

The `*/` covers both `fabrics/` and `thumbs/`. When the presets come back,
run the sync again without these flags.

</details>

File names are not hashed, so a replaced texture reaches visitors within a
day. To make it immediate, invalidate its path, e.g.
`/ceiling/files/textures/pebble/*`.

### 7.3 Deploy access (IAM)

**App releases from GitHub Actions** use OIDC, so no stored keys. Create a role
trusted for the repository's `main` branch.

The `token.actions.githubusercontent.com` identity provider may already exist
if the wall app deploys from GitHub.

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Principal": { "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com" },
      "Action": "sts:AssumeRoleWithWebIdentity",
      "Condition": {
        "StringEquals": { "token.actions.githubusercontent.com:aud": "sts.amazonaws.com" },
        "StringLike": { "token.actions.githubusercontent.com:sub": "repo:sukanyadikshit038/ceiling_configurator:ref:refs/heads/main" }
      }
    }
  ]
}
```

Its permissions, also used for the person who uploads the files, scoped to the
ceiling's buckets and paths only:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "s3:ListBucket",
      "Resource": "arn:aws:s3:::<CEILING_BUCKET>"
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::<CEILING_BUCKET>/ceiling/*", "arn:aws:s3:::<CEILING_BUCKET>/home/*"]
    },
    {
      "Effect": "Allow",
      "Action": "cloudfront:CreateInvalidation",
      "Resource": "arn:aws:cloudfront::<ACCOUNT_ID>:distribution/<DISTRIBUTION_ID>"
    }
  ]
}
```

---

## 8. Changes in the wall configurator app

Small, and most only apply if check 3 found something.

1. **Leave `/ceiling` alone.** No routes, files, redirects or rewrites under
   it.
2. **Service worker (if any):** add `/^\/ceiling/` to the Workbox
   `navigateFallbackDenylist`, or limit the worker's scope, so it never
   answers `/ceiling/` pages or caches the ceiling's files.
3. **Error pages:** if 5.4 applies, the SPA fallback moves from custom error
   responses to the `wall-app-routes` function. Test the wall app's deep links
   after.
4. **Invalidations:** if the wall app's deploy invalidates `/*`, that also
   empties the ceiling's cached models. It's harmless, but the next visitors
   re-download them from S3. Invalidating only the wall app's own paths (e.g.
   `/index.html`) avoids it. Optional.
5. **Security headers:** response headers policies are per behaviour, so the
   wall app's don't reach `/ceiling`. If the same Content-Security-Policy is
   wanted on the ceiling behaviours, it must allow:
   - `style-src` `https://fonts.googleapis.com`
   - `font-src` `https://fonts.gstatic.com`
   - `img-src` `'self' data: blob: https://d27tzvhakjjy0q.cloudfront.net`
   - `connect-src` `'self' https://d27tzvhakjjy0q.cloudfront.net`

   Start with `Content-Security-Policy-Report-Only`. The app has not been run
   under a CSP yet.
6. **Cookies:** the ceiling's session cookie is `univ_session` with
   `Path=/ceiling`. The wall app must not use that name. Its own cookies being
   sent to `/ceiling/api` is harmless.
7. **A link to `/ceiling/`** from the wall app, if wanted. The ceiling app
   links back to `/wall/`, where section 14 puts the wall app.
8. **Moving to `/wall`** (section 14): the wall app's build, router and root
   paths.

---

## 9. The UniVicoustic CDN (`d27tzvhakjjy0q.cloudfront.net`)

The ceiling app loads about 480 fabric and veneer finishes straight from it:
Designer Textile, Colour Core, ombré and the VMT panels.

The files come from these paths:

```
https://d27tzvhakjjy0q.cloudfront.net/static/images/…
https://d27tzvhakjjy0q.cloudfront.net/static/_thumbcache/…
```

The images go into WebGL, so they need CORS.

- **Keep `Access-Control-Allow-Origin` on those paths.** It is `*` today. If it
  is ever narrowed to a list, include `https://configurator.univicoustic.com`
  (and `http://localhost:5190` for development) and send `Vary: Origin`.
- **Do not move or rename those paths** without telling the ceiling side. The
  ceiling's catalogue documents point at them by full URL.

Who owns this CDN? Please name a contact.

---

## 10. What changes on the ceiling side (for reference)

Not the wall team's work; listed so the two halves match.

| Change | Status |
|---|---|
| Front end calls the API at `/ceiling/api/…` (one place: `app/src/lib/api.js`) | done |
| Built with `VITE_ASSET_BASE=/ceiling/files` (`npm run deploy` does it) | done |
| API answers on `/ceiling/api/*` (and `/api/*` for local development), so no path rewriting is needed anywhere (`server/edge.mjs`) | done |
| Session cookie `Path=/ceiling`; a `Path=/` cookie from before is cleared on the next sign-in or sign-out | done |
| API refuses requests without `X-Origin-Verify: <ORIGIN_SECRET>` when `ORIGIN_SECRET` is set (403, constant-time compare) | done |
| Login throttle uses `CloudFront-Viewer-Address`, trusted only alongside the secret | done |
| Deploy script (7.1): `npm run deploy`, and the file-upload script (7.2): `npm run upload-files`, which uploads exactly the models the catalogue lists. Both are a dry run unless `-- --go` | done |
| The app opens without an account; signing in is only for saving drafts | done |
| Pebble print lab off in production: `NODE_ENV=production` turns it off, and `PEBBLE_LAB` is left unset; its page is not in the build | ready |
| API port from `API_PORT` only (`PORT` ignored) | ready |
| Compress the largest model, `ceiling_tiles/Wood Classic.fbx` (95 MB). (`rooms/workout-room.glb`, 92 MB, is no longer uploaded.) | recommended, not blocking |
| Decide on sign-up: open, invite-only, or company addresses only. There is no password reset (no email) | decided for now: the app is open to anybody, and an account (open sign-up) is needed only to save drafts |

Statuses checked against the code on 23 November: every code change is done.
What is left is outside the code: the CloudFront changes (section 5), the API
server (section 6) and the wall app's checks 3.1, 3.3 and 3.4.

---

## 11. Verification

Run after the distribution shows "Deployed".

```bash
D=https://configurator.univicoustic.com
```

| Check | Command | Expect |
|---|---|---|
| Redirect | `curl -sI $D/ceiling` | `301`, `location: /ceiling/` |
| App page | `curl -sI $D/ceiling/` | `200`, `text/html`, `cache-control: no-cache` |
| API, signed out | `curl -s $D/ceiling/api/auth/me` | `{"user":null}` (401): **JSON, never HTML** |
| API, unknown path | `curl -s $D/ceiling/api/nope` | `{"error":"no such endpoint"}` (404): **not the wall app's page** |
| Catalogue | `curl -s $D/ceiling/api/catalog \| head -c 200` | JSON listing documents |
| A model | `curl -sI "$D/ceiling/files/models/pebble/simplified/Pebble.glb"` | `200`, long `cache-control`; `x-cache: Hit` on a second request |
| A missing file | `curl -sI $D/ceiling/files/nope.glb` | `403`: **not `200` with HTML** |
| Print lab off | `curl -s $D/ceiling/api/pebble-designs` | `{"error":"no such endpoint"}` (404) |
| A source left out | `curl -sI "$D/ceiling/files/textures/pebble/statement_solution/Sunwashed/Straw_TP-NE-14_1200x2800.jpg"` | `403`: the left-out folders in 7.2 were not uploaded |
| Origin locked | `curl -sI https://<API_HOST>/ceiling/api/auth/me` | refused (timeout on EC2, or `403` without the secret) |
| Wall app | open `$D/` and one deep link | unchanged |

**In a browser at `$D/ceiling/`:**

- **Account:** sign up, sign out, sign in. The DevTools cookie `univ_session`
  is HttpOnly, Secure, SameSite=Lax, `Path=/ceiling`.
- **Drafts:** save a draft, reload, and open it again. This tests the WAF and
  body size.
- **CDN images:** choose a Designer Textile finish on baffles. This tests CORS
  from the UniVicoustic CDN.
- **The designs:** on Fly, apply one of the design cards in Layout presets
  (e.g. Sunflower · Steel Bloom), and on Pebble apply Way Flow Full · Sea
  Glass. This tests the built models in `models/pebble/simplified/` and the
  prints in `textures/pebble/statement/`.
- **The product choice screen:** its five pictures load (`landing_selectors/web/`).
- **Console:** no errors.

---

## 12. Order of work

1. Ceiling side: the section 10 changes, tested locally with production
   settings.
2. Create the buckets (4) and upload the app and the files (7.1, 7.2).
   Nothing is visible yet.
3. Provision the API server, DNS, TLS, firewall, secret and backups (6). Test
   it directly with the secret header.
4. Fix what section 3 found: error pages (5.4), service worker (8.2), WAF
   (5.5).
5. Create the function `ceiling-paths`, add the origins and behaviours (5.1–5.3),
   and deploy the distribution.
6. Run section 11.
7. Link it from the wall app, and share the address.

## 13. Rolling back

Delete behaviours 1–4. The domain is exactly as before, and the wall app never
depended on them. The buckets, the API server and its database can stay as
they are for a second attempt. Change 5.4, if made, can stay; it serves the
wall app the same way.

---

## 14. The wall configurator at `/wall`, and a chooser at `/`

Asked for on 23 November: "can we have the wall configurator route be /wall
and ceiling be the usual /ceiling", and at the root "a small chooser page".
**Done on 21 December 2026** ("lets start"), as below, with one change to
14.3's order so the wall never served a page that didn't match its files (see
"Done" under 14.3).

```
https://configurator.univicoustic.com/          → a chooser: Wall or Ceiling
https://configurator.univicoustic.com/wall/     → the wall configurator
https://configurator.univicoustic.com/ceiling/  → the ceiling configurator
https://configurator.univicoustic.com/<old>     → 301 to /wall/<old>
```

**Why it is worth it:**
- **Each app owns its own path.** The wall app no longer catches every
  address on the domain, so check 3.3 is settled by construction.
- **The 403/404 error pages go.** The wall app's page fallback moves into its
  own function on `/wall/*`, which replaces 5.4.
- **The main address shows both products.** Today
  `configurator.univicoustic.com` shows only the wall app.

**Where things stand:**
- **Done on the ceiling side:** the chooser page (`home/index.html`, built by
  `home/build.mjs`) and its root files (`robots.txt`, a sitemap listing all
  three addresses, and the Google verification file, carried over).
  `npm run deploy` uploads them to `<CEILING_BUCKET>/home/`, and the ceiling
  app's "Wall configurator" link now goes to `/wall/`.
- **Done on the wall side:** branch `wall-base-path` of the wall app's
  repository (one commit on top of its `aws` branch), built and uploaded on
  21 December. **The wall app's next release must be built from that branch,
  or one with it merged:** a build from `aws` addresses its files from the
  root, which is now the chooser.
- **The ceiling app's wall link** went back to `/wall/` on the same day.

### 14.1 The wall app (its owner)

It is a Create React App build, everything addressed from the root:
`/static/js/main.*.js`, `/images/`, `/models/`, `/univicoustic-tour.js`. To
move it:

1. **`"homepage": "/wall"`** in its `package.json`. The build then addresses
   its own files as `/wall/static/…`, and `%PUBLIC_URL%` in `index.html` is
   `/wall`.
2. **The router's base:** `<BrowserRouter basename="/wall">`, or
   `process.env.PUBLIC_URL`.
3. **Root paths written into the code** (`"/images/…"`, `"/models/…"`, the
   tour script in `index.html`): prefix them with `process.env.PUBLIC_URL`.
4. **Its canonical link, Open Graph URL and structured data** become
   `https://configurator.univicoustic.com/wall/`. The root page has its own.
5. **Its `robots.txt`, `sitemap.xml` and Google verification file** are served
   by the chooser from now on (`home/`). The copies in its bucket stop being
   read.
6. **Analytics:** Google Tag Manager will see page paths under `/wall/`.
   **Read `uv_ref`:** when the URL has `?uv_ref=<host>`, treat that host as
   the referrer. The chooser sets it for visitors who reached it from another
   site (14.5, point 6).
7. **Its deploy is unchanged:** the same bucket, the same keys. Nothing
   moves; the function below takes `/wall` off.

It appears to have been built with Emergent (its page loads Emergent's debug
script when framed), so these changes are made wherever its source lives.

### 14.2 CloudFront

**Behaviours**, added to section 5's, above the default:

| Path pattern | Origin | Cache policy | Function (viewer request) |
|---|---|---|---|
| `/wall/*` | the wall app's bucket (the existing origin) | CachingOptimized | `wall-paths` |
| `/wall` | the wall app's bucket | CachingOptimized | `wall-paths` |
| Default `*` | **changed** to `ceiling-s3` | CachingOptimized | `site-root` |

**Then delete the 403 and 404 custom error responses.** With the default on
`ceiling-s3` they would answer a missing file with a page that is not there.
`wall-paths` does the wall app's page fallback instead, so 5.4 is not needed.

```js
// wall-paths: viewer request on /wall and /wall/* (the wall app's bucket).
// The bucket keeps its keys at the root, so /wall is taken off; a page of the
// wall app (no file extension) is its index.html. Bare /wall gets its slash,
// query kept.
function query(qs) {
  var q = [];
  for (var k in qs) {
    var p = qs[k];
    if (p.multiValue) p.multiValue.forEach(function (v) { q.push(k + '=' + v.value); });
    else q.push(k + '=' + p.value);
  }
  return q.length ? '?' + q.join('&') : '';
}
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  if (uri === '/wall') {
    return { statusCode: 301, statusDescription: 'Moved Permanently',
      headers: { location: { value: '/wall/' + query(request.querystring) } } };
  }
  var rest = uri.slice('/wall'.length) || '/';
  var last = rest.split('/').pop();
  request.uri = last.indexOf('.') === -1 ? '/index.html' : rest;
  return request;
}
```

```js
// site-root: viewer request on the default behaviour (ceiling-s3).
// / is the chooser; its root files are beside it in home/. Anything else is
// an address of the wall app from before it moved: sent on, with its query.
// And / WITH a query is a campaign or deep link made for the wall app when it
// was the root (?utm_source=…, ?dl=1…): sent straight to /wall/, query and
// all, so its tracking and the visitor's referrer survive. 302, not 301, so
// browsers do not keep it for good, in case / is ever given campaigns of its own.
var ROOT_FILES = { '/robots.txt': 1, '/sitemap.xml': 1, '/google70ce3c901cdac173.html': 1 };
function query(qs) {
  var q = [];
  for (var k in qs) {
    var p = qs[k];
    if (p.multiValue) p.multiValue.forEach(function (v) { q.push(k + '=' + v.value); });
    else q.push(k + '=' + p.value);
  }
  return q.length ? '?' + q.join('&') : '';
}
function moved(code, to) {
  return { statusCode: code, statusDescription: code === 301 ? 'Moved Permanently' : 'Found',
    headers: { location: { value: to } } };
}
function handler(event) {
  var request = event.request;
  var uri = request.uri;
  var q = query(request.querystring);
  if (uri === '/' || uri === '/index.html') {
    if (q) return moved(302, '/wall/' + q);
    request.uri = '/home/index.html';
    return request;
  }
  if (ROOT_FILES[uri]) { request.uri = '/home' + uri; return request; }
  return moved(301, '/wall' + uri + q);
}
```

**The bucket policy (4.1) and the deploy role (7.3)** already cover `home/*`
as well as `ceiling/*`.

### 14.3 The switch, in this order

1. The wall app's owner builds with `/wall`. They upload everything **except
   `index.html`**. The new files have new hashed names, so the live site is
   untouched.
2. `npm run deploy -- --go` on the ceiling side puts the chooser in `home/`.
3. Create and publish `wall-paths` and `site-root`, add the two `/wall`
   behaviours, point the default at `ceiling-s3`, delete the custom error
   responses, and deploy the distribution.
4. Upload the wall app's new `index.html`, and invalidate `/wall/` and
   `/wall/index.html`.

Between 3 and 4, `/wall/` serves the old `index.html`. Its `/static/…`
requests are redirected to `/wall/static/…` and still load, but its router
expects the root, so do 3 and 4 together.

**Done, 21 December 2026.** One change to the order above. A CloudFront
change reaches its edge servers over a few minutes, so for a while some serve
the old routing (the wall at the root, reading `index.html`) and some the new
(the wall at `/wall/`). The bucket has one `index.html`, which can only suit
one of them. So:

1. The `/wall` build's files went up beside the old ones, its `index.html` as
   **`index-wall.html`**, and `wall-paths` first served that for the wall's
   pages. Old edges kept the old page and files, new edges the new.
2. The distribution changed (the two `/wall` behaviours, the default on
   `ceiling-s3` with `site-root`, no custom error responses).
3. Once it was fully deployed, the new page was uploaded as `index.html` too,
   `wall-paths` pointed back at `/index.html` (as above), and
   `index-wall.html` deleted.

The wall's own deploy steps are unchanged. Before the change, the live wall
build was checked against the `aws` branch: built again, it matched the live
files apart from webpack's module numbers, so the move took nothing back.

**Undo:** the distribution's earlier settings are kept outside the repo.
Applying them, and uploading the `aws` branch's build of `index.html` again,
puts the wall back at the root.

### 14.4 Checks

| Check | Command | Expect |
|---|---|---|
| The chooser | `curl -sI $D/` | `200`, `text/html`, `cache-control: no-cache` |
| Wall, bare | `curl -sI $D/wall` | `301`, `location: /wall/` |
| Wall app | `curl -sI $D/wall/` | `200`, the wall app's `index.html` |
| A wall page | open `$D/wall/<one of its pages>` and reload | the page, not a 403 |
| An old link | `curl -sI "$D/<an old page>?x=1"` | `301`, `location: /wall/<an old page>?x=1` |
| A campaign link | `curl -sI "$D/?utm_source=a&utm_campaign=b%20c"` | `302`, `location: /wall/?utm_source=a&utm_campaign=b%20c` |
| Root files | `curl -s $D/robots.txt`, `$D/sitemap.xml`, `$D/google70ce3c901cdac173.html` | the files from `home/` |
| A missing ceiling file | `curl -sI $D/ceiling/files/nope.glb` | `403`: not a page |

### 14.5 The wall side's questions, answered (23 November)

Their points 5 to 10, as they raised them:

- **5. Campaign links would lose their tracking.**
  - **Answer:** a query on `/` never reaches the chooser. `site-root` sends
    `/?…` straight to `/wall/?…` (a 302), and every old address to
    `/wall/<path>?…` (a 301), the query kept as it came.
  - **Why it works:** a redirect keeps the visitor's original referrer, so
    `utm_*`, `?dl=1…` and the source all arrive at the wall app as before.
  - **Fallback:** if a query does reach the chooser, its wall marker (the
    Wall card until 22 December) carries it on.
- **6. Visitors through the chooser counted as direct.**
  - **Campaign and deep-link traffic** never passes through it (see 5).
  - **A visitor who comes to the bare `/` from another site** (search
    results, for one) gets a wall marker carrying `?uv_ref=<that site's host>`,
    for example `/wall/?uv_ref=www.google.com`.
  - **Their side:** when `uv_ref` is there, the wall app treats it as the
    referrer.
  - **Their decision:** for Google Analytics to start the session on the
    chooser, the chooser would need their Tag Manager container, with their
    consent handling (`uv_analytics_consent`). It is not added without that
    decision.
- **7. Shared storage and cookies.** No name collides.
  - **The ceiling app's cookie:** `univ_session`, httpOnly and `Path=/ceiling`.
  - **Its browser storage:** only keys starting `univ.` or `ceiling.`
    (`univ.session.v1`, `univ.layouts.v1`, `univ.tileThumbs.v2`,
    `univ.floorColour`, `univ.wallColour`, `univ.xyGrouped`,
    `univ.bomTiles.hidden`, `ceiling.buildPreview.folded`,
    `ceiling.presetStrip.folded`).
  - **The wall app's names** (`univicoustic_auth`, `uv_src`,
    `uv_analytics_consent`) were not used.
  - **Changed 24 December 2026, by the wall side's analytics hand-off:** the
    ceiling's analytics now SHARES `uv_analytics_consent`, `uv_anon_id`,
    `uv_session_id`/`uv_session_ts` and `uv_src`, on purpose. One banner
    serves the domain, a visitor is one visitor across both apps, and the
    chooser records the first touch in `uv_src`. `univicoustic_auth` is
    still not touched; the logins stay separate. See app/README.md,
    Analytics.
  - **The logins are separate** (two systems, two databases). Sharing one is
    a decision for later.
  - **Worth knowing:** one domain is one origin, so each app's scripts can
    read the other's `localStorage`. If `univicoustic_auth` is in
    `localStorage`, ceiling code could read it, and the other way round.
    `univ_session` is httpOnly, so no script on either side can read it.
- **8. Refreshing a page needs a per-app fallback.**
  - **The wall app:** `wall-paths` serves `index.html` for any `/wall/…` path
    whose last part has no dot, so `/wall/embossed/wood` refreshes, and the
    distribution-wide error pages are deleted.
  - **A route whose last part has a dot** (for example `/wall/v1.2`) would be
    taken for a file; say so if there is one.
  - **The ceiling app** has a single page, so it needs no fallback.
- **9. Analytics paths change to `/wall/…`.** Agreed: Tag Manager triggers and
  GA4 reports filtered on page path need updating. That is marketing's side.
- **10. The Google verification file must stay at the root.** It does:
  `site-root` serves `/google70ce3c901cdac173.html` from `home/`, byte for
  byte the same file, alongside `robots.txt` and the sitemap.

**One thing to check on the real distribution:** whether CloudFront Functions
hand over query values still percent-encoded, as the redirects assume. Test
`curl -sI "$D/?utm_campaign=a%20b&x=%2F"` and expect `location:
/wall/?utm_campaign=a%20b&x=%2F` exactly.

### 14.6 Rolling back

Point the default behaviour back at the wall app's bucket, remove `site-root`
and the two `/wall` behaviours, and put the 403/404 error responses back. Then
upload the wall app's previous `index.html`. Its old hashed files are still
in the bucket.
