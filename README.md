# Personal site

https://ngoc-chien-nguyen.github.io

- `index.html`: guess a tree species from a real laser scan, next to a model from my HUTECH AI Challenge 2025 project (First Prize).
- `luat/`: ask Vietnam's Law on Artificial Intelligence a question. Everything runs in the browser, and no question is sent anywhere.

There is no build step. Open `index.html` to see it locally.

`cong_cu/` holds the script that made `trees.js`.

## Data

- `luat/law.js`: Law No. 134/2025/QH15, from the [Official Gazette](https://congbaocdn.chinhphu.vn/180507251028987904/2026/1/26/l134signed-176941401701024378539.pdf).
- `trees.js`: from [Individual trees in UAV LiDAR point clouds](https://www.kaggle.com/datasets/sentinel3734/uav-point-clouds-of-individual-trees) by Ivan D., [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/). Points below 1 m were removed, each tree keeps at most 1,500 points, and coordinates were centred and rounded. This file keeps the same licence.

An AI assistant built the pages and the law search. The tree model, its features and its results are from the LiDAR-Classification project.
