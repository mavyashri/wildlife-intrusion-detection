# Dataset contract

Images are intentionally not committed: wildlife datasets have their own licenses and a useful classifier must match the animals and camera conditions in the deployment region.

Use reviewed, legally reusable images and arrange them as follows:

```text
data/
  train/leopard/*.jpg
  train/elephant/*.jpg
  train/wild_boar/*.jpg
  val/leopard/*.jpg
  val/elephant/*.jpg
  val/wild_boar/*.jpg
```

Keep a subject/location-separated validation set to prevent near-duplicate leakage. Record source URL, license, region, reviewer and consent in `dataset.csv`; use `dataset.example.csv` as the template. Do not train on copyrighted search-result images or sensitive location metadata.

Potential sources that must be reviewed against your intended use include iNaturalist research exports, Snapshot Serengeti and regional forest-department data. The repository does not automatically download or relicense them.

