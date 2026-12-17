# App « Vente » – conception

## Pourquoi
Robert et sa femme veulent vendre des objets d'occasion (Anibis, Facebook Marketplace, Ricardo) sans perdre de temps à rédiger les annonces ni à chercher le bon prix. Coût : zéro (pas d'abonnement payant).

## Objectifs
- Photos -> annonce complète (titre, description, état, catégorie) générée par IA.
- Prix du marché indicatif (fourchette + prix conseillé) basé sur des annonces comparables en Suisse, avec liens.
- Bouton « Partager » par plateforme.
- Liste « Mes objets » partagée entre les 2 (brouillon / en ligne / vendu).

## Non-objectifs
- Publication 100 % automatique : impossible (aucune API ouverte aux particuliers chez Anibis, FB Marketplace ; Ricardo réservé aux partenaires).
- Multi-utilisateurs au-delà du couple, paiements, messagerie.

## Anti-objectifs
- Pas de frais cachés (tout en version gratuite).
- Pas de saisie fastidieuse : l'IA pré-remplit tout, l'humain corrige.

## Approches considérées
1. App dans Claude (artefact) – pas de clé, mais consomme les quotas Claude. Rejetée par l'utilisateur.
2. **Web app + Gemini gratuit + Supabase gratuit – CHOISIE.**
3. Sans IA – perd l'intérêt principal.

## Décisions
- **Front** : web app installable (PWA), français, mobile d'abord, HTML/JS statique (sans build), hébergée sur GitHub Pages (compte wubert36, nouveau dépôt).
- **IA** : API Google Gemini (modèle Flash gratuit), vision + recherche Google intégrée pour les comparables. Clé collée dans Réglages, stockée sur le téléphone. (Version gratuite : Google peut utiliser les données pour l'entraînement.)
- **Données** : nouveau projet Supabase gratuit. Tables `items` ; photos dans Storage. Connexion par e-mail (lien magique) ; accès limité aux 2 comptes (liste d'e-mails autorisés via RLS).
- **Partager** : copie le texte (adapté à la plateforme) dans le presse-papier, partage des photos via le menu du téléphone (Web Share API ; sinon téléchargement), puis ouvre la page « créer une annonce » de la plateforme.

## Écrans
1. Connexion (e-mail).
2. Mes objets (liste + statut + filtre).
3. Nouvel objet : 1–10 photos + note libre -> « Générer ».
4. Annonce : champs modifiables, prix + fourchette + comparables (liens), boutons Anibis / Marketplace / Ricardo, changer statut.
5. Réglages : clé Gemini, déconnexion.

## Laissé au constructeur
- Compression des photos avant envoi (ex. 1600 px, JPEG).
- Mise en forme exacte des textes par plateforme.
- Icône et couleurs.
