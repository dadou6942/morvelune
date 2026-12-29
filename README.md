# Morvelune

La lune est morte il y a trois cents ans. Depuis, sa poussière tombe sur le royaume.

Morvelune est un jeu à choix qui se joue dans le navigateur. On y vit la vie d'un personnage, année par année, dans un royaume sombre et absurde.

**Jouer :** https://dadou6942.github.io/morvelune/

Pour l'instant, on vit une seule vie, de la naissance à l'épitaphe. Les héritiers, le combat, les métiers et le reste viendront par étapes. La partie est enregistrée dans le navigateur, et le menu permet de l'exporter dans un fichier.

## Lancer le jeu chez soi

Le jeu n'a ni dépendance ni compilation, mais il doit passer par un petit serveur local : ouvrir `index.html` directement ne suffit pas.

```bash
npm start
```

Le jeu est alors sur http://localhost:8000.

## Organisation

| Dossier | Contenu |
|---|---|
| `data/` | Tous les textes et les réglages, en JSON |
| `js/engine/` | Les règles du jeu, sans rien savoir de l'affichage |
| `js/ui/` | Les écrans et le décor |
| `tests/` | Les tests automatiques |
| `tools/` | La simulation de vies et les essais dans un vrai navigateur |

## Ajouter un événement

Les événements sont dans `data/events/` : enfance, âge adulte, et suites d'un choix ancien.

```json
{
  "id": "new_bell",
  "title": "La nouvelle cloche",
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

- `{Écrasé|Écrasée}` s'accorde au genre du personnage. `{guardian}` et `{elder}` désignent l'adulte et l'aïeule de sa famille d'origine.
- La chance de réussite vaut 50 + statistique − difficulté, entre 5 et 95 %.
- `requires` limite un événement ou un choix (âge, statistiques, race, origine). `needsGold` est le prix à avoir en poche.
- `schedule` promet une suite : `{ "event": "shard_opens", "years": [4, 8] }`.
- `repeat` autorise l'événement à revenir après ce nombre d'années. Sans lui, il n'arrive qu'une fois par vie.
- Un résultat qui fait perdre de la santé doit avoir un `death` : le texte affiché si le personnage en meurt, et son épitaphe.
- Chaque événement doit garder au moins un choix gratuit ouvert à tous.

Les tests vérifient ces règles :

```bash
npm test
```

L'équilibrage se contrôle en simulant des vies entières :

```bash
npm run simulate
```

## Crédits

- Décor en pixel art : original, dessiné par le code du jeu.
- [Grenze Gotisch](https://github.com/Omnibus-Type/Grenze-Gotisch), Omnibus-Type, licence OFL (`fonts/OFL-GrenzeGotisch.txt`).
- [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans), Juan Pablo del Peral pour Huerta Tipográfica, licence OFL (`fonts/OFL-AlegreyaSans.txt`).
