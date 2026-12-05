"""Core C: minimum travel time on the official two-way road network."""

import networkx as nx


def road_graph(neighborhoods, roads):
    graph = nx.Graph()
    graph.add_nodes_from(row["id"] for row in neighborhoods)
    for road in roads:
        if road["etat"] not in ("normale", "ralentie"):
            continue
        base = road["temps_minutes"]
        if base <= 0:
            # The supplied schema accepts these entries; only this link is unusable.
            continue
        minutes = base * {"normale": 1, "ralentie": 2}[road["etat"]]
        a, b = road["quartier_a_id"], road["quartier_b_id"]
        if not graph.has_edge(a, b) or minutes < graph[a][b]["minutes"]:
            graph.add_edge(a, b, minutes=minutes)
    return graph


def nearest(graph, destination, candidates):
    # One search from the incident compares every candidate on two-way roads.
    times, paths = nx.single_source_dijkstra(graph, destination, weight="minutes")
    reachable = [t for t in candidates if t["quartier_id"] in times]
    if not reachable:
        return None
    team = min(reachable, key=lambda t: (times[t["quartier_id"]], t["id"]))
    start = team["quartier_id"]
    return {
        "equipe_id": team["id"],
        "equipe": team["nom"],
        "minutes": times[start],
        "quartiers": paths[start][::-1],
    }
