# MediCare

Logiciel de gestion hospitalière : dossier patient, agenda, hospitalisation,
urgences, pharmacie, laboratoire, imagerie, facturation, caisse, tiers payant,
comptabilité, approvisionnement, RH, et un portail pour les patients.

Pensé pour les structures de santé d'Afrique de l'Ouest : interface en
français, francs CFA, paiements Orange Money et Wave, fuseau Africa/Dakar.

---

## Démarrer

Il faut Docker et rien d'autre.

```bash
cp .env.docker.example .env
# renseigner JWT_SECRET (openssl rand -hex 32)

./medicare.sh
```

→ http://localhost:8080

Le script construit les images, attend que les services soient sains, et
charge les données de démonstration si la base est vide. Les autres commandes :

| Commande | Effet |
|---|---|
| `./medicare.sh` | démarre ou met à jour la plateforme |
| `./medicare.sh stop` | arrête les services (les données restent) |
| `./medicare.sh restart` | redémarre |
| `./medicare.sh status` | état des conteneurs |
| `./medicare.sh logs [service]` | journaux en direct (`backend`, `frontend`, `mongo`) |
| `./medicare.sh seed` | **efface la base** et recharge la démonstration |

Sans le script : `docker compose up -d --build`, puis
`docker compose exec backend node dist/seed.js`.

### Comptes de démonstration

| Rôle | Identifiant | Mot de passe |
|---|---|---|
| Administrateur | `admin@medicare.sn` | `Admin@2026!` |
| Médecin | `a.diallo@medicare.sn` | `Doctor@2026!` |
| Infirmière | `a.dieng@medicare.sn` | `Staff@2026!` |
| Patient | `awa.sarr@email.sn` | `Patient@2026!` |

Le seed en crée d'autres (quatre médecins, huit patients, six agents) et les
affiche à la fin de son exécution.

---

## Développer

MongoDB est nécessaire en local. Un **replica set** est requis pour les
opérations transactionnelles (dispensation de pharmacie, réception de
commande) ; une instance simple suffit pour tout le reste.

```bash
# API : http://localhost:5000
cd backend && npm install && npm run dev

# Interface : http://localhost:5173
cd frontend && npm install && npm run dev
```

Le backend lit `backend/.env` (voir `.env.docker.example` pour les clés).

### Tests

```bash
cd backend  && npm test     # 302 tests, 11 suites — tape sur une vraie base MongoDB
cd frontend && npm test     # 24 tests de rendu (Vitest + Testing Library)
```

Les tests backend utilisent une base jetable, vidée entre chaque test :
`MONGODB_URI_TEST` (défaut `mongodb://127.0.0.1:27017/medicare_test`). Sur une
instance simple, les suites transactionnelles se signalent au lieu d'échouer ;
pour les exécuter, pointer vers un replica set :

```bash
docker run -d --name mongo-test -p 27018:27018 mongo:7.0 \
  --replSet rs0 --bind_ip_all --port 27018
docker exec mongo-test mongosh --port 27018 --quiet --eval \
  'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27018"}]})'

MONGODB_URI_TEST="mongodb://127.0.0.1:27018/medicare_test?replicaSet=rs0" npm test
```

L'intégration continue ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))
démarre un replica set : c'est le seul endroit où **toutes** les suites
s'exécutent. Elle vérifie aussi la compilation, le build de production et la
construction des images Docker.

---

## Structure

```
backend/
  src/
    models/        schémas Mongoose — la forme des données fait loi
    controllers/   une fonction par route ; règles métier qui ont besoin de la base
    routes/        déclaration des routes, garde d'accès, validation
    validators/    schémas Zod — la forme de ce que chaque route accepte
    services/      logique partagée : paiements, assurances, rapports, PDF, e-mails
    middlewares/   authentification, permissions par module, validation, erreurs
  tests/           tests d'intégration (supertest + vraie base)

frontend/
  src/
    pages/         un écran par module
    services/      appels à l'API, typés
    components/    éléments d'interface réutilisables
    context/       authentification, paramètres, notifications
    hooks/         dont usePermissions — lit la matrice de droits
    test/          harnais des tests de rendu
```

Chaque dossier porteur de conventions a son propre README :
[validators](backend/src/validators/README.md),
[tests backend](backend/tests/README.md),
[tests frontend](frontend/src/test/README.md).

### Pile technique

**Backend** — Node 22, Express 4, MongoDB 7 via Mongoose 8, TypeScript strict.
Jetons JWT en cookie httpOnly, Socket.IO pour le temps réel, pdfkit pour les
documents, node-cron pour les tâches planifiées, Zod pour la validation.

**Frontend** — React 18, TypeScript, Vite, React Router 6. Pas de bibliothèque
de composants : l'interface est écrite à la main, les styles en ligne.

**Livraison** — trois conteneurs (MongoDB en replica set mono-nœud, API,
interface derrière nginx), volumes persistants pour la base, les téléversements
et les sauvegardes.

---

## Ce qu'il faut savoir avant de modifier

**Les numéros de pièce ne se réutilisent jamais.** Factures, reçus, bordereaux,
admissions : la numérotation passe par `counter.model.ts` (`nextSequence`), qui
ne redonne pas un numéro libéré par une suppression. Une pièce comptable
annulée garde son numéro.

**Les droits sont vérifiés deux fois.** `guardModule` côté serveur, pour chaque
préfixe de route, croise la matrice de permissions du rôle et l'interrupteur du
module dans les paramètres. `usePermissions` fait de même côté interface, pour
l'affichage seulement — le garde serveur reste la seule barrière réelle.

**La forme à la route, le métier dans le contrôleur.** Un schéma Zod dit ce
qu'une route accepte (champs, types, bornes, énumérations) ; ce qui demande de
lire la base (solde restant dû, lit disponible, caisse ouverte) reste dans le
contrôleur. Les [conventions des validateurs](backend/src/validators/README.md)
détaillent les pièges — notamment : vérifier ce que l'écran envoie vraiment
avant d'ajouter un `.strict()`.

**Un montant encaissé ne bouge plus.** Un remboursement incrémente
`refundedAmount` ; le montant du reçu est immuable, et le net se calcule.

**Les rapports archivés sont figés.** Un rapport garde l'instantané des
agrégats au moment de son archivage, et ne se recalcule pas.

---

## État et suites

Les 30 modules déclarés dans les paramètres existent réellement : aucun
interrupteur ne renvoie vers un autre écran.

Ce qui reste, par ordre de valeur :

- **Tests de comportement sur la moitié des modules.** Couverts : facturation,
  caisse, tiers payant, admissions, rapports, pharmacie, laboratoire,
  permissions, et la validation des entrées des 30 modules. Non couverts, par
  risque décroissant : réception de bon de commande (transaction qui touche
  stock, lots et comptabilité), calcul du solde de congés, conflits de gardes,
  puis imagerie, bloc, maternité, morgue, transport, équipements, qualité.
- **Tests de rendu sur 3 écrans sur 39.** Les plus gros écrans restants
  (`Laboratoire`, `Facturation`, `Urgences`, `Hospitalisation`) n'ont pas de
  filet.
- **Quinze écrans dépassent 800 lignes.** Trois ont été découpés derrière un
  filet de tests ; les autres attendent le leur — découper sans test revient à
  changer le comportement sans le voir.
