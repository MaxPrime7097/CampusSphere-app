# CampusSphere — Server Operations Handbook

**EC2 & Production Operations** — AWS · Ubuntu ARM64 · Docker · Node.js · Nginx · Cloudflare · CloudWatch

Manuel d'exploitation technique de CampusSphere permettant d'installer, déployer, vérifier, diagnostiquer, sécuriser et maintenir le serveur EC2 de production. Les commandes effectivement utilisées et validées y sont distinguées des procédures de maintenance proposées.

> **Voir aussi :** [`DEPLOYMENT.md`](./DEPLOYMENT.md) pour les variables d'environnement, le déploiement frontend Vercel et le rollback.

---

## Environnement de référence

| Élément             | Configuration          |
| ------------------- | ---------------------- |
| Instance            | `t4g.small`            |
| Architecture        | ARM64 (`aarch64`)      |
| OS                  | Ubuntu                 |
| Région AWS          | `us-east-1`            |
| Instance ID         | `<EC2_INSTANCE_ID>`    |
| Projet              | `~/CampusSphere-app`   |
| Backend             | Node.js / Express      |
| Conteneur           | `campussphere-api`     |
| Port interne publié | `127.0.0.1:10000`      |
| Reverse proxy       | Nginx                  |
| API                 | `api.campussphere.app` |
| Base de données     | Supabase PostgreSQL    |
| Monitoring          | CloudWatch + SNS Email |

---

## 1. Connexion et identification du serveur

### 1.1 Connexion SSH

Depuis votre poste local :

```bash
ssh -i "ton-fichier.pem" ubuntu@IP_PUBLIQUE_EC2
```

Remplacez le chemin de la clé et l'adresse IP par les valeurs de l'instance. Ne partagez jamais la clé privée.

### 1.2 Identifier le serveur

```bash
whoami
hostname
hostnamectl
uname -a
uname -m
uptime
date
timedatectl
```

Pour vérifier l'architecture ARM64 :

```bash
uname -m
```

Résultat attendu :

```text
aarch64
```

### 1.3 Informations système

```bash
lsb_release -a
cat /etc/os-release
lscpu
free -h
df -h
lsblk
```

### 1.4 Vérifier les ressources

```bash
top
```

Ou, si disponible :

```bash
htop
```

Pour surveiller la mémoire :

```bash
free -h
```

Pour surveiller le disque :

```bash
df -h /
```

Pour vérifier le swap :

```bash
swapon --show
```

---

## 2. Mise à jour et préparation d'Ubuntu

### 2.1 Actualiser les paquets

```bash
sudo apt update
```

### 2.2 Mettre à jour le système

```bash
sudo apt upgrade -y
```

### 2.3 Installer les utilitaires nécessaires

```bash
sudo apt install -y \
  curl \
  wget \
  unzip \
  git \
  ca-certificates \
  gnupg \
  lsb-release \
  jq \
  htop \
  net-tools
```

### 2.4 Nettoyer les anciens paquets

```bash
sudo apt autoremove -y
sudo apt autoclean
```

### 2.5 Vérifier les mises à jour nécessitant un redémarrage

```bash
if [ -f /var/run/reboot-required ]; then
    cat /var/run/reboot-required
else
    echo "No reboot required"
fi
```

Redémarrage :

```bash
sudo reboot
```

Après le redémarrage, reconnectez-vous et vérifiez :

```bash
uptime
cd ~/CampusSphere-app
docker compose ps
```

Il a été vérifié après redémarrage que le conteneur backend revient automatiquement en état `healthy`.

---

## 3. Docker et Docker Compose

Docker est le cœur de l'exécution du backend CampusSphere sur EC2.

### 3.1 Vérifier Docker

```bash
docker --version
docker compose version
```

Vérifier son état :

```bash
sudo systemctl status docker
```

Démarrer Docker :

```bash
sudo systemctl start docker
```

Activer son démarrage automatique :

```bash
sudo systemctl enable docker
```

### 3.2 Informations Docker

```bash
docker info
```

Afficher les conteneurs :

```bash
docker ps
```

Afficher tous les conteneurs, y compris arrêtés :

```bash
docker ps -a
```

Afficher les images :

```bash
docker images
```

Afficher les volumes :

```bash
docker volume ls
```

Afficher les réseaux :

```bash
docker network ls
```

### 3.3 Accéder au projet

```bash
cd ~/CampusSphere-app
ls -la
```

Afficher les services définis dans Docker Compose :

