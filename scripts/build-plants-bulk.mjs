#!/usr/bin/env node
/**
 * Generate a small local fixture of landscaping plants with correct,
 * species-matched traits for the catalog import.
 *
 * Every row pairs its common name with its latin name, and picks zone, sun,
 * water, and climate notes that actually fit the species. Traits are NOT
 * cycled independently of the plant.
 */
import { writeFileSync } from "node:fs";

const rows = [
  // Trees
  ["Red maple", "Acer rubrum", "tree", "4a", "9b", "full", "moderate", 40, 30, "Native shade tree with brilliant fall color.", [], {}, {}],
  ["Sugar maple", "Acer saccharum", "tree", "3a", "8a", "full", "moderate", 60, 40, "Long-lived shade tree; source of maple syrup.", [], {}, {}],
  ["White oak", "Quercus alba", "tree", "3a", "9a", "full", "low", 60, 50, "Majestic slow-growing native oak.", [], {}, {}],
  ["Eastern white pine", "Pinus strobus", "evergreen", "3a", "7a", "full", "moderate", 60, 30, "Soft-needled native pine.", [], {}, {}],
  ["Paper birch", "Betula papyrifera", "tree", "2a", "7a", "full", "moderate", 50, 30, "Peeling white bark; cool-climate tree.", [], {}, {}],
  ["Flowering dogwood", "Cornus florida", "tree", "5a", "9a", "part", "moderate", 25, 25, "Understory tree with white spring bracts.", [], {}, {}],
  ["Redbud", "Cercis canadensis", "tree", "4a", "9a", "part", "moderate", 25, 25, "Small tree with pink spring blooms.", [], {}, {}],
  ["Saucer magnolia", "Magnolia x soulangeana", "tree", "5a", "9a", "full", "moderate", 25, 25, "Large early spring blooms.", [], {}, {}],
  ["Japanese maple", "Acer palmatum", "tree", "5a", "8a", "part", "moderate", 20, 20, "Delicate understory tree; avoid hot dry sun.", [], {}, {}],
  ["Crape myrtle", "Lagerstroemia indica", "tree", "7a", "10a", "full", "low", 20, 15, "Summer-blooming heat-loving tree.", [], {}, {}],
  ["Tulip tree", "Liriodendron tulipifera", "tree", "4a", "9a", "full", "moderate", 70, 40, "Tall native tree with tulip-shaped flowers.", [], {}, {}],
  ["Ginkgo", "Ginkgo biloba", "tree", "3a", "9a", "full", "low", 50, 30, "Ancient fan-leaf tree; very tough.", [], {}, {}],
  ["American holly", "Ilex opaca", "evergreen", "5a", "9a", "part", "moderate", 30, 20, "Evergreen holly with red winter berries.", [], {}, {}],
  ["Bald cypress", "Taxodium distichum", "evergreen", "4a", "10a", "full", "high", 60, 25, "Deciduous conifer that tolerates wet soil.", [], {}, {}],
  ["Serviceberry", "Amelanchier alnifolia", "tree", "2a", "7a", "full", "moderate", 15, 12, "White spring flower and bird fruit.", [], {}, {}],

  // Shrubs
  ["Lilac", "Syringa vulgaris", "shrub", "3a", "7a", "full", "low", 12, 10, "Fragrant spring lilac; needs cold winters.", [], {}, {}],
  ["Hydrangea", "Hydrangea macrophylla", "shrub", "5a", "9a", "part", "high", 6, 6, "Mophead summer flowers; likes moisture.", [], {}, {}],
  ["Boxwood", "Buxus sempervirens", "evergreen", "5a", "8a", "part", "moderate", 8, 8, "Evergreen hedge shrub.", [], {}, {}],
  ["Azalea", "Rhododendron", "shrub", "5a", "8a", "part", "moderate", 6, 6, "Spring-blooming evergreen; needs acid soil.", [], {}, {}],
  ["Spirea", "Spiraea japonica", "shrub", "4a", "8a", "full", "low", 3, 4, "Summer pink blooms.", [], {}, {}],
  ["Witch hazel", "Hamamelis virginiana", "shrub", "3a", "8a", "part", "moderate", 15, 15, "Winter fragrant blooms.", [], {}, {}],
  ["Viburnum", "Viburnum dentatum", "shrub", "3a", "8a", "full", "moderate", 10, 10, "Native shrub with berries.", [], {}, {}],
  ["Rose of sharon", "Hibiscus syriacus", "shrub", "5a", "9a", "full", "moderate", 12, 10, "Late summer hibiscus flowers.", [], {}, {}],

  // Evergreens / succulents / conifers
  ["Colorado blue spruce", "Picea pungens", "evergreen", "2a", "7a", "full", "low", 40, 20, "Steely blue conifer for cold zones.", [], {}, {}],
  ["Agave", "Agave americana", "evergreen", "7a", "11a", "full", "low", 4, 4, "Succulent for hot dry sun.", [], {}, {}],
  ["Yucca", "Yucca filamentosa", "evergreen", "4a", "10a", "full", "low", 3, 3, "Spiky evergreen for dry sites.", [], {}, {}],
  ["Rosemary", "Rosmarinus officinalis", "evergreen", "7a", "10a", "full", "low", 3, 3, "Culinary herb; hates wet feet.", [], {}, {}],
  ["Lavender", "Lavandula angustifolia", "evergreen", "5a", "9a", "full", "low", 2, 2, "Fragrant silvery foliage; full sun.", [], {}, {}],

  // Perennials / flowers
  ["Coneflower", "Echinacea purpurea", "perennial", "3a", "9a", "full", "low", 3, 2, "Native purple daisy.", [], {}, {}],
  ["Black-eyed susan", "Rudbeckia hirta", "perennial", "3a", "9a", "full", "low", 2, 2, "Cheerful yellow summer flowers.", [], {}, {}],
  ["Peony", "Paeonia lactiflora", "perennial", "3a", "8a", "full", "moderate", 3, 3, "Fragrant late-spring blooms; needs cold.", [], {}, {}],
  ["Daylily", "Hemerocallis", "perennial", "3a", "9a", "full", "moderate", 2, 2, "Reliable summer blooms.", [], {}, {}],
  ["Sedum", "Sedum spectabile", "perennial", "3a", "9a", "full", "low", 1, 2, "Succulent for dry sun.", [], {}, {}],
  ["Salvia", "Salvia nemorosa", "perennial", "4a", "9a", "full", "low", 2, 2, "Spikes of purple summer flowers.", [], {}, {}],
  ["Coreopsis", "Coreopsis verticillata", "perennial", "4a", "9a", "full", "low", 2, 2, "Yellow daisy flowers.", [], {}, {}],
  ["Hosta", "Hosta sieboldiana", "perennial", "3a", "8a", "shade", "high", 2, 3, "Shade-loving foliage perennial.", [], {}, {}],
  ["Astilbe", "Astilbe arendsii", "perennial", "3a", "8a", "shade", "high", 2, 2, "Feathery pink plumes for shade.", [], {}, {}],
  ["Bleeding heart", "Dicentra spectabilis", "perennial", "3a", "9a", "shade", "moderate", 3, 2, "Heart-shaped spring flowers.", [], {}, {}],

  // Groundcovers
  ["Pachysandra", "Pachysandra terminalis", "ground", "4a", "8a", "shade", "moderate", 1, 2, "Evergreen shade groundcover.", [], {}, {}],
  ["Vinca minor", "Vinca minor", "ground", "4a", "8a", "part", "moderate", 0.5, 2, "Trailing evergreen groundcover.", [], {}, {}],
  ["Ajuga", "Ajuga reptans", "ground", "3a", "9a", "part", "moderate", 0.5, 2, "Low blue flower carpet.", [], {}, {}],
  ["Creeping thyme", "Thymus serpyllum", "ground", "4a", "9a", "full", "low", 0.5, 1, "Fragrant creeping herb for dry sun.", [], {}, {}],
  ["Sedum", "Sedum acre", "ground", "3a", "9a", "full", "low", 0.5, 1, "Tiny succulent mat for dry sun.", [], {}, {}],
  ["Mondo grass", "Ophiopogon japonicus", "ground", "6a", "10a", "shade", "moderate", 1, 1, "Evergreen grass-like groundcover.", [], {}, {}],

  // Grasses
  ["Blue fescue", "Festuca glauca", "grass", "4a", "8a", "full", "low", 1, 1, "Blue mounded ornamental grass.", [], {}, {}],
  ["Switchgrass", "Panicum virgatum", "grass", "3a", "9a", "full", "low", 4, 3, "Native tall prairie grass.", [], {}, {}],
  ["Fountain grass", "Pennisetum alopecuroides", "grass", "5a", "9a", "full", "low", 3, 3, "Fuzzy plumes in late summer.", [], {}, {}],
  ["Little bluestem", "Schizachyrium scoparium", "grass", "3a", "9a", "full", "low", 2, 2, "Native prairie grass.", [], {}, {}],

  // Edibles
  ["Apple", "Malus domestica", "edible", "4a", "8a", "full", "moderate", 15, 15, "Apple fruit tree; needs cold winters.", [], {}, {}],
  ["Pear", "Pyrus communis", "edible", "4a", "8a", "full", "moderate", 20, 20, "Pear fruit tree.", [], {}, {}],
  ["Fig", "Ficus carica", "edible", "7a", "10a", "full", "moderate", 15, 15, "Fig tree; tender to cold.", [], {}, {}],
  ["Blueberry", "Vaccinium corymbosum", "edible", "4a", "7a", "full", "moderate", 6, 6, "Fruit shrub; needs acid soil.", [], {}, {}],
  ["Rosemary", "Rosmarinus officinalis", "edible", "7a", "10a", "full", "low", 3, 3, "Culinary herb; hates wet feet.", [], {}, {}],
  ["Thyme", "Thymus vulgaris", "edible", "4a", "9a", "full", "low", 0.5, 1, "Culinary herb; dry sun.", [], {}, {}],
  ["Mint", "Mentha spicata", "edible", "3a", "9a", "part", "high", 1, 2, "Culinary herb; likes moisture.", [], {}, {}],

  // Climate-tagged rows (avoid/caution coverage)
  ["Citrus lemon", "Citrus limon", "evergreen", "8a", "11a", "full", "moderate", 15, 15, "Tender citrus; killed by hard freezes.", [], { continental: "Hard freezes kill citrus. Protect in winter.", tropical: "Citrus wants a dry season, not year-round rain." }, { marine: "Cool foggy summers slow growth and fruit ripening." } ],
  ["Lime", "Citrus aurantifolia", "evergreen", "9a", "11a", "full", "moderate", 15, 15, "Very tender lime; no frost tolerance.", [], { continental: "Lime cannot tolerate freezing weather.", tropical: "Lime wants a distinct dry season." }, { marine: "Too cool for reliable fruit." } ],
  ["Orange", "Citrus sinensis", "evergreen", "8a", "11a", "full", "moderate", 20, 20, "Sweet orange tree; tender to cold.", [], { continental: "Hard freezes damage orange trees." }, { marine: "Cool summers reduce sugar in fruit." } ],
  ["Agave blue", "Agave azul", "evergreen", "7a", "11a", "full", "low", 5, 5, "Blue agave for hot dry desert sun.", [], {}, {} ],
  ["Sage", "Salvia officinalis", "edible", "4a", "8a", "full", "low", 2, 2, "Culinary herb; dry sunny sites.", [], {}, {} ],
];

const usedIds = new Map();
function stableId(latin) {
  const base =
    String(latin)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "plant";
  const count = (usedIds.get(base) ?? 0) + 1;
  usedIds.set(base, count);
  return count === 1 ? base : `${base}-${count}`;
}

const plants = rows.map(([name, latin, kind, zoneMin, zoneMax, sun, water, h, s, note, tags, avoid, caution]) => ({
  id: stableId(latin),
  name,
  latin,
  kind,
  zoneMin,
  zoneMax,
  sun,
  water,
  heightFt: h,
  spreadFt: s,
  note,
  tags,
  avoid,
  caution,
}));

writeFileSync("data/plants-bulk.json", JSON.stringify({ version: 1, plants }, null, 2) + "\n");
console.log("wrote", plants.length, "plants");
