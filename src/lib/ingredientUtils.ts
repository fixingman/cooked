// Preparation descriptors stripped when matching — e.g. "Garlic, minced" → "garlic"
const PREP_WORDS = /\b(diced|minced|chopped|sliced|grated|crushed|shredded|ground|beaten|melted|softened|toasted|roasted|blanched|peeled|trimmed|drained|halved|quartered|deseeded|seeded|pitted|stemmed|rinsed|washed|pressed|julienned|roughly|finely|coarsely|thinly|freshly|lightly|boneless|skinless)\b\s*/gi;

// Leading unit tokens — covers cases where import parsing fails and stores "dl honey" instead of "honey"
const LEADING_UNIT = /^[\d./]+\s*(dl|cl|ml|l|gr|g|kg|tbsp|tbs|tsp|ts|cup|cups|oz|lb|lbs|pinch|handful|bunch|clove|cloves|slice|slices|sheet|sheets|can|cans|jar|jars|tin|tins|bag|bags)\s+/i;
const BARE_UNIT   = /^(dl|cl|ml|l|gr|g|kg|tbsp|tbs|tsp|ts|cup|cups|oz|lb|lbs)\s+/i;

// Some "prep" words are really part of what the ingredient IS: ground beef is not beef, ground
// coriander is not fresh coriander, crushed tomatoes come in a can. Protect those pairs from
// stripping; "freshly ground black pepper" / "ground cinnamon" / "roasted almonds" still reduce to
// the plain pantry staple.
const MEAT = "beef|pork|lamb|turkey|chicken|veal|meat|bison|venison";
const IDENTITY_PAIRS = new RegExp(
  "\\b(" + [
    `(?:ground|roasted|minced)(?=\\s+(?:${MEAT})\\b)`,
    "(?:ground|roasted)(?=\\s+(?:red |bell )?peppers?\\b)",
    "ground(?=\\s+(?:coriander|ginger|almonds?|hazelnuts?|mustard|rice)\\b)",
    "(?:toasted|roasted)(?=\\s+sesame\\b)",
    "(?:crushed|chopped|diced)(?=\\s+tomato(?:es)?\\b)",
    "(?:shredded|grated)(?=\\s+coconut\\b)",
    "crushed(?=\\s+(?:red )?pepper\\b)",
  ].join("|") + ")\\s+",
  "gi",
);
const PROTECT = "__"; // word characters, so PREP_WORDS' \b cannot match inside the pair

function stripPrep(s: string): string {
  return s
    .replace(IDENTITY_PAIRS, (_m, w: string) => `${w}${PROTECT}`)
    .replace(PREP_WORDS, "")
    .split(PROTECT).join(" ");
}

function stripLeadingUnit(s: string): string {
  return s.replace(LEADING_UNIT, "").replace(BARE_UNIT, "");
}

// Only fold known food plurals. Generic stemming would conflate words such as
// "molasses", "hummus", and "couscous" with unrelated names.
const FOOD_PLURALS: Record<string, string> = {
  apples: "apple", pears: "pear", bananas: "banana", oranges: "orange",
  mandarins: "mandarin", clementines: "clementine", lemons: "lemon", limes: "lime",
  berries: "berry", strawberries: "strawberry", blueberries: "blueberry",
  raspberries: "raspberry", blackberries: "blackberry", cherries: "cherry",
  grapes: "grape", mangoes: "mango", peaches: "peach", plums: "plum",
  apricots: "apricot", figs: "fig", onions: "onion", shallots: "shallot",
  leeks: "leek", carrots: "carrot", potatoes: "potato", parsnips: "parsnip",
  turnips: "turnip", radishes: "radish", tomatoes: "tomato", peppers: "pepper",
  chillies: "chilli", chilies: "chili", courgettes: "courgette", zucchinis: "zucchini",
  aubergines: "aubergine", eggplants: "eggplant", cucumbers: "cucumber",
  avocados: "avocado", peas: "pea", beans: "bean", mushrooms: "mushroom",
  leaves: "leaf", almonds: "almond", hazelnuts: "hazelnut", walnuts: "walnut",
  cashews: "cashew", pistachios: "pistachio", eggs: "egg", lentils: "lentil",
};

function foldFoodPlural(name: string): string {
  return name.replace(/\b[a-z]+$/, word => Object.hasOwn(FOOD_PLURALS, word) ? FOOD_PLURALS[word] : word);
}

/** Normalise an ingredient name for pantry comparison (lowercase, no prep context). */
export function normalizeForMatch(name: string): string {
  return foldFoodPlural(stripLeadingUnit(
    stripPrep(name.replace(/\(.*?\)/g, "").split(",")[0])
      .replace(/\s+/g, " ")
      .trim()
  )
    .toLowerCase()
    // "minced beef" and "ground beef" are the same thing
    .replace(new RegExp(`\\bminced (?=(?:${MEAT})\\b)`, "g"), "ground "));
}

/** Clean an ingredient name for storing in pantry: strip prep context, preserve sentence case. */
export function cleanForPantry(name: string): string {
  const cleaned = stripLeadingUnit(
    stripPrep(name.replace(/\(.*?\)/g, "").split(",")[0])
      .replace(/\s+/g, " ")
      .trim()
  );
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}