```bash
docker compose config --services
```

Valider la configuration :

```bash
docker compose config
```

> **Attention :** `docker compose config` peut afficher des variables sensibles interpolées. Ne partagez pas sa sortie sans l'avoir vérifiée.

### 3.4 Vérifier les conteneurs du projet

```bash
docker compose ps
```

Afficher les conteneurs actifs :

```bash
docker compose ps --status running
```

Afficher les ressources consommées :

```bash
docker stats
```

Ou uniquement le backend :

```bash
docker stats campussphere-api
```

### 3.5 Consulter les logs

Tous les services :

```bash
docker compose logs
```

Les 100 dernières lignes :

```bash
docker compose logs --tail=100
```

Suivre les logs en direct :

```bash
docker compose logs -f
```

Uniquement le backend :

```bash
docker compose logs -f backend
```

Quitter le suivi avec `Ctrl + C`.

### 3.6 Redémarrer le backend

```bash
cd ~/CampusSphere-app
docker compose restart backend
docker compose ps
```

### 3.7 Arrêter et démarrer

Arrêter les services :

```bash
docker compose stop
```

Les redémarrer :

```bash
docker compose start
```

> **Note :** `stop` arrête les services sans supprimer les conteneurs.

### 3.8 Recréer le backend

Après une modification nécessitant une reconstruction :

```bash
cd ~/CampusSphere-app
docker compose up -d --build backend
docker compose ps
docker compose logs --tail=100 backend
```

> Cette commande est une procédure de redéploiement proposée. Avant de l'utiliser en production, vérifiez le nom réel du service avec `docker compose config --services` et assurez-vous que les migrations et changements de configuration nécessaires sont prêts.

---

## 4. Git et déploiement de CampusSphere

Dépôt utilisé : `MaxPrime7097/CampusSphere-app`

### 4.1 Vérifier le dépôt

```bash
cd ~/CampusSphere-app
git status
git branch --show-current
git log -1 --oneline
git remote -v
```

### 4.2 Récupérer les modifications

Avant toute mise à jour :

```bash
git status
```

Si le dépôt est propre et que vous voulez récupérer les dernières modifications de la branche suivie :

```bash
git pull --ff-only
```

Si Git signale des modifications locales, arrêtez-vous et examinez-les avant de continuer.

### 4.3 Reconstruire et déployer

Après avoir récupéré une version validée :

```bash
docker compose build backend
docker compose up -d backend
```

Ou en une seule opération :

```bash
docker compose up -d --build backend
```

Vérifier immédiatement :

```bash
docker compose ps
docker compose logs --tail=100 backend
```

### 4.4 Vérifier l'historique de déploiement

```bash
git log -10 --oneline
docker images
docker ps -a
```

> **Important :** n'exécutez pas automatiquement `git reset --hard`, `docker compose down -v` ou `docker system prune -a` pour résoudre un problème de déploiement. Ces commandes peuvent provoquer des pertes de données ou rendre un rollback plus difficile.

---

## 5. Nginx et reverse proxy

Dans notre architecture, Nginx reçoit les requêtes HTTPS et les transmet au backend qui écoute sur localhost (`127.0.0.1:10000`).

### 5.1 Vérifier Nginx

```bash
sudo systemctl status nginx
```

Démarrer :

```bash
sudo systemctl start nginx
```

Redémarrer :

```bash
sudo systemctl restart nginx
```

Recharger sa configuration sans redémarrage complet :

```bash
sudo systemctl reload nginx
```

### 5.2 Tester la configuration

Avant chaque modification :

```bash
sudo nginx -t
```

Si le résultat est positif :

```text
syntax is ok
test is successful
```

Rechargez ensuite Nginx :

```bash
sudo systemctl reload nginx
```

### 5.3 Consulter les fichiers de configuration

```bash
ls -la /etc/nginx/sites-available/
ls -la /etc/nginx/sites-enabled/
```

Afficher la configuration effective :

```bash
sudo nginx -T
```

Pour rechercher la configuration de l'API :

```bash
sudo grep -R "api.campussphere.app" /etc/nginx/
```

### 5.4 Consulter les logs Nginx

Logs d'accès :

```bash
sudo tail -f /var/log/nginx/access.log
```

Logs d'erreurs :

```bash
sudo tail -f /var/log/nginx/error.log
```

Les 100 dernières erreurs :

```bash
sudo tail -n 100 /var/log/nginx/error.log
```

### 5.5 Limite de taille des fichiers

