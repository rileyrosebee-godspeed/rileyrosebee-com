# rileyrosebee.com

Plain HTML and CSS, small scripts for colors and the phone line, no build step, no third-party requests.
The page is black on white by default. The paint palette offers sun, moon and "make your own".
Sun and moon work without JavaScript. `theme.js` adds custom colors and remembers the choice on the visitor's device.
It sends nothing anywhere. Pairs with contrast below 3:1 are not applied, so the page cannot be made unreadable.

**When you change `styles.css` or `theme.js`,** raise its `?v=` number in both `index.html` and `404.html`.
Browsers keep the old stylesheet for hours, so without this step visitors can see a broken page.

## Phone number

The home page contact section shows a phone line. The delivered HTML has no phone number and no call link.
`/contact.js`, loaded only on the home page, assembles the number from character codes after the first
pointer, touch, key or scroll event. Without JavaScript, visitors get an email link instead.

This deters automated harvesting. It does not stop a determined person who reads the script, or a bot that runs
JavaScript and interacts with the page. A scroll can also come from the browser itself, for example when someone
opens `/#contact` directly. Nothing about who sees the number is logged, stored or sent.

**To change it,** edit the `parts` arrays in `contact.js`. Each entry is the character code of one digit
(48 for zero through 57 for nine), ten digits in all, without the country code. Do not type the number in plain text
anywhere in this repository, including comments and commit messages. This repository and its history are public.
Browsers can keep `contact.js` for four hours on the live site, even with the rule in `_headers`. After changing it,
add or raise a `?v=` number on its script tag in `index.html` (for example `/contact.js?v=2`).

## Whiteboard

`/whiteboard/` is a drawing page: pencil, brush, marker, spray can, eraser, fill bucket, shapes, text, color picker
and 39 original stickers in `whiteboard/stickers/`. Drawings stay on the visitor's device.
The drawing is one fixed 2400 x 1500 bitmap, so resizing never loses work. At least 60 steps can be undone.
`whiteboard/board.js` is the page's one script, loaded with `defer`. The shared header also loads `theme.js`.
The home page never loads `board.js`.

**CSP note:** the security headers are unchanged. No inline script or style, and no `unsafe-inline` or `unsafe-eval`.
Stickers are same-origin SVG files, so `img-src 'self'` covers them. No `data:` or `blob:` source was added.
Saving uses a temporary `blob:` download link, which needs no policy change. Sticker files must not use
`<style>` or `style=`. A browser cannot attach files to an email, so visitors save the picture and attach it.
When you change `board.js`, raise `board.js?v=3` in `whiteboard/index.html`. When you change a sticker,
raise `.svg?v=1` in `board.js`.

## Library

`/library/` lists books with their covers.

**Covers** are self-hosted in `library/covers/`, resized to 300 pixels wide with photo data removed.
Sources: Open Library (eight books), Penguin Random House (The Technological Republic) and Ed Seykota's own site
(Govopoly). Cover art belongs to its publishers and authors. It is shown only to identify each book, and no
permission has been obtained. Remove a cover promptly if its owner asks. Never use images taken from Amazon.

### Amazon affiliate tag

    AMAZON_TAG = rileyrosebe0f-20

This is the one place the tag is defined. Every link in `library/index.html` ends with `&amp;tag=` and this value.
To change it, run this from the project folder, with the new tag in place of `NEWTAG-20`, then update the line above:

    sed -i '' 's/tag=rileyrosebe0f-20"/tag=NEWTAG-20"/g' library/index.html

* **Disclosure:** "As an Amazon Associate I earn from qualifying purchases." appears once, at the bottom of `/library/`. It stays for as long as any tagged
  link exists. If you remove the tag, remove the sentence too.
* **Amazon's rule for new accounts:** Associates must make a minimum number of qualifying sales within 180 days of
  approval, or Amazon closes the account. Check the current terms in Associates Central.
* Every affiliate link keeps `rel="sponsored nofollow noopener"` and `target="_blank"`. No shorteners, redirects,
  extra tracking parameters, Amazon logos, Amazon images, prices, ratings or price claims.
* Affiliate links belong on `/library/` only.

## Handwriting

Headings, the wordmark and "box." use Shadows Into Light Two by Kimberly Geswein, self-hosted under the SIL Open Font License (`fonts/OFL.txt`).

## Troubleshooting

