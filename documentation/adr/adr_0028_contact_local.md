# ADR 0028 — Entretien de contact sur l’appareil du visiteur

## Summary (30 secondes)

Le 15 décembre 2026, la page visiteur remplace la [simulation](adr_0027_simulation_contact.md)
sur les déploiements OVH. Le récit reste dans la page. Chrome peut proposer des
relances en français sur l’appareil. Un parcours guidé, un formulaire et le
mail direct restent utilisables. Le staging habituel ne distribue pas de codes.
La [réception du code en production](https://github.com/thedamfr/site-saletesincere/pull/93#issuecomment-7752305248) a été vérifiée le 15 décembre 2026 avec des relances contrôlées. La génération native en français reste à qualifier sur appareil compatible.

## Synthèse (3 minutes)

Fastify sert le même parcours aux visiteurs des offres et du podcast.
Les fragments d’URL indiquent une intention. Ils ne contiennent aucune réponse.
La [Prompt API](https://developer.chrome.com/docs/ai/prompt-api) utilise le
modèle du navigateur et son contrôle de disponibilité. Elle ne demande pas
de distribuer un moteur ou des poids via le site. La génération n’est pas
universelle. Les règles locales, le catalogue tiré des
[notices du podcast](https://podcasts.saletesincere.fr/@charbonwafer/feed.xml)
et le formulaire assurent la continuité. Aucun recours à un modèle distant.

À chaque tour, le navigateur contrôle la pertinence, la forme de la réponse
du modèle et la présence des extraits justificatifs dans le message.
Cette validation ne garantit pas la justesse de l’interprétation. Le code
choisit les critères restants et décide du score, des liens et de la fin de
l’entretien. Le modèle ne reçoit aucun outil. Chaque session est détruite.
Le téléchargement initial demande un accord explicite. Les règles locales
de lecture du texte libre et la sélection lexicale de six épisodes restent
imparfaites. Seule la personne confirme l’épisode après écoute.

Le choix de diffusion Charbon apparaît séparément du texte libre et rejoint
le mail et la copie au dernier moment. Un retrait pendant la correction
supprime la réponse et la suite. Si le mail a déjà été réécrit, le site
efface ce brouillon au lieu de réintroduire des passages expurgés. Dans
Fissure, un changement d’épisode repart de la nouvelle thèse après un
avertissement. Une réponse non validée reste attachée à la même question.

La première réponse est libre. Les tours suivants avec IA nécessitent un code.
L’adresse sert uniquement à cet envoi. Un code ne prouve ni l’identité ni
l’exclusivité d’accès à la logique locale, qui est publique. Le site ne stocke
ni les réponses ni le brouillon. Une adresse, un code et les métadonnées de
distribution sont traités par le prestataire transactionnel. Sa politique de
conservation est distincte. Sans configuration valide, poursuivre sans IA ou
utiliser le formulaire. Ce mode est prévu sur le staging isolé.

Les trois guides de `/llms.txt` fonctionnent sans installation. Sur un navigateur
compatible, [WebMCP](https://developer.chrome.com/docs/modern-web-guidance/guides/webmcp/agentic-javascript-tools)
propose `prepare_contact` à la demande du visiteur. Il remplit un brouillon
vierge, sans lire les réponses, vérifier une adresse ou envoyer un message.
La compatibilité des agents individuels doit être testée séparément.

## Annexes

### Configuration et limites

- Sur le staging, la base configurée et l’hôte désignent le staging.
  En production, la page et le sitemap sont actifs sur les versions OVH
  identifiées par le commit et le digest de l’image, avec l’URL publique
  par défaut ou explicite. Seul l’hôte `saletesincere.fr` sert la page.
  `CONTACT_ENABLED=false` permet de désactiver la page et les liens publics.
  Le retour à l’image précédente suit le circuit de livraison habituel,
  sans migration ni changement de données.
- Le serveur utilise uniquement `CONTACT_BREVO_API_KEY` et
  `CONTACT_BREVO_SENDER_EMAIL` pour l’envoi transactionnel. Ne jamais reprendre
  la clé newsletter ou partager des identifiants entre environnements. Une
  recette réelle demande un expéditeur validé, une destination de test
  autorisée et une sortie réseau compatible avec l’environnement.
- Deux POST JSON de même origine isolent la vérification. `/api/contact/code`
  reçoit l’adresse, renvoie un identifiant opaque et invalide le code précédent
  au renvoi. `/api/contact/verify` reçoit cet identifiant et les six chiffres.
  Cinq essais, dix minutes, au moins une minute entre envois. Limites de trois
  demandes par adresse et vingt par IP sur dix minutes. L’IP peut être celle
  du proxy. Empreintes HMAC et identifiants en mémoire du processus, purge
  au plus tard une minute après expiration. Un redémarrage invalide les codes.
  Avant de multiplier les réplicas, revoir le partage des quotas et des défis.
- `/api/contact/metrics` accepte seulement des catégories d’événements.
  Une vue dès que la moitié d’une invitation est visible, un premier clic
  par offre et par page. Les compteurs en mémoire de `app.contactMetrics()`
  repartent à zéro au redémarrage. Un bilan agrégé est journalisé toutes les
  cent vues. Pas de score, de destinataire ni de texte. Ces mesures ne
  prouvent pas l’envoi et ne sont pas protégées contre un comptage artificiel.

### Recette

Avec Node 24, `npm ci`, `npm run build` et `npm run preview:contact`
ouvrent le parcours local sur la boucle locale. Exécuter `npm test`,
`npm run test:qualification` et `npm run test:e2e:contact` avec Chromium
et sa sandbox. Définir `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH` au besoin.
`CONTACT_E2E_TARGET=staging npm run test:e2e:contact` vise le staging.
`CONTACT_E2E_TARGET=production npm run test:e2e:contact` vérifie le domaine public.
Ces tests distants interceptent les compteurs et bloquent les envois.
`CONTACT_LOCAL=true npm run test:e2e` vérifie la navigation avec Contact actif.
`CONTACT_E2E_OUTPUT` accepte un répertoire de captures hors Git.

Le test de contrat local fournit un modèle contrôlé et remplace le transport
d’envoi par une boîte en mémoire. Le code aléatoire et sa validation sont
réels. Aucun test ne lance la messagerie. Les Golden Journeys couvrent aussi
la sortie immédiate, la correction, l’absence de stockage, les écrans étroits,
les autorisations de l’agent et les cas sans JavaScript ou sans IA.
