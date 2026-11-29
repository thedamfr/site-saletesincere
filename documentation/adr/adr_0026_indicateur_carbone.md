---
status: proposed
date: 2026-11-27
domain: observabilite
---

# ADR 0026 — Indicateur carbone du site

## Summary (30 secondes)

La page `/carbone` présente la consommation électrique et les émissions
estimées sur 7 ou 30 jours pour Penthouse, le Frigo, le M3 Pro et les prises
Meross. Le site lit des agrégats quotidiens déposés dans un répertoire privé.
Penthouse reprend les séries utilisées dans Grafana. Les autres équipements
apparaissent comme indisponibles tant que leur collecte reste à raccorder.

## Synthèse (3 minutes)

Fastify rend la page sans PostgreSQL ni accès à Grafana, à Prometheus
ou à Home Assistant. Un fichier par poste contient au plus 30 jours civils
complets en UTC. La page n’affiche que la date, l’énergie, les émissions
estimées et la couverture. Elle reste utilisable au clavier et sans
JavaScript. L’origine des mesures est décrite sans exposer les adresses
ni les labels d’infrastructure.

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

## Annexes

### Contrat de dépôt et validation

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
