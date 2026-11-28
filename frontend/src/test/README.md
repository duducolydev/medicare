# Tests de rendu du frontend

Vitest + Testing Library, dans jsdom. Ces tests ont été posés **avant** le
découpage des gros écrans et servent de contrôle : ils doivent rester verts à
l'identique après un refactoring, sinon le refactoring a changé le
comportement.

```bash
npm test              # une passe
npm run test:watch    # en continu pendant un refactoring
npm run test:ui       # interface de Vitest
```

## Organisation

| Fichier | Couvre |
|---|---|
| `src/test/setup.ts` | matchers `jest-dom`, nettoyage, API navigateur absentes de jsdom |
| `src/test/harness.tsx` | `renderPage()` (routeur fourni) et jeux de données |
| `src/pages/Patients/index.test.tsx` | liste, recherche, ouverture du dossier, assistant de création |
| `src/pages/Portal/index.test.tsx` | accès au portail, navigation entre sections, profil |
| `src/pages/Pharmacie/index.test.tsx` | stock, alertes, dispensations, mouvements |
| `src/pages/Laboratoire/index.test.tsx` | demandes, détail, résultats anormaux, filtres, catalogue |
| `src/pages/Facturation/index.test.tsx` | factures, lignes, reste dû, filtres, compteurs |
| `src/pages/Urgences/index.test.tsx` | rangement par colonne, triage, recherche, date |
| `src/pages/Hospitalisation/index.test.tsx` | séjours, états vides, compteurs, chambres |

## Conventions

- **Aucun appel réseau** : chaque test simule les services (`vi.mock`) et les
  contextes (`useAuth`, `usePatientAuth`, `SettingsContext`). Les fabriques de
  `vi.mock` étant remontées en haut du fichier, les objets de simulation sont
  déclarés avec `vi.hoisted`.
- **Chercher comme un utilisateur** : `getByRole('button', { name })` d'abord,
  le texte ensuite. Un libellé présent à la fois dans le menu et dans le titre
  d'une section se cible avec `findAllByRole(...)[0]`.
- **Texte fragmenté** : `{d.name} {d.dosage}` rend « Amoxicilline 500 mg » dans
  un seul élément ; un `getByText('Amoxicilline')` exact échoue, il faut une
  expression régulière.
- **Ce qu'on vérifie** : que l'écran affiche les données reçues, que les
  actions appellent le bon service avec les bons arguments, et que les droits
  masquent ce qu'il faut. Pas les styles.

## À savoir

jsdom n'implémente ni `ResizeObserver`, ni `matchMedia`, ni `EventSource`
(flux temps réel des rendez-vous), ni `scrollIntoView` : `setup.ts` les
neutralise. Un écran qui en utiliserait un autre ajoutera son bouchon au même
endroit.

## Deux pièges rencontrés en écrivant ces tests

- **Un sélecteur trop large masque un succès.** Une alternation comme
  `findByText(/Titre|Patient/)` échoue en « Found multiple elements » alors que
  l'écran fait exactement ce qu'on attendait. Viser une chaîne précise, et
  préférer `getAllByText(...)` quand une valeur figure légitimement à deux
  endroits (une vignette et un onglet, par exemple).
- **Vérifier si le filtrage est client ou serveur.** `Laboratoire` et
  `Urgences` filtrent en mémoire — on assied le test sur ce qui disparaît de
  l'écran. `Facturation` et `Hospitalisation` délèguent au serveur — on
  vérifie alors que la requête repart avec le bon paramètre, car la liste
  affichée ne changera pas d'elle-même.
