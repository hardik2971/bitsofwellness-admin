// Declarative description of every admin module. Shared by the generic list/edit UI
// (client) and the generic CRUD API (server), so it must stay free of server imports.

import { demoCanOpen, isDemo } from "./demo"
import { canManageContent, canManageLive } from "./roles"

export type FieldType =
  | "text"
  | "textarea"
  | "int"
  | "float"
  | "image"
  | "boolean"
  | "select"
  | "list"
  | "date"
  | "datetime"
  | "color"
  | "json"

export type Field = {
  name: string
  label: string
  type: FieldType
  required?: boolean
  options?: { label: string; value: string }[]
  /** Shown in the form but not editable (e.g. order line items sent by the app). */
  readOnly?: boolean
  help?: string
  placeholder?: string
  /** Limits for int and float fields. */
  min?: number
  max?: number
  /** Default for new records. */
  default?: unknown
  /** Text used as a web address: normalised to lowercase-dashes; blank is stored as NULL. */
  slug?: boolean
}

export type ResourceGroup = "Content" | "Website" | "Store" | "Engagement" | "Customers" | "Sales" | "System"

export type Resource = {
  key: string
  model: string
  title: string
  singular: string
  group: ResourceGroup
  icon: string
  description: string
  fields: Field[]
  columns: string[]
  searchFields: string[]
  orderBy: Record<string, "asc" | "desc">[]
  canCreate?: boolean
  canDelete?: boolean
  /** Field shown as the row thumbnail. */
  imageField?: string
  /** Optional link from a row to a custom detail page. */
  detailHref?: (id: number) => string
  /** Extra check across fields before saving; returns what's wrong, if anything. */
  check?: (data: Record<string, unknown>) => string | null
  /** Who may open it. Default: content roles (super admin, editor). */
  allow?: (role: string) => boolean
}

export const canOpenResource = (r: Resource, role: string) => (isDemo(role) ? demoCanOpen(r.key) : (r.allow ?? canManageContent)(role))

const active: Field = { name: "isActive", label: "Visible in app", type: "boolean", default: true }
const sort: Field = { name: "sortOrder", label: "Sort order", type: "int", default: 0, help: "Lower numbers show first" }
const contentOrder: Resource["orderBy"] = [{ sortOrder: "asc" }, { id: "asc" }]

const ARTICLE_HELP = "Start a section with “## Heading”. Start a bullet with “- ”. Leave a blank line between paragraphs."

const opts = (...values: string[]) => values.map((v) => ({ label: v, value: v }))
const enumOpts = (...values: string[]) =>
  values.map((v) => ({ label: v.charAt(0) + v.slice(1).toLowerCase().replace(/_/g, " "), value: v }))

