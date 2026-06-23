"""Simple hierarchical layout for dependency graph nodes.

Applies a left-to-right layered layout similar to dagre without
requiring the dagre library on the backend. The frontend can
apply @dagrejs/dagre for final polish, but this gives sensible
initial positions.
"""


def apply_layout(
    node_ids: list[str],
    edges: list[tuple[str, str]],
    node_width: int = 200,
    node_height: int = 80,
    horizontal_gap: int = 100,
    vertical_gap: int = 60,
    direction: str = "LR",
) -> dict[str, dict[str, float]]:
    """Assign (x, y) positions using a simple layered layout.

    Returns: {node_id: {x: float, y: float}}
    """
    if not node_ids:
        return {}

    # Build adjacency and reverse adjacency
    out_edges: dict[str, list[str]] = {nid: [] for nid in node_ids}
    in_edges: dict[str, list[str]] = {nid: [] for nid in node_ids}

    for src, tgt in edges:
        if src in out_edges and tgt in in_edges:
            out_edges[src].append(tgt)
            in_edges[tgt].append(src)

    # Assign layers (topological sort)
    layer: dict[str, int] = {}
    visited: set[str] = set()

    def assign_layer(node: str, current_layer: int):
        if node in visited:
            return
        # If this node already has a layer, use max
        if node in layer:
            layer[node] = max(layer[node], current_layer)
        else:
            layer[node] = current_layer
        visited.add(node)
        for child in out_edges[node]:
            assign_layer(child, current_layer + 1)

    # Start from root nodes (no incoming edges)
    roots = [nid for nid in node_ids if len(in_edges.get(nid, [])) == 0]
    if not roots:
        # Fallback: use first node
        roots = [node_ids[0]]

    for root in roots:
        assign_layer(root, 0)

    # Handle disconnected nodes
    for nid in node_ids:
        if nid not in layer:
            layer[nid] = 0
        visited.discard(nid)

    # Count nodes per layer for vertical positioning
    layer_nodes: dict[int, list[str]] = {}
    for nid, l in layer.items():
        layer_nodes.setdefault(l, []).append(nid)

    # Assign positions
    positions: dict[str, dict[str, float]] = {}
    for l, nodes in sorted(layer_nodes.items()):
        total_height = len(nodes) * (node_height + vertical_gap) - vertical_gap
        start_y = -total_height / 2
        for i, nid in enumerate(sorted(nodes)):
            x = float(l * (node_width + horizontal_gap))
            y = start_y + i * (node_height + vertical_gap)
            positions[nid] = {"x": x, "y": y}

    return positions