**The console shows a blocked script from `static.cloudflareinsights.com`.**
Cloudflare Web Analytics is adding it. The security policy blocks it, so it collects nothing.
`_headers` sends `no-transform` on the home page, which stops Cloudflare from editing that page.
To remove it at the source, turn Web Analytics off in Cloudflare.

**A browser shows `ERR_QUIC_PROTOCOL_ERROR`.**

1. Hard refresh with Command+Shift+R.
2. If it persists, open `chrome://net-internals/#sockets` in Chrome, click **Flush socket pools**, and retry.

HTTP/3 (QUIC) is intentionally disabled for this site in Cloudflare (**Speed > Settings > Protocol Optimization**).
Chrome showed this error on `https://rileyrosebee.com/` while the server answered normally over HTTP/2.
QUIC is the transport under HTTP/3, so turning HTTP/3 off keeps browsers on HTTP/2. Leave it off.
The `.pages.dev` address is Cloudflare's own domain and may still offer HTTP/3.
Open `index.html` to view it.

The home page, in order: hero with a link to Marble Institute of Technology, five areas of expertise (financial
markets, behavioral economics, innovation and data analysis, aviation and electrification, AI training and
communications), who I work with, track record, kind words, about and contact.

| File | Purpose |
| --- | --- |
| `index.html`, `styles.css` | The site |
| `404.html` | Missing pages. It uses root paths, so it is styled only when served by a web server. |
| `favicon.svg`, `og-image.png` | Browser tab icon and social share image |
| `theme.js` | Custom colors and the saved choice |
| `fonts/` | The handwriting font and its licence |
| `robots.txt`, `sitemap.xml` | Search engines |
| `_headers` | Security headers, read by Cloudflare Pages |

Everything in this folder is published, including this file. Keep private notes elsewhere.

Every step below is marked **Only Riley** or **Anyone**. Account steps need your own sign-in.
Dashboard labels change from time to time. If one differs, look for the closest match.

## Step 0. Add the contact address (Only Riley)

`index.html` holds the placeholder `rileyrosebee@gmail.com` in three places: two links and one button label.
Do not publish until it is replaced. In Terminal, change `you@example.com` to your address, then run:

```
cd ~/rileyrosebee.com
sed -i '' 's/rileyrosebee@gmail.com/you@example.com/g' index.html
grep -c rileyrosebee@gmail.com index.html
git commit -am "Add contact address"
```

The `grep` line must print `0`. Then open `index.html` and click both email buttons.

## Step 1. Push to a new GitHub repository (Only Riley)

1. Go to https://github.com/new and sign in.
2. Repository name: `rileyrosebee.com`. Choose **Private** or **Public**.
3. Leave "Add a README", ".gitignore" and "license" off. Click **Create repository**.
4. In Terminal, replacing `YOUR_GITHUB_USERNAME`:

```
cd ~/rileyrosebee.com
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/rileyrosebee.com.git
git push -u origin main
```

5. Reload the repository page. You should see `index.html`.

## Step 2. Create the Cloudflare Pages project (Only Riley)

1. Sign in at https://dash.cloudflare.com.
2. Open **Workers & Pages**. Click **Create application**.
3. Choose **Pages** (it may appear as a tab or a "Looking to deploy Pages?" link).
4. Click **Import an existing Git repository**. Connect GitHub and allow access to `rileyrosebee.com`.
5. Select the repository and click **Begin setup**.
6. Project name: `rileyrosebee`. Production branch: `main`.
7. Framework preset: **None**. Build command: leave empty. Build output directory: `/`.
8. Click **Save and Deploy**. Open the `.pages.dev` address it gives you and check the page.

Every later `git push` to `main` deploys automatically.

## Step 3. Add rileyrosebee.com as the custom domain (Only Riley)

A bare domain needs its nameservers on Cloudflare first. Do Step 4 for `rileyrosebee.com`, then return here.

1. Open **Workers & Pages**, then your project, then **Custom domains**.
2. Click **Set up a custom domain**. Enter `rileyrosebee.com`. Click **Continue**.
3. Confirm the DNS record. If Cloudflare reports a conflicting record, go to the domain's **DNS > Records**,
   delete the old GoDaddy parking `A` or `CNAME` record for `@`, and try again.
4. Click **Activate domain**. Wait for the status **Active**.

Do not add `www` here. Step 5 redirects it.

## Step 4. Move the nameservers from GoDaddy to Cloudflare (Only Riley)

