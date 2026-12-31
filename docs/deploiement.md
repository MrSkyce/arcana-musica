# Déploiement

Le déploiement se fait depuis un poste de travail, jamais depuis GitHub : le dépôt est public et n'a aucun accès au compte AWS.

## 1. Préparation, une seule fois

### Accès AWS

L'accès passe par SSO, sans clé enregistrée. Remplacer `mon-profil` par le nom du profil :

```bash
aws configure sso --profile mon-profil
export AWS_PROFILE=mon-profil
aws sso login
```

### Zone DNS

Le domaine parent des applications (`apps.example.com` dans les exemples) est géré par une zone Route 53, partagée avec d'autres applications et créée hors du projet :

```bash
aws route53 create-hosted-zone --name apps.example.com --caller-reference "$(date +%s)" \
  --query '{Id:HostedZone.Id,NameServers:DelegationSet.NameServers}'
```

Chez le registrar, ajouter les quatre serveurs rendus en enregistrements `NS` pour le nom `apps`. Ne pas modifier les serveurs de noms du domaine principal. Vérifier ensuite la délégation :

```bash
dig +short apps.example.com NS
```

### Configuration

Copier `.env.example` vers `.env` et le remplir. Ce fichier est ignoré par Git.

### Régions CDK

Le certificat doit être en `us-east-1`, exigence de CloudFront ; tout le reste est en `eu-west-3`.

```bash
npx cdk bootstrap "aws://$(aws sts get-caller-identity --query Account --output text)/eu-west-3"
npx cdk bootstrap "aws://$(aws sts get-caller-identity --query Account --output text)/us-east-1"
```

## 2. Déployer

Toujours lire le `diff` avant de déployer.

```bash
npm run build --workspace frontend
cd infra
npx cdk diff --all
npx cdk deploy --all
```

Le premier déploiement prend plusieurs minutes, le temps de valider le certificat et de créer la distribution CloudFront.

## 3. Après le premier déploiement

### Créer le compte

L'inscription est désactivée : le compte se crée en ligne de commande. L'identifiant du groupe d'utilisateurs est la sortie `UserPoolId` du déploiement.

```bash
aws cognito-idp admin-create-user --user-pool-id "$USER_POOL_ID" --username "$EMAIL" \
  --user-attributes Name=email,Value="$EMAIL" Name=email_verified,Value=true
```

Un mot de passe provisoire arrive par e-mail, valable 7 jours. La première connexion demande de le changer, puis d'enregistrer une application TOTP.

### Activer le suivi des coûts

L'alerte de budget ne compte que les ressources portant l'étiquette `project`. **Tant que cette étiquette n'est pas activée, l'alerte ne se déclenche jamais.** AWS ne la propose que dans les 24 heures qui suivent le déploiement :

```bash
aws ce update-cost-allocation-tags-status \
  --cost-allocation-tags-status TagKey=project,Status=Active
```

### Enregistrer le jeton ListenBrainz

La synchronisation horaire lit ce jeton : sans lui, elle échoue. Le nom du compte ListenBrainz est la variable `LISTENBRAINZ_USER` de `.env`.

Le jeton se trouve sur <https://listenbrainz.org/settings/>. La commande le demande sans l'afficher ni le garder dans l'historique du terminal :

```bash
read -rs LISTENBRAINZ_TOKEN
aws ssm put-parameter --region eu-west-3 --type SecureString \
  --name /arcana-musica/listenbrainz-token --value "$LISTENBRAINZ_TOKEN"
unset LISTENBRAINZ_TOKEN
```

## Téléphone TOTP perdu

Supprimer puis recréer le compte. Les données ne sont pas rattachées au compte : rien n'est perdu.

```bash
aws cognito-idp admin-delete-user --user-pool-id "$USER_POOL_ID" --username "$EMAIL"
```

Reprendre ensuite « Créer le compte ».

## Revenir en arrière

Redéployer le commit précédent. La pile `ArcanaMusicaData` contient les données de l'utilisateur : elle est protégée contre la suppression et sa table se restaure à un instant choisi des 35 derniers jours.
