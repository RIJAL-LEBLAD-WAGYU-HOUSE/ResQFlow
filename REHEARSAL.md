# Répétition du jury

Le poste de démonstration corrigé utilise la base du concours sur [le port 5012](http://127.0.0.1:5012/). La répétition ci-dessous utilise sa propre copie sur le port 5021.

### Essais complémentaires sur le PC de démonstration

| Manipulation du jury | Observation vérifiée |
|---|---|
| Description et gravité SQL à NULL, puis trois victimes | Le dossier reste visible et passe de moyenne à critique à la lecture suivante. Un champ obligatoire mis à NULL ou un quartier inexistant sont refusés par MariaDB. |
| Date zéro ou partielle, nombre de victimes négatif | Le poste indique une heure inconnue et un effectif à vérifier. À priorité égale, un signalement sans heure exploitable vient après les horaires connus. |
| Fermeture ou ralentissement entre la lecture et le clic | Le serveur refuse une ancienne proposition avec HTTP 409. L’interface lit le nouveau trajet. |
| Verrou SQL prolongé sur la ligne de l’ambulance | Le serveur a répondu en 3,14 s. Aucune affectation tardive. Un nouvel essai après libération a créé une seule affectation. |
| Perte des droits de connexion du compte lecteur, puis rétablissement | Le navigateur garde la dernière lecture horodatée, désactive la confirmation et reprend automatiquement la lecture au retour de MariaDB. |
| Suppression du dossier sélectionné, de tous les incidents, puis des quartiers | Le poste réaffiche la sélection disponible et efface les anciens repères lorsque la carte est vide. Le repeuplement apparaît sans recharger la page. |
| 1 000 incidents, 12 lecteurs locaux | 36 lectures HTTP réussies sur 36. Le 95e percentile était de 3,41 s, hors rendu du navigateur. Une autre répétition avec deux vues Edge a affiché les 1 000 lignes en 3,79 s, attente du rafraîchissement comprise. Recherche, filtre, carte et simulation hospitalière ont continué à fonctionner. |
| Deux confirmations concurrentes dans Edge après la fermeture Nord–Université | Les deux postes passent de A3 à 6 min à A1 à 7 min et affichent la même affectation après le clic. SQL confirme une seule affectation ouverte pour #003. Un essai distinct avec six confirmations HTTP simultanées aboutit au même résultat. |
| #025 isolé, puis accueil MedFlow depuis #003 | A2 est d’abord proposée à 13 min pour #025. Une fois le quartier isolé, les deux postes retirent trajet, durée et confirmation. Dans #003, H-C à 11 min cède la place à H-D à 21 min, puis à « Aucune destination admissible ». La réinitialisation rétablit H-C. Le deuxième poste conserve sa propre simulation et SQL garde une seule affectation. |

Ces mesures portent sur des copies isolées du schéma du concours et sur ce PC. Une intervention du jury qui renomme ou supprime une table requise demande une réparation du schéma. En cas de base hors ligne, attendre le retour de « En direct » avant de confirmer.

From this folder on the competition laptop, run `./Rehearse-Jury.ps1` in PowerShell. Keep that console open and open [the practice dashboard](http://127.0.0.1:5021/) in two separate browser tabs. Both tabs share the same temporary MariaDB database. Use **Équipes** to inspect the fleet and **Incidents** to select the case.

| Step | Action | Expected observation |
|---|---|---|
| 1 | In both tabs, open incident **#003**, the unconscious student. | Ambulance A3 is six minutes away from Quartier universitaire. The console shows 10 historical assignment rows and zero open assignments. |
| 2 | Type `block` in the console. Wait for the next dashboard refresh. | Closing the direct Quartier Nord link changes the proposal in both tabs to **A1, seven minutes**, from Hôpital. |
| 3 | Click **Confirmer Ambulance A1** in both tabs close together. Type `status`. | Both tabs converge on the same assignment. SQL shows **11 total rows, one open assignment**, A1 en route to #003. A tab that already refreshed can show **Déjà affectée** instead of a confirmation button. |
| 4 | Type `insert` and select **#025** in both tabs. | A three-victim accident at Entrée de ville (RN) joins the critical queue. It has a proposal while accessible. Leave it unconfirmed for the next step. |
| 5 | Type `isolate`. After refresh, type `status`. | All three incoming links to the district are blocked. #025 shows **Aucun itinéraire** and has zero assignment rows. A1 remains en route to #003. |
| 6 | Type `quit`. | The practice server stops and removes its temporary database and accounts. A new run starts with the original six active incidents. |

The runner reads the two official SQL files from the organizer folder configured on this laptop. To point to another copy, use `./Rehearse-Jury.ps1 -SeedDirectory "C:\path\to\official-sql"`. It uses a loopback MariaDB server on port 3306, the project's existing Python environment and the protected local setup credential. On a second Windows PC it prompts for the local MariaDB administrator password if that credential file is absent. The app receives separate, temporary reader and confirmation accounts. Each launch creates its own rehearsal database.
