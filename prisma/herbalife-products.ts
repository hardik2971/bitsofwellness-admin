/**
 * Herbalife Nutrition catalogue for the store / marketplace.
 *
 * Prices are the list prices shown on herbalife.com/en-in on 27 Nov 2026 — re-check
 * them before going live and edit in the admin panel (Store → Products) as they change.
 *
 * Images are placeholders ("Product photo coming soon"). Replace each file in
 * prisma/seed-images (and storage/uploads/seed on the server) with the official pack
 * photo or a Higgsfield lifestyle shot, keeping the same filename — or upload a new
 * image per product from the admin panel.
 */
const img = (file: string) => `/uploads/seed/${file}`

export const HERBALIFE_CATEGORIES = ["Meal Shakes", "Protein", "Energy Drinks", "Combos"] as const

export const herbalifeProducts = [
  {
    name: "Herbalife Formula 1 Nutritional Shake Mix – Kulfi (500 g)",
    image: img("herbalife_f1_kulfi.jpg"), price: 2179, mrp: 2179, category: "Meal Shakes", isFeatured: true,
    description:
      "Formula 1 meal-replacement shake in a kulfi flavour. Mix 25 g (3 scoops) with 300 ml of skimmed milk for a balanced breakfast. About 20 servings.",
  },
  {
    name: "Herbalife Formula 1 Nutritional Shake Mix – Vanilla (750 g)",
    image: img("herbalife_f1_vanilla.jpg"), price: 3227, mrp: 3227, category: "Meal Shakes", isFeatured: true,
    description:
      "Formula 1 meal-replacement shake in a classic vanilla flavour. Mix 25 g (3 scoops) with 300 ml of skimmed milk. 30 servings.",
  },
  {
    name: "Herbalife Formula 1 Nutritional Shake Mix – Mango (750 g)",
    image: img("herbalife_f1_mango.jpg"), price: 3227, mrp: 3227, category: "Meal Shakes", isFeatured: true,
    description:
      "Formula 1 meal-replacement shake in a mango flavour. Mix 25 g (3 scoops) with 300 ml of skimmed milk. 30 servings.",
  },
  {
    name: "Herbalife Formula 1 Nutritional Shake Mix – Rose Kheer (750 g)",
    image: img("herbalife_f1_rose_kheer.jpg"), price: 3227, mrp: 3227, category: "Meal Shakes", isFeatured: false,
    description:
      "Formula 1 meal-replacement shake in a rose kheer flavour. Mix 25 g (3 scoops) with 300 ml of skimmed milk. 30 servings.",
  },
  {
    name: "Herbalife ShakeMate – Milk-Based Protein Blend (500 g)",
    image: img("herbalife_shakemate.jpg"), price: 653, mrp: 653, category: "Protein", isFeatured: false,
    description:
      "Milk-based protein blend to add to your Formula 1 shake when you mix it with water instead of milk.",
  },
  {
    name: "Herbalife Afresh Energy Drink Mix – Lemon (50 g)",
    image: img("herbalife_afresh_lemon.jpg"), price: 812, mrp: 812, category: "Energy Drinks", isFeatured: true,
    description:
      "Low-calorie lemon drink mix with tea extract. Mix 1 g with 160 ml of hot or cold water in place of tea or coffee. 50 servings.",
  },
  {
    name: "Herbalife Breakfast Starter Pack",
    image: img("herbalife_breakfast_pack.jpg"), price: 4692, mrp: 4692, category: "Combos", isFeatured: true,
    description:
      "Formula 1 Shake Vanilla (750 g) + ShakeMate (500 g) + Afresh Lemon (50 g). A month of shake breakfasts with your coach's plan.",
  },
]

export const herbalifeBannerImage = img("herbalife_store_banner.jpg")
