export const APP_NAME = "LLM Studio";
export const API_KEY_STORAGE_NOTE =
  "Your key stays in this browser tab's memory. It is sent to this app's FastAPI backend, which forwards it to Google for each request and discards it. It is never stored in a database, cookies, local storage or server logs.";

export const PARAM_DEFS = [
  {
    key: "temperature",
    label: "Temperature",
    min: 0,
    max: 2,
    step: 0.05,
    fallback: 0.7,
    supportKey: "temperature",
    low: "Focused",
    high: "Random",
    tooltip:
      "Controls randomness. Lower values make output more deterministic; higher values produce more varied, less predictable text. It does not guarantee creativity.",
  },
  {
    key: "top_p",
    label: "Top-P",
    min: 0.05,
    max: 1,
    step: 0.01,
    fallback: 0.95,
    supportKey: "top_p",
    low: "Narrow",
    high: "Broad",
    tooltip:
      "Nucleus sampling: the model only considers tokens whose cumulative probability is within this share. Lower values stay closer to the most likely wording.",
  },
  {
    key: "top_k",
    label: "Top-K",
    min: 1,
    max: 200,
    step: 1,
    fallback: null,
    supportKey: "top_k",
    low: "Few tokens",
    high: "Many tokens",
    tooltip:
      "Limits each step to the K most likely tokens. Lower values are more conservative. Left at 'Model default', Gemini applies its own value.",
  },
  {
    key: "max_output_tokens",
    label: "Maximum output tokens",
    min: 16,
    max: 8192,
    step: 16,
    fallback: 512,
    supportKey: "max_output_tokens",
    low: "Short",
    high: "Long",
    tooltip:
      "Caps how many tokens the model may generate. The response stops with finish reason MAX_TOKENS when it hits this limit. Model maximums differ.",
  },
];

export const PARAM_SUPPORT_LABELS = {
  temperature: "Temperature",
  top_p: "Top-P",
  top_k: "Top-K",
  max_output_tokens: "Maximum output tokens",
  stop_sequences: "Stop sequences",
  thinking: "Thinking configuration",
  system_instruction: "System instruction",
};

export const DEFAULT_GENERATION = {
  temperature: 0.7,
  top_p: 0.95,
  top_k: null,
  max_output_tokens: 512,
  stop_sequences: [],
  streaming: true,
  thinkingEnabled: false,
  thinkingBudget: 1024,
};

export const DEFAULT_SYSTEM_INSTRUCTION = "Respond in one creative sentence.";
export const DEFAULT_PROMPT = "Describe the moon in one sentence.";

export const PROMPT_EXAMPLES = [
  {
    id: "creative",
    label: "Creative writing",
    system: "You are a precise, evocative copywriter. Reply in at most three sentences.",
    prompt:
      "Describe a rain-soaked train platform at midnight without naming rain, trains or the station.",
  },
  {
    id: "reasoning",
    label: "Reasoning",
    system:
      "You are a careful analyst. Show the key reasoning steps, then state the final answer on its own line.",
    prompt:
      "A bat and a ball cost $1.10 together. The bat costs $1.00 more than the ball. How much does the ball cost?",
  },
  {
    id: "summarization",
    label: "Summarization",
    system: "Summarise faithfully. Never add facts that are not in the source.",
    prompt:
      "Summarise in two bullet points: Remote work reduced commuting costs for employees but shifted heating and electricity expenses to their homes. Companies saved on office space yet reported weaker informal collaboration, and many now use a hybrid schedule to recover it.",
  },
  {
    id: "classification",
    label: "Classification",
    system:
      "You are a strict text classifier. Answer with exactly one label from the allowed set and one short justification.",
    prompt:
      "Allowed labels: BILLING, BUG, FEATURE_REQUEST, OTHER.\nClassify this message: 'The invoice PDF downloads blank, but the charge still appears on my card.'",
  },
  {
    id: "code",
    label: "Code generation",
    system:
      "You are a senior engineer. Return working code with a short explanation and no placeholders.",
    prompt:
      "Write a Python function that merges overlapping ISO-8601 date intervals and returns a sorted list of merged intervals.",
  },
];

