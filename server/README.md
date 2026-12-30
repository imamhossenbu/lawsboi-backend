# The server's deploy

| File | What |
| --- | --- |
| `lawsboi-deploy` | `/usr/local/bin/lawsboi-deploy` on the VPS, what every push to `main` of the three repos runs |
| `install` | Puts it there, with the nginx files it switches |
| `test-deploy` | Tests it on the server in a folder and on ports of its own, with requests running all through |

Each app has two ports (reader 3000/3010, admin 3001/3011, API 4000/4010) and runs on one. A deploy starts the new
release on the free one, waits until it answers, points nginx at it (`/etc/nginx/conf.d/lawsboi-upstream-<name>.conf`)
and stops the old one 30 seconds later. Nobody meets a stopped site, and a release that doesn't start never gets a reader.

**Changing the script:** edit it here, then on the server: `bash test-deploy`, and `bash install live`.

**The first time,** deploy the reader before the API: the reader used to call the API on port 4000 directly and now goes
through nginx (127.0.0.1:4080), which follows the API from port to port. The script refuses the API until then.

**Going back a release:** start the older folder of `/srv/apps/<app>/releases` on the free port with pm2 as the script
does, set that port in the upstream file, and `nginx -t && nginx -s reload`; or revert the commit and push.

**Undoing the whole thing:** `install` prints its backup folder: the nginx site, `conf.d`, the old script and the reader's env.
