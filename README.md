# speedtest

A one-page speed test of a connection: download, upload, 300 small files (scripts, images,
styles — like a page's assets) and request latency. No dependencies, no build step.

Made to measure [virunx](https://github.com/Vishota/virunx) tunnels from another device. In a
tunnel the page says whether the traffic goes direct (p2p) or through the relay, and it gives a
log to copy for the developer.

## Run

```
node server.mjs 8080
```

Open <http://127.0.0.1:8080/>. Behind a tunnel: `npx virunx -p 8080 -s myspeed`, then open the
link on another device.

## What it measures

- **Latency** — 20 small requests in a row: the median and the 95th percentile.
- **Small files** — 300 generated files (180 scripts, 90 images, 30 stylesheets, about 2.9 MB)
  fetched 12 at a time, as a browser loads a page.
- **Download** — the server streams incompressible bytes for 5 seconds. With a tunnel of
  client 0.5.2+ the body of this one answer goes over every connection at once, so the
  speed is that of all of them together; the log line `spread` shows the share of each.
- **Four files at once** — four such downloads in parallel, as a page with several heavy
  files; the number is their sum. A tunnel opens several connections to the owner's machine,
  so this shows what they give together.
- **Upload** — POSTs of 1–32 MB for about 5 seconds, the size adapting to the link. Every request
  is checked: the server answers with the number of bytes it received, and a body that did not
  arrive whole is shown in red.

- **Control** — the same download, four downloads and upload over plain HTTPS to the nearest
  Cloudflare edge (`speed.cloudflare.com`), without the tunnel: what the network itself can do,
  next to what the tunnel does. The log ends with the ratios of the two.

Nothing is cached: every measured answer carries `cache-control: no-store`.

## The log

Under the cards. One line per test (the tunnel's and the control's), plus the path — `direct (p2p)`, `RELAY` or `NO TUNNEL` —
read from the tunnel's connector (`window.virunx`) when there is one, the browser and the
network estimate. The button copies it; without the clipboard the text is selected instead.
With a 0.5.2+ tunnel the line `spread` shows the share of each connection in the answers
that went over all of them at once, and `repeats` — the share of the frames the page got
again: a frame it already had, or one of an answer that is already over.

`server.mjs` prints one line per request to stdout.

## Files

```
server.mjs         the server and the endpoints the page measures with
public/index.html  the page: markup, styles and the measurements
```
