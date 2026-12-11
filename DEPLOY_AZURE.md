# Deploying to Microsoft Azure

Two ways are described here:

- **Quick deploy: free VM** (recommended, right below). One free-tier Linux VM runs everything with Docker Compose. It costs $0 for 12 months on an Azure free account.
- **Alternative: App Service** (further down). This is managed PaaS. It costs about $18/month, and SQLite sits on network storage, which suits it poorly.

---

## Quick deploy: free VM

```
Internet ──443──▶ [ Azure VM (Ubuntu) ─────────────────────────────┐
                  │  caddy (HTTPS, Let's Encrypt)                    │
                  │    /api/*  ──▶ api  (FastAPI + ML models, :8000) │
                  │    /*      ──▶ web  (Next.js, :3000)             │
                  │  volume appdata: movies.db, model registry       │
                  └──────────────────────────────────────────────────┘
```

**Why this shape:**

- **SQLite needs one machine and a local disk.** A VM gives exactly that, so the app code does not change.
- **Caddy gets HTTPS for free and puts the site and the API on one address** (`https://host` and `https://host/api`), so there is no cross-origin trouble between them.
- **Images are built on the VM,** so no paid container registry is needed.

The cost is that you look after the machine yourself. `deploy/vm-setup.sh` turns on automatic security updates.

**Files:**

- `docker-compose.yml`
- `deploy/Caddyfile`
- `deploy/vm-setup.sh`
- `deploy/.env.prod.example`

### 1. Prepare on your PC

Commit and push this branch, so the VM can clone it:

```powershell
git add -A
```

```powershell
git commit -m "Add VM deployment"
```

```powershell
git push -u origin feat/new-ui
```

Make an SSH key if you don't have one. Press Enter at each prompt to accept the defaults.

```powershell
ssh-keygen -t ed25519
```

### 2. Create the VM in the Azure Portal