Directive configurée dans `/etc/nginx/sites-available/api.campussphere.app` :

```nginx
client_max_body_size 100M;
```

Cette directive permet de gérer les uploads volumineux.

### 5.6 Proxy WebSockets (`/ws/`)

Validé en production pour `/ws/notifications/`, `/ws/chat/:id/`, `/ws/conversations/:id/` et `/ws/quiz-live/:roomCode/`.

En haut de `/etc/nginx/sites-available/api.campussphere.app` (en dehors du bloc `server`) :

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}
```

Dans le bloc `server { ... }` de `api.campussphere.app` :

```nginx
location /ws/ {
    proxy_pass http://127.0.0.1:10000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection $connection_upgrade;

    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    proxy_read_timeout 3600s;
    proxy_send_timeout 3600s;
    proxy_connect_timeout 10s;
    proxy_buffering off;
}
```

Après toute modification :

```bash
sudo nginx -t && sudo systemctl reload nginx
```

---

## 6. HTTPS et Certbot

Le certificat SSL de `api.campussphere.app` a été installé avec Certbot.

### 6.1 Vérifier Certbot

```bash
certbot --version
```

### 6.2 Afficher les certificats

```bash
sudo certbot certificates
```

### 6.3 Vérifier le renouvellement automatique

```bash
sudo systemctl status certbot.timer
```

### 6.4 Tester le renouvellement

```bash
sudo certbot renew --dry-run
```

### 6.5 Renouveler manuellement

```bash
sudo certbot renew
```

Ne forcez pas le renouvellement inutilement : Certbot gère normalement les échéances automatiquement.

---

## 7. Vérifier l'API CampusSphere

### 7.1 Tester l'API publique

```bash
curl -i https://api.campussphere.app/api/health/
```

Résultat attendu : HTTP `200 OK`, avec une réponse indiquant notamment que la base de données est opérationnelle.

### 7.2 Tester uniquement le code HTTP

```bash
curl -s -o /dev/null -w "%{http_code}\n" \
  https://api.campussphere.app/api/health/
```

### 7.3 Vérifier la durée de réponse

```bash
curl -s -o /dev/null \
  -w "HTTP: %{http_code}\nTime: %{time_total}s\n" \
  https://api.campussphere.app/api/health/
```

### 7.4 Tester localement le backend

```bash
curl -i http://127.0.0.1:10000/api/health/
```

Cette commande permet de distinguer un problème Nginx/DNS/HTTPS d'un problème backend.

### 7.5 Tester le handshake WebSocket

```bash
curl --http1.1 -i \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  -H "Sec-WebSocket-Version: 13" \
  "https://api.campussphere.app/ws/notifications/"
```

Résultat attendu sans ticket : `HTTP/1.1 401 Unauthorized` (signe que l'upgrade atteint bien le serveur WebSocket Node). Si la réponse est `426 Upgrade Required`, Nginx ne relaie pas les en-têtes `Upgrade` / `Connection`.

### 7.6 Tester les ports ouverts

```bash
sudo ss -tulpn
```

Ou :

```bash
sudo ss -tulpn | grep -E ':80|:443|:10000'
```

Dans notre configuration, le backend est publié uniquement sur `127.0.0.1:10000`, pas directement sur toutes les interfaces réseau.

---

## 8. AWS CLI et IAM

AWS CLI v2 pour ARM64 est installé sur l'instance.

### 8.1 Installation

Commandes utilisées :

```bash
sudo apt update
sudo apt install -y unzip curl

curl "https://awscli.amazonaws.com/awscli-exe-linux-aarch64.zip" \
  -o "awscliv2.zip"

