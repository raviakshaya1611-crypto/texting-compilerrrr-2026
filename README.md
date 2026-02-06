# texting-compilerrrr-2026

A cute red moon + sun themed texting compiler demo with end-to-end encryption in the browser.

## Run locally

```bash
python3 -m http.server 8080
```

Open `http://localhost:8080` in your browser.

## Notes
- Set a room name + passphrase to derive a shared AES-GCM key.
- Messages and media are encrypted before being stored in local storage.
- Multiple tabs stay in sync using storage events.
