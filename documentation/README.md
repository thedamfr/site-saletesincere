---
title: Documentation Technique
description: Navigation vers toute la documentation technique du projet Saleté Sincère
owner: @thedamfr
status: active
review_after: 2026-10-10
canonical_url: https://github.com/thedamfr/site-saletesincere/blob/main/documentation/README.md
tags: [documentation, navigation, adr, security, tdd]
---

# Architecture Decision Records (ADRs)

## Summary

Documentation technique et décisions architecturales du projet Saleté Sincère.
Les choix de résilience figurent dans l’ADR 0024 ; les résultats de qualification
restent rattachés à leur candidat exact, séparément de la livraison en production.

## Synthèse

Consulter le guide d’hébergement pour la cible OVH et les ADR pour les décisions
durables. La [qualification de l’issue 56](qualification-issue-56.md) décrit le
banc, les Golden Journeys et leurs preuves ; le [guide newsletter](newsletter-recovery.md)
précise les états persistants, l’incertitude et les précautions de retour arrière.
Les documents historiques ne prouvent pas l’état de la production actuelle.

## Annexes

## 📋 ADRs Essentiels

| Décision | Statut | Impact |
|----------|--------|---------|
| [Voice Posting MVP](./adr/adr_0001_voice_posting_mvp.md) | Historique, désactivé sur OVH | Sale-wall |
| [Production CleverCloud](./adr/adr_0003_deployment_production_clevercloud.md) | Historique, installation distincte | Ancien hébergement public |
| [Migration OVH et retrait du Sale-wall](./adr/adr_0018_migration_ovh_et_retrait_sale_wall.md) | 🚀 Implémenté | Infrastructure |
| [Rate Limiting & Security](./adr/adr_0004_rate_limiting_security.md) | ✅ Actif | Sécurité |

**� Tous les ADRs** : [`./adr/index.md`](./adr/index.md)

## 📚 Documentation Technique

### Hébergement et livraison

- **Procédure actuelle OVH** : [Hébergement et déploiement](hebergement-deploiement.md) — cibles et historique d’exploitation.
- **Livraison opérationnelle** : [Livraison continue](livraison-continue.md) — CI, sélection des images, activation par digest et recette distincte du domaine public.
- **Staging isolé** : [Livrer un candidat](livraison-continue.md#livrer-un-candidat-en-staging) — PostgreSQL, PVC et worker dédiés, newsletter de test et coexistence avec la production.
- **Décision** : [ADR 0020](adr/adr_0020_livraison_continue_et_staging.md) — récupération d’un état public validé depuis OVH, sans token GitHub sur le serveur.

### 📌 Product Requirements
- [Plan de la page Contact AI-native](prd_contact_ai_native.md) avec [entretien sur l’appareil](adr/adr_0028_contact_local.md), vérification de l’adresse et préparation du mail.
- **Production de podcast** : [Offre et Golden Journeys](production-podcast.md) — page publique, demande de session gratuite par email et [ADR 0025](adr/adr_0025_offre_production_podcast.md).
- **Homepage** : [`./prd_homepage.md`](./prd_homepage.md)
- **Mode dégradé sans base de données** : [`./prd_mode_degrade_sans_bdd.md`](./prd_mode_degrade_sans_bdd.md) - Résilience HTTP, fallback podcast et reconnexion singleton de `pg-boss`
- **Traction podcast et OP3** : [`./prd_traction_podcast_op3.md`](./prd_traction_podcast_op3.md) - Preuve sociale, cache quotidien et activation progressive
- **Épisodes vidéo YouTube** : [`./prd_youtube_podcast.md`](./prd_youtube_podcast.md) - Chaîne publique, résolution des vidéos et cache `pg-boss`

### � Sécurité & Audits
- **Guide d'audit** : [`./audit_guide.md`](./audit_guide.md) - Comment lancer les audits OWASP
- **Plan d'audit OWASP** : [`./owasp_top10_audit_plan.md`](./owasp_top10_audit_plan.md) - Méthodologie complète
- **Rapports d'audit** : [`../security/reports/`](../security/reports/) - Historique des audits
- **Rapport final** : [`./audit_final_report.md`](./audit_final_report.md) - Synthèse sécurité

### �️ Scripts & Outils
- **Scripts migration** : [`../scripts/migrate.js`](../scripts/migrate.js) - Base de données
- **Scripts sécurité** : [`../scripts/audit_*.sh`](../scripts/) - Audits automatisés
- **Setup S3/CORS** : [`../scripts/setup-cellar-cors.sh`](../scripts/setup-cellar-cors.sh) - Configuration stockage

### 🧪 Méthodologie TDD
- **Instructions canoniques** : [`../AGENTS.md`](../AGENTS.md) - Architecture, TDD, sécurité et livraison
- **Instructions Copilot** : [`../.github/copilot-instructions.md`](../.github/copilot-instructions.md) - Renvoi vers la source canonique
- **Exemples ADR** : [`./adr/`](./adr/) - Structure et décisions existantes

### 🏗️ Architecture & Code  
- **Structure projet** : [`../readme.md`](../readme.md) - Vue d'ensemble technique
- **Configuration Docker** : [`../docker-compose.yml`](../docker-compose.yml) - Environnement local
- **Migration SQL** : [`../sql/`](../sql/) - Évolution base de données

## 🎯 Quick Start Documentation

**Pour les nouveaux contributeurs** :
1. Lire [`../readme.md`](../readme.md) - Overview du projet
2. Consulter [`../AGENTS.md`](../AGENTS.md) - Instructions de travail du projet
3. Parcourir [`./adr/index.md`](./adr/index.md) - Décisions architecturales
4. Vérifier [`../todolist.md`](../todolist.md) - Tâches en cours

**Pour le développement** :
1. **Setup local** : [`../readme.md#développement-local`](../readme.md#%EF%B8%8F-développement-local)
2. **Sécurité** : [`./audit_guide.md`](./audit_guide.md) - Lancer les audits
3. **Déploiement actuel OVH** : [Hébergement et déploiement](hebergement-deploiement.md)
4. **Automatisation à construire** : [Livraison continue](livraison-continue.md)
