const express = require("express");
const cors = require("cors");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: "1mb" }));

const EDGE_PATTERN = /^[A-Z]->[A-Z]$/;

function normalizeEdgeInput(value) {
  if (typeof value !== "string") {
    return null;
  }

  // Challenge asks to trim first, then validate exact X->Y format.
  // We intentionally do not strip inner spaces.
  return value.trim();
}

function hasDirectedCycle(nodes, adjacency) {
  const state = new Map(); // 0 = unvisited, 1 = in stack, 2 = done

  function dfs(node) {
    state.set(node, 1);

    const kids = adjacency.get(node) || [];
    for (const child of kids) {
      const childState = state.get(child) || 0;
      if (childState === 1) {
        return true;
      }
      if (childState === 0 && dfs(child)) {
        return true;
      }
    }

    state.set(node, 2);
    return false;
  }

  for (const node of nodes) {
    if ((state.get(node) || 0) === 0 && dfs(node)) {
      return true;
    }
  }

  return false;
}

function buildNestedTree(root, adjacency) {
  const children = adjacency.get(root) || [];
  const branch = {};

  for (const child of children) {
    branch[child] = buildNestedTree(child, adjacency);
  }

  return branch;
}

function getDepth(root, adjacency) {
  const kids = adjacency.get(root) || [];
  if (kids.length === 0) {
    return 1;
  }

  let deepest = 0;
  for (const child of kids) {
    deepest = Math.max(deepest, getDepth(child, adjacency));
  }

  return deepest + 1;
}

function buildComponents(nodes, outgoing, incoming) {
  const visited = new Set();
  const components = [];

  for (const start of nodes) {
    if (visited.has(start)) {
      continue;
    }

    const queue = [start];
    const part = [];
    visited.add(start);

    while (queue.length > 0) {
      const current = queue.shift();
      part.push(current);

      const neighbors = [
        ...(outgoing.get(current) || []),
        ...(incoming.get(current) || [])
      ];

      for (const next of neighbors) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }

    part.sort();
    components.push(part);
  }

  return components;
}

app.get("/", (_req, res) => {
  res.json({ ok: true, message: "BFHL API is running" });
});

app.post("/bfhl", (req, res) => {
  const payload = req.body;

  if (!payload || !Array.isArray(payload.data)) {
    return res.status(400).json({
      error: "Invalid payload. Expected { data: [] }"
    });
  }

  const invalidEntries = [];
  const duplicateEdges = [];
  const seenValidEdges = new Set();
  const duplicateTracker = new Set();

  const allNodes = new Set();
  const outgoing = new Map();
  const incoming = new Map();
  const indegree = new Map();
  const parentByChild = new Map();

  for (const entry of payload.data) {
    const compact = normalizeEdgeInput(entry);
    if (!compact || !EDGE_PATTERN.test(compact)) {
      invalidEntries.push(entry);
      continue;
    }

    const [parent, child] = compact.split("->");
    if (parent === child) {
      invalidEntries.push(entry);
      continue;
    }

    if (seenValidEdges.has(compact)) {
      if (!duplicateTracker.has(compact)) {
        duplicateEdges.push(compact);
        duplicateTracker.add(compact);
      }
      continue;
    }
    seenValidEdges.add(compact);

    allNodes.add(parent);
    allNodes.add(child);

    // First parent wins. Ignore future parents for same child.
    if (parentByChild.has(child)) {
      continue;
    }
    parentByChild.set(child, parent);

    if (!outgoing.has(parent)) {
      outgoing.set(parent, []);
    }
    outgoing.get(parent).push(child);

    if (!incoming.has(child)) {
      incoming.set(child, []);
    }
    incoming.get(child).push(parent);

    indegree.set(child, (indegree.get(child) || 0) + 1);
    if (!indegree.has(parent)) {
      indegree.set(parent, indegree.get(parent) || 0);
    }
  }

  // Keep traversal deterministic for cleaner output.
  for (const [node, children] of outgoing.entries()) {
    children.sort();
    outgoing.set(node, children);
  }

  const sortedNodes = [...allNodes].sort();
  const components = buildComponents(sortedNodes, outgoing, incoming);

  const hierarchies = [];
  let totalCycles = 0;
  let largestTreeRoot = null;
  let largestTreeDepth = -1;

  for (const componentNodes of components) {
    const componentSet = new Set(componentNodes);

    const subAdjacency = new Map();
    for (const node of componentNodes) {
      const next = (outgoing.get(node) || []).filter((n) => componentSet.has(n));
      subAdjacency.set(node, next);
    }

    const cycleFound = hasDirectedCycle(componentNodes, subAdjacency);
    if (cycleFound) {
      totalCycles += 1;
      hierarchies.push({
        root: componentNodes[0],
        has_cycle: true,
        tree: {}
      });
      continue;
    }

    const roots = componentNodes
      .filter((node) => (indegree.get(node) || 0) === 0)
      .sort();

    const root = roots.length > 0 ? roots[0] : componentNodes[0];
    const tree = { [root]: buildNestedTree(root, subAdjacency) };
    const depth = getDepth(root, subAdjacency);

    if (
      depth > largestTreeDepth ||
      (depth === largestTreeDepth && largestTreeRoot && root < largestTreeRoot) ||
      largestTreeRoot === null
    ) {
      largestTreeDepth = depth;
      largestTreeRoot = root;
    }

    hierarchies.push({
      root,
      depth,
      tree
    });
  }

  const summary = {
    total_trees: hierarchies.filter((item) => !item.has_cycle).length,
    total_cycles: totalCycles,
    largest_tree_root: largestTreeRoot
  };

  return res.json({
    user_id: process.env.USER_ID || "Gouthamreddy_23072005",
    email_id: process.env.EMAIL_ID || "gp4791@srmist.edu",
    college_roll_number: process.env.COLLEGE_ROLL || "RA2311003020259",
    hierarchies,
    invalid_entries: invalidEntries,
    duplicate_edges: duplicateEdges,
    summary
  });
});

app.listen(PORT, () => {
  console.log(`BFHL API listening on port ${PORT}`);
});