export const RESOURCES: Resource[] = [
  // ------------------------------------------------------------- Content
  {
    key: "dietitians",
    model: "dietitian",
    title: "Dietitians",
    singular: "Dietitian",
    group: "Content",
    icon: "doctor",
    description: "Experts shown in “Our Dietitians” in the app and on the website's Experts page and coach profiles.",
    imageField: "image",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "title", label: "Speciality", type: "text", required: true },
      {
        name: "category",
        label: "Team",
        type: "select",
        default: "Dietitian",
        options: opts("Doctor", "Dietitian", "Fitness Coach", "Wellness Coach", "Support"),
      },
      { name: "credentials", label: "Qualifications", type: "text", placeholder: "M.Sc. Food & Nutrition, 8+ years" },
      { name: "years", label: "Years of experience", type: "int", default: 0 },
      { name: "image", label: "Photo", type: "image" },
      { name: "bio", label: "Bio", type: "textarea", required: true },
      {
        name: "slug",
        label: "Website address",
        type: "text",
        slug: true,
        placeholder: "manpreet-kaur",
        help: "Profile page at /experts/<this>. Lowercase letters, numbers and dashes.",
      },
      { name: "showOnWebsite", label: "Show on website", type: "boolean", default: true },
      active,
      sort,
    ],
    columns: ["name", "title", "category", "showOnWebsite", "isActive", "sortOrder"],
    searchFields: ["name", "title"],
    orderBy: contentOrder,
  },
  {
    key: "reviews",
    model: "review",
    title: "User Reviews",
    singular: "Review",
    group: "Content",
    icon: "star",
    description: "Testimonials in the “User Reviews” carousel on Home.",
    fields: [
      { name: "name", label: "Customer name", type: "text", required: true },
      { name: "text", label: "Review", type: "textarea", required: true },
      { name: "lostKg", label: "Weight lost (kg)", type: "float", default: 0 },
      { name: "rating", label: "Rating (1-5)", type: "int", default: 5 },
      active,
      sort,
    ],
    columns: ["name", "lostKg", "rating", "isActive", "sortOrder"],
    searchFields: ["name", "text"],
    orderBy: contentOrder,
  },
  {
    key: "transformations",
    model: "transformation",
    title: "Transformations",
    singular: "Transformation",
    group: "Content",
    icon: "transform",
    description: "Before / after stories in the app's “Transformations” carousel and the website's Success Stories.",
    imageField: "afterImage",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "city", label: "City", type: "text" },
      { name: "beforeImage", label: "Before photo", type: "image", help: "Real member photo, shared with written consent" },
      { name: "afterImage", label: "After photo", type: "image", help: "Real member photo, shared with written consent" },
      { name: "lostKg", label: "Weight lost (kg)", type: "int", required: true },
      { name: "months", label: "Months", type: "int", required: true },
      { name: "story", label: "Short story (app)", type: "textarea", required: true },
      { name: "showOnWebsite", label: "Publish on website", type: "boolean", default: false },
      { name: "slug", label: "Website address", type: "text", slug: true, placeholder: "khushboo-lost-14-kg", help: "Page at /success-stories/<this>" },
      { name: "title", label: "Website title", type: "text", placeholder: "Khushboo Lost 14 Kg In 90 Days" },
      { name: "excerpt", label: "Website summary", type: "textarea" },
      { name: "quote", label: "Member quote", type: "textarea" },
      { name: "content", label: "Full story (website)", type: "textarea", help: ARTICLE_HELP },
      { name: "publishedAt", label: "Published on", type: "date" },
      active,
      sort,
    ],
    columns: ["name", "lostKg", "months", "showOnWebsite", "isActive", "sortOrder"],
    searchFields: ["name", "story"],
    orderBy: contentOrder,
  },
  {
    key: "recipes",
    model: "recipe",
    title: "Recipes",
    singular: "Recipe",
    group: "Content",
    icon: "recipe",
    description: "Recipes carousel on Home and the recipe detail screen.",
    imageField: "image",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      { name: "image", label: "Image", type: "image", required: true },
      { name: "minutes", label: "Cooking time (min)", type: "int", required: true },
      { name: "kcal", label: "Calories (kcal)", type: "int", required: true },
      { name: "ingredients", label: "Ingredients", type: "list", required: true, help: "One ingredient per line" },
      { name: "steps", label: "Method", type: "list", required: true, help: "One step per line" },
      active,
      sort,
    ],
    columns: ["title", "minutes", "kcal", "isActive", "sortOrder"],
    searchFields: ["title"],
    orderBy: contentOrder,
  },
  {
    key: "stories",
    model: "story",
    title: "Stories",
    singular: "Story",
    group: "Content",
    icon: "story",
    description: "“Stories For You” row on Home and the full-screen story viewer.",
    imageField: "image",
    fields: [
      { name: "tag", label: "Tag", type: "text", required: true, placeholder: "#Recipes" },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "image", label: "Image", type: "image", required: true },
      { name: "body", label: "Story text", type: "textarea", required: true },
      active,
      sort,
    ],
    columns: ["title", "tag", "isActive", "sortOrder"],
    searchFields: ["title", "tag"],
    orderBy: contentOrder,
  },
  {
    key: "feed",
    model: "feedPost",
    title: "Explore Feed",
    singular: "Feed post",
    group: "Content",
    icon: "explore",
    description: "Posts in the Explore tab. The category decides which chip shows the post.",
    imageField: "image",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      {
        name: "category",
        label: "Category",
        type: "select",
        required: true,
        options: opts("Recipes", "Transformations", "Mythbusters", "Facts", "Swaps"),
      },
      { name: "image", label: "Image", type: "image", required: true },
      { name: "caption", label: "Caption", type: "textarea", required: true },
      { name: "likes", label: "Starting likes", type: "int", default: 0 },
      active,
      sort,
    ],
    columns: ["title", "category", "likes", "isActive", "sortOrder"],
    searchFields: ["title", "caption"],
    orderBy: contentOrder,
  },
  {
    key: "onboarding",
    model: "onboardingSlide",
    title: "Onboarding",
    singular: "Onboarding slide",
    group: "Content",
    icon: "onboarding",
    description: "Slides shown on first launch, before login.",
    imageField: "image",
    fields: [
      { name: "title", label: "Title", type: "textarea", required: true, help: "Use a new line to break the heading" },
      { name: "subtitle", label: "Subtitle", type: "textarea", required: true },
      { name: "image", label: "Image", type: "image", required: true },
      active,
      sort,
    ],
    columns: ["title", "isActive", "sortOrder"],
    searchFields: ["title"],
    orderBy: contentOrder,
  },
  {
    key: "tips",
    model: "tip",
    title: "Daily Tips",
    singular: "Tip",
    group: "Content",
    icon: "tip",
    description: "“Today's Tip” card on Home rotates through these by day.",
    fields: [{ name: "text", label: "Tip", type: "textarea", required: true }, active, sort],
    columns: ["text", "isActive", "sortOrder"],
    searchFields: ["text"],
    orderBy: contentOrder,
  },

  // ------------------------------------------------------------- Store
  {
    key: "products",
    model: "product",
    title: "Products",
    singular: "Product",
    group: "Store",
    icon: "product",
    description: "Store catalogue. “Featured” products appear under Newly Launched.",
    imageField: "image",
    fields: [
      { name: "name", label: "Name", type: "text", required: true },
      { name: "image", label: "Image", type: "image", required: true },
      {
        name: "category",
        label: "Category",
        type: "select",
        required: true,
        options: opts("Meal Shakes", "Protein", "Energy Drinks", "Combos", "Teas", "Supplements", "Snacks", "Accessories", "Smart Devices"),
      },
      { name: "price", label: "Selling price (₹)", type: "int", required: true },
      { name: "mrp", label: "MRP (₹)", type: "int", required: true },
      { name: "rating", label: "Rating", type: "float", default: 4.5 },
      { name: "description", label: "Description", type: "textarea", required: true },
      { name: "isFeatured", label: "Featured (Newly Launched)", type: "boolean", default: false },
      active,
      sort,
    ],
    columns: ["name", "category", "price", "mrp", "isFeatured", "isActive"],
    searchFields: ["name", "category"],
    orderBy: contentOrder,
  },
  {
    key: "plans",
    model: "plan",
    title: "Pro Plans",
    singular: "Plan",
    group: "Store",
    icon: "crown",
    description: "Subscription plans in the Pro tab.",
    fields: [
      { name: "durationLabel", label: "Duration label", type: "text", required: true, placeholder: "6 MONTHS" },
      { name: "name", label: "Plan name", type: "text", required: true },
      { name: "price", label: "Price (₹)", type: "int", required: true },
      { name: "mrp", label: "MRP (₹)", type: "int", required: true },
      { name: "features", label: "Features", type: "list", required: true, help: "One feature per line" },
      { name: "tier", label: "Tier", type: "select", required: true, default: "STARTER", options: [
        { label: "Starter", value: "STARTER" },
        { label: "Core (priority with coaches)", value: "CORE" },
        { label: "Elite (top priority, Elite-only videos and live sessions)", value: "ELITE" },
      ], help: "Clients can upgrade to a higher tier mid-plan; unused days count as credit." },
      { name: "trackedBenefits", label: "Benefits to track", type: "list", default: [], help: "Extras staff tick off on the client page, one per line with how many are included, e.g. \"Blood test × 4\". Keep the names the same once clients have used them." },
      { name: "isRecommended", label: "Selected by default", type: "boolean", default: false },
      active,
      sort,
    ],
    columns: ["durationLabel", "name", "tier", "price", "mrp", "isRecommended", "isActive"],
    searchFields: ["name", "durationLabel"],
    orderBy: contentOrder,
  },
  {
    key: "services",
    model: "service",
    title: "Live Zone & Tests",
    singular: "Service",
    group: "Store",
    icon: "service",
    description: "Live Zone classes and Health Test packages in the Store.",
    fields: [
      { name: "kind", label: "Type", type: "select", required: true, options: [
        { label: "Live class", value: "LIVE" },
        { label: "Health test", value: "HEALTH_TEST" },
      ] },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "subtitle", label: "Subtitle", type: "text", required: true },
      { name: "priceLabel", label: "Price label", type: "text", required: true, placeholder: "₹499 or Free with Pro" },
      { name: "icon", label: "Icon", type: "select", options: opts("yoga", "fire", "smile", "run", "medical", "heart", "medicine", "sun"), default: "medical" },
      active,
      sort,
    ],
    columns: ["title", "kind", "priceLabel", "isActive", "sortOrder"],
    searchFields: ["title", "subtitle"],
    orderBy: [{ kind: "asc" }, ...contentOrder],
  },
  {
    key: "spin-rewards",
    model: "spinReward",
    title: "Spin & Win",
    singular: "Reward",
    group: "Store",
    icon: "gift",
    description: "Prizes on the Spin & Win wheel and the odds of each. Winners get a personal code for one plan or store order. Set how often people can spin and how long codes last in App Settings → Spin & Win.",
    check: (d) => (d.kind === "PERCENT" && d.percent === 0 ? "Enter the discount % for this prize" : null),
    fields: [
      { name: "label", label: "Label on the wheel", type: "text", required: true, placeholder: "25% OFF" },
      { name: "kind", label: "Prize", type: "select", required: true, default: "PERCENT", options: [
        { label: "Discount", value: "PERCENT" },
        { label: "Free gift (your team adds it to the order)", value: "GIFT" },
      ] },
      { name: "percent", label: "Discount %", type: "int", min: 0, max: 90, default: 10, help: "What the code really takes off, so keep it the same as the label. Not used for gifts." },
      { name: "maxDiscount", label: "Most it can take off (₹)", type: "int", min: 0, default: 0, help: "0 = no limit. Changes apply to new wins only." },
      { name: "weight", label: "Chance", type: "int", min: 0, max: 1000, default: 10, help: "Higher comes up more often. If all prizes add up to 100, this is the chance in %. 0 = on the wheel but never won." },
      { name: "color", label: "Segment colour", type: "color", required: true, default: "#7CB82F" },
      active,
      sort,
    ],
    columns: ["label", "kind", "percent", "maxDiscount", "weight", "color", "isActive"],
    searchFields: ["label"],
    orderBy: contentOrder,
  },

  // ------------------------------------------------------------- Engagement / tools
  {
    key: "notifications",
    model: "notification",
    title: "Notifications",
    singular: "Notification",
    group: "Engagement",
    icon: "bell",
    description: "In-app notifications (bell icon on Home). The type decides the icon and where a tap goes.",
    fields: [
      { name: "type", label: "Type", type: "select", required: true, options: [
        { label: "Coach message", value: "coach" },
        { label: "Water reminder → Water Tracker", value: "water" },
        { label: "Offer → Pro tab", value: "offer" },
        { label: "Meal plan → Meal Log", value: "plan" },
        { label: "Tip", value: "tip" },
        { label: "Welcome → Health test", value: "order" },
      ] },
      { name: "title", label: "Title", type: "text", required: true },
      { name: "body", label: "Message", type: "textarea", required: true },
      { name: "publishedAt", label: "Published at", type: "datetime" },
      active,
    ],
    columns: ["title", "type", "publishedAt", "isActive"],
    searchFields: ["title", "body"],
    orderBy: [{ publishedAt: "desc" }],
  },
  {
    key: "videos",
    model: "video",
    title: "Bites TV Videos",
    singular: "Video",
    group: "Content",
    icon: "video",
    description: "The app's video library (Bites TV). Paste a YouTube link or a direct .mp4 link. Featured videos also show on the app's Home screen.",
    allow: canManageLive,
    fields: [
      { name: "title", label: "Title", type: "text", required: true, placeholder: "15-minute fat-burn workout" },
      { name: "description", label: "Description", type: "textarea", required: true },
      { name: "category", label: "Category", type: "text", required: true, default: "Workouts", help: "Categories show as filters in the app. Set their order in App Settings → Bites TV." },
      { name: "url", label: "Video link", type: "text", required: true, placeholder: "https://www.youtube.com/watch?v=… or https://…/video.mp4", help: "YouTube links play inside the app; .mp4/.m3u8 files too. Other links open in the browser." },
      { name: "thumbnail", label: "Thumbnail", type: "image", help: "Optional for YouTube videos: their own thumbnail is used." },
      { name: "durationLabel", label: "Length", type: "text", placeholder: "12:30" },
      { name: "membersOnly", label: "Members only (active plan)", type: "boolean", default: false },
      { name: "eliteOnly", label: "Elite plan only", type: "boolean", default: false, help: "Locked for everyone except Elite members." },
      { name: "isFeatured", label: "Feature on Home", type: "boolean", default: false },
      { name: "publishedAt", label: "Publish at", type: "datetime", help: "Leave as is to publish now; a future time schedules it." },
      { ...active, label: "Show in app" },
      sort,
      { name: "views", label: "Views", type: "int", readOnly: true, default: 0 },
    ],
    columns: ["title", "category", "membersOnly", "eliteOnly", "isFeatured", "views", "isActive"],
    searchFields: ["title", "category", "description"],
    orderBy: [{ sortOrder: "asc" }, { publishedAt: "desc" }],
    imageField: "thumbnail",
  },
  {
    key: "live-sessions",
    model: "liveSession",
    title: "Live Sessions",
    singular: "Live session",
    group: "Engagement",
    icon: "calendar",
    description: "Live classes and webinars in the app. The join button appears 15 minutes before the start. Members-only sessions need an active plan.",
    allow: canManageLive,
    fields: [
      { name: "title", label: "Title", type: "text", required: true, placeholder: "Morning yoga for beginners" },
      { name: "description", label: "Description", type: "textarea", required: true },
      { name: "hostName", label: "Host", type: "text", placeholder: "Dt. Mansi Mistry" },
      { name: "image", label: "Cover image", type: "image" },
      { name: "startsAt", label: "Starts at", type: "datetime", required: true },
      { name: "durationMins", label: "Length (minutes)", type: "int", required: true, default: 45 },
      { name: "joinUrl", label: "Join link (Zoom / Meet / YouTube Live)", type: "text", required: true, placeholder: "https://zoom.us/j/..." },
      { name: "membersOnly", label: "Members only (active plan)", type: "boolean", default: false },
      { name: "eliteOnly", label: "Elite plan only", type: "boolean", default: false, help: "Only Elite members get the join link." },
      { ...active, label: "Show in app" },
    ],
    columns: ["title", "hostName", "startsAt", "membersOnly", "eliteOnly", "isActive"],
    searchFields: ["title", "hostName"],
    orderBy: [{ startsAt: "desc" }],
    imageField: "image",
  },
  {
    key: "assessment",
    model: "assessmentQuestion",
    title: "Health Assessment",
    singular: "Question",
    group: "Engagement",
    icon: "quiz",
    description: "Questions in the free weight test. List options from least to most healthy.",
    fields: [
      { name: "question", label: "Question", type: "text", required: true },
      { name: "options", label: "Answer options", type: "list", required: true, help: "One per line, worst habit first" },
      active,
      sort,
    ],
    columns: ["question", "isActive", "sortOrder"],
    searchFields: ["question"],
    orderBy: contentOrder,
  },
  {
    key: "food-swaps",
    model: "foodSwap",
    title: "Food Swaps",
    singular: "Food swap",
    group: "Engagement",
    icon: "swap",
    description: "Healthy swaps in Tools → Food Swap.",
    fields: [
      { name: "fromName", label: "Swap from", type: "text", required: true },
      { name: "fromKcal", label: "From calories", type: "text", required: true, placeholder: "540 kcal" },
      { name: "toName", label: "Swap to", type: "text", required: true },
      { name: "toKcal", label: "To calories", type: "text", required: true, placeholder: "120 kcal" },
      active,
      sort,
    ],
    columns: ["fromName", "fromKcal", "toName", "toKcal", "isActive"],
    searchFields: ["fromName", "toName"],
    orderBy: contentOrder,
  },
  {
    key: "food-items",
    model: "foodItem",
    title: "Meal Log Foods",
    singular: "Food",
    group: "Engagement",
    icon: "food",
    description: "Foods users can pick in Tools → Meal Log.",
    fields: [
      { name: "name", label: "Food", type: "text", required: true },
      { name: "kcal", label: "Calories (kcal)", type: "int", required: true },
      active,
      sort,
    ],
    columns: ["name", "kcal", "isActive", "sortOrder"],
    searchFields: ["name"],
    orderBy: contentOrder,
  },

  // ------------------------------------------------------------- Customers (data sent by the app)
  {
    key: "users",
    model: "appUser",
    title: "App Users",
    singular: "User",
    group: "Customers",
    icon: "users",
    description: "Everyone who signed in to the app or ordered / booked on the website — one record per phone number.",
    canCreate: false,
    detailHref: (id) => `/users/${id}`,
    fields: [
      { name: "name", label: "Name", type: "text" },
      { name: "phone", label: "Phone", type: "text", required: true },
      { name: "countryCode", label: "Country code", type: "text", default: "+91" },
      { name: "email", label: "Email", type: "text" },
      { name: "gender", label: "Gender", type: "select", options: opts("Male", "Female", "Other") },
      { name: "dob", label: "Date of birth", type: "date" },
      { name: "heightCm", label: "Height (cm)", type: "float" },
      { name: "weightKg", label: "Weight (kg)", type: "float" },
      { name: "targetWeightKg", label: "Target weight (kg)", type: "float" },
      { name: "goal", label: "Goal", type: "select", options: opts("Lose Weight", "Build Muscle", "Maintain Weight", "Manage PCOS / Thyroid", "Manage Diabetes") },
      { name: "activityLevel", label: "Activity level", type: "select", options: opts("Sedentary", "Lightly Active", "Moderately Active", "Very Active") },
      { name: "dietPreference", label: "Diet", type: "select", options: opts("Vegetarian", "Non-Vegetarian", "Eggetarian", "Vegan", "Jain") },
      { name: "healthConditions", label: "Health conditions", type: "list" },
      { name: "assessmentScore", label: "Health score (last assessment)", type: "int", readOnly: true },
      { name: "assessmentLabel", label: "Assessment result", type: "text", readOnly: true },
      { name: "isActive", label: "Account active", type: "boolean", default: true },
    ],
    columns: ["name", "phone", "goal", "weightKg", "assessmentLabel", "createdAt", "isActive"],
    searchFields: ["name", "phone", "email"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "orders",
    model: "order",
    title: "Orders",
    singular: "Order",
    group: "Customers",
    icon: "order",
    description: "Store orders placed in the app and on the website marketplace.",
    canCreate: false,
    fields: [
      { name: "orderNo", label: "Order no.", type: "text", readOnly: true },
      { name: "customerName", label: "Customer", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "source", label: "Placed from", type: "select", readOnly: true, options: enumOpts("APP", "WEBSITE") },
      { name: "address", label: "Delivery address", type: "textarea", readOnly: true },
      { name: "couponNote", label: "Spin & Win code", type: "text", readOnly: true },
      { name: "discount", label: "Discount from the code (₹)", type: "int", readOnly: true },
      { name: "total", label: "Total (₹)", type: "int", readOnly: true },
      { name: "items", label: "Items", type: "json", readOnly: true },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("PLACED", "CONFIRMED", "SHIPPED", "DELIVERED", "CANCELLED") },
    ],
    columns: ["orderNo", "customerName", "phone", "source", "total", "status", "createdAt"],
    searchFields: ["orderNo", "phone", "customerName"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "subscriptions",
    model: "subscription",
    title: "Subscriptions",
    singular: "Subscription",
    group: "Customers",
    icon: "subscription",
    description: "Pro plans bought in the app.",
    canCreate: false,
    fields: [
      { name: "planName", label: "Plan", type: "text", readOnly: true },
      { name: "tier", label: "Tier", type: "select", readOnly: true, options: enumOpts("STARTER", "CORE", "ELITE") },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "price", label: "Price (₹)", type: "int", readOnly: true },
      { name: "paymentMethod", label: "Payment method", type: "text", readOnly: true },
      { name: "startDate", label: "Start date", type: "date" },
      { name: "endDate", label: "End date", type: "date" },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("ACTIVE", "EXPIRED", "CANCELLED", "UPGRADED") },
    ],
    columns: ["planName", "tier", "phone", "price", "status", "startDate"],
    searchFields: ["planName", "phone"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "requests",
    model: "request",
    title: "Requests & Bookings",
    singular: "Request",
    group: "Customers",
    icon: "request",
    description: "Call-backs, consultations (app + website), live class joins, health test bookings and health assessment results.",
    canCreate: false,
    fields: [
      { name: "type", label: "Type", type: "select", readOnly: true, options: enumOpts("CALLBACK", "WHATSAPP", "CONSULTATION", "LIVE_CLASS", "HEALTH_TEST", "ASSESSMENT", "WEIGHT_UPDATE", "PAUSE_PLAN", "MEDICAL_REPORT", "SUPPORT") },
      { name: "source", label: "From", type: "select", readOnly: true, options: enumOpts("APP", "WEBSITE") },
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "subject", label: "Subject", type: "text", readOnly: true },
      { name: "details", label: "Details", type: "textarea", readOnly: true },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("NEW", "CONTACTED", "IN_PROGRESS", "APPROVED", "REJECTED", "CLOSED") },
      { name: "note", label: "Internal note", type: "textarea" },
    ],
    columns: ["type", "source", "name", "phone", "subject", "status", "createdAt"],
    searchFields: ["phone", "name", "subject"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "spin-wins",
    model: "spinWin",
    title: "Spin Wheel Wins",
    singular: "Spin win",
    group: "Customers",
    icon: "coupon",
    description: "Prizes users won on the spin wheel. A code becomes Redeemed by itself when the winner uses it at checkout, and Expired after its last day.",
    canCreate: false,
    fields: [
      { name: "label", label: "Prize", type: "text", readOnly: true },
      { name: "code", label: "Code", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "usedFor", label: "Used for", type: "text", readOnly: true },
      { name: "redeemedAt", label: "Used on", type: "datetime", readOnly: true },
      { name: "expiresAt", label: "Can be used until", type: "datetime" },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("ISSUED", "REDEEMED", "EXPIRED"), help: "To give a code back (say, after a cancelled order), set it to Issued and check the date above is in the future." },
    ],
    columns: ["label", "code", "phone", "status", "expiresAt", "createdAt"],
    searchFields: ["code", "phone", "label"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "newsletter",
    model: "newsletterSubscriber",
    title: "Newsletter",
    singular: "Subscriber",
    group: "Customers",
    icon: "mail",
    description: "Weekly recipe email sign-ups from the website.",
    fields: [
      { name: "email", label: "Email", type: "text", required: true },
      { name: "isActive", label: "Subscribed", type: "boolean", default: true },
    ],
    columns: ["email", "isActive", "createdAt"],
    searchFields: ["email"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "blog-comments",
    model: "blogComment",
    title: "Blog Comments",
    singular: "Comment",
    group: "Engagement",
    icon: "comment",
    description: "Replies left on website blog posts. Approved comments appear under the post.",
    canCreate: false,
    fields: [
      { name: "postSlug", label: "Post", type: "text", readOnly: true },
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "body", label: "Comment", type: "textarea", required: true },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("PENDING", "APPROVED", "REJECTED") },
    ],
    columns: ["postSlug", "name", "status", "createdAt"],
    searchFields: ["name", "email", "body", "postSlug"],
    orderBy: [{ createdAt: "desc" }],
  },
  // ------------------------------------------------------------- Website
  {
    key: "blog-posts",
    model: "blogPost",
    title: "Blog Posts",
    singular: "Blog post",
    group: "Website",
    icon: "blog",
    description: "Articles on the website blog (/blog). Hidden posts are not shown.",
    imageField: "image",
    fields: [
      { name: "title", label: "Title", type: "text", required: true },
      {
        name: "slug",
        label: "Website address",
        type: "text",
        slug: true,
        required: true,
        placeholder: "why-some-foods-are-hard-to-stop-eating",
        help: "Page at /blog/<this>. Lowercase letters, numbers and dashes. Don't change it after publishing.",
      },
      {
        name: "category",
        label: "Category",
        type: "select",
        required: true,
        default: "Nutrition",
        options: opts("Nutrition", "Weight Loss", "Fitness", "PCOS", "Diabetes", "Thyroid", "Recipes", "Lifestyle"),
      },
      { name: "excerpt", label: "Summary", type: "textarea", required: true, help: "One or two sentences for the blog list and Google" },
      { name: "image", label: "Cover image", type: "image" },
      { name: "content", label: "Article", type: "textarea", required: true, help: ARTICLE_HELP },
      { name: "authorName", label: "Author", type: "text" },
      { name: "authorRole", label: "Author role", type: "text", placeholder: "Health & Wellness" },
      { name: "reviewerName", label: "Medically reviewed by", type: "text" },
      { name: "reviewerRole", label: "Reviewer role", type: "text" },
      { name: "readMins", label: "Reading time (min)", type: "int", default: 5 },
      { name: "publishedAt", label: "Published on", type: "date" },
      { name: "isActive", label: "Published", type: "boolean", default: true },
    ],
    columns: ["title", "category", "publishedAt", "isActive"],
    searchFields: ["title", "slug", "excerpt"],
    orderBy: [{ publishedAt: "desc" }],
  },
  {
    key: "message-templates",
    model: "messageTemplate",
    title: "Message Templates",
    singular: "Template",
    group: "Sales",
    icon: "message",
    description: "WhatsApp messages sales staff send from a lead with one tap. Use {name}, {staff}, {slot} and {zoom} as placeholders.",
    fields: [
      { name: "title", label: "Title", type: "text", required: true, placeholder: "Closing message" },
      { name: "language", label: "Language", type: "select", required: true, default: "English", options: opts("English", "Hindi", "Gujarati") },
      {
        name: "body",
        label: "Message",
        type: "textarea",
        required: true,
        help: "{name} = customer's name, {staff} = your name, {slot} = booked call time, {zoom} = the Zoom link from App Settings → Sales.",
      },
      { ...active, label: "Available to staff" },
      sort,
    ],
    columns: ["title", "language", "isActive", "sortOrder"],
    searchFields: ["title", "body"],
    orderBy: contentOrder,
  },
  {
    key: "faqs",
    model: "faq",
    title: "FAQs",
    singular: "FAQ",
    group: "Website",
    icon: "faq",
    description: "Questions on the website FAQ page, Home and Pricing.",
    fields: [
      { name: "question", label: "Question", type: "text", required: true },
      { name: "answer", label: "Answer", type: "textarea", required: true },
      {
        name: "category",
        label: "Shown on",
        type: "select",
        required: true,
        default: "General",
        options: [
          { label: "General (Home + FAQ page)", value: "General" },
          { label: "Pricing", value: "Pricing" },
          { label: "App", value: "App" },
          { label: "Orders & Delivery", value: "Orders" },
        ],
      },
      active,
      sort,
    ],
    columns: ["question", "category", "isActive", "sortOrder"],
    searchFields: ["question", "answer"],
    orderBy: [{ category: "asc" }, ...contentOrder],
  },
  {
    key: "contact-messages",
    model: "contactMessage",
    title: "Contact Messages",
    singular: "Message",
    group: "Website",
    icon: "inbox",
    description: "Messages sent from the website Contact page.",
    canCreate: false,
    fields: [
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "subject", label: "Subject", type: "text", readOnly: true },
      { name: "message", label: "Message", type: "textarea", readOnly: true },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("NEW", "READ", "REPLIED", "CLOSED") },
      { name: "note", label: "Internal note", type: "textarea" },
    ],
    columns: ["name", "phone", "subject", "status", "createdAt"],
    searchFields: ["name", "phone", "email", "subject"],
    orderBy: [{ createdAt: "desc" }],
  },
  {
    key: "coach-applications",
    model: "coachApplication",
    title: "Coach Applications",
    singular: "Application",
    group: "Website",
    icon: "briefcase",
    description: "Dietitians and coaches who applied through “Join as a coach” on the website.",
    canCreate: false,
    fields: [
      { name: "name", label: "Name", type: "text", readOnly: true },
      { name: "phone", label: "Phone", type: "text", readOnly: true },
      { name: "email", label: "Email", type: "text", readOnly: true },
      { name: "city", label: "City", type: "text", readOnly: true },
      { name: "qualification", label: "Qualification", type: "text", readOnly: true },
      { name: "experienceYears", label: "Experience (years)", type: "int", readOnly: true },
      { name: "specialization", label: "Specialisation", type: "text", readOnly: true },
      { name: "message", label: "About them", type: "textarea", readOnly: true },
      { name: "status", label: "Status", type: "select", required: true, options: enumOpts("NEW", "SHORTLISTED", "HIRED", "REJECTED") },
      { name: "note", label: "Internal note", type: "textarea" },
    ],
    columns: ["name", "qualification", "experienceYears", "city", "status", "createdAt"],
    searchFields: ["name", "phone", "email", "qualification"],
    orderBy: [{ createdAt: "desc" }],
  },
]

export const RESOURCE_GROUPS: ResourceGroup[] = ["Content", "Website", "Store", "Engagement", "Customers"]

export function getResource(key: string) {
  return RESOURCES.find((r) => r.key === key)
}

/** Columns that aren't regular fields but exist on every model. */
export const SYSTEM_COLUMNS: Record<string, { label: string; type: FieldType }> = {
  createdAt: { label: "Created", type: "datetime" },
  updatedAt: { label: "Updated", type: "datetime" },
}
