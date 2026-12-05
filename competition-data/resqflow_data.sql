-- =====================================================================
--  ResQFlow – 2/2 : Données de test
--  À exécuter APRÈS resqflow_schema.sql
--  Import : mysql -u root -p < resqflow_data.sql
--  Données simulées : quartiers, temps de trajet et incidents fictifs.
-- =====================================================================

USE resqflow;

-- =====================================================================
--  DONNÉES
-- =====================================================================

INSERT INTO quartiers (id, nom, latitude, longitude) VALUES
(1,  'Centre-ville',             32.8811, -6.9063),
(2,  'Gare',                     32.8862, -6.9150),
(3,  'Quartier universitaire',   32.8930, -6.8950),
(4,  'Hôpital',                  32.8760, -6.8970),
(5,  'Zone industrielle',        32.8950, -6.9300),
(6,  'Quartier Nord',            32.8990, -6.9080),
(7,  'Quartier Sud',             32.8680, -6.9050),
(8,  'Quartier Est',             32.8840, -6.8850),
(9,  'Quartier Ouest',           32.8800, -6.9250),
(10, 'Entrée de ville (RN)',     32.8700, -6.9400);

INSERT INTO routes (quartier_a_id, quartier_b_id, temps_minutes, etat) VALUES
(1, 2, 4,  'normale'),
(1, 3, 6,  'normale'),
(1, 4, 5,  'normale'),
(1, 6, 7,  'normale'),
(1, 7, 6,  'normale'),
(1, 8, 5,  'normale'),
(1, 9, 6,  'normale'),
(2, 9, 4,  'normale'),
(2, 5, 8,  'normale'),
(3, 8, 5,  'normale'),
(3, 4, 7,  'normale'),
(3, 6, 6,  'normale'),
(4, 7, 4,  'normale'),
(4, 8, 6,  'normale'),
(5, 9, 6,  'normale'),
(5, 10, 5, 'normale'),
(5, 6, 9,  'normale'),
(6, 8, 6,  'ralentie'),
(6, 9, 8,  'normale'),
(7, 10, 9, 'normale'),
(9, 10, 6, 'normale');

INSERT INTO equipes (nom, type, quartier_id, statut) VALUES
('Ambulance A1',          'ambulance',         4,  'disponible'),
('Ambulance A2',          'ambulance',         4,  'disponible'),
('Ambulance A3',          'ambulance',         6,  'disponible'),
('Ambulance A4',          'ambulance',         8,  'indisponible'),
('Pompiers P1',           'pompiers',          1,  'disponible'),
('Pompiers P2',           'pompiers',          5,  'disponible'),
('Pompiers P3',           'pompiers',          9,  'en_route'),
('Police B1',             'police',            1,  'disponible'),
('Police B2',             'police',            7,  'disponible'),
('Police B3',             'police',            3,  'disponible'),
('Protection civile C1',  'protection_civile', 2,  'disponible'),
('Protection civile C2',  'protection_civile', 10, 'disponible');

-- Incidents actifs (gravite à calculer par les équipes)
INSERT INTO incidents (type, description, quartier_id, nb_victimes, gravite, statut, date_signalement) VALUES
('accident', 'Collision entre deux voitures au rond-point, un conducteur coincé', 7, 2, NULL, 'nouveau', '2026-12-10 09:05:00'),
('incendie', 'Fumée noire sortant d''un entrepôt',                                5, 0, NULL, 'nouveau', '2026-12-10 09:08:00'),
('malaise',  'Étudiant inconscient dans l''amphithéâtre',                         3, 1, NULL, 'nouveau', '2026-12-10 09:10:00'),
('autre',    'Fuite de gaz signalée dans un immeuble',                            6, 0, NULL, 'nouveau', '2026-12-10 09:12:00'),
('accident', 'Moto renversée, blessé léger au bras',                               9, 1, NULL, 'nouveau', '2026-12-10 09:15:00'),
('incendie', 'Feu de poubelle près du marché',                                     1, 0, NULL, 'nouveau', '2026-12-10 09:16:00');

