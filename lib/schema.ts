import { z } from "zod";

export const MIN_INPUT_LENGTH = 20;
export const MAX_INPUT_LENGTH = 10000;
export const OPEN_FIELD_VALUE = "To be confirmed";

export const ITEM_CATEGORIES = [
  "deliverable",
  "pages",
  "features",
  "content",
  "date",
  "deadline",
  "responsibility",
  "budget",
  "hosting",
  "definition_of_done",
  "constraint",
] as const;

export const CHECKLIST_KEYS = [
  "pages",
  "features",
  "content",
  "responsibilities",
  "deadline",
  "budget",
  "hosting",
  "definition_of_done",
] as const;

export const ITEM_STATUSES = [
  "Confirmed",
  "Unclear",
  "Missing",
  "Needs manual check",
] as const;

export const QUESTION_PRIORITIES = ["High", "Medium", "Low"] as const;

export const ItemCategorySchema = z.enum(ITEM_CATEGORIES);
export const ChecklistKeySchema = z.enum(CHECKLIST_KEYS);
export const ItemStatusSchema = z.enum(ITEM_STATUSES);
export const QuestionPrioritySchema = z.enum(QUESTION_PRIORITIES);

export type ItemCategory = z.infer<typeof ItemCategorySchema>;
export type ChecklistKey = z.infer<typeof ChecklistKeySchema>;
export type ItemStatus = z.infer<typeof ItemStatusSchema>;
export type QuestionPriority = z.infer<typeof QuestionPrioritySchema>;

export const CHECKLIST_LABELS: Record<ChecklistKey, string> = {
  pages: "Pages / Screens",
  features: "Features",
  content: "Content & Assets",
  responsibilities: "Responsibilities",
  deadline: "Deadline",
  budget: "Budget",
  hosting: "Hosting & Domain",
  definition_of_done: "Definition of Done",
};

export const AnalysisItemSchema = z.object({
  id: z.string().min(1),
  category: ItemCategorySchema,
  summary: z.string().min(1),
  status: ItemStatusSchema,
  quote: z.string(),
  quote_verified: z.boolean(),
  reason: z.string().min(1),
  source: z.enum(["request", "client_reply"]).optional(),
});

export const DecisionChecklistSchema = z.object({
  pages: ItemStatusSchema,
  features: ItemStatusSchema,
  content: ItemStatusSchema,
  responsibilities: ItemStatusSchema,
  deadline: ItemStatusSchema,
  budget: ItemStatusSchema,
  hosting: ItemStatusSchema,
  definition_of_done: ItemStatusSchema,
});

export const VagueTermSchema = z.object({
  term: z.string().min(1),
  quote: z.string(),
  why_vague: z.string().min(1),
});

export const TensionSchema = z.object({
  severity: z.enum(["possible_tension", "hard_contradiction"]),
  quote_a: z.string().min(1),
  quote_b: z.string().min(1),
  explanation: z.string().min(1),
});

export const ClientQuestionSchema = z.object({
  priority: QuestionPrioritySchema,
  category: z.union([ChecklistKeySchema, ItemCategorySchema]),
  question: z.string().min(1),
});

export const AnalysisSchema = z.object({
  is_valid_request: z.boolean(),
  items: z.array(AnalysisItemSchema),
  decision_checklist: DecisionChecklistSchema,
  vague_terms: z.array(VagueTermSchema),
  tensions: z.array(TensionSchema),
  client_questions: z.array(ClientQuestionSchema),
});

export const AnalyseRequestSchema = z.object({
  text: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(MIN_INPUT_LENGTH, {
          error: `Request must be at least ${MIN_INPUT_LENGTH} characters.`,
        })
        .max(MAX_INPUT_LENGTH, {
          error: `Request must be at most ${MAX_INPUT_LENGTH} characters.`,
        })
    ),
});

export const AnalyseResponseSchema = z.object({
  source: z.enum(["ai", "fallback"]),
  result: AnalysisSchema,
  fallback_reason: z.string().optional(),
});

export type AnalysisItem = z.infer<typeof AnalysisItemSchema>;
export type DecisionChecklist = z.infer<typeof DecisionChecklistSchema>;
export type VagueTerm = z.infer<typeof VagueTermSchema>;
export type Tension = z.infer<typeof TensionSchema>;
export type ClientQuestion = z.infer<typeof ClientQuestionSchema>;
export type Analysis = z.infer<typeof AnalysisSchema>;
export type AnalyseResponse = z.infer<typeof AnalyseResponseSchema>;

export interface EditableBrief {
  deliverable: string;
  pages: string;
  features: string;
  content: string;
  responsibilities: string;
  deadline: string;
  budget: string;
  hosting: string;
  definition_of_done: string;
  notes: string;
}

export const MIN_REPLY_LENGTH = 5;

export const PATCHABLE_FIELDS = [
  "deliverable",
  ...CHECKLIST_KEYS,
] as const;

export const PatchFieldSchema = z.enum(PATCHABLE_FIELDS);
export type PatchField = z.infer<typeof PatchFieldSchema>;

export const PATCH_FIELD_LABELS: Record<PatchField, string> = {
  deliverable: "Deliverable",
  ...CHECKLIST_LABELS,
};

export const EditableBriefSchema = z.object({
  deliverable: z.string(),
  pages: z.string(),
  features: z.string(),
  content: z.string(),
  responsibilities: z.string(),
  deadline: z.string(),
  budget: z.string(),
  hosting: z.string(),
  definition_of_done: z.string(),
  notes: z.string(),
});

export const RawPatchProposalSchema = z.object({
  field: PatchFieldSchema,
  new_value: z.string().min(1),
  supporting_quote_from_reply: z.string().min(1),
});

export const RawPatchResponseSchema = z.object({
  proposals: z.array(RawPatchProposalSchema),
});

export const PatchRequestSchema = z.object({
  replyText: z
    .string()
    .transform((value) => value.trim())
    .pipe(
      z
        .string()
        .min(MIN_REPLY_LENGTH, {
          error: `Client reply must be at least ${MIN_REPLY_LENGTH} characters.`,
        })
        .max(MAX_INPUT_LENGTH, {
          error: `Client reply must be at most ${MAX_INPUT_LENGTH} characters.`,
        })
    ),
  currentBrief: EditableBriefSchema,
  checklist: DecisionChecklistSchema,
});

export const VerifiedPatchProposalSchema = z.object({
  id: z.string().min(1),
  field: PatchFieldSchema,
  label: z.string().min(1),
  old_value: z.string(),
  new_value: z.string().min(1),
  supporting_quote_from_reply: z.string().min(1),
  hedged: z.boolean(),
  hedge_word: z.string().optional(),
  conflict: z.boolean(),
  conflict_reason: z.string().optional(),
});

export const PatchResponseSchema = z.object({
  proposals: z.array(VerifiedPatchProposalSchema),
  dropped_unverified_count: z.number().int().nonnegative(),
});

export type RawPatchProposal = z.infer<typeof RawPatchProposalSchema>;
export type VerifiedPatchProposal = z.infer<typeof VerifiedPatchProposalSchema>;
export type PatchResponse = z.infer<typeof PatchResponseSchema>;
