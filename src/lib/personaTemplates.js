// Ready-made starting personas for people who don't yet know their own
// interests / mental models / anti-patterns. Meant to be applied and then
// edited over time — every phrase deleted from a draft is a candidate
// anti-pattern, every rewrite that feels right is a candidate tone driver.

export const PERSONA_TEMPLATES = [
  {
    id: 'local-ai-smb',
    label: 'Local AI tools for small businesses',
    description: 'Building practical, private AI tools for small and medium businesses — shared in public on X.',
    persona: {
      interests: [
        'Local AI tools',
        'Small & medium businesses',
        'Workflow automation',
        'AI for non-technical owners',
        'Practical ROI',
      ],
      tones: ['Plain-spoken', 'Practical', 'Curious', 'Building in public', 'Honest about failures'],
      mentalModels: [
        'Saves an owner an hour a week?',
        'Boring problems beat shiny demos',
        'Start with one workflow',
        'Cost vs. value',
      ],
      antiPatterns:
        'no hype words, no "AI will replace everyone", no jargon without explaining it, no tools I haven\'t actually tried, no engagement bait',
    },
  },
];

export const STARTER_TONE_OPTIONS = [
  'Plain-spoken',
  'Curious',
  'Funny',
  'Blunt',
  'Warm',
  'Technical',
  'Skeptical',
  'Optimistic',
];

export const STARTER_QUESTIONS = [
  {
    id: 'build',
    label: 'What do you build, or want to build?',
    placeholder: 'e.g. Local AI tools that take busywork off small business owners',
  },
  {
    id: 'audience',
    label: 'Who is it for?',
    placeholder: 'e.g. Owners of 5–50 person businesses — clinics, agencies, shops',
  },
  {
    id: 'annoyances',
    label: 'What annoys you about how people talk about AI?',
    placeholder: 'e.g. Hype, demos that never ship, "AI will replace everyone"',
  },
  {
    id: 'rule',
    label: "What's one rule you use to decide if a tool is worth it?",
    placeholder: "e.g. If it doesn't save an owner an hour a week, it's a toy",
  },
];