Do this for `rileyrosebee.com`, `rileyrosebee.co` and `rileyrosebee.us`, one at a time.

**Before you start:** if any of these domains receives email or runs another service, write down
its records at GoDaddy (**MX**, **TXT**, **CNAME**, **A**). Changing nameservers moves all DNS.
A missing record can stop mail.

1. At GoDaddy, open **My Products**, select the domain, and open **DNS**.
2. Open the **DNSSEC** tab. If DNSSEC is on, turn it off, then wait at least 24 hours.
3. In Cloudflare, click **Add a domain** (or **Onboard a domain**). Enter the domain. Choose the **Free** plan.
4. Compare the records Cloudflare found with your GoDaddy list. Add anything missing.
   Set mail records to **DNS only**. Continue.
5. Copy the two Cloudflare nameservers shown.
6. At GoDaddy, open the domain's **DNS > Nameservers**. Click **Change Nameservers**.
7. Choose **I'll use my own nameservers**. Enter exactly those two. Remove any others. Save and confirm.
8. In Cloudflare, wait for the domain to show **Active**. This is often under an hour and can take 24 to 48 hours.

Each domain may get a different pair of nameservers. Copy the pair shown for that domain.

## Step 5. Redirect www, .co and .us to https://rileyrosebee.com (Only Riley)

A redirect runs only on a **Proxied** DNS record (orange cloud). `192.0.2.1` is a placeholder address.

### 5a. DNS records

| Zone | Type | Name | Value | Proxy |
| --- | --- | --- | --- | --- |
| rileyrosebee.com | A | `www` | `192.0.2.1` | Proxied |
| rileyrosebee.co | A | `@` | `192.0.2.1` | Proxied |
| rileyrosebee.co | A | `www` | `192.0.2.1` | Proxied |
| rileyrosebee.us | A | `@` | `192.0.2.1` | Proxied |
| rileyrosebee.us | A | `www` | `192.0.2.1` | Proxied |

In each zone, open **DNS > Records**. First delete any other `A`, `AAAA` or `CNAME` record for the
names in the table. Leave `MX` and `TXT` records alone. Then add the rows above.
Do not change the `@` record in `rileyrosebee.com`. Step 3 created it.

### 5b. Redirect rules

Create one rule in each of the three zones: open the zone, then **Rules > Overview**
(or **Rules > Redirect Rules**), then **Create rule > Redirect Rule**.

* **Rule name:** `Redirect to rileyrosebee.com`
* **If incoming requests match:**
  * In `rileyrosebee.com`: **Custom filter expression**. Field **Hostname**, operator **equals**,
    value `www.rileyrosebee.com`. Do not choose "All incoming requests" here. It would loop.
  * In `rileyrosebee.co` and `rileyrosebee.us`: **All incoming requests**.
* **Then, URL redirect:**
  * Type: **Dynamic**
  * Expression: `concat("https://rileyrosebee.com", http.request.uri.path)`
  * Status code: **301**
  * **Preserve query string:** on

Click **Deploy**.

## Step 6. Confirm HTTPS and settings (Only Riley to change settings; Anyone can test)

In **each of the three zones**:

1. **SSL/TLS > Edge Certificates**: the Universal certificate shows **Active**.
2. On the same page, turn **Always Use HTTPS** on.

In the `rileyrosebee.com` zone, keep the page exactly as written:

3. Turn **Email Address Obfuscation** off (**Security > Settings**, or **Scrape Shield**).
   When on, it rewrites the email links and adds JavaScript.
4. Keep **Rocket Loader** off (**Speed** settings).
5. Do not enable **Web Analytics**, including in the Pages project settings. It adds a third-party script.

`_headers` sends HSTS with `includeSubDomains`. Every subdomain of `rileyrosebee.com` must then work over HTTPS.

Test in Terminal:

```
curl -sI https://rileyrosebee.com/
curl -sI "http://www.rileyrosebee.com/a/b?x=1"
curl -sI "https://rileyrosebee.co/a/b?x=1"
curl -sI "https://www.rileyrosebee.us/a/b?x=1"
```

* The first shows `200` plus `content-security-policy` and `strict-transport-security`.
* The others end at `https://rileyrosebee.com/a/b?x=1` through `301` redirects. An `http` request may
  take two hops. To follow them, use `curl -sIL`. The final `404` is expected for that made-up path.

Finally, open the site on your phone. Click every link once, including the email button.