-- Historique (incidents résolus, pour les bonus prédictifs / statistiques)
INSERT INTO incidents (type, description, quartier_id, nb_victimes, gravite, statut, date_signalement) VALUES
('accident', 'Accrochage sans blessé grave',                  10, 1, 'moyenne',  'resolu', '2026-11-02 08:20:00'),
('accident', 'Camion renversé sur la route nationale',        10, 3, 'critique', 'resolu', '2026-11-05 17:45:00'),
('incendie', 'Départ de feu dans un atelier',                 5,  0, 'elevee',   'resolu', '2026-11-06 14:10:00'),
('malaise',  'Personne âgée tombée à domicile',               7,  1, 'moyenne',  'resolu', '2026-11-07 10:30:00'),
('accident', 'Piéton percuté devant la gare',                 2,  1, 'elevee',   'resolu', '2026-11-09 18:05:00'),
('incendie', 'Feu de broussailles',                           9,  0, 'faible',   'resolu', '2026-11-11 15:40:00'),
('malaise',  'Malaise cardiaque dans un café',                1,  1, 'critique', 'resolu', '2026-11-12 12:15:00'),
('catastrophe_naturelle', 'Inondation d''une rue après orage', 7, 0, 'elevee',  'resolu', '2026-11-14 21:00:00'),
('accident', 'Collision au carrefour principal',              1,  2, 'elevee',   'resolu', '2026-11-15 08:10:00'),
('autre',    'Fuite de gaz dans un restaurant',               1,  0, 'elevee',   'resolu', '2026-11-16 13:25:00'),
('accident', 'Sortie de route, conducteur blessé',            10, 1, 'elevee',   'resolu', '2026-11-18 22:50:00'),
('malaise',  'Crise d''asthme à la résidence universitaire',  3,  1, 'moyenne',  'resolu', '2026-11-19 07:55:00'),
('incendie', 'Incendie de véhicule sur parking',              2,  0, 'moyenne',  'resolu', '2026-11-21 19:30:00'),
('accident', 'Bus scolaire impliqué dans un accrochage',      7,  5, 'critique', 'resolu', '2026-11-23 07:40:00'),
('malaise',  'Évanouissement au marché',                      1,  1, 'faible',   'resolu', '2026-11-24 11:05:00'),
('accident', 'Accrochage entre deux camions',                 5,  0, 'faible',   'resolu', '2026-11-26 16:20:00'),
('incendie', 'Feu de cuisine dans un appartement',            6,  2, 'elevee',   'resolu', '2026-11-28 20:15:00'),
('accident', 'Moto contre voiture',                           10, 2, 'elevee',   'resolu', '2026-11-30 18:35:00');

-- Affectations de l'historique (exemples)
INSERT INTO affectations (incident_id, equipe_id, date_affectation, date_arrivee, date_fin) VALUES
(7,  12, '2026-11-02 08:22:00', '2026-11-02 08:30:00', '2026-11-02 09:00:00'),
(8,  1,  '2026-11-05 17:46:00', '2026-11-05 18:00:00', '2026-11-05 19:10:00'),
(8,  6,  '2026-11-05 17:46:00', '2026-11-05 17:53:00', '2026-11-05 19:30:00'),
(9,  6,  '2026-11-06 14:11:00', '2026-11-06 14:13:00', '2026-11-06 15:00:00'),
(10, 2,  '2026-11-07 10:32:00', '2026-11-07 10:37:00', '2026-11-07 11:10:00'),
(11, 1,  '2026-11-09 18:06:00', '2026-11-09 18:16:00', '2026-11-09 18:50:00'),
(13, 2,  '2026-11-12 12:16:00', '2026-11-12 12:22:00', '2026-11-12 12:55:00'),
(14, 11, '2026-11-14 21:05:00', '2026-11-14 21:20:00', '2026-11-15 01:00:00'),
(20, 1,  '2026-11-23 07:41:00', '2026-11-23 07:46:00', '2026-11-23 09:00:00'),
(20, 9,  '2026-11-23 07:41:00', '2026-11-23 07:42:00', '2026-11-23 09:30:00');

-- =====================================================================
--  Requêtes utiles (exemples)
-- =====================================================================
-- Incidents à traiter :
--   SELECT * FROM incidents WHERE statut = 'nouveau' ORDER BY date_signalement;
-- Équipes disponibles d'un type donné :
--   SELECT * FROM equipes WHERE statut = 'disponible' AND type = 'ambulance';
-- Graphe utilisable (sans routes bloquées) :
--   SELECT * FROM routes WHERE etat <> 'bloquee';
-- Simuler un imprévu (route bloquée) :
--   UPDATE routes SET etat = 'bloquee' WHERE quartier_a_id = 1 AND quartier_b_id = 7;
