// Shapes of the AI drafts, shared by the server and the coaching screens.

export type AiState = "ready" | "off" | "no-consent"

export type MealAnalysis = {
  isFood: boolean
  items: { name: string; portion: string; kcal: number }[]
  kcal: number
  proteinG: number
  carbsG: number
  fatG: number
  confidence: "LOW" | "MEDIUM" | "HIGH"
  rating: "GREAT" | "OK" | "IMPROVE"
  feedback: string
  coachNote: string
  at: string
}

export type ReportSummary = {
  isMedicalReport: boolean
  reportDate: string
  values: { name: string; value: string; unit: string; range: string; status: "LOW" | "NORMAL" | "HIGH" | "UNCLEAR"; page: number }[]
  summary: string
  dietPoints: string[]
  needsDoctor: boolean
  doctorReason: string
  unreadable: string
  at: string
}

export type DietDraft = { title: string; notes: string; coachNote: string; meals: { time: string; name: string; items: string }[] }
