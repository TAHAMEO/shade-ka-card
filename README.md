# Kainat & Areeb — Barat Invitation

An interactive wedding invitation in one self-contained file: `index.html`
(fonts, artwork, music and animation are all inside it). It opens in any
phone or desktop browser.

## Sharing

- Host `index.html` on any static host (for example Netlify Drop or GitHub
  Pages) and send the link on WhatsApp. Put `og.jpg` next to it so the link
  preview shows the card.
- Personalised links: add `?to=Name`, e.g. `…/?to=Gill%20Family`. The card
  then greets "Dear Gill Family", and so does the RSVP section.

## Editing

- Event data used by the countdown, calendar, venue and RSVP list is in
  `CONFIG` at the top of `src/app.js`. The visible card text is in
  `src/template.html`.
- Rebuild (Python 3 with Pillow and NumPy): `python3 -I src/tools/build.py`,
  which writes `index.html`.
- Once the page has a public address, rebuild with an absolute preview URL:
  `OG_IMAGE_URL=https://<your-site>/og.jpg python3 -I src/tools/build.py`.

## Layout

- `src/template.html`, `src/style.css`, `src/app.js`: the page source
- `src/assets/`: the original card, the artwork with its text removed, the
  Bismillah mask and the subset fonts
- `src/tools/prep_card.py`: makes the text-free artwork and the Bismillah mask
  from the original card
- `src/tools/subset_fonts.py`: makes the font subsets

The music is Pachelbel's Canon in D (public domain), synthesised in the
browser, so the page needs no audio files.
