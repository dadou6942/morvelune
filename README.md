# Morvelune

La lune est morte il y a trois cents ans. Depuis, sa poussière tombe sur le royaume.

Morvelune est un jeu à choix qui se joue dans le navigateur. On y vit la vie d'un personnage, année par année, dans un royaume sombre et absurde.

**Jouer :** https://dadou6942.github.io/morvelune/

On naît, on se marie, on se bat, on a des enfants, on meurt, et on continue avec un héritier. Sans descendant, la lignée s'arrête et la partie aussi. Au village, on choisit un métier, on part vendre des marchandises et on ouvre une boutique que les enfants garderont. À la chapelle, la confrérie des fossoyeurs paie bien et donne des ordres. Et dans la chronique, un carnet passe de génération en génération, avec une seule question : qui a tué la lune ? Le reste viendra par étapes. La partie est enregistrée dans le navigateur, et le menu permet de l'exporter dans un fichier.

## Lancer le jeu chez soi

Le jeu n'a ni dépendance ni compilation, mais il doit passer par un petit serveur local : ouvrir `index.html` directement ne suffit pas.

```bash
npm start
```

Le jeu est alors sur http://localhost:8000.

## Organisation

| Dossier | Contenu |
|---|---|
| `data/` | Tous les textes et les réglages, en JSON (`quest.json` raconte la fin de l'enquête : ne l'ouvre pas si tu joues) |
| `js/engine/` | Les règles du jeu, sans rien savoir de l'affichage |
| `js/ui/` | Les écrans |
| `js/ui/scene/` | Les images : lieux, personnages, objets, animaux, adversaires et leurs coups, grands moments (`moments.js`) |
| `tests/` | Les tests automatiques |
| `tools/` | La simulation de vies et les essais dans un vrai navigateur |

## Ajouter un événement

Les événements sont dans `data/events/` : enfance, âge adulte, famille, chasses aux morts, petites scènes des années simples (`scenes.json`), suites d'un choix ancien, et moments fixes de la vie de famille (`milestones.json` : partis à marier, naissance, école, danger pour un enfant).

```json
{
  "id": "new_bell",
  "title": "La nouvelle cloche",
  "place": "market",
  "with": ["priest", "bell"],
  "requires": { "age": [16, 60], "stats": { "reputation": { "min": 10 } } },
  "text": "Le village a acheté une cloche. Il faut la hisser en haut du clocher.",
  "choices": [
    {
      "text": "Tirer avec les autres",
      "check": { "stat": "strength", "difficulty": 44 },
      "success": { "effects": { "reputation": 9 }, "text": "La cloche arrive en haut, et on te paie à boire." },
      "failure": {
        "effects": { "health": -28 },
        "text": "La corde casse, et la cloche t'écrase la jambe.",
        "death": { "text": "La corde casse, et la cloche te tombe dessus.", "epitaph": "{Écrasé|Écrasée} par la cloche du village." }
      }
    },
    { "text": "Rentrer chez toi", "outcome": { "effects": { "sanity": 2 }, "text": "Tu passes la journée au chaud." } }
  ]
}
```

- `place` est le lieu de l'image (la liste est dans `js/ui/scene/cast.js`). `with` dit qui et quoi l'on y voit, trois au plus : un habitant de `folk.js`, un adversaire de `foes.js`, un objet ou un animal de `props.js`, ou un rôle de la famille (`spouse`, `child`…). `"monk:fall"` impose une pose.
- `{Écrasé|Écrasée}` s'accorde au genre du personnage. `{guardian}` et `{elder}` désignent l'adulte et l'aïeule de sa famille d'origine.
- La chance de réussite vaut 50 + statistique − difficulté, entre 5 et 95 %.
- `requires` limite un événement ou un choix (âge, statistiques, race, origine). `needsGold` est le prix à avoir en poche.
- `schedule` promet une suite : `{ "event": "shard_opens", "years": [4, 8] }`.
- `repeat` autorise l'événement à revenir après ce nombre d'années. Sans lui, il n'arrive qu'une fois par vie.
- Un résultat qui fait perdre de la santé doit avoir un `death` : le texte affiché si le personnage en meurt, et son épitaphe.
- `"check": { "chance": 60 }` donne une chance fixe, sans statistique.
- `texts` remplace `text` quand il faut plusieurs versions d'un texte qui revient souvent.
- Chaque événement doit garder au moins un choix gratuit ouvert à tous.

