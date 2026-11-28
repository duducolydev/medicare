# Tests du backend

Couverture volontairement ciblée sur les chemins où une erreur coûte de
l'argent, bloque un patient ou laisse un service non couvert : facturation,
caisse, tiers payant, bureau des entrées, stock et planning.

```bash
npm test                 # toutes les suites
npm test -- caisse       # une suite
npm test -- -t "remboursement"   # un test par son nom
npm run test:coverage    # couverture des modules financiers
DEBUG_TESTS=1 npm test   # rétablit les logs applicatifs
```

## Base de données

Les tests d'intégration tapent sur l'application Express réelle et sur une
vraie base MongoDB : les contrôleurs financiers reposent sur des agrégations
qu'un double en mémoire ne reproduirait pas fidèlement.

Par défaut : `mongodb://127.0.0.1:27017/medicare_test`, surchargeable avec
`MONGODB_URI_TEST`. La base est **vidée entre chaque test** et supprimée à la
fin de chaque suite — ne pointez jamais vers une base de travail.

Avec la stack Docker du projet, Mongo n'est pas publié sur l'hôte ; soit vous
décommentez le mapping de port dans `docker-compose.yml`, soit vous lancez les
tests dans le conteneur :

```bash
docker compose exec backend sh -lc "MONGODB_URI_TEST=mongodb://mongo:27017/medicare_test npm test"
```

## Transactions (dispensation pharmacie, réception de commande)

Deux opérations s'exécutent dans une transaction MongoDB, ce qui exige un
**replica set** : la dispensation de médicaments et la réception d'un bon de
commande. Sur une instance simple, ces tests s'annoncent comme ignorés dans la
sortie (`[ignoré, transactions indisponibles]`) et le reste de la suite passe
normalement.

L'intégration continue démarre un replica set : c'est le seul endroit où
**toutes** les suites s'exécutent systématiquement.

Un garde-fou protège cette garantie : si `MONGODB_URI_TEST` réclame un replica
set (`replicaSet=`) alors que les transactions sont indisponibles, la suite
**échoue** au lieu d'ignorer les tests concernés. Sans lui, un replica set mal
initialisé laissait la CI au vert en écartant silencieusement les vingt-six
tests pour lesquels on l'avait monté.

Pour les exécuter, un replica set mono-nœud jetable suffit :

```bash
docker run -d --name medicare-test-mongo -p 27018:27017 mongo:7.0 --replSet rs0 --bind_ip_all
docker exec medicare-test-mongo mongosh --quiet --eval   "rs.initiate({_id:'rs0', members:[{_id:0, host:'127.0.0.1:27017'}]})"

MONGODB_URI_TEST="mongodb://127.0.0.1:27018/medicare_test?replicaSet=rs0&directConnection=true" npm test

docker rm -f medicare-test-mongo   # une fois terminé
```

C'est aussi la configuration de la stack Docker du projet (`--replSet rs0`), donc
celle de la production.

## Organisation

| Fichier | Objet |
|---|---|
| `setup.ts` | connexion, purge entre tests, variables d'environnement |
| `helpers/factories.ts` | utilisateurs + jetons, patients, organismes, factures |
| `insurance.service.test.ts` | calcul de prise en charge et totaux des bordereaux (unitaire) |
| `facturation.test.ts` | création/modification de facture, cycle de vie, PDF |
| `caisse.test.ts` | sessions de caisse, encaissements, remboursements, clôture |
| `tiers-payant.test.ts` | référentiel des organismes, bordereaux, règlements, rejets |
| `admissions.test.ts` | dossiers d'admission, formalités, acomptes, entrée en hospitalisation |
| `rapports.test.ts` | agrégations par période, archivage figé, exports PDF/CSV |
| `validation.test.ts` | contrat des entrées : types, bornes, identifiants, champs inconnus |
| `pharmacie.test.ts` | catalogue, lots, alertes, dispensation FEFO, annulation |
| `laboratoire.test.ts` | catalogue, demandes, résultats, cloisonnement médecin/patient |
| `validation-modules.test.ts` | entrées des quinze modules de la seconde vague, et charges utiles réelles des formulaires |
| `approvisionnement.test.ts` | commandes fournisseur, réception (stock, lots, annulation transactionnelle), dépense comptable |
| `rh.test.ts` | décompte et solde des congés, conflits de gardes, cohérence planning/congés |
| `permissions.test.ts` | matrice des rôles : lecture/écriture, modules voisins, interrupteurs |

## Conventions

- **Pas de `/auth/login`** : le jeton est signé dans `factories.ts` et envoyé en
  `Authorization: Bearer`. Cela évite de dépendre du hachage du mot de passe et
  du rate-limit de connexion.
- **`invalidateAccessCache()` dans chaque `beforeEach`** : le garde de module
  met les paramètres en cache 10 s, un test qui désactive un module
  contaminerait le suivant.
- Un test nomme la règle métier vérifiée, pas la fonction appelée : quand il
  casse, le message dit ce que l'établissement perd.
