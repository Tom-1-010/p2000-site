# Meldkamer Ambulancezorg

Speelbare oefenmeldkamer voor ambulance-inzetten in Nederland. Je neemt 112-meldingen aan, bepaalt de urgentie, stuurt ambulances uit en volgt de eenheden op een kaart.

Alle meldingen, namen en locatiedetails zijn fictief. Er worden geen echte patiëntgegevens gebruikt.

## Wat je doet

- Meldingen aannemen en prioriteren (A0, A1, A2, B)
- Het juiste aantal en type ambulances kiezen
- Bestemming en route laten lopen via de kaart
- Meerdere incidenten tegelijk beheren
- Status van eenheden volgen: beschikbaar, aanvang rit, ter plaatse, vervoer, op post

Voertuigen bestuur je niet. De ambulances rijden zelf nadat jij ze hebt uitgegeven.

## Lokaal starten

```bash
python3 -m http.server 3000
```

Open daarna `http://localhost:3000`.

## Bestanden

- `index.html` — meldtafelscherm
- `styles.css` — lay-out voor desktop en smalle schermen
- `js/data.js` — fictieve plaatsen, posten, ziekenhuizen en meldingen
- `js/map.js` — kaart van Nederland
- `js/sim.js` — meldingen, uitgifte en eenheidsstatus
- `js/app.js` — bediening van de meldtafel
