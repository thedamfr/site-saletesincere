---
status: proposed
date: 2026-11-27
domain: observabilite
---

# ADR 0026 — Indicateur carbone du site

## Summary (30 secondes)

La page `/carbone` présente les relevés électriques sur 7 ou 30 jours, puis
les émissions mensuelles des activités professionnelles et du matériel. Elle
compare chaque budget documenté au mois civil précédent. Pour novembre 2026,
elle détaille aussi les achats de matériel choisis par le propriétaire et
identifie les câbles exclus du calcul. Les relevés quotidiens de Penthouse
proviennent des séries Grafana.

## Synthèse (3 minutes)

Fastify rend la page sans PostgreSQL ni accès à Grafana, à Prometheus
ou à Home Assistant. Les relevés électriques couvrent au plus 30 jours
civils complets en UTC. La page reste utilisable au clavier et sans
JavaScript.

Penthouse mesure le processeur via RAPL. Les relevés d’énergie et d’émissions
peuvent avoir des couvertures différentes. Une valeur nulle se distingue
d’une lacune. Les postes restent indépendants puisqu’une prise peut alimenter
une machine affichée. Le site lit les agrégats selon le
[contrat de collecte](#contrat-de-dépôt-et-validation).

La vue mensuelle présente le dernier bilan clos selon Europe/Paris. Elle
affiche le dernier mois disponible si le mois attendu est encore à renseigner.
Le registre privé conserve les missions et les facteurs d’émission. L’export
public ne contient que les totaux par mois, poste et activité. Les noms des
clients et les détails des événements restent dans le registre et dans l’export
privé. Le bilan ajoute aux missions la part estimée du réseau et des centres
de données pour les visios et webinaires planifiés. Un repère sous chaque
poste compare le train à la voiture individuelle et les repas végétariens
au même nombre de repas au poulet. Seules les émissions des activités
documentées entrent dans le total.

La section matériel présente le dernier mois documenté et les mois précédents
en archive. Chaque budget mensuel est comparé au même poste du mois civil
précédent, y compris les amortissements et les achats ponctuels. Les écarts
sont calculés avant arrondi. Le pourcentage prend le mois précédent pour
base quand sa valeur est positive. Une valeur manquante ou un mois absent
ne fournit aucune base de comparaison.

Le détail public des achats de novembre comprend les dates, les désignations,
les prix HT des lots et leurs émissions estimées. Les câbles hors périmètre
figurent à part. Les justificatifs d’achat restent dans le registre privé.

Le tableau Grafana Penthouse distingue les mesures CPU, l’attribution estimée
par application et les volumes HTTP et NVMe. L’infrastructure partagée inclut le
socle au repos estimé. Le trafic et le stockage distant restent des indicateurs
d’activité. La mesure électrique du châssis et les valeurs OVH par bucket
restent à raccorder.

La sélection explicite de Penthouse ouvre la ventilation CPU sur 7 ou
30 jours, en CO₂e et en parts du total des jours ventilés. Les liens de
période conservent la sélection. La vue indique les jours disponibles
et conserve la liste des applications en cas de lacune.
La ligne Codex mesure le service distant géré de Penthouse et les outils
qui restent dans son groupe système. Les lancements SSH indépendants et
les outils qui quittent ce groupe restent dans l’infrastructure partagée.
Les périodes précédant la première collecte restent indisponibles.

## Annexes

### Contrat de dépôt et validation

Pour Penthouse, le compteur RAPL porte sur le processeur. L’export réutilise
le calcul d’énergie et la série d’émissions Grafana. Le CO₂e est la somme de
la série en g/s, multipliée par les 30 secondes entre évaluations. La
couverture publique rapporte le nombre de secondes estimées à la durée de la
période. La couverture de Grafana rapporte ce nombre aux échantillons CPU
disponibles. L’énergie et le CO₂e peuvent couvrir des durées différentes.
Un calcul à zéro et une lacune s’affichent différemment. Les postes restent
indépendants puisqu’une prise peut alimenter une machine affichée.

Home Assistant reste sur le réseau privé. Pour le raccordement futur, le
producteur doit calculer le CO₂e par intervalle à partir des relevés
d’énergie et du facteur applicable, déterminer l’équipement alimenté par
chaque prise, puis exporter les totaux quotidiens. Les capteurs de
température restent dans Home Assistant. Sur OVH, un CronJob interroge
Prometheus depuis `observability` à 00 h 10 UTC chaque jour. Il peut
modifier uniquement la ConfigMap dédiée à Penthouse. La production et le
staging montent les agrégats en lecture seule.

Configurer `CARBON_SNAPSHOT_DIRECTORY` sur un répertoire privé et lisible
par le site. Les fichiers attendus sont `penthouse.json`, `frigo.json`,
`m3-pro.json` et `meross.json`. Écrire dans un fichier temporaire puis le
renommer atomiquement. Voici un agrégat de test.

```json
{"days":[{"day":"2026-11-26","energyKwh":1.5,"co2Grams":32,"coveredSeconds":86400}]}
```

Utiliser `null` pour l’énergie ou le CO₂e manquant. Pour le CO₂e manquant,
utiliser `coveredSeconds: 0`. Le fichier doit compter au plus une ligne par
jour. La plus petite unité de temps publique est le jour.

L’exporteur Penthouse fournit un chemin de requête Prometheus avec
`node scripts/export-carbon-penthouse.mjs --query`. Depuis un contexte de
lecture déjà autorisé de Prometheus, transmettre le corps JSON de la réponse
à `node scripts/export-carbon-penthouse.mjs --write /chemin/prive`.
L’exporteur vérifie la réponse et remplace uniquement `penthouse.json`.

### Activation OVH

Le service de livraison continue active l’image. Le raccordement de la
collecte suit le [verrou commun de livraison](../livraison-continue.md).
Appliquer uniquement les ressources carbone depuis la révision validée.
Le fichier `snapshot-rbac.yaml` crée la ConfigMap et le compte dédié. Le
CronJob doit utiliser le digest immuable de l’image qualifiée. Préparer son
manifeste avec `kubectl set image --local -f k8s/carbon/cronjob.yaml
publisher=ghcr.io/thedamfr/site-saletesincere@sha256:<digest> -o yaml`, puis
vérifier le manifeste avant de l’appliquer. Le tag d’amorçage n’est pas une
image de livraison.

Lancer un premier Job depuis le CronJob et contrôler sa réussite ainsi que
la présence du dernier jour UTC terminé dans la ConfigMap. Appliquer
`k8s/carbon/web-mount-patch.yaml` au seul Deployment visé, avec
`kubectl patch deployment <nom> --type=strategic --patch-file
k8s/carbon/web-mount-patch.yaml -n site-saletesincere`. Le montage du
répertoire entier permet au kubelet de propager les mises à jour sans
redémarrage. Le test `npm run test:e2e:carbon` couvre cette lecture au
niveau applicatif. En cas d’échec de collecte, l’ancien fichier reste
disponible. Pour suspendre la collecte, utiliser le champ `spec.suspend`
du seul CronJob carbone. Pour revenir sur le montage, retirer uniquement
l’environnement et le volume carbone sous le verrou commun.

Les commandes de qualification sont `npm run test:e2e:carbon` et
`npm run test:e2e`. Le parcours ciblé couvre le lien dans le pied de page,
les périodes, le détail par équipement, la récupération après l’arrivée
d’un relevé, les données publiques bornées et l’affichage mobile.

[RTE éCO₂mix](https://www.rte-france.com/donnees-publications/eco2mix-donnees-temps-reel/emissions-co2-par-kwh-produit-france)


### Actualiser le bilan mensuel

Préparer un registre privé à partir des événements agenda et de leur
qualification. Le registre contient `months` avec les champs `month` et
`videoMinutes`, puis `activities` avec `id`, `month`, `category`, `kind`,
`quantity`, `factorGrams` et, pour le registre privé, `client`. Chaque
identifiant décrit une dépense unique. Les catégories sont `client`,
`pro-bono` et `other`, et les postes `travel`, `meal`, `lodging` et
`event`. Le facteur s’exprime en grammes de CO₂e par unité de quantité.
Pour les trajets en train, renseigner `mode: "train"` et la distance en
voyageurs-kilomètres. L’export reconnaît aussi les anciennes références
Impact CO₂ TGV, TER, Intercités et RER. Les fiches de repas au facteur de
référence de 850 g par repas et à la quantité entière alimentent le compteur
des repas végétariens. L’export `comparisons` contient seulement le nombre
de repas et, pour le train, le cumul de la distance et des émissions.
La page affiche un écart arrondi quand le nombre de repas ou les kilomètres
ferroviaires sont documentés. Le repère transport conserve la même distance
en voiture diesel moyenne avec une personne à bord. [Repas types](https://impactco2.fr/outils/alimentation)
· [Facteurs de transport](https://impactco2.fr/outils/transport)

Dans l’export, `totalGrams` est la somme des activités documentées et
`videoMinutes` est la durée planifiée pour une personne, webinaires compris.
La vue mensuelle et les archives ajoutent une seule fois
`videoMinutes / 60 × videoGramsPerHour` grammes au total des activités. Le modèle
ADEME 2.1.1 donne environ 28,35 g CO₂e pour une heure de visio HD, un
participant et le réseau fixe français. La transmission (27,80804 g/h)
comprend une box moyenne. Les centres de données représentent 0,53980 g/h.
Le calcul conserve les valeurs du modèle jusqu’à l’affichage. La HD sert
d’hypothèse pour les appels et webinaires planifiés dans l’agenda.

Le modèle retient 3 Go/h en HD. Les 10 Gbit/s indiquent la capacité de
la liaison Ethernet du bureau. Le switch supplémentaire relève de la future
mesure à la prise, sans forfait électrique par heure de visio. Si la box
rejoint le même relevé, utiliser le facteur réseau hors box avant d’additionner
les périmètres. Le terminal relève des relevés de fonctionnement et du matériel.
Une durée manquante apparaît hors total, une durée nulle donne zéro.
La visio reste sans attribution client. Le parcours `npm run test:e2e:carbon`
vérifie les mois, les comparaisons et la confidentialité du registre.
[Simulateur de visioconférence ADEME](https://impactco2.fr/outils/usagenumerique/visioconference)
· [Modèle visio](https://github.com/incubateur-ademe/publicodes-acv-numerique/blob/a634dd52fa0eb10cbe946e09263066c6a7d3c97b/src/visio.publicodes)
· [Facteurs réseau ADEME](https://github.com/incubateur-ademe/publicodes-acv-numerique/blob/a634dd52fa0eb10cbe946e09263066c6a7d3c97b/src/transmission.publicodes)

Le bloc facultatif `material` dans une entrée de `months` contient
`amortizedGrams`, `oneOffGrams` et `partial`. Reporter les deux totaux en grammes
à partir du registre privé et indiquer si la couverture est partielle. Un
`monthly.json` peut contenir une entrée avec seulement `month` et `material`
pour actualiser ce poste indépendamment du bilan des activités. La projection
calcule le total matériel et conserve les deux bilans distincts.

Pour publier un détail d’achat validé par le propriétaire, le renseigner dans
`material.purchases` du [fichier versionné](../../server/data/carbon-months.json).
Dans `items`, chaque ligne possède une date ISO, un `label`, le prix HT du lot
en centimes (`priceExVatCents`) et ses émissions en grammes (`carbonGrams`).
Dans `excluded`, seules la date et la désignation sont publiques. Ces lignes
expliquent les achats ponctuels déjà comptés dans le total mensuel.
Le site lit ce détail dans le fichier versionné. L’export issu du registre
privé continue de fournir les agrégats.

`node scripts/export-carbon-months.mjs /chemin/prive/registre.json` émet
les agrégats publics. Ajouter le résultat validé comme clé `monthly.json`
de la ConfigMap carbone ou dans le répertoire monté en qualification.
L’option `--private` produit un rapport par client à conserver dans le registre
privé. Le [fichier de secours](../../server/data/carbon-months.json) conserve
les agrégats mensuels validés. La qualification des rendez-vous et l’exécution
de l’export se font à la clôture du mois.

### Tableau Grafana privé

`kubectl kustomize k8s/carbon/grafana` rend la seule ConfigMap Grafana.
Le tableau utilise la source `prometheus` et l’UID `site-carbon-penthouse`.
Le calcul distribue les émissions estimées de l’activité CPU dans chaque
fenêtre de cinq minutes, selon la part du temps CPU de chaque application.
Les mesures incompatibles restent dans l’infrastructure partagée.
Le producteur quotidien aligne ces fenêtres sur minuit UTC et remplit
`attribution.apps` et `attribution.idleGrams` dans les jours éligibles
de `penthouse.json`. Le public ne reçoit que la projection des six postes
autorisés et du solde partagé. Le repos est déjà compris dans ce solde.
Une attribution ancienne absente ou incohérente laisse les autres relevés
utilisables. Les jours sans ventilation sont exclus de son dénominateur.
Les Go HTTP servis s’appuient sur le service Traefik. Les téléchargements
S3 directs et les cache hits externes suivent d’autres chemins.

[Règle d’attribution Kepler](https://github.com/sustainable-computing-io/kepler/blob/main/docs/developer/power-attribution-guide.md#attribution-formula)

### Compteur Codex

Le namespace `observability` contient un collecteur dédié et privé, rendu
par `kubectl kustomize k8s/carbon/codex-collector`. Il lit le compteur CPU
hiérarchique de `penthouse-codex-recovery.service`, via `cpu.stat`, et
expose `penthouse_codex_cpu_seconds_total` au Job Prometheus
`penthouse-codex` toutes les 30 secondes. La collecte ne modifie aucun
processus Codex et ne nécessite ni redémarrage du service ni jeton de
compte Kubernetes. Le compteur absent reste sans échantillon.

La ventilation ajoute cette part seulement sur des fenêtres valides et
dans la charge active disponible après attribution aux autres applications.
Elle préserve le total du processeur et le repos. Le site utilise les jours
UTC clos et le tableau Grafana montre aussi la mesure récente. Pour une
recette locale, lancer `python3 -B -m unittest discover -s
k8s/carbon/codex-collector`. Pour revenir sur l’instrumentation, retirer
le seul collecteur dédié dans le cadre du retour arrière autorisé.
