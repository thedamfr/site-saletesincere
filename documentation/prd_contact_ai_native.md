# PRD de la page Contact AI-native

## Summary (30 secondes)

Version 1.9 du 15 décembre 2026. **Fissure retrouve le Wafer sur les datacentres dans l’espace.**
Une seule page `/contact` aide à préparer un projet commercial, un récit Charbon
ou une proposition Fissure. Elle livre une première réponse utile avant toute
vérification d’adresse. Le visiteur garde la main sur son courriel.
La [page visiteur](./adr/adr_0028_contact_local.md) remplace la simulation.
La [recette en production](https://github.com/thedamfr/site-saletesincere/pull/93#issuecomment-7752305248) confirme la réception du code. La génération native en français reste à qualifier.

## Synthèse (3 minutes)

### Une page et trois intentions

Depuis les offres, le podcast, le menu et le pied de page, ouvrir la même page.
Une ancre publique comme `/contact#photographie` peut indiquer le contexte.
Conserver l’accès par `/#contact`, l’adresse directe et la
[session gratuite quel que soit le budget](production-podcast.md).

Le visiteur peut écrire directement ou choisir un entretien. Le formulaire
reprend le principe de la Chaufferie avec des cases cumulables facultatives,
un texte libre et un brouillon modifiable. Chaque case ajoute immédiatement
une phrase dans le champ, même sans IA. La décocher retire seulement la
phrase proposée si elle est intacte. Le texte libre suffit aussi à lui seul.
Le formulaire reste disponible pendant l’entretien. Le visiteur relit et
corrige son message. « Ouvrir ma messagerie »
ouvre un courriel prérempli via `mailto:`. Le visiteur décide de l’envoyer.
Si rien ne s’ouvre, il peut copier le texte et retrouver l’adresse.

### Une conversation qui sait s’arrêter

Le site réagit à ce que le visiteur vient de raconter. Pour le podcast,
tester une estimation de l’intérêt pour Damien sur 5, expliquée en une
phrase. Afficher la prochaine question au milieu de l’échange. Proposer
de répondre ou de passer directement au mail, à chaque tour.
Si le visiteur veut poursuivre avec l’IA, afficher « Pour continuer, vérifie
ton adresse e-mail ». Une seule vérification par entretien, sans compte.
Préserver les réponses dans l’onglet.

**Ne jamais reposer une question déjà traitée**, même autrement formulée.
Exploiter les réponses anticipées. Après trois réponses utiles, proposer de
continuer si un point précis peut changer le conseil, le verdict ou le mail.
Avec l’accord du visiteur, poursuivre tant qu’on apprend quelque chose.
Conclure dès que l’échange n’apporte plus rien ou à la demande du visiteur.

### Décisions et limites

- **Projet.** Situer la demande avec les barèmes publics. Montrer les
  correspondances positives et une réalisation adaptée. L’accès au contact
  reste libre pour les autres demandes.
- **Charbon.** Avant le récit, le témoin choisit entre « Public », « Anonyme »
  et « Anonymat renforcé (voix maquillée) ». Damien connaît et vérifie
  l’identité de sa source dans les trois cas.
- **Fissure.** Identifier la conclusion que l’invité veut contester, le laisser
  confirmer le désaccord après écoute et comprendre ce que sa position lui coûte.
  La recherche locale reconnaît « datacentre », « data center » et leurs
  variantes au pluriel dans une opinion sur les serveurs dans l’espace.
  La suggestion précède toute analyse par le modèle.
- **Confidentialité.** L’entretien et la qualification restent sur l’appareil.
  Seule la vérification d’adresse fait appel au prestataire transactionnel.
  Les agents personnels et la messagerie ont leurs propres règles de conservation.

L’indicateur commercial principal est le taux de clic pour commencer depuis
une offre. Évaluer séparément les abandons à la vérification. Les parcours guidés et l’outil navigateur ont été exercés en local.
Le site permet de continuer sans IA quand la vérification n’est pas disponible.
La génération en français et la compatibilité
propre à Dot et Muse demandent encore une vérification en conditions réelles.

## Annexes

### 1. Première livraison et validation

#### Golden Journeys et régressions

Avec Node 24 et Chromium, `npm run test:e2e:contact` rejoue les
[onze exemples](../test/e2e/contact-journeys.mjs) et les parcours de régression.
Chaque exemple part d’une page vide, passe par les relances pertinentes et
vérifie le lien de messagerie sans envoi. Ces cas utilisent le parcours
guidé. La suite teste séparément une panne et des sorties contrôlées du modèle.
Elle ne mesure ni la justesse du modèle en français ni le taux de conversion.

| Parcours | Situations | Vérification |
| --- | --- | --- |
| Charbon | Magasin en panne, grue immobilisée, robe à reprendre, projection annulée | Responsabilité sans pouvoir agir, réponse sur le moment, geste, risque et choix de diffusion |
| Fissure | Pollution de l’IA, datacentres dans l’espace, satellites, confiance, dette | Écoute proposée, confirmation facultative, désaccord et coût dans les deux ordres |
| Projet | Reportage pour la presse, webinaire technique | Référence pertinente, questions déjà traitées écartées, aucune note visible |

#### Historique

Historique de la version 1.3. La simulation a été livrée sur staging le 14 décembre 2026. Le 15 décembre, Damien a demandé la fonctionnalité complète. Les modalités de recette actuelles figurent dans [l’ADR 0028](./adr/adr_0028_contact_local.md).

1. **Simulation isolée.** Utiliser le rendu Fastify et Handlebars existant,
   des exemples fictifs et des réponses déterministes. Indiquer clairement
   que le code est simulé et que le lien ouvre la vraie messagerie au clic.
   Aucune requête au modèle, aucun envoi, aucune donnée CRM, aucune mesure
   de production. Permettre de rejouer, revenir en arrière, corriger une
   réponse et provoquer une indisponibilité.
2. **Recette par Damien.** Un panneau réservé à la prévisualisation permet
   d’inspecter intention, pertinence, informations acquises ou absentes,
   motif de chaque relance ou arrêt, état de vérification, détail du barème,
   référence et brouillon. Valider les formulations, les cas où le site doit
   se taire et les limites de confidentialité. Attendre cette validation avant
   l’intégration réelle.
3. **POC local.** Rejouer les mêmes cas en français sur appareil compatible.
   Comparer pertinence des relances, oublis, répétitions, délai à froid et à
   chaud, disponibilité mobile et coût du téléchargement. Documenter le choix
   dans un ADR. Aucun passage à Next.js prévu pour cette évolution.
4. **Intégration puis mesure.** Qualifier la vérification réelle séparément,
   tester les agents, puis comparer les accroches par offre. Une livraison
   sur un environnement partagé suit le [circuit du site](livraison-continue.md)
   et nécessite son propre mandat.

### 2. Décider de la prochaine question

Conserver en mémoire les sujets déjà demandés et les informations apportées
par chaque réponse. Distinguer une information absente d’un refus ou d’un
« je ne sais pas ». Une réponse peut couvrir plusieurs sujets. Une correction
remplace le fait concerné et recalcule la suite sans redémarrer l’entretien.
Un changement de mode conserve le travail. Ne jamais transférer un récit
confidentiel vers un autre brouillon sans choix explicite.

| Situation | Comportement attendu |
| --- | --- |
| Tout est dit dès le premier message | Fournir la réponse utile et le brouillon, sans code ni relance inutile |
| Il manque un élément décisif | Partir d’un détail du récit pour poser une seule question. Garder la réponse précédente et l’avis visibles |
| Le visiteur répond | Montrer ce que la précision change ou laisse en suspens, puis actualiser le brouillon |
| Le visiteur choisit de passer | Arrêter l’entretien immédiatement. Conserver l’avis et préparer le mail sans réponse supposée, code ni question supplémentaire |
| Réponse ambiguë | Une clarification au plus, comptée parmi les relances, sur le point encore inconnu |
| Trois relances utiles et une question pertinente reste ouverte | Expliquer son intérêt et laisser choisir entre poursuivre et préparer le mail |
| Le visiteur souhaite poursuivre | Une question à la fois, sans plafond arbitraire. Chaque réponse doit apporter une information nouvelle. Garder la sortie immédiate |
| Information déjà fournie, inconnue déclarée, refus ou question passée | Écarter le sujet des relances, y compris sous une autre formulation |
| Arrêt demandé ou aucune nouvelle information utile | Donner le brouillon avec les éléments disponibles |

Exemple de recette. « Deux scènes en parallèle, photos pour les sponsors le
soir même, budget pas encore voté. » Éviter de redemander les usages, le délai
ou le montant. Si cela change le dispositif, demander quels moments doivent
impérativement être couverts en même temps. Le nombre de questions disponibles
ne justifie jamais à lui seul une relance.

#### Passer du brouillon à la messagerie

Afficher l’adresse, l’objet et le texte du message avant le clic. Utiliser
le destinataire fixe `damien@saletesincere.fr`. Encoder séparément l’objet
sur une ligne et le corps en UTF-8, avec les sauts de ligne du message.
Mettre le lien à jour après chaque correction. Le visiteur doit retrouver
dans sa messagerie exactement ce qu’il vient de relire.

Rédiger en texte simple. Garder les mots du visiteur, ses liens et sa
ponctuation. Éviter les introductions passe-partout, le Markdown ajouté,
les tirets décoratifs, les champs à remplir et les commentaires de l’IA.
Garder le barème, les instructions et le code de vérification hors du mail.
Pour Charbon, reprendre le choix du témoin en une phrase. Par exemple,
« Je souhaite rester anonyme auprès du public et que ma voix soit maquillée. »

Si le navigateur bloque le lien, si le message est trop long pour la
messagerie ou si la copie échoue, garder le brouillon entier et sélectionnable.
En recette, intercepter le clic et vérifier le lien décodé sans envoyer de mail.

### 3. Projet commercial et preuves

La première réponse peut contenir le projet, l’activité de la structure et
le rôle du visiteur. Sur les quatre offres, demander en texte libre seulement
ce qui manque. Le modèle local relève des indices dans les mots de la personne.
Les règles guidées prennent le relais en son absence ou sans vérification.
Le poste seul ne permet de déduire ni la signature ni le financement.
Le code du navigateur et les guides sont publics. Réserver les tests aux
situations fictives et les références aux réalisations déjà publiées.

Pour un reportage, situer la taille de l’événement et ce qui compte dans les
images. Distinguer une galerie de participants des publications des partenaires.
Le budget global éventuel donne du contexte. La part consacrée aux photos
reste inconnue sauf indication spontanée. Ne demander ni le montant du
reportage ni qui signe. Les autres indices commerciaux ne déclenchent
aucune question de vente et restent absents du brouillon.

Calculer sur l’appareil. Une classification commerciale mesure la priorité à donner
au projet. Elle ne prédit pas la signature. Aucun résultat négatif dans
l’interface visiteur ou dans son courriel.

**Partenariat de contenu.** Utiliser l’affinité éditoriale, la crédibilité
tech recherchée, l’expérience d’achat de contenus et la perspective de durée.
A correspond à une affinité forte avec preuve d’achat, B à une affinité partielle
ou à un budget incertain, C à une demande hors périmètre ou à une capacité
insuffisante établie. Ne pas déduire une capacité économique du nom d’une
entreprise. Pour le coaching, la rédaction en chef et la production de podcast,
qualifier objectif, difficulté et échéance sans inventer de note.

**Événement photo ou vidéo en équipe.** Compter 20 points chacun pour le
budget, le besoin d’équipe, les usages des contenus et la décision d’achat.
Ajouter 10 points chacun pour la faisabilité de production et la continuité.
Vert vaut tous les points, orange la moitié, rouge zéro. Pour chaque inconnue,
conserver son poids dans le maximum possible. Afficher dans l’inspecteur
l’intervalle et la couverture sans renormaliser. Avec 50 points acquis sur
60 renseignés, le résultat est 50–90 sur 100 et reste à qualifier.

Voici les cas proposés pour la simulation. Damien validera ces repères
avant de les appliquer à de vraies demandes. Si la réponse ne permet pas
de choisir une couleur, le critère reste inconnu.

| Critère | Vert | Orange | Rouge |
| --- | --- | --- | --- |
| Budget | Au moins 2 000 € HT annoncés | Enveloppe en arbitrage | Moins de 2 000 € HT ou gratuité demandée |
| Équipe | Plusieurs lieux ou scènes à couvrir en même temps | Besoin de renfort à confirmer | Une personne suffit |
| Usages | Presse, sponsors ou campagne publique | Communication ciblée | Album privé uniquement |
| Décision | La personne valide le devis | Elle le présente à un comité | Elle ne peut pas joindre les décideurs |
| Production | Délai compatible | Sélection à livrer sur place | Délai irréalisable confirmé |
| Continuité | Rendez-vous récurrent | Suite envisagée | Édition unique |

Une enveloppe en arbitrage suppose un financement envisagé. « Je ne sais
pas » reste inconnu. À 1 999 € HT, le budget est rouge pour le dispositif
en équipe. À 2 000 € HT il est vert. Au-delà de 10 000 € HT, vérifier le
périmètre du reportage sans retirer de points.

| Priorité | Condition |
| --- | --- |
| A | Au moins 80, avec budget, équipe et décision au vert, sans blocage |
| B | Intervalle entièrement compris entre 60 inclus et 80 exclu |
| C | Intervalle entièrement compris entre 40 inclus et 60 exclu |
| D | Maximum inférieur à 40 |

Si l’intervalle traverse un seuil, conserver « à qualifier ». À partir
de 80 points acquis, si un prérequis de A manque ou reste inconnu,
conserver aussi « à qualifier ».
Par exemple, un budget orange et cinq critères verts donnent 90 sur 100
et restent à qualifier. Une impossibilité confirmée prime sur le score.
La cible de 2 000 à 10 000 € HT concerne les dispositifs en
équipe. Un budget inconnu reste inconnu. Une demande individuelle courte
peut justifier un autre cadrage.

Choisir une seule preuve pertinente en respectant le rôle réellement tenu.

- [leboncoin tech](https://saletesincere.fr/damien-cavailles) pour le travail
  d’éditeur et WeLoveDevs pour les articles signés.
- [Insitoo](https://insitoo.com/le-numerique-responsable/) et
  [EuraCreative](https://app.livestorm.co/p/bf678e23-b016-4c5e-994a-663b6cfa1e90)
  pour l’animation de webinaires.
- [Épisode OCCT](https://podcasts.saletesincere.fr/@charbonwafer/episodes/charbon-les-petits-de-douai-qui-travaillent-avec-intel-et-amd)
  pour l’entretien, la réalisation et le montage.
- [Reportages](photographie.md) pour le Forum PHP, dotAI/dotJS, les Hodéfi
  Awards et les Masters de Feu.

### 4. Charbon et Fissure

Présenter les deux formats avant d’ouvrir un champ de récit. « Charbon, tu
me racontes ce qui s’est passé en cuisine et que le client n’a jamais vu
dans l’assiette. Fissure, tu viens avec une thèse et tu essaies de me faire
changer d’avis. » Pour les deux formats, distinguer la candidature personnelle
de la recommandation. Ne demander que les coordonnées de l’expéditeur.

**Charbon.** Le témoin choisit lui-même les conditions de diffusion.
Avant de lui demander son histoire, afficher les trois options sans en
présélectionner une. Dans les trois cas, Damien connaît et vérifie
l’identité de la personne en privé.

| Choix du témoin | Nom dans l’épisode | Voix diffusée |
| --- | --- | --- |
| Public | Peut être cité | Voix naturelle |
| Anonyme | Non cité | Voix naturelle, potentiellement reconnaissable |
| Anonymat renforcé (voix maquillée) | Non cité | Voix maquillée |

Garder le choix visible et modifiable jusqu’au brouillon, y compris dans
le formulaire simple. Signaler que certains détails peuvent suffire à
reconnaître le témoin. La page recueille son souhait pour la diffusion.
Le maquillage de la voix intervient au montage.

Explorer la décision lourde, le geste métier coûteux que le public ignore,
les traces laissées dans l’équipe et le risque encouru en témoignant.
Chercher ce qui justifierait de demander l’anonymat. Ne pas exiger de noms
ou de détails sensibles dans le brouillon pour établir ce risque.
Le niveau choisi ne vaut pas preuve de risque et ne change pas le verdict.
Un tiers peut proposer une mise en relation avec ses seules coordonnées.
Il ne décide pas pour le témoin.

**Fissure.** Accepter un Wafer, une conclusion d’épisode ou une opinion libre.
Chercher dans un catalogue local de conclusions vérifiées et sourcées.
Proposer jusqu’à trois écoutes, laisser confirmer ou corriger la correspondance.
Ne pas prêter de thèse à Damien en l’absence de source. Évaluer le désaccord
réel et le coût de la position défendue. Une divergence de vocabulaire seule
ne suffit pas. Pour « l’IA ça pollue », proposer le Wafer sur l’eau en indiquant son périmètre. Après confirmation, demander quel autre impact serait prioritaire. Le thème seul ne prouve aucune divergence.

#### Une relance en situation

Dans la simulation, ouvrir aussi un scénario en cours de route. Le témoin
a déjà choisi son niveau de confidentialité et vérifié son adresse.

> **Témoin**
> J’ai bloqué la diffusion du documentaire. Toute l’équipe a passé deux nuits
> au montage. Si j’en parle, je risque de perdre mon seul client.
>
> **Site**
> En l’état, j’estime l’intérêt pour Damien à **3/5**. Tu as pris une décision
> difficile et tu risques encore de perdre ton client. Il manque le geste métier.
>
> Pendant ces deux nuits, qu’as-tu dû refaire que personne n’a remarqué à l’antenne ?
>
> **Répondre** ou **Passer et préparer le mail**.

Si le témoin précise « J’ai repris chaque raccord son à la main.
Personne ne l’a entendu », expliquer ce que cette scène apporte et
passer à 5/5. Si le témoin passe, conserver 3/5. Dans les deux cas, proposer
le brouillon modifiable avec « Ouvrir ma messagerie ». Garder les questions,
l’estimation et les verdicts hors du courriel.

**Barème d’essai à valider.** Une décision vécue vaut un point pour
Charbon, un geste coûteux un point, son caractère invisible un point
supplémentaire et le risque concret de témoigner deux points. Quand on
demande des comptes à quelqu’un qui ne peut pas intervenir face à un
incident de travail, retenir au moins 3/5 pour cette scène. Les trois
éléments doivent être présents. La scène ne se cumule pas avec les points
précédents. Demander ce que le témoin a répondu si on l’ignore. La pression
vécue ce jour-là ne prouve aucun risque à en parler aujourd’hui. Si aucun
élément ne permet de chiffrer l’intérêt, masquer l’estimation.

Pour Fissure,
compter un point pour l’épisode confirmé, deux pour la divergence argumentée
et deux pour le coût de la position. Attendre la confirmation de l’épisode
avant de chiffrer Fissure. Une réponse vide, un refus et le simple fait de
répondre ne rapportent rien. Ne jamais pousser à révéler une identité pour
obtenir une meilleure appréciation. Aucune note pour les recommandations
par un tiers ou les prospects dans l’interface publique.

L’estimation est une piste éditoriale, sans promesse d’invitation.
Garder les trois verdicts expliqués. Utiliser « Il y a un épisode » quand les
critères sont réunis, « Il y a quelque chose à creuser » quand une inconnue
peut changer l’angle, « On n’a pas encore trouvé l’angle » quand le récit ou
la divergence manque. L’email direct reste disponible.

### 5. IA, vérification et agents

- Tester d’abord la [Prompt API](https://developer.chrome.com/docs/ai/prompt-api)
  pour exploiter un modèle géré par le navigateur sans serveur d’inférence.
  Vérifier la prise en charge effective du français avant tout usage.
  Ne rien télécharger automatiquement à l’arrivée. En cas d’absence,
  de refus, de délai excessif ou de sortie invalide, préserver les réponses et
  revenir au formulaire. Évaluer Transformers.js pour le classement local et
  WebLLM pour la génération si le POC le justifie.
- Contrôler la pertinence à chaque tour. Recentrer une demande hors sujet et
  arrêter l’assistance en cas de détournement. Le code valide les sorties,
  décide des transitions, fixe destinataire, références et liens, rend le
  texte sans HTML actif et borne taille et durée. Le modèle ne peut ni publier,
  ni envoyer, ni modifier le site. Prévoir une politique CSP restrictive.
- Tester dans la simulation le principe de Colossus. Pour la version réelle,
  proposer un code transactionnel à six chiffres,
  valable dix minutes, cinq essais, renvoi après une minute invalidant le
  précédent. Vérification à usage unique côté serveur, liée à l’entretien.
  Limiter les demandes par adresse et origine réseau. Isoler ces données de
  la newsletter et du CRM. Ne journaliser ni code, ni récit, ni brouillon.
  Borner la conservation technique des tentatives et la documenter avant
  activation. Un code confirme l’accès à une boîte, sans attester l’identité.
- Seules les données nécessaires à la vérification quittent l’appareil pour
  cette étape. En cas de panne ou de refus, continuer à la main. Le calcul
  local public peut être reproduit librement. Les véritables autorisations
  serveur doivent rester contrôlées côté serveur. Garder les échanges en
  mémoire vive, hors URL du site, stockage du navigateur, traces et statistiques.
  Les effacer à la réinitialisation de l’entretien ou au rechargement.
  Le lien `mailto:` contient le brouillon. Ne jamais collecter ce lien
  dans la mesure des clics. La messagerie prend le relais au clic du visiteur.
- Publier sur GitHub et sur le site les trois guides au format
  [Agent Skills](https://agentskills.io/specification) sous
  `/skills/{qualify-project,propose-charbon,propose-fissure}/SKILL.md`.
  Les relier depuis [`/llms.txt`](https://llmstxt.org/), un lien HTML visible
  sur Contact et les pages pertinentes. Ajouter `/contact` au sitemap.
  WebMCP complète le navigateur lorsqu’il est disponible. Ne présumer aucune
  installation ni découverte automatique. Dot et Muse doivent pouvoir préparer
  le même brouillon sans installation, rendre la main pour une éventuelle
  vérification et laisser le visiteur relire puis envoyer. Un agent qui
  utilise seulement le guide public n’a pas à ouvrir un entretien avec l’IA.
- Mesurer sur les pages d’offre les premières ouvertures divisées par les
  affichages visibles de l’invitation, une fois par affichage de page et par
  offre. Suivre à part poursuite, abandon, vérification et clic sur
  « Ouvrir ma messagerie ». Compteurs agrégés sans contenu, identifiant
  visiteur ni score. Un clic ne prouve ni l’ouverture ni l’envoi.

### 6. Golden Journeys à livrer

La page visiteur dispose de `npm run preview:contact`, `npm run test:e2e:contact`
et `npm run test:qualification`. La recette ci-dessous vise la fonctionnalité
complète. Joindre à chaque PR les résultats de la révision testée, les
limites des simulations et les preuves expurgées.

| Golden Journey | Preuve attendue |
| --- | --- |
| Offre → Contact → email | Bon contexte, bonne référence, projet incomplet et contact gratuit maintenu |
| Relecture et ouverture de la messagerie | Dernières corrections, accents, retours à la ligne, `&`, `+`, `#`, aucun destinataire ajouté, texte naturel sans score, lien bloqué et copie de secours |
| Entretien court ou approfondi | Aucun doublon après réponse anticipée, refus ou correction. Choix après trois réponses, quatrième relance sur les traces laissées dans l’équipe et cinquième sur le choix du photographe. Arrêt immédiat possible |
| Relance à 3/5 | Rejouer la même scène avec précision décisive, réponse vague et passage immédiat au mail. Vérifier la justification, le score, le verdict et le contenu du brouillon |
| Vérification → reprise | Succès, erreur, expiration, renvoi, ancien code refusé, changement d’adresse, panne et retour manuel |
| Charbon et recommandation | Trois choix avant récit, identité connue de Damien, nom et voix conformes au choix dans le mail, changement sans perte du récit ni effet sur le verdict, aucun choix imposé par un tiers |
| Fissure | Épisode connu, suggestion confirmée, absence de source et conviction sans coût |
| Qualification | Barèmes, intervalles, blocages, trois verdicts éditoriaux et absence de rejet commercial visible |
| Repli et sécurité | Clavier, mobile, texte hostile rendu inerte, IA indisponible, copie refusée, absence de persistance après rechargement |
| Agents et mesure | Guides accessibles, reprise humaine, distinction entre navigateur simulé et agents réels, clics dédupliqués |

Requalifier aussi la navigation, la photographie, le podcast et son offre de
production. Sans JavaScript, conserver l’adresse lisible et un courriel type.
Sans PostgreSQL, les contenus publics et le contact manuel doivent rester
utilisables. Le retour arrière de la prévisualisation doit être possible sans
migration ni changement de données.
