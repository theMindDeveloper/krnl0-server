# Show your day in another app (Views API)

Other apps and screens can read your day from your KRNL0 server: an e-ink screen's backend such as Terminus, a friend's own screen backend, Home Assistant, a script. They read **views**: today's plans, events, timer and habits (`today`), the week (`week`), or only the timer (`timer`). They can never change anything, and they never see notes, links, files or other boards.

KRNL0 has no screen code of its own: the other app fetches a view and draws it its own way (Decision S14).

## 1. Turn it on

On the server:

```
krnl0 config set viewsApi on
```

Then restart the server (Docker: `docker compose restart`; Linux: `systemctl restart krnl0`).

## 2. Make a key

In the KRNL0 app: **Settings › Connected services › New key**. Name it after the screen ("Hall screen"), tick what it may read, and press **Make the key**. Copy the key and the address: the key is shown only this once.

Or on the server: `krnl0 keys add "Hall screen" --views today`. Or in the app's terminal: `krnl service-key add "Hall screen" --views today`.

A key can be deleted any time (Settings, `krnl0 keys remove <id>`, `krnl service-key remove <id>`); the app using it stops getting data at once.

## 3. Let the other app trust your server

The other app fetches over HTTPS, so it must trust your server's certificate. Pick one:

- **Your own domain** (the compose file's `domain` profile): a public certificate every app already trusts. Best when the other app runs elsewhere.
- **`files` mode** with a certificate the other machine trusts, e.g. `tailscale cert` when both are on your tailnet. See `krnl0 help certificates`.
- **Your server's own certificate**: download `https://<server>/ca.crt` and add it to the trusted certificates of the machine or container the other app runs in.

Without one of these the other app's request fails; Terminus says "Unable to secure connection".

## 4. Connect it

### Terminus

1. **Extensions › New**, kind **Poll**.
2. In its exchange, set the URL to the address you copied, e.g. `https://krnl0.example.com:8443/api/v1/views/today`.
3. Set the headers to `{"authorization": "Bearer k0v_…"}` with your key.
4. Choose how often it fetches (every 5 to 15 minutes is plenty for an e-ink screen).
5. Paste a template. The view's fields are under `source_1`. A small start:

```liquid
{% assign k = source_1 %}
<div class="layout layout--col">
  <div class="title">{{ k.date.label }}</div>
  {% for p in k.plans limit: 6 %}
    <div>{% if p.time %}{{ p.time }}{% elsif p.flag == "overdue" %}late{% else %}–{% endif %} {{ p.text }}</div>
  {% endfor %}
  {% if k.agenda.size > 0 %}<div>Next: {{ k.agenda[0].startLabel }} {{ k.agenda[0].title }}</div>{% endif %}
  {% if k.timer.status == "focus" %}<div>Focus: {{ k.timer.label }} until {{ k.timer.endsLabel }}</div>{% endif %}
</div>
```

Designed KRNL0 templates come later, in their own repository.

### TRMNL's own service

A private plugin with the **Polling** strategy: the address as the polling URL, `authorization: Bearer k0v_…` as a polling header. The view's fields are at the root of the template's variables (`{{ date.label }}`, `{% for p in plans %}`). **Note:** with TRMNL's service, the key and your day pass through TRMNL's servers, and your KRNL0 server must be reachable from the internet. With Terminus everything stays on your own machines.

### Your own backend or a script

```
curl -H "Authorization: Bearer k0v_…" https://<server>/api/v1/views/today
```

- Send `If-None-Match` with the last `ETag`: an unchanged view answers 304 with no body.
- `nextChangeAt` says when the view changes by itself (a timer ends, an event starts, midnight): wake then instead of polling.
- For changes as they happen, open the WebSocket `wss://<server>/api/v1/sync` with the same header, send `{"type":"hello","protocol":1,"client":"service"}`, and fetch the view again on each `{"type":"change","kind":"view",…}`.
- At most 240 requests per key per 15 minutes.

The full shape of every view: [protocol.md](../architecture/protocol.md#views-api--for-other-services-decision-s14).
