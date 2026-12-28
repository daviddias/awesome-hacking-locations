## Contribute 🌟

This is a community-curated list. Please submit your PR with the spots you know and love for hacking!

Q: What makes a hacking spot awesome?

> A place where you would go and take your friends to go hacking with, power and wifi are a plus, having coffee and snacks is a bonus. We are excluding, for now, places that require a subscription or membership of some kind (unless that membership can be done at the moment of the visit and it doesn't require a long-term commitment).

## Edit the catalog

All spots live in [`data/catalog.json`](data/catalog.json). The README and the website are both generated from that file, so make your changes there.

Add a new object to the `locations` array, or edit an existing one.

```json
{
  "country": "COUNTRY",
  "city": "CITY",
  "name": "NAME OF THE AWESOME HACKING SPOT",
  "link": "https://example.com",
  "wifi": true,
  "power": false,
  "notes": "SMALL DESCRIPTION OF THE AWESOME HACKING SPOT AND WHY IT IS SO AWESOME :D",
  "address": "ADDRESS",
  "map": "https://maps.app.goo.gl/...",
  "hours": "OPEN HOURS",
  "climatization": "❄️/♨️"
}
```

### Fields

| Field | Required | Value |
| --- | --- | --- |
| `country` | yes | Country name. Reuse the spelling already in the catalog when it exists. |
| `city` | yes | City name. Reuse the spelling already in the catalog when it exists. |
| `name` | yes | Name of the spot. |
| `link` | yes | Webpage URL, or `null` if there is none. |
| `wifi` | yes | `true`, `false`, `null` (unknown), or a short description such as `"open"`. |
| `power` | yes | `true`, `false`, `null` (unknown), or a short description such as `"Some"`. |
| `notes` | yes | A short, personal review of the spot. Markdown links and lists work. |
| `address` | no | Street address. |
| `map` | no | Map URL for the address. |
| `coordinates` | no | Position on the website map, for example `{ "lat": 48.20943, "lng": 16.35613 }`. Add `"approximate": true` when it only marks the city. Not shown in the README. |
| `hours` | no | Opening hours. |
| `climatization` | no | `true`, `false`, `null`, or a description such as `"❄️/♨️"`. |
| `amenities` | no | Extra features, for example `{ "Coffee": true }`. |
| `details` | no | Additional tips shown below the spot's information. |
| `links` | no | Extra links, for example `[{ "label": "Wikipedia", "url": "https://..." }]`. |
| `images` | no | Images such as speed test results, for example `[{ "url": "https://...", "alt": "Speedtest" }]`. |
| `branches` | no | Other addresses of the same spot, each with its own `wifi`, `power`, `address`, `map` and `hours`. |

URLs must start with `http://` or `https://`.

You can leave `coordinates` out. After your pull request is merged, GitHub Actions looks up any spot that has none from its address, or from its city as an approximate fallback, and saves the result in `data/catalog.json`. To do this yourself, run `npm run geocode`.

New countries and cities are picked up automatically from your location. The `countries` array holds each country's flag, the order of its cities, optional `region` groupings, and `notes` about a country or city. If you add the first spot to a city whose notes say it has no spots, update or remove those notes.

## README and website updates

You only need to edit `data/catalog.json`. Leave `README.md` alone: GitHub Actions regenerates it automatically after your pull request is merged into `master`, and then updates the website.

A check on every pull request confirms that the catalog is valid and that the README can be generated from it.

If you have Node.js installed, you can run the same check locally with `npm run validate`. To preview the website, run `npm run site` and serve `dist/` with a local web server, for example `python3 -m http.server -d dist 8000`, then open http://localhost:8000. The map tiles need the site to be served this way.

Q: How can you provide a good contribution?

1. Add more information to an existing hacking location.
2. Submit a new location:
   - Detail the spot information. Make it personal, adding a small review of the spot
   - Add information about existing Wi-Fi, climatization
3. Open a Pull Request
