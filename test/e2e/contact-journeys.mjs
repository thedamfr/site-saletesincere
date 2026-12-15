// Fictitious inputs shared by the browser journeys. No generated replies, no external services.
export const journeys = [
  {
    name: 'Charbon · panne au magasin et responsabilité sans les droits',
    path: 'charbon',
    privacy: 0,
    turns: [
      {
        text: 'Au magasin, c’était la panne. Impossible d’encaisser. Seule la responsable avait les droits pour relancer le serveur. On m’a demandé de m’expliquer devant les clients.',
        interest: 3,
        question: /répon|dit/i,
      },
    ],
  },
  {
    name: 'Charbon · le blocage sur le chantier apparaît au deuxième tour',
    path: 'charbon',
    privacy: 1,
    turns: [
      { text: 'Sur le chantier, la grue était en panne.', question: /attendait/ },
      {
        text: 'Je n’avais pas l’autorisation de la remettre en route. Je devais rendre des comptes devant toute l’équipe.',
        interest: 3,
        question: /répon|dit/i,
      },
    ],
  },
  {
    name: 'Charbon · la couturière raconte le geste avant le risque',
    path: 'charbon',
    privacy: 2,
    turns: [
      {
        text: 'J’ai refusé de livrer la robe. J’ai tout recousu à la main pendant deux nuits. La mariée n’a rien vu.',
        interest: 3,
        question: /risqu/i,
      },
      {
        text: 'Si on me reconnaît, je risque de perdre mon emploi.',
        interest: 5,
        question: /changé|depuis/i,
      },
    ],
  },
  {
    name: 'Charbon · le risque est déjà connu quand on aborde le montage',
    path: 'charbon',
    privacy: 1,
    turns: [
      {
        text: 'J’ai annulé la projection. J’ai passé trois heures en cabine. Si ça se sait je perds mon poste.',
        interest: 3,
        question: /trois heures/i,
      },
      {
        text: 'J’ai réparé la copie image par image.',
        interest: 4,
        question: /deviner|public|visible/i,
      },
    ],
  },
  {
    name: 'Fissure · de la pollution de l’IA à la sécheresse locale',
    path: 'fissure',
    episode: 'water',
    title: /ChatGPT consomme de l'eau/,
    turns: [
      {
        text: "Je pense que l'IA ça pollue",
        interest: 1,
        question: /eau|empreinte|pollu|énergie|carbone/i,
      },
      { text: 'Pour moi le vrai sujet, c’est la sécheresse locale.', interest: 3, question: /coût/i },
    ],
  },
  {
    name: 'Fissure · les datacentres dans l’espace, de la suggestion au désaccord',
    path: 'fissure',
    episode: 'orbit',
    title: /Les Datacentres dans l'espace/,
    turns: [
      {
        text: "Les Datacentre dans l'espace c'est une bonne idée",
        interest: 1,
        question: /conclusion|désaccord/i,
      },
      {
        text: 'Le refroidissement ne pose aucun problème.',
        interest: 3,
        question: /coût/i,
      },
    ],
  },
  {
    name: 'Fissure · une piste sur les satellites reste facultative',
    path: 'fissure',
    episode: 'orbit',
    unconfirmed: true,
    turns: [{ text: 'Je crois que les satellites peuvent héberger nos serveurs.' }],
  },
  {
    name: 'Fissure · déléguer pour regagner la confiance, puis dire le prix payé',
    path: 'fissure',
    episode: 'trust',
    title: /avion piloté par Claude/,
    turns: [
      {
        text: 'Dans mon équipe, déléguer à Claude a rétabli la confiance.',
        interest: 3,
        question: /coût/i,
      },
      { text: 'Pour tenir cette ligne, j’ai refusé une promotion.', interest: 5 },
    ],
  },
  {
    name: 'Fissure · le sacrifice précède le désaccord sur la dette',
    path: 'fissure',
    episode: 'debt',
    title: /Claude va payer toutes vos dettes/,
    turns: [
      {
        text: 'J’ai quitté mon poste à cause de la dette technique.',
        interest: 3,
        question: /conclusion|désaccord/i,
      },
      { text: 'Chez nous la dette venait du code.', interest: 5 },
    ],
  },
  {
    name: 'Projet · les photos pour la presse et les salles sont déjà précisées',
    path: 'photographie',
    proof: /dotJS/,
    turns: [
      {
        text: 'Je suis CTO dans une boîte tech. Pour notre conférence tech de 400 personnes à Lyon, on veut des photos pour la presse. Il y aura deux salles en parallèle.',
        question: /une image/i,
      },
      { text: 'La rencontre entre deux générations.', question: /quand/i },
      { text: 'Le lendemain, ça ira très bien.', question: /édition/i },
    ],
  },
  {
    name: 'Projet · un webinaire pour les équipes techniques',
    path: 'contenu',
    proof: /webinaire/i,
    turns: [
      {
        text: 'Je suis au marketing dans une ESN. On prépare un webinaire pour les développeurs. On aimerait montrer un cas client avec notre équipe.',
        question: /dernière fois/i,
      },
      { text: 'On a déjà payé une agence.', question: /régulière|un seul/i },
    ],
  },
]
