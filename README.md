# Vente

App mobile pour vendre des objets d'occasion : photos → annonce + prix du marché (Google Gemini gratuit) → partage vers Anibis, Facebook Marketplace et Ricardo.

## Mise en route (une seule fois)

### 1. Supabase (projet « Vente »)
1. **SQL Editor** : colle `supabase/schema.sql`, remplace `EMAIL_1` / `EMAIL_2` par vos 2 e-mails, puis **Run**.
2. **Authentication > Emails > Templates > Magic Link** : ajoute dans le message la ligne
   `Ton code : {{ .Token }}`
   (l'app se connecte avec ce code : sur iPhone, le lien ouvrirait Safari au lieu de l'app).
3. **Authentication > URL Configuration** : mets l'adresse de l'app (ex. `https://wubert36.github.io/vente/`) dans *Site URL* et *Redirect URLs*.
4. **Connect** : copie la clé publique *anon* dans `js/config.js`.
5. Une fois vos 2 comptes créés : **Authentication > Sign In / Providers** → désactive *Allow new users to sign up*.

### 2. Clé Gemini (chacun sur son téléphone)
https://aistudio.google.com/apikey → *Create API key* → à coller dans **Réglages** de l'app.
Version gratuite : quota limité par jour, et Google peut utiliser les données envoyées pour améliorer ses modèles.

### 3. Installer sur le téléphone
Ouvre l'adresse de l'app dans Safari (iPhone) ou Chrome (Android) → *Partager* → *Sur l'écran d'accueil*.

## Utilisation
＋ → photos (jusqu'à 10) + note → **Générer** → corrige si besoin → pour chaque plateforme : **1. Copier texte + photos** (enregistre les photos), puis **2. Ouvrir …** et colle.

## Développement
- Tests : `npm test`
- Test navigateur : `python3 -m http.server 8765` puis `node tests/e2e/e2e.cjs /tmp`