unzip awscliv2.zip
sudo ./aws/install
```

### 8.2 Vérification

```bash
aws --version
```

### 8.3 Vérifier l'identité IAM

```bash
aws sts get-caller-identity
```

L'instance utilise le rôle IAM : `CampusSphere-EC2-Monitoring`.

### 8.4 Vérifier la région

```bash
aws configure get region
```

Pour les commandes de notre infrastructure, utiliser : `--region us-east-1`.

### 8.5 Nettoyer les fichiers d'installation

Après avoir confirmé que l'installation fonctionne :

```bash
rm -rf aws awscliv2.zip
```

> **Sécurité :** aucune clé AWS permanente n'est configurée avec `aws configure`. L'instance utilise son rôle IAM. Ne créez pas de clés d'accès simplement pour corriger une erreur de credentials.

---

## 9. Gestion de l'espace disque et du stockage

Un incident disque important a déjà eu lieu : le cache de construction Docker occupait environ 20 GB.

### 9.1 Vérifier le disque

```bash
df -h
df -h /
```

### 9.2 Vérifier Docker

```bash
docker system df
```

### 9.3 Examiner les images

```bash
docker images
```

### 9.4 Nettoyer le cache de construction

Commande utilisée :

```bash
docker builder prune
```

Pour afficher l'espace récupérable avant nettoyage :

```bash
docker builder du
```

### 9.5 Nettoyage interactif plus complet

```bash
docker system prune
```

Cette commande supprime les ressources Docker inutilisées après confirmation. Examinez bien ce qu'elle propose avant de confirmer.

Évitez de lancer sans analyse :

```bash
docker system prune -a --volumes
```

Cela pourrait supprimer des images nécessaires et des volumes contenant des données.

---

## 10. RAM et Swap

Le serveur possède environ 2 GB de RAM et un swap de 2 GB.

### 10.1 Vérifier la mémoire

```bash
free -h
```

### 10.2 Vérifier le swap

```bash
swapon --show
cat /proc/swaps
```

### 10.3 Vérifier la configuration

```bash
cat /etc/fstab
```

### 10.4 Vérifier les processus consommateurs

Mémoire :

```bash
ps aux --sort=-%mem | head -20
```

CPU :

```bash
ps aux --sort=-%cpu | head -20
```

Ne supprimez pas le fichier swap et ne le recréez pas sans vérifier sa configuration actuelle.

---

## 11. Journaux système et diagnostic

### 11.1 Journaux du système

```bash
sudo journalctl -xe
```

### 11.2 Journaux des dernières heures

```bash
sudo journalctl --since "1 hour ago"
```

### 11.3 Journaux du démarrage actuel

```bash
sudo journalctl -b
```

### 11.4 Erreurs du démarrage précédent

```bash
sudo journalctl -b -1 -p err
```

### 11.5 État des services

```bash
sudo systemctl --failed
```

### 11.6 État de Docker

```bash
sudo journalctl -u docker --since "1 hour ago"
```

### 11.7 État de Nginx

```bash
sudo journalctl -u nginx --since "1 hour ago"
```

---

## 12. Réseau et connectivité

### 12.1 Vérifier les interfaces

```bash
ip addr
```

### 12.2 Vérifier les routes

```bash
ip route
```

### 12.3 Vérifier le DNS

```bash
nslookup api.campussphere.app
# ou
dig api.campussphere.app
```

### 12.4 Vérifier la connectivité Internet

```bash
curl -I https://www.google.com
```

### 12.5 Vérifier la connexion HTTPS

```bash
curl -Iv https://api.campussphere.app
```

### 12.6 Vérifier les ports

```bash
sudo ss -tulpn
```

### 12.7 Vérifier le pare-feu UFW

```bash
sudo ufw status verbose
```

> Ne modifiez pas les règles UFW sans avoir vérifié les règles du Security Group AWS. Conservez l'accès SSH et n'exposez jamais directement le port backend `10000`.

---

## 13. CloudWatch Agent — Monitoring

Cette partie reprend les commandes réellement utilisées pour installer et vérifier le monitoring.

### 13.1 Installer CloudWatch Agent ARM64

```bash
wget https://amazoncloudwatch-agent.s3.amazonaws.com/ubuntu/arm64/latest/amazon-cloudwatch-agent.deb
sudo dpkg -i -E ./amazon-cloudwatch-agent.deb
```

### 13.2 Vérifier la version

```bash
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a version
```

### 13.3 Configuration

Fichier : `/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json`

Ouvrir :

```bash
sudo nano /opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json
```

Configuration utilisée :

```json
{
  "agent": {
    "metrics_collection_interval": 60,
    "run_as_user": "root"
  },
  "metrics": {
    "namespace": "CampusSphere/EC2",
    "append_dimensions": {
      "InstanceId": "${aws:InstanceId}"
    },
    "metrics_collected": {
      "mem": {
        "measurement": [
          "mem_used_percent"
        ],
        "metrics_collection_interval": 60
      },
      "disk": {
        "measurement": [
          "used_percent"
        ],
        "resources": [
          "/"
        ],
        "metrics_collection_interval": 60
      }
    }
  }
}
```

### 13.4 Charger la configuration et démarrer

```bash
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl \
  -a fetch-config \
  -m ec2 \
  -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json \
  -s
