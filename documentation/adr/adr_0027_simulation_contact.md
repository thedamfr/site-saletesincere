# ADR 0027 — Simulation de la page Contact

## Summary (30 secondes)

Historique remplacé par [l’entretien visiteur](adr_0028_contact_local.md).
Le 14 décembre 2026, la simulation de [Contact](../prd_contact_ai_native.md)
est prête pour une recette sur staging. Damien peut comparer un mail immédiat
et un échange approfondi. Après trois réponses utiles, la suite demande
son accord. La simulation ne fait appel à aucun modèle et n’envoie rien.

## Synthèse (3 minutes)

Fastify sert une seule page Handlebars sur l’hôte et la configuration du
staging. En développement, une option explicite ouvre la page sur la boucle
locale. La production publique ne l’active pas. La page et ses ressources
dédiées partagent les mêmes restrictions d’accès. Le staging reste accessible
à toute personne qui en connaît l’adresse. Utiliser des exemples fictifs.

Un module de règles locales repère des informations dans les exemples.
La question suivante dépend des informations manquantes et de la progression.
Le visiteur peut toujours passer au mail. Le panneau de décision expose les
barèmes pour la recette. Le score commercial y reste séparé de l’entretien.
Les réponses ne vivent qu’en mémoire dans la page. Le lien `mailto` ouvre la
messagerie du visiteur avec son brouillon modifiable.

La reconnaissance du texte libre reste approximative. Les propositions
d’écoute, la vérification d’adresse et les pannes sont simulées. Les exemples
couvrent surtout la photographie et les deux formats du podcast. L’évaluation
du modèle local, les guides pour agents, la mesure des clics et l’intégration
aux offres relèvent des étapes suivantes. Aucune migration de framework
n’est nécessaire pour cette recette.

## Annexes

- `npm run preview:contact` affiche l’adresse locale à ouvrir.
- `npm run test:qualification` vérifie les règles et les motifs d’arrêt.
- `npm test` couvre notamment l’isolation des routes et des fichiers.
- `npm run test:e2e:contact` joue les Golden Journeys dans Chromium avec sa
  sandbox. Définir `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` au besoin.
  `CONTACT_E2E_TARGET=staging npm run test:e2e:contact` rejoue ces scénarios
  sur le domaine de staging. Les tests inspectent le lien sans ouvrir de
  messagerie. `CONTACT_E2E_OUTPUT` accepte un répertoire de captures hors Git.
- Ouvrir [/contact](https://staging.saletesincere.fr/contact) pour choisir
  entre une précision et le mail. Pour une conversation plus longue, essayer
  [le son du film](https://staging.saletesincere.fr/contact#charbon-long)
  ou [le reportage](https://staging.saletesincere.fr/contact#photo-long)
  et choisir la première réponse proposée à chaque étape.
- Pour retirer la simulation, republier sur staging la révision précédente
  par le circuit de livraison existant.
