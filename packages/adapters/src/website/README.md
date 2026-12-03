# Website inquiry webhook

`POST /api/ingest/website` creates (or dedupes into) a project, a contact and an activity, then scores it. Disabled unless `WEBSITE_WEBHOOK_SECRET` is set.

Body (JSON): `name`, `email` (required), `company`, `phone`, `projectName`, `city`, `state` (2 letters), `bidDate` (YYYY-MM-DD), `estSqFt` (number), `message`.

Signature: HMAC-SHA256 of the **raw body** with the shared secret, header `x-groundwork-signature: sha256=<hex>`.

```bash
SECRET=... 
BODY='{"name":"Pat Doe","email":"pat@contractor.example","company":"Doe Marine","projectName":"Canal bank repair","state":"LA","message":"Need pricing for 25,000 sf"}'
SIG="sha256=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SECRET" | sed 's/^.* //')"
curl -sS -X POST http://localhost:3000/api/ingest/website \
  -H "content-type: application/json" -H "x-groundwork-signature: $SIG" --data "$BODY"
```

If the website is controlled by the parent company, the fallback is parsing info-box emails with the mail adapter.