```

### 13.5 Vérifier le service

```bash
sudo systemctl status amazon-cloudwatch-agent
```

### 13.6 Vérifier le statut détaillé

```bash
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
```

### 13.7 Vérifier les logs

```bash
sudo tail -n 40 /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log
```

Suivre les logs en direct :

```bash
sudo tail -f /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log
```

### 13.8 Vérifier les métriques AWS

```bash
aws cloudwatch list-metrics \
  --namespace CampusSphere/EC2 \
  --region us-east-1
```

Afficher uniquement les noms :

```bash
aws cloudwatch list-metrics \
  --namespace CampusSphere/EC2 \
  --region us-east-1 \
  --query "Metrics[].MetricName" \
  --output table
```

Métriques confirmées :

- `mem_used_percent`
- `disk_used_percent`

### 13.9 Vérifier les alarmes

```bash
aws cloudwatch describe-alarms \
  --region us-east-1 \
  --query "MetricAlarms[].{Name:AlarmName,State:StateValue,Reason:StateReason}" \
  --output table
```

Uniquement les alarmes en état `ALARM` :

```bash
aws cloudwatch describe-alarms \
  --region us-east-1 \
  --state-value ALARM
```

Historique :

```bash
aws cloudwatch describe-alarm-history \
  --region us-east-1 \
  --max-records 20
```

### 13.10 Vérifier la CPU

La métrique CPU est native à EC2 :

```bash
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=<EC2_INSTANCE_ID> \
  --start-time "$(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%SZ)" \
  --end-time "$(date -u +%Y-%m-%dT%H:%M:%SZ)" \
  --period 300 \
  --statistics Average \
  --region us-east-1
```

---

## 14. SNS — Notifications par email

La création du topic (`CampusSphere-Alerts`) et la confirmation de l'abonnement ont été réalisées dans AWS Console.

Pour consulter les abonnements depuis EC2 (nécessite les permissions de lecture sur le rôle IAM) :

```bash
aws sns list-subscriptions-by-topic \
  --topic-arn arn:aws:sns:us-east-1:<AWS_ACCOUNT_ID>:CampusSphere-Alerts \
  --region us-east-1
```

Pour consulter les attributs du topic :

```bash
aws sns get-topic-attributes \
  --topic-arn arn:aws:sns:us-east-1:<AWS_ACCOUNT_ID>:CampusSphere-Alerts \
  --region us-east-1
```

> Ces deux commandes sont des commandes de vérification proposées (non encore confirmées comme exécutées).

---

## 15. Vérifications quotidiennes et hebdomadaires

### Chaque jour (2 à 3 minutes)

```bash
cd ~/CampusSphere-app
docker compose ps
curl -s https://api.campussphere.app/api/health/
free -h
df -h /
```

### Chaque semaine

```bash
docker stats --no-stream
docker system df
sudo systemctl --failed
sudo certbot certificates
sudo systemctl status amazon-cloudwatch-agent
aws cloudwatch describe-alarms --region us-east-1
```

### Avant chaque déploiement

```bash
cd ~/CampusSphere-app
git status
git log -1 --oneline
docker compose config --services
docker compose config -q
df -h /
free -h
```

### Après chaque déploiement

```bash
docker compose ps
docker compose logs --tail=100 backend
curl -i http://127.0.0.1:10000/api/health/
curl -i https://api.campussphere.app/api/health/
```

### Chaque mois

```bash
sudo apt update
sudo apt list --upgradable
sudo certbot renew --dry-run
sudo journalctl --disk-usage
docker system df
```

---

## 16. Procédures de dépannage rapide

### Cas 1 — L'API ne répond plus

```bash
cd ~/CampusSphere-app
docker compose ps
docker compose logs --tail=100 backend
curl -i http://127.0.0.1:10000/api/health/
sudo systemctl status nginx
```

Si le backend est arrêté, examinez les logs avant de tenter un redémarrage.

### Cas 2 — Nginx retourne une erreur 502

```bash
sudo nginx -t
sudo systemctl status nginx
docker compose ps
curl -i http://127.0.0.1:10000/api/health/
sudo tail -n 100 /var/log/nginx/error.log
```

### Cas 3 — Le serveur manque d'espace

```bash
df -h
docker system df
sudo du -xhd1 /var 2>/dev/null | sort -h
sudo du -xhd1 /home/ubuntu 2>/dev/null | sort -h
```

Examinez ensuite les caches Docker et les journaux avant toute suppression.

### Cas 4 — Le serveur manque de RAM

```bash
free -h
docker stats --no-stream
ps aux --sort=-%mem | head -20
sudo journalctl -k -p warning
```

### Cas 5 — CloudWatch ne reçoit plus les métriques

```bash
sudo systemctl status amazon-cloudwatch-agent
sudo /opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a status
sudo tail -n 100 /opt/aws/amazon-cloudwatch-agent/logs/amazon-cloudwatch-agent.log
aws sts get-caller-identity
```

### Cas 6 — Docker ne démarre plus

```bash
sudo systemctl status docker
sudo journalctl -u docker -n 100
sudo systemctl restart docker
cd ~/CampusSphere-app
docker compose ps
```

### Cas 7 — Les WebSockets échouent (`426 Upgrade Required`)

Vérifiez que `/etc/nginx/sites-available/api.campussphere.app` contient bien le bloc `map $http_upgrade $connection_upgrade` et le bloc `location /ws/` (voir [section 5.6](#56-proxy-websockets-ws)), puis testez :

```bash
sudo nginx -t && sudo systemctl reload nginx
curl --http1.1 -i \
  -H "Connection: Upgrade" \
  -H "Upgrade: websocket" \
  -H "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==" \
  -H "Sec-WebSocket-Version: 13" \
  "https://api.campussphere.app/ws/notifications/"
