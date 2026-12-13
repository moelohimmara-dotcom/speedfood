# Inventaire des interfaces

130 pages web dans le code. 108 ouvertes dans le navigateur, 22 **NON TESTÉES**.

Espaces parcourus : visiteur, client, restaurateur, livreur, équipe (`/system`, `/admin`), en sombre et en clair (1366 px), puis en sombre à 390 et 320 px.

## Pages NON TESTÉES
`/arrivee`, `/auth/application`, `/bienvenue`, `/compte/reservations/[id]`, `/connexion/nouveau-mot-de-passe`, `/connexion/questions`, `/connexion/verification`, `/design-speedfood`, `/livreur/activer`, `/p/[slug]`, `/recu/[jeton]`, `/restaurant/nouveau`, `/suivi/[jeton]`, `/suivi/[jeton]/recu`, `/suivi/recu`, `/system/catalogue/restaurants/[id]/menu`, `/system/contenu/pages/[id]`, `/system/contenu/pages/[id]/blocs`, `/system/paiements/dossier/[id]`, `/system/parametres/paiement/comptes`, `/system/parametres/reinitialisation`, `/takeit/design`.

Raison : elles demandent un jeton, un identifiant ou un état de compte qui n'a pas été créé pour l'audit.

## Application mobile
Écrans **NON TESTÉS** visuellement. Seuls les contrastes des palettes sont vérifiés par les tests automatiques existants.
