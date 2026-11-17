// Every number a derive rule compares against, with the reason. The same list
// is written up in research/seo-report/log.md (R2.2). Change a value here, not in a rule.

export const T = {
  // grid-rival-leads: one rival takes at least a third of the squares we count and more than the client does.
  // A third is what the Spec's Houston grid shows (5 of 15) and is a real gap; two thirds would need a sweep.
  gridRivalShare: 1 / 3,
  // Fewer kept squares than this is too thin to say who "leads" a grid.
  gridMinSquares: 6,
  // authority-wrong-city: enough links to compete (the Spec calls 527 domains and score 34 "enough") ...
  authorityMinDomains: 100,
  authorityMinScore: 20,
  // ... and most of the measured demand sits in one city that the client is not winning.
  authorityMinFocusSharePct: 60,
  // profile-category-gap: a profile lacks at least this many categories that a sibling profile lists.
  categoryGapMin: 2,
  // ai-not-naming: needs at least this many assistants to have answered a question; AI answers are a sample.
  aiMinAnswers: 2,
  // A website position past this is not "page one".
  pageOne: 10,
  // Findings cap in the contract.
  maxFindings: 40,
  // Plan steps shown.
  maxSteps: 7,
} as const
