# Validation des entrées

Chaque route qui écrit déclare la **forme** de ce qu'elle accepte ; le
contrôleur ne garde que les **règles métier** qui ont besoin de la base.

```ts
router.post('/', authorize('admin','staff'),
  validate({ body: createPaymentSchema }), createPayment);
```

| Fichier | Couvre |
|---|---|
| `common.ts` | briques partagées : `id`, `money`, `price`, `percent`, `dateString`, `enumOf`… |
| `auth.validators.ts` | inscription, connexion, mots de passe, 2FA, comptes |
| `finance.validators.ts` | facturation, caisse, organismes payeurs, bordereaux, comptabilité |
| `admission.validators.ts` | bureau des entrées, rapports |
| `clinical.validators.ts` | patients, rendez-vous, consultations, urgences, laboratoire, pharmacie, hospitalisation, chambres |
| `imaging.validators.ts` | imagerie : catalogue, demandes, comptes rendus, images |
| `care.validators.ts` | soins infirmiers, bloc opératoire, maternité, morgue |
| `logistics.validators.ts` | approvisionnement (articles, fournisseurs, commandes), équipements, transport |
| `hr.validators.ts` | congés, planning des gardes, personnel, services |
| `quality.validators.ts` | qualité & incidents, plans d'actions |
| `platform.validators.ts` | messagerie, documents, rôles & permissions, paramètres, vitrine |

## Conventions

- **Un libellé français par champ** : `money('Le fond de caisse')` produit
  « Le fond de caisse doit être supérieur à zéro. ». Le message part tel quel
  dans l'interface, sans table de traduction.
- **`body` est remplacé** par la valeur analysée : les nombres arrivent en
  nombre, les textes sont coupés aux espaces, les champs vides valent
  « absent ». `params` et `query` sont seulement vérifiés.
- **`.strict()` sur les créations** : un champ inconnu est refusé. C'est ce qui
  empêche un client de forcer un champ interne (`status`, `declaredBy`,
  `sourceModule`, `interventionNumber`…), que plusieurs contrôleurs passaient
  directement au modèle.
- **`.strip()` quand l'écran renvoie ce qu'il a lu** : trois cas le demandent —
  les paramètres (l'onglet Général renvoie l'objet `settings` entier), les
  permissions d'un rôle et les sous-documents en tableau (`openingHours`,
  `heroStats`), qui portent un `_id` relu du serveur. Le tri reste alors à la
  charge du contrôleur, qui applique sa liste blanche.
- **Les bornes disent le métier** : une température est entre 25 et 45 °C, un
  Apgar sur 10, un triage entre 1 et 5, un taux de couverture entre 0 et 100 %.
- **`money` pour un règlement, `price` pour un tarif** : un encaissement est en
  francs CFA, donc entier ; un prix d'achat ou de catalogue admet les décimales,
  les paramètres proposant aussi l'euro et le dollar.
- **Un champ facultatif vide est absent** : les formulaires gardent leur état en
  chaînes et envoient `''`. D'où `optionalText`, `optionalPhone`,
  `optionalEmail`, `optionalDate`, `optionalId` — tous ramènent `''` à
  `undefined`. Écrire `phone().optional()` refuserait un téléphone laissé vide.
- **Ce qui dépend de la base reste dans le contrôleur** : solde restant dû,
  lit disponible, facture déjà soldée, caisse ouverte, case de morgue libre.
  Le validateur ne lit jamais la base.

## Portée

Les 30 modules déclarés sont couverts pour leurs routes d'écriture. Les routes
restées sans schéma sont celles qui n'acceptent pas de corps : lectures,
statistiques, exports, suppressions, et les quelques actions sans paramètre
(`/purchase-orders/:id/send`, `/roles/:id/reset`).

Non couvert volontairement : `/doctors` (son contrôleur valide déjà en détail),
`/notifications` et `/search`, qui ne reçoivent que des filtres de lecture.

## Avant d'ajouter `.strict()` à une route existante

Vérifier **ce que l'écran envoie vraiment**, pas ce que la signature du service
annonce. Les pièges rencontrés, tous trouvés de cette façon :

- un formulaire envoie `email: ''` ou `phone: ''` pour un champ non rempli ;
- un écran garde l'objet relu du serveur dans son état de formulaire et le
  renvoie entier (`{ ...settings }`, `{ ...settings.modules }`) ;
- un tableau de sous-documents revient avec ses `_id` ;
- la signature du service déclare un champ que le contrôleur ignore
  (`position` et `driverLicense` à la création d'un agent) : il arrive quand
  même dans la requête.

`tests/validation-modules.test.ts` garde une section « Charges utiles réelles
des formulaires » qui rejoue ces cas.

## Tests

| Fichier | Couvre |
|---|---|
| `tests/validation.test.ts` | contrat de base : type refusé, identifiant mal formé, champ inconnu écarté, coercition d'un montant envoyé en texte, période inversée, bornes des constantes vitales |
| `tests/validation-modules.test.ts` | les quinze modules de la seconde vague, plus les charges utiles réelles des formulaires |
