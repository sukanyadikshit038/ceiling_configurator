# Ceiling Configurator at configurator.univicoustic.com/ceiling

What has to be set up, and changed, on the **wall configurator's side**, its
CloudFront distribution, its AWS account and the UniVicoustic CDN, so that

```
https://configurator.univicoustic.com/          → the wall configurator (unchanged)
https://configurator.univicoustic.com/ceiling/  → the ceiling configurator
```

The ceiling configurator is a React + three.js app with a small Node API
(accounts, sessions, saved drafts). Its own code changes are listed in
[section 10](#10-what-changes-on-the-ceiling-side-for-reference); everything
else here is infrastructure.

This repository is public: **no secrets in this file or anywhere in the repo.**
Values in `<ANGLE_BRACKETS>` are placeholders.

> **Updated 19 November 2026.** Written on 5 November; checked against the
> code and the asset folder as they are now. The architecture has not changed:
> one domain, two S3 buckets, one small API server. What has changed:
>
> - **The files to upload** are about **830 MB in about 700 files** (were
>   ~750 MB / ~620). The asset folder itself is now **2.3 GB** (was 1.7 GB;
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
>   is still open, and the two largest models are still uncompressed.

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
API server         S3: <FILES_BUCKET>     S3: <APP_BUCKET>     301 → /ceiling/   existing wall
(Node, SQLite)     models + textures      the built app        (edge function)   app bucket
not cached         ~830 MB, cached        2.1 MB                                 (untouched)
                                          index.html never cached
```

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
| `<APP_BUCKET>` | new bucket for the built app | `univicoustic-ceiling-app` |
| `<FILES_BUCKET>` | new bucket for models and textures | `univicoustic-ceiling-files` |
| `<BACKUP_BUCKET>` | new bucket for database backups | `univicoustic-ceiling-backups` |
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

---

## 4. New S3 buckets

Three new buckets in `<REGION>`, all with **Block Public Access ON**, no static
website hosting, and default encryption (SSE-S3).

Use **new buckets, not a folder in the wall app's bucket.** If the wall app
deploys with `aws s3 sync … --delete`, which is common, its next deploy would
delete the ceiling app.

| Bucket | Holds | Key layout |
|---|---|---|
| `<APP_BUCKET>` | the built front end (`app/dist/`) | `ceiling/index.html`, `ceiling/assets/…`, `ceiling/brand/…` |
| `<FILES_BUCKET>` | models, textures, previews, catalogue lists (~830 MB, about 700 files) | `ceiling/files/models/…`, `ceiling/files/textures/…` |
| `<BACKUP_BUCKET>` | continuous copy of the API's SQLite database | written by Litestream ([6.5](#65-backups)) |

**Keys start with the URL path.** CloudFront forwards the full path, so
`/ceiling/files/models/x.glb` is read from key `ceiling/files/models/x.glb`.

Turn on **versioning** for `<BACKUP_BUCKET>`. It's optional for the other two.

### 4.1 Bucket policy, `<APP_BUCKET>` and `<FILES_BUCKET>`

Readable by this one distribution only, through Origin Access Control (OAC).
Use the same policy for both, changing the bucket name and the resource prefix
(`ceiling/*` covers both).

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "CeilingReadByCloudFront",
      "Effect": "Allow",
      "Principal": { "Service": "cloudfront.amazonaws.com" },
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::<APP_BUCKET>/ceiling/*",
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

### 5.1 Origins: add three

| Origin | Domain | Settings |
|---|---|---|
| `ceiling-app` | `<APP_BUCKET>.s3.<REGION>.amazonaws.com` | Origin access: **OAC** (create one, "sign requests"). No origin path. |
| `ceiling-files` | `<FILES_BUCKET>.s3.<REGION>.amazonaws.com` | OAC (can share the one above). No origin path. |
| `ceiling-api` | `<API_HOST>` | Custom origin. Protocol **HTTPS only**, port 443, minimum TLS 1.2. **Custom header** `X-Origin-Verify: <ORIGIN_SECRET>`. Response timeout 30 s. |

### 5.2 Behaviours: add four, in this order, above the default

CloudFront takes the **first** pattern that matches, so `/ceiling/api/*` and
`/ceiling/files/*` must come before `/ceiling/*`.

| Order | Path pattern | Origin | Allowed methods | Cache policy | Origin request policy | Compress | Function (viewer request) |
|---|---|---|---|---|---|---|---|
| 1 | `/ceiling/api/*` | `ceiling-api` | GET, HEAD, OPTIONS, PUT, POST, PATCH, DELETE | **CachingDisabled** `4135ea2d-6df8-44a3-9df3-4b5a84be39ad` | **AllViewerExceptHostHeader** `b689b0a8-53d0-40ab-baf2-68738e2966ac` | — | none |
| 2 | `/ceiling/files/*` | `ceiling-files` | GET, HEAD | **CachingOptimized** `658327ea-f89d-4fab-a63d-7e88639e58f6` | none | Yes | none |
| 3 | `/ceiling/*` | `ceiling-app` | GET, HEAD | CachingOptimized | none | Yes | `ceiling-paths` |
| 4 | `/ceiling` | `ceiling-app` | GET, HEAD | CachingOptimized | none | Yes | `ceiling-paths` |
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
  is option A, add about 1 GB for a copy of the uploaded files (~830 MB).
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
  `<FILES_BUCKET>` every few minutes) and builds as it does today. There is no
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

```bash
cd app && VITE_ASSET_BASE=/ceiling/files npm run build

# hashed files: cached for a year, never change under the same name.
# No --delete: a tab opened before the release still asks for the previous
# release's files (the 3D loaders are fetched on demand). Prune old ones now
# and then, not on every deploy.
aws s3 sync dist/assets s3://<APP_BUCKET>/ceiling/assets \
  --cache-control "public, max-age=31536000, immutable"

# everything else except index.html: a day
aws s3 sync dist s3://<APP_BUCKET>/ceiling \
  --exclude "assets/*" --exclude "index.html" \
  --cache-control "public, max-age=86400"

# index.html: always checked, so a release shows at once
aws s3 cp dist/index.html s3://<APP_BUCKET>/ceiling/index.html \
  --cache-control "no-cache" --content-type "text/html; charset=utf-8"

aws cloudfront create-invalidation --distribution-id <DISTRIBUTION_ID> \
  --paths "/ceiling/" "/ceiling/index.html"
```

### 7.2 The files (when models or textures change)

These are run from the machine that has the asset folder, since the assets are
not in git. Only the files the app actually loads are uploaded: **about 830 MB
in about 700 files, of the 2.3 GB folder** (measured 19 November).

**Left out** (sources, kept on the ceiling side, never loaded by the app):

| Folder or files | Size | What it is |
|---|---|---|
| `fixed_presets/` | 182 MB | the sources the Fly and Pebble designs are built from: their lighter models and the textures as supplied. The finished models the app loads are in `models/pebble/simplified/`. (Until 19 November this was `helper/`, 2.3 GB with the original FBX models.) |
| `landing_selectors/` except `landing_selectors/web/` | 381 MB | the product-choice pictures as supplied. The app loads the 0.6 MB web versions |
| `textures/pebble/statement_solution/` | 380 MB | the Pebble print sources. `textures/pebble/statement/` (47 MB), made from them, is what the app loads |
| model files the catalogue does not list | ~300 MB | FBX originals beside the GLBs the app loads, and older copies |

The first three are whole folders, so a plain sync can skip them. The last one
cannot be skipped by pattern: 21 of the models the app loads are FBX too. So
until the upload script exists (section 10), this uploads about 1.1 GB,
including ~300 MB of unused originals. That is harmless, just storage:

```bash
aws s3 sync <assets-folder> s3://<FILES_BUCKET>/ceiling/files \
  --exclude "fixed_presets/*" --exclude "helper/*" \
  --exclude "landing_selectors/*" --include "landing_selectors/web/*" \
  --exclude "textures/pebble/statement_solution/*" \
  --exclude "*Thumbs.db" --exclude "*.md" \
  --cache-control "public, max-age=86400"
```

(The `--include` after the `--exclude` is deliberate: in `aws s3 sync` the
later filter wins, so `landing_selectors/web/` goes up and the rest of that
folder does not.)

The upload script will upload exactly the model files `models/manifest.json`
lists under `file`, which is the ~830 MB.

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
      "Resource": ["arn:aws:s3:::<APP_BUCKET>", "arn:aws:s3:::<FILES_BUCKET>"]
    },
    {
      "Effect": "Allow",
      "Action": ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"],
      "Resource": ["arn:aws:s3:::<APP_BUCKET>/ceiling/*", "arn:aws:s3:::<FILES_BUCKET>/ceiling/files/*"]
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
   already links back to `https://configurator.univicoustic.com`.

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
| Front end calls the API at `/ceiling/api/…` (four places in `app/src/lib`) | to do |
| Built with `VITE_ASSET_BASE=/ceiling/files` (already supported) | ready |
| API answers on `/ceiling/api/*` (and `/api/*` for local development), so no path rewriting is needed anywhere | to do |
| Session cookie `Path=/ceiling` | to do |
| API refuses requests without `X-Origin-Verify: <ORIGIN_SECRET>` when `ORIGIN_SECRET` is set | to do |
| Login throttle uses `CloudFront-Viewer-Address`, trusted only alongside the secret | to do |
| Deploy script (7.1) and the file-upload script (7.2), which uploads exactly the models the catalogue lists | to do |
| Pebble print lab off in production: `NODE_ENV=production` turns it off, and `PEBBLE_LAB` is left unset; its page is not in the build | ready |
| API port from `API_PORT` only (`PORT` ignored) | ready |
| Compress the two largest models: `ceiling_tiles/Wood Classic.fbx` (91 MB) and `rooms/workout-room.glb` (89 MB) | recommended, not blocking |
| Decide on sign-up: open, invite-only, or company addresses only. There is no password reset (no email) | decision needed |

Statuses checked against the code on 19 November: none of the "to do" rows
has been started.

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