1. **Set up a budget alert first.** In [portal.azure.com](https://portal.azure.com), go to **Cost Management → Budgets → Add**. Set the amount to **$1** and add an email alert. If anything stops being free, you hear about it at once.
2. Go to **Virtual machines → Create → Azure virtual machine**:
   - **Resource group:** new, `movie-rec-rg`.
   - **Region:** Central India, or whichever region is nearest you.
   - **Image:** Ubuntu Server 24.04 LTS (x64).
   - **Size:** **B2ats v2** (2 vCPU) or **B1s** (1 vCPU). Both have 1 GiB of RAM and are free for 750 h/month. Look for the *free services eligible* label.
   - **Authentication:** SSH public key. Username `azureuser`. For the key source pick *Use existing public key* and paste the contents of `C:\Users\<you>\.ssh\id_ed25519.pub`.
   - **Inbound ports:** SSH (22), HTTP (80), HTTPS (443).
   - **Availability options:** *No infrastructure redundancy required*. Pinning a zone can hide the free sizes.
   - **Disks tab:** OS disk type **Premium SSD**, size **64 GiB (P6)**. The free account covers two P6 disks, not Standard SSD.
   - **Networking tab:** NIC network security group **Basic**, with ports 22, 80 and 443.
   - Click **Review + create**, then **Create**.
3. Open the new VM:
   - **Public IP:** click the IP address → **Configuration** → set a **DNS name label**, for example `irfanmovies`. Save. Your address becomes `irfanmovies.centralindia.cloudapp.azure.com`.
   - **Lock down SSH:** go to **Networking → the SSH (22) rule** and change **Source** to *My IP address*. Ports 80 and 443 stay open to everyone.

### 3. Set up the VM

Connect from PowerShell. Replace the address with yours.

```powershell
ssh azureuser@irfanmovies.centralindia.cloudapp.azure.com
```

On the VM:

```sh
git clone -b feat/new-ui https://github.com/TechNas12/irfan.git
cd irfan
sudo sh deploy/vm-setup.sh
exit
```

The repository must be public. If it is private, `git clone` asks for a GitHub username and a personal access token.

### 4. Upload the data that is not in git

Run this in PowerShell, from the repo folder on your PC. The database and the trained model are git-ignored, so copy them up. They are about 400 MB in total.

```powershell
scp data/movies.db azureuser@irfanmovies.centralindia.cloudapp.azure.com:~/irfan/data/
```

```powershell
scp -r data/ml_artifacts azureuser@irfanmovies.centralindia.cloudapp.azure.com:~/irfan/data/
```

### 5. Configure and start

SSH in again. The new login picks up the docker group.

```sh
cd irfan
cp deploy/.env.prod.example .env
openssl rand -base64 48      # copy this into SECRET_KEY
nano .env                    # set DOMAIN, CORS_ORIGINS, SECRET_KEY, TMDB_BEARER_TOKEN, ADMIN_BOOTSTRAP_EMAIL
docker compose up -d --build
```

The first build takes about **5–15 minutes**. It is slow because the VM has 1 GiB of RAM and leans on swap. Follow it with:

```sh
docker compose logs -f
```

### 6. Check it works

- Open `https://<your DOMAIN>/api/health`. You should see `"status":"ok"` and `"model_loaded":true`.
- Open `https://<your DOMAIN>`. You should see the site.
- **Admin:** register the account you set as `ADMIN_BOOTSTRAP_EMAIL`, then run `docker compose restart api`. `/admin` now works for that account.
- **Your newest model:** export the active version from your local Admin → Production, then import the zip on the live site. The image itself only carries `data/ml_artifacts`.

Note that FastAPI's interactive docs page (`/api/docs`) is not reachable behind the `/api` prefix. Use them locally.

### 7. Day-to-day

| Task | Command (on the VM, in `~/irfan`) |
|---|---|
| Deploy new code | `git pull && docker compose up -d --build` |
| Logs | `docker compose logs -f api` (or `web`, `caddy`) |
| Restart | `docker compose restart api` |
| Status | `docker compose ps` and `free -h` |
| Back up the DB | `docker compose cp api:/data/movies.db ~/movies-backup.db`, then from your PC: `scp azureuser@<host>:~/movies-backup.db .` (or Admin → Production → backup) |

- **Changed `DOMAIN`?** Rebuild the web image. The API URL is baked in when the image is built.
- **Your data is safe across redeploys.** `movies.db` and the model registry live in the `appdata` Docker volume, and rebuilding images does not touch it.
- **Cost:** the VM is free for 750 h/month for 12 months, which is one VM running all month. Check **Cost Management** weekly. After 12 months it is billed at pay-as-you-go rates.
- **Tear everything down:** delete the resource group `movie-rec-rg` in the Portal. That removes the VM, disk, IP and network.

---

## Alternative: App Service

This project can also run on Azure as **two containers on one App Service plan**:

| Piece | Azure resource | Image | Port |
|---|---|---|---|
| FastAPI backend (`src/api`) | Web App for Containers `<APP>-api` | `movie-api` (built from `Dockerfile`) | 8000 |
| Next.js frontend (`web/`) | Web App for Containers `<APP>-web` | `movie-web` (built from `web/Dockerfile`) | 3000 |
| Images | Azure Container Registry (Basic) | | |
| SQLite database | App Service persistent storage: `/home/data/movies.db` | | |

Rough cost: App Service plan **B1 ≈ $13/month** + Container Registry Basic **≈ $5/month**. Both apps share the one plan.

> **SQLite caveat:** the API keeps its database as a file on App Service's `/home` share. That is fine for a demo or portfolio, but keep the API at **one instance** (no scale-out). If you need more, move to Azure Database for PostgreSQL.

---

## 1. Prerequisites

- An Azure subscription (the free account works).
- [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) installed. On Windows:

  ```powershell
  winget install -e --id Microsoft.AzureCLI
  ```

- Docker is **not** required locally: images are built in Azure with `az acr build`.
- The trained ML artifacts (`data/ml_artifacts/*.pkl`) and a seed database (`data/movies.db`) must exist locally. They are git-ignored but get uploaded with the build context. Run the pipeline/training first if they are missing.

Sign in:

```powershell
az login
```

## 2. Choose names

Run these in PowerShell (the rest of the guide reuses them). `APP` and `ACR` must be globally unique, lowercase, letters/numbers only for `ACR`.

```powershell
$RG  = "movie-rec-rg"
$LOC = "centralindia"          # or eastus, westeurope, ...
$ACR = "movierecacr$(Get-Random -Maximum 9999)"
$APP = "movierec$(Get-Random -Maximum 9999)"
$PLAN = "$APP-plan"
$API_URL = "https://$APP-api.azurewebsites.net"
$WEB_URL = "https://$APP-web.azurewebsites.net"
```

## 3. Resource group and container registry

```powershell
az group create --name $RG --location $LOC
```

```powershell
az acr create --resource-group $RG --name $ACR --sku Basic
```

## 4. Build both images in Azure

Run from the repository root (`irfan/`).

```powershell
az acr build --registry $ACR --image movie-api:latest .
```

The web image needs the API's public URL at **build time** (it is baked into the browser bundle):

```powershell
az acr build --registry $ACR --image movie-web:latest --build-arg NEXT_PUBLIC_API_URL=$API_URL ./web
```

## 5. App Service plan and the two web apps

```powershell
az appservice plan create --resource-group $RG --name $PLAN --is-linux --sku B1
```

```powershell
az webapp create --resource-group $RG --plan $PLAN --name "$APP-api" --deployment-container-image-name "$ACR.azurecr.io/movie-api:latest" --assign-identity [system]
```

```powershell
az webapp create --resource-group $RG --plan $PLAN --name "$APP-web" --deployment-container-image-name "$ACR.azurecr.io/movie-web:latest" --assign-identity [system]
```

### Let the apps pull from the registry (managed identity, no passwords)

```powershell
$ACR_ID = az acr show --name $ACR --query id -o tsv
foreach ($name in "$APP-api", "$APP-web") {
  $principal = az webapp identity show --resource-group $RG --name $name --query principalId -o tsv
  az role assignment create --assignee $principal --scope $ACR_ID --role AcrPull
  az resource update --resource-group $RG --name "$name/config/web" --resource-type "Microsoft.Web/sites/config" --set properties.acrUseManagedIdentityCreds=true
}
```

## 6. App settings (environment variables)

Generate a strong JWT secret:

```powershell
$SECRET = [Convert]::ToBase64String((1..48 | ForEach-Object { Get-Random -Maximum 256 }))
```

API settings — replace `<your TMDB token>` with the value from your local `.env`:

```powershell
az webapp config appsettings set --resource-group $RG --name "$APP-api" --settings WEBSITES_PORT=8000 WEBSITES_ENABLE_APP_SERVICE_STORAGE=true DATABASE_PATH=/home/data/movies.db CORS_ORIGINS=$WEB_URL SECRET_KEY=$SECRET TMDB_BEARER_TOKEN="<your TMDB token>" WEBSITES_CONTAINER_START_TIME_LIMIT=600
```

Web settings:

```powershell
az webapp config appsettings set --resource-group $RG --name "$APP-web" --settings WEBSITES_PORT=3000
```

What these do:

- `WEBSITES_ENABLE_APP_SERVICE_STORAGE=true` mounts persistent storage at `/home`. On first start the container copies the seed DB from the image to `DATABASE_PATH` (`deploy/api-entrypoint.sh`); after that it is never overwritten, so sign-ups and ratings survive restarts and redeploys.
- `CORS_ORIGINS` restricts the API to your frontend (comma-separate several origins).
- `SECRET_KEY` signs login tokens (`src/api/auth.py`). Never leave the default.
- `WEBSITES_CONTAINER_START_TIME_LIMIT` gives the API time to load the ML artifacts.

### Admin console (`/admin`)

```powershell
az webapp config appsettings set --resource-group $RG --name "$APP-api" --settings ARTIFACTS_ROOT=/home/data/ml_artifacts BACKUP_DIR=/home/data/backups ADMIN_BOOTSTRAP_EMAIL="<your account email>"
```

- `ARTIFACTS_ROOT` is the model registry: every trained or imported version, plus `active.json` naming the live one. Keep it on `/home` so versions survive restarts. On first start the model built into the image is imported as `v0-baseline`.
- `BACKUP_DIR` holds the database snapshots taken from Admin → Production.
- `ADMIN_BOOTSTRAP_EMAIL`: register that account in the app, then restart the API. It becomes admin only while no admin exists. Grant further admins from Admin → Access.
- Promoting a version in Admin → Production swaps the model in memory, so there is no restart or redeploy. The API must stay at a single worker (it already is, because of SQLite).
- Training in the cloud needs the `train` dependency group (sentence-transformers / PyTorch) in the API image and more memory than B1 has. The current image leaves that group out, so training there fails with a clear message. Until the image changes, train locally (`/admin` on your machine, or `uv run python run_train.py --no-activate`), export the version zip, and upload it in Admin → Production → Import.
- Ingestion and the studio/crew backfill only need `TMDB_BEARER_TOKEN`. Ratings sync needs the MovieLens files at `MOVIELENS_DIR` (default `ml-32m`); without them it is skipped.

Keep both apps warm (B1 and above):

```powershell
az webapp config set --resource-group $RG --name "$APP-api" --always-on true
```

```powershell
az webapp config set --resource-group $RG --name "$APP-web" --always-on true
```

## 7. Check it works

```powershell
az webapp restart --resource-group $RG --name "$APP-api"
```

```powershell
curl.exe "$API_URL/health"
```

Expect `"status":"ok"`, `"model_loaded":true` and a movie count. The first start can take a couple of minutes.

Then open the site:

```powershell
start $WEB_URL
```

Logs, if something is off:

```powershell
az webapp log config --resource-group $RG --name "$APP-api" --docker-container-logging filesystem
```

```powershell
az webapp log tail --resource-group $RG --name "$APP-api"
```

## 8. Redeploying after changes

Rebuild the image(s) that changed, then restart that app:

```powershell
az acr build --registry $ACR --image movie-api:latest .
```

```powershell
az webapp restart --resource-group $RG --name "$APP-api"
```

For the frontend, rebuild with the same `--build-arg NEXT_PUBLIC_API_URL=$API_URL ./web` and restart `"$APP-web"`.

Retrained the model? The `data/ml_artifacts/` files are baked into the API image, so just rebuild it. The live database in `/home/data` is **not** replaced. To deliberately reset it to your local `data/movies.db`, delete it first via the Kudu console (`https://<APP>-api.scm.azurewebsites.net` → Debug console → `/home/data`) and restart.

## 9. Optional extras

- **Custom domain + free TLS:** `az webapp config hostname add` then `az webapp config ssl create` (App Service managed certificate). Update `CORS_ORIGINS` and rebuild the web image if the API's URL changes.
- **Backups:** download `/home/data/movies.db` from the Kudu console now and then.
- **Tear everything down** (stops all billing):

  ```powershell
  az group delete --name $RG --yes
  ```

## Local check with Docker (optional)

If you have Docker Desktop:

```powershell
docker build -t movie-api .
docker run --rm -p 8000:8000 -e DATABASE_PATH=/data/movies.db -v movie-db:/data movie-api
```

```powershell
docker build -t movie-web --build-arg NEXT_PUBLIC_API_URL=http://localhost:8000 ./web
docker run --rm -p 3000:3000 movie-web
```

## Files involved

- `Dockerfile`, `.dockerignore`, `deploy/api-entrypoint.sh` — API image.
- `web/Dockerfile`, `web/.dockerignore`, `web/next.config.ts` (`output: "standalone"`) — web image.
- `config/settings.py` — `DATABASE_PATH` env var; `src/api/main.py` — `CORS_ORIGINS` env var.
- `pyproject.toml` — `sentence-transformers` lives in the `train` group, so the API image does not install PyTorch. Locally `uv sync` still installs it (it is a default group).
