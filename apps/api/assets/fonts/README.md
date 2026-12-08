# Polices des documents PDF

Fichiers GÉNÉRÉS par `scripts/fetch-pdf-fonts.mjs` — ne pas modifier à la main.

    pnpm --filter @teranga/api fonts:fetch

pdfkit ne lit ni le woff2 ni le SVG : ces TTF sont une copie distincte
de celle du site. Google Sans, la police du site, ne sert plus ici
qu'aux sous-titres des vidéos de démonstration d'APIX Academy.

Tinos tient la place de Times New Roman, que sa licence interdit de
versionner : mêmes chasses, licence OFL (fichiers `*-OFL.txt`). La police
d'origine se dépose à la racine de `assets/` (cf. `assets/README.md`).

Allura, une écriture manuscrite (OFL), trace les paraphes des
signataires des fiches d'évaluation.

Raleway, Anton et Exo (OFL) sont les polices de la charte de l'APIX,
celles des documents de la DCH : le texte, les titres, le pied de page.
