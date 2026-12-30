"""Pack the 97 test trees and the model's predictions into trees.js.

Usage: python build_trees.py predictions.csv ../trees.js     (needs: laspy, numpy, pandas)

Source: "Individual trees in UAV LiDAR point clouds", Ivan D., Kaggle, CC BY-NC-SA 4.0.
Changes: ground points below 1 m removed, at most 1,500 points kept per tree, coordinates centred and rounded.
"""
import base64
import json
import sys

import laspy
import numpy as np
import pandas as pd

SPECIES = ["Fir", "Pine", "Spruce", "Alder", "Aspen", "Birch", "Tilia"]
MAX_POINTS = 1500

rng = np.random.default_rng(0)
trees, blobs, offset = [], [], 0
for row in pd.read_csv(sys.argv[1]).itertuples():
    points = laspy.read(row.path).xyz
    points = points[points[:, 2] > 1]
    if len(points) > MAX_POINTS:
        points = points[rng.choice(len(points), MAX_POINTS, replace=False)]
    height = points[:, 2].max()
    points[:, :2] -= np.median(points[:, :2], axis=0)
    # One byte per axis: x and y in -height/2..height/2, z in 0..height.
    scaled = np.column_stack([points[:, 0] / height + 0.5, points[:, 1] / height + 0.5, points[:, 2] / height])
    blob = np.clip(np.rint(scaled * 255), 0, 255).astype(np.uint8).tobytes()
    trees.append([SPECIES.index(row.species), int(row.pred) - 1, round(row.p, 2), round(float(height), 1), offset, len(blob) // 3])
    blobs.append(blob)
    offset += len(blob)

data = {"species": SPECIES, "trees": trees, "points": base64.b64encode(b"".join(blobs)).decode()}
with open(sys.argv[2], "w", encoding="utf-8", newline="\n") as out:
    out.write("// Tree scans: Ivan D., Kaggle, CC BY-NC-SA 4.0. Simplified; this file keeps the same licence.\n")
    out.write("// trees: [true species, predicted species, model confidence, height in m, byte offset, point count]\n")
    out.write("const TREE_DATA = " + json.dumps(data, separators=(",", ":")) + ";\n")
print(len(trees), "trees,", offset // 3, "points")
