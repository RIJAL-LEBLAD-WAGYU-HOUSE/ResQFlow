-- =====================================================================
--  ResQFlow – 1/2 : Création de la base (schéma)
--  Compétition ENSA Khouribga
--  SGBD : MySQL 8 / MariaDB 10+  (localhost)
--  Import : mysql -u root -p < resqflow_schema.sql
--  Puis     : mysql -u root -p < resqflow_data.sql
--  Données simulées : quartiers, temps de trajet et incidents fictifs.
-- =====================================================================

DROP DATABASE IF EXISTS resqflow;
CREATE DATABASE resqflow CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE resqflow;

-- ---------------------------------------------------------------------
-- 1. QUARTIERS : les nœuds de la carte
-- ---------------------------------------------------------------------
CREATE TABLE quartiers (
    id         INT PRIMARY KEY AUTO_INCREMENT,
    nom        VARCHAR(100) NOT NULL,
    latitude   DECIMAL(9,6) NOT NULL,
    longitude  DECIMAL(9,6) NOT NULL
);

-- ---------------------------------------------------------------------
-- 2. ROUTES : les arêtes de la carte (à double sens)
--    temps_minutes = temps de trajet en circulation normale
--    etat : 'ralentie' = temps x2 conseillé, 'bloquee' = impraticable
-- ---------------------------------------------------------------------
CREATE TABLE routes (
    id             INT PRIMARY KEY AUTO_INCREMENT,
    quartier_a_id  INT NOT NULL,
    quartier_b_id  INT NOT NULL,
    temps_minutes  INT NOT NULL,
    etat           ENUM('normale','ralentie','bloquee') NOT NULL DEFAULT 'normale',
    FOREIGN KEY (quartier_a_id) REFERENCES quartiers(id),
    FOREIGN KEY (quartier_b_id) REFERENCES quartiers(id)
);

-- ---------------------------------------------------------------------
-- 3. EQUIPES : les unités d'intervention
-- ---------------------------------------------------------------------
CREATE TABLE equipes (
    id           INT PRIMARY KEY AUTO_INCREMENT,
    nom          VARCHAR(100) NOT NULL,
    type         ENUM('ambulance','pompiers','police','protection_civile') NOT NULL,
    quartier_id  INT NOT NULL,                -- position actuelle
    statut       ENUM('disponible','en_route','sur_place','indisponible')
                 NOT NULL DEFAULT 'disponible',
    FOREIGN KEY (quartier_id) REFERENCES quartiers(id)
);

-- ---------------------------------------------------------------------
-- 4. INCIDENTS : signalements (actifs + historique)
--    gravite = NULL pour les nouveaux incidents : à calculer par votre solution
-- ---------------------------------------------------------------------
CREATE TABLE incidents (
    id                INT PRIMARY KEY AUTO_INCREMENT,
    type              ENUM('accident','incendie','malaise','catastrophe_naturelle','autre') NOT NULL,
    description       TEXT,
    quartier_id       INT NOT NULL,
    nb_victimes       INT NOT NULL DEFAULT 0,
    gravite           ENUM('faible','moyenne','elevee','critique') NULL,
    statut            ENUM('nouveau','en_cours','resolu') NOT NULL DEFAULT 'nouveau',
    date_signalement  DATETIME NOT NULL,
    FOREIGN KEY (quartier_id) REFERENCES quartiers(id)
);

-- ---------------------------------------------------------------------
-- 5. AFFECTATIONS : quelle équipe a été envoyée sur quel incident
-- ---------------------------------------------------------------------
CREATE TABLE affectations (
    id                INT PRIMARY KEY AUTO_INCREMENT,
    incident_id       INT NOT NULL,
    equipe_id         INT NOT NULL,
    date_affectation  DATETIME NOT NULL,
    date_arrivee      DATETIME NULL,
    date_fin          DATETIME NULL,
    FOREIGN KEY (incident_id) REFERENCES incidents(id),
    FOREIGN KEY (equipe_id)   REFERENCES equipes(id)
);