```

---

## 17. Les commandes à ne jamais exécuter à l'aveugle

| Commande                           | Risque                                             |
| ---------------------------------- | -------------------------------------------------- |
| `docker compose down -v`           | Peut supprimer des volumes Docker                  |
| `docker system prune -a --volumes` | Supprime beaucoup de ressources Docker inutilisées |
| `git reset --hard`                 | Efface les modifications locales                   |
| `rm -rf`                           | Suppression définitive de fichiers                 |
| `sudo reboot`                      | Interruption temporaire de production              |
| `sudo ufw enable`                  | Peut couper l'accès SSH si mal configuré           |
| `docker compose down`              | Interrompt les services                            |

Règle en production : **diagnostiquer → sauvegarder si nécessaire → modifier → vérifier → intervenir**.

---

## 18. Tableau de référence opérationnel

| Besoin               | Commande                                            |
| -------------------- | --------------------------------------------------- |
| État des conteneurs  | `docker compose ps`                                 |
| Logs backend         | `docker compose logs -f backend`                    |
| Redémarrer backend   | `docker compose restart backend`                    |
| Reconstruire backend | `docker compose up -d --build backend`              |
| Vérifier l'API       | `curl -i https://api.campussphere.app/api/health/`  |
| Vérifier Nginx       | `sudo nginx -t`                                     |
| Recharger Nginx      | `sudo systemctl reload nginx`                       |
| État du serveur      | `uptime`                                            |
| RAM                  | `free -h`                                           |
| Disque               | `df -h`                                             |
| Swap                 | `swapon --show`                                     |
| Ressources Docker    | `docker stats`                                      |
| Espace Docker        | `docker system df`                                  |
| Identité AWS         | `aws sts get-caller-identity`                       |
| État CloudWatch      | `sudo systemctl status amazon-cloudwatch-agent`     |
| Alarmes CloudWatch   | `aws cloudwatch describe-alarms --region us-east-1` |

---

## 19. Ce qui reste à documenter ou à vérifier

Éléments de l'infrastructure dont l'installation ou l'état complet reste à formaliser :

| Élément                         | État de la documentation                                                    |
| ------------------------------- | --------------------------------------------------------------------------- |
| Docker et Compose               | Commandes de gestion documentées ; installation initiale exacte à confirmer |
| Nginx                           | Commandes de gestion et proxy WebSocket documentés ; installation initiale à confirmer |
| Certbot                         | Commandes de vérification documentées                                       |
| Configuration Cloudflare        | Réalisée dans le tableau de bord                                            |
| Supabase                        | Configuration externe, pas d'installation sur EC2                           |
| S3                              | Configuration AWS externe                                                   |
| Bedrock                         | Service AWS externe                                                         |
| Déploiement initial Git/Docker  | Procédure de déploiement documentée, séquence initiale exacte à confirmer   |
| Sauvegardes et restauration     | Procédure complète à formaliser                                             |
| Sécurité SSH et Security Groups | État actuel à auditer                                                       |

> **Recommandation :** conserver ce manuel comme référence d'exploitation, puis formaliser une procédure complète de sauvegarde/restauration et un processus de rollback testé.
