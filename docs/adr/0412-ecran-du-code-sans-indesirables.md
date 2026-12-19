# ADR-0412 : L'écran du code ne renvoie plus aux courriers indésirables

**Statut** : acceptée · 2026-12-17

## Contexte

Sous le champ du code de connexion, une note disait : « Le code peut
mettre quelques minutes à arriver. Regardez aussi dans vos courriers
indésirables. » Avec des courriels légers et la règle de flux de l'Exchange
de l'APIX (ADR-0410), le code arrive dans la boîte de réception : la
seconde phrase n'a plus lieu d'être, et elle laissait croire que la
plateforme écrit des courriels qui finissent en indésirables.

## Décision

La note dit seulement : « Le code peut mettre quelques minutes à
arriver. »

## Conséquences

- Une personne dont le code tarde le redemande, comme avant.
- Si la règle de l'Exchange manque, un code peut encore finir en courrier
  indésirable : la DSI la pose avant l'ouverture de la campagne.