export const COMPARISON_PARAMS = [
  {
    key: "temperature",
    label: "Temperature",
    supportKey: "temperature",
    defaultValues: "0.2, 0.7, 1.3, 2.0",
    min: 0,
    max: 2,
    step: 0.05,
  },
  {
    key: "top_p",
    label: "Top-P",
    supportKey: "top_p",
    defaultValues: "0.2, 0.5, 0.8, 1.0",
    min: 0.05,
    max: 1,
    step: 0.01,
  },
  {
    key: "top_k",
    label: "Top-K",
    supportKey: "top_k",
    defaultValues: "1, 20, 40, 80",
    min: 1,
    max: 200,
    step: 1,
  },
  {
    key: "max_output_tokens",
    label: "Maximum output tokens",
    supportKey: "max_output_tokens",
    defaultValues: "32, 64, 128, 512",
    min: 16,
    max: 8192,
    step: 16,
  },
  {
    key: "stop_sequences",
    label: "Stop sequences",
    supportKey: "stop_sequences",
    defaultValues: ", END, \\n",
    isStopSequences: true,
  },
];

export const DEFAULT_DATASET = [
  "Describe the moon in one sentence.",
  "Create a tagline for a coffee brand.",
  "Write a metaphor for loneliness.",
  "Describe a bustling city in one sentence.",
  "Write a line that could begin a fantasy novel.",
];

export const METRICS = [
  {
    id: "creativity",
    name: "Creativity",
    description:
      "Originality, imaginative range and freshness of phrasing, judged against the task rather than length or verbosity.",
    defaultSelected: true,
  },
  {
    id: "relevance",
    name: "Relevance",
    description:
      "How directly the response addresses the specific prompt and stays on topic without drifting into unrelated content.",
    defaultSelected: true,
  },
  {
    id: "coherence",
    name: "Coherence",
    description:
      "Logical structure and flow: ideas connect, the response holds together as a whole and does not contradict itself.",
    defaultSelected: false,
  },
  {
    id: "clarity",
    name: "Clarity",
    description:
      "How easily a careful reader can understand the response: precise wording, manageable sentence structure, no ambiguity.",
    defaultSelected: false,
  },
  {
    id: "instruction_following",
    name: "Instruction following",
    description:
      "Whether every explicit constraint in the prompt is satisfied, including format, length and content requirements.",
    defaultSelected: false,
  },
  {
    id: "factual_accuracy",
    name: "Factual accuracy",
    description:
      "Whether factual claims are correct and supported by the supplied reference information; do not reward unsupported confidence.",
    defaultSelected: false,
    needsReference: true,
  },
];

export const RUBRIC_ANCHORS = [
  { score: 5, text: "Fully and impressively meets the criterion; nothing meaningful to improve." },
  { score: 4, text: "Clearly meets the criterion with only minor weaknesses." },
  { score: 3, text: "Adequate: acceptable but noticeably uneven or generic." },
  { score: 2, text: "Weak: partially meets the criterion with clear shortcomings." },
  { score: 1, text: "Fails the criterion or is unusable for this dimension." },
];

export const DEFAULT_TEMPERATURES = "0.2, 0.7, 1.3, 2.0";

export const NAV_ITEMS = [
  { to: "/playground", label: "Playground", icon: "play" },
  { to: "/comparison", label: "Comparison", icon: "compare" },
  { to: "/evaluation", label: "Evaluation Studio", icon: "evaluate" },
];

export const PAGE_META = {
  playground: {
    eyebrow: "MODEL WORKBENCH",
    title: "Playground",
    subtitle: "Explore how inference settings change a model's response.",
  },
  comparison: {
    eyebrow: "CONTROLLED EXPERIMENT",
    title: "Parameter comparison",
    subtitle: "Vary exactly one parameter and read the outputs side by side.",
  },
  evaluation: {
    eyebrow: "EVALUATION",
    title: "Evaluation Studio",
    subtitle: "Run a repeatable experiment with a dataset and a fixed LLM judge.",
  },
};

export const LIMITS = {
  maxPromptChars: 20000,
  maxDatasetPrompts: 50,
  maxPromptLength: 2000,
  maxTemperatureValues: 8,
  maxRepetitions: 5,
  maxStopSequences: 8,
  maxMetrics: 6,
  maxComparisonValues: 8,
};