Un événement de famille appelle des proches avec `cast`. Il n'arrive que si quelqu'un peut tenir chaque rôle.

```json
{
  "cast": { "child": { "age": [8, 13] }, "spouse": { "bond": { "max": 40 } } },
  "text": "{child} a {childAge}. {child:Il|Elle} a cassé la chaise {de spouse}.",
  "choices": [
    { "text": "Rire", "outcome": { "family": { "bond": { "child": 10, "spouse": -5 } }, "text": "{spouse} ne rit pas." } }
  ]
}
```

- Les rôles sont `spouse`, `late` (conjoint mort), `child`, `away` (enfant parti fâché), `grandchild`, `sibling`, `suitor` et `foundling`.
- `{child}` écrit le prénom, `{child:Il|Elle}` s'accorde avec cette personne, `{de child}` et `{que child}` font l'élision.
- `family` change la famille : `bond`, `teach`, `marry`, `adopt`, `weds`, `leaves`, `returns`, `dies`.
- `"requires": { "heir": true }` réserve un événement aux héritiers, et `{parent}` y désigne la personne à qui on a succédé.
- `heirText` est la version d'une suite dont un héritier hérite. Une suite sans `heirText` meurt avec le personnage.

## Ajouter un combat

Un résultat qui contient `fight` lance un combat au lieu de terminer l'événement. Les adversaires sont dans `data/foes.json`, les armes et armures dans `data/weapons.json` et `data/armours.json`, les règles et les phrases communes dans `data/combat.json`. Le dessin de chaque adversaire est dans `js/ui/scene/foes.js` : une pose d'attente et un coup pour chaque attaque, dans le même ordre que dans `data/foes.json`.

```json
{
  "text": "Tu poses ton sac et tu te mets en garde.",
  "fight": {
    "foe": "bandit",
    "win": { "effects": { "reputation": 3 }, "text": "Le bois est tranquille pendant quelques mois." }
  }
}
```

- `win` est le résultat d'une victoire. `fled` remplace, si besoin, le résultat commun d'une fuite.
- `weakened: 0.35` retire à l'ennemi cette part de sa vigueur avant le premier tour. `momentum: -10` gêne le premier coup du personnage.
- Un adversaire a 3 ou 4 coups (`moves`). `harm` est le dégât annoncé. `strike`, `parry`, `feint` et `flee` disent de combien ce coup change les chances de chaque réponse. Un coup sans dégât est un moment de répit.
- `ransom` est le prix d'une reddition. Avec `refusal`, l'adversaire n'accepte pas, et ce texte dit pourquoi.
- `mercy` choisit ce que le vainqueur peut faire d'un adversaire à terre.
- `gear` donne une arme ou une armure, `"loses": "weapon"` fait perdre l'arme. `{weapon}` écrit l'arme portée, `{foe}` l'adversaire.
- `requires` accepte aussi `"armed": true` et `"won": 2` (combats gagnés dans cette vie).
- Aucun combat ne peut arriver avant 16 ans.

## Confrérie et enquête

Les grades de la confrérie sont dans `data/guild.json`, ses missions, ses ordres et ses registres dans `data/events/guild.json`. L'enquête est dans `data/quest.json` et `data/events/quest.json`.

- `"requires": { "guild": { "rank": 2 } }` réserve un événement ou un choix aux membres de ce grade ou plus. `true` accepte tous les membres, `false` les refuse tous.
- Une mission a un prix (`pay`) et un résumé pour la chapelle (`brief`). `"guild": "done"` compte une mission faite et la paie, `"guild": "refused"` compte un ordre refusé.
- `"clue": "torn"` ajoute un indice au carnet. `"requires": { "lacksClue": "torn" }` évite de proposer un indice déjà trouvé.
- `"quest": "advance"` fait passer l'enquête à l'étape suivante, et `"ending"` la termine.

Les tests vérifient toutes ces règles :

```bash
npm test
```

L'équilibrage se contrôle en simulant des vies et des lignées entières :

```bash
npm run simulate
```

## Crédits

- Lieux, personnages, objets et icônes en pixel art : originaux, dessinés par le code du jeu.
- [Grenze Gotisch](https://github.com/Omnibus-Type/Grenze-Gotisch), Omnibus-Type, licence OFL (`fonts/OFL-GrenzeGotisch.txt`).
- [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans), Juan Pablo del Peral pour Huerta Tipográfica, licence OFL (`fonts/OFL-AlegreyaSans.txt`).
