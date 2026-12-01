// Built-in training content. Shared by the browser app and the MCP server.
// Pure data only: no DOM or Node APIs, so both runtimes can import it.

export const RULES = [
  {
    id: 'bottom-line',
    title: 'Start with your bottom line',
    body: "Know your point before you speak, and say it first. Don't start talking and hope the point shows up along the way.",
    tip: 'Try: "My answer is… because…"',
  },
  {
    id: 'simple',
    title: 'Use simple, clear language',
    body: 'Simple words are easier to follow. Skip complex language and big words.',
    tip: 'Say "use", not "utilize".',
  },
  {
    id: 'shape',
    title: 'Give them the shape of what is coming',
    body: 'Tell listeners the structure up front so they can follow along. Leaving out key information loses them.',
    tip: 'Try: "There are three reasons. First…"',
  },
];

export const PRACTICE_IDEAS = [
  { icon: '🦆', title: 'Explain it to a rubber duck', body: 'Say it out loud to the duck. If the duck would be confused, a person would be too.' },
  { icon: '💎', title: 'Use your power words', body: 'Start using important words you know but rarely say.' },
  { icon: '🎧', title: 'Shadow native speech', body: 'Listen, then repeat with the same rhythm, stress and speed.' },
];

export const MODES = {
  shadow: { label: 'Shadowing', icon: '🎧' },
  bluf: { label: 'Point first', icon: '🎯' },
  duck: { label: 'Rubber duck', icon: '🦆' },
};

// level: 1 short/everyday, 2 work talk, 3 long/storytelling.
// focus: pronunciation hint ('' for none).
export const SHADOW_SENTENCES = [
  { id: 's1', level: 1, text: 'Could you send me the file when you get a chance?', focus: 'Link "send me" and "get a" smoothly.' },
  { id: 's2', level: 1, text: 'I think we should start with the easy part first.', focus: 'TH in "think" — tongue between the teeth.' },
  { id: 's3', level: 1, text: "Thanks for waiting. I'll be there in five minutes.", focus: 'TH in "thanks" and "there".' },
  { id: 's4', level: 1, text: 'Let me check my calendar and get back to you.', focus: '' },
  { id: 's5', level: 1, text: "That sounds great. Let's do it on Thursday.", focus: '' },
  { id: 's6', level: 1, text: 'Sorry, could you say that one more time?', focus: 'Rising tone at the end of a polite question.' },
  { id: 's7', level: 1, text: 'We ran out of milk, so I picked some up on the way home.', focus: 'Link "ran out of" → "ra-nou-tof".' },
  { id: 's8', level: 1, text: 'I think there are three things worth thinking about.', focus: 'TH sounds: think, there, three, things.' },
  { id: 's9', level: 1, text: 'We were very worried about the van.', focus: 'W (rounded lips) vs V (teeth on lip).' },
  { id: 's10', level: 1, text: "I'd rather read the report before the review.", focus: 'R sounds: rather, read, report, review.' },
  { id: 's11', level: 2, text: 'My main point is simple: we need more time to test before we launch.', focus: 'Stress the key words: point, simple, time, test.' },
  { id: 's12', level: 2, text: "There are two options here, and I'd like to walk you through both.", focus: '' },
  { id: 's13', level: 2, text: "Before we decide, let's look at what the numbers tell us.", focus: '' },
  { id: 's14', level: 2, text: "The short answer is yes, but there's one condition you should know about.", focus: 'Pause after "yes".' },
  { id: 's15', level: 2, text: 'I hear your concern, and I think we can solve it with a small change.', focus: '' },
  { id: 's16', level: 2, text: "Here's what happened, why it matters, and what I suggest we do next.", focus: 'List rhythm: up, up, down.' },
  { id: 's17', level: 2, text: 'If we fix the onboarding flow first, the rest of the plan gets much easier.', focus: '' },
  { id: 's18', level: 2, text: "I don't fully agree, and I'd like to explain why.", focus: '' },
  { id: 's19', level: 2, text: 'Let me summarize where we are before we move on.', focus: '' },
  { id: 's20', level: 2, text: 'The trade-off is clear: faster delivery, but a higher risk of bugs.', focus: 'Pause at the colon.' },
  { id: 's21', level: 2, text: "Honestly, the biggest problem isn't the budget, it's the timeline.", focus: 'Contrast stress: BUDGET vs TIMELINE.' },
  { id: 's22', level: 2, text: 'Could you walk me through how you got to that number?', focus: '' },
  { id: 's23', level: 3, text: 'Last year our team missed a deadline, and what I learned is that clear updates matter more than perfect plans.', focus: '' },
  { id: 's24', level: 3, text: 'In short, I recommend we pause the project for two weeks, gather real feedback, and then decide with better information.', focus: 'Bottom line first: "In short, I recommend…"' },
  { id: 's25', level: 3, text: 'What surprised me most was not the result itself, but how quickly everyone agreed once we saw the data.', focus: '' },
  { id: 's26', level: 3, text: "If I had to sum up the problem in one sentence, I'd say we're solving the wrong thing very efficiently.", focus: '' },
  { id: 's27', level: 3, text: "There are three reasons I'd choose this approach: it's cheaper, it's faster to test, and it's easier to undo.", focus: 'Shape first: "There are three reasons…"' },
  { id: 's28', level: 3, text: 'The first time I gave a talk in English, I spoke too fast, so now I pause after every key point.', focus: 'Practice the pauses you describe.' },
  { id: 's29', level: 3, text: "Good communication isn't about using impressive words; it's about making your listener's job easy.", focus: '' },
  { id: 's30', level: 3, text: "Although the first version wasn't perfect, it taught us exactly what our users needed.", focus: '' },
  { id: 's31', level: 3, text: "Let me paint a quick picture: it's Monday morning, the server is down, and nobody knows who's in charge.", focus: '' },
  { id: 's32', level: 3, text: 'The thing that keeps me up at night is not the competition, but our own lack of focus.', focus: '' },
];

export const BLUF_PROMPTS = [
  'Should remote work be the default for office jobs?',
  "What's the best way to learn a new skill quickly?",
  'Describe a project you are proud of.',
  'Why should someone hire you?',
  'Should kids learn to code in school?',
  'What would you change about your daily routine?',
  'Is it better to be a specialist or a generalist?',
  'Explain why a deadline slipped and what happens next.',
  'Pitch your favorite app to a friend.',
  'Should meetings have a strict 25-minute limit?',
  "What's one thing your team should stop doing?",
  'Recommend a book or show and say why.',
  'Ask your manager for a day off next week.',
  'Explain a mistake you made and what you learned.',
  'Is it worth buying an electric car today?',
  'What makes a good teacher?',
  'Should you reply to work messages after hours?',
  'Give feedback to a colleague whose presentation ran too long.',
  "What's the biggest risk in your current project?",
  'Convince a friend to start exercising.',
  'Should cities ban cars from the center?',
  'Describe your job to someone you just met at a party.',
  'What would you do with an extra hour every day?',
  'Is AI more helpful or harmful for learning languages?',
];

export const DUCK_TOPICS = [
  'How a refrigerator keeps food cold',
  'What your job is, explained to a 10-year-old',
  'How you make your favorite meal',
  'Why the sky looks blue',
  'How to get from your home to your workplace',
  'The plot of a movie you love',
  'A decision you made this week and why',
  'How the internet delivers a web page',
  'The rules of a sport or game you know',
  'How to save money each month',
  'Why sleep matters',
  'What you worked on yesterday',
  'Your plan for the next month',
  'A problem at work and three ways to fix it',
  'How to make a good first impression',
  'Why you chose your profession',
  'The best advice you ever got',
  'How a bicycle stays upright',
];

export const DUCK_QUESTIONS = [
  "Quack? What's your main point?",
  'Wait… can you say that more simply?',
  'Can you give me an example?',
  'Why does that matter?',
  'How many parts are there?',
  'So… what should I do with this?',
  "What's a shorter way to say that?",
  "Slow down a little, I'm only a duck.",
];

// Complex phrase → simpler alternative (rule 2).
export const BIG_WORDS = {
  utilize: 'use',
  utilise: 'use',
  facilitate: 'help',
  commence: 'start',
  terminate: 'end',
  approximately: 'about',
  subsequently: 'later',
  numerous: 'many',
  endeavor: 'try',
  endeavour: 'try',
  ascertain: 'find out',
  demonstrate: 'show',
  sufficient: 'enough',
  leverage: 'use',
  paradigm: 'model',
  synergy: 'teamwork',
  optimal: 'best',
  methodology: 'method',
  functionality: 'feature',
  consequently: 'so',
  nevertheless: 'but / still',
  notwithstanding: 'despite',
  aforementioned: 'this / that',
  cognizant: 'aware',
  expedite: 'speed up',
  ameliorate: 'improve',
  remuneration: 'pay',
  inquire: 'ask',
  obtain: 'get',
  purchase: 'buy',
  assist: 'help',
  additional: 'more / extra',
  individuals: 'people',
  initiate: 'start',
  modification: 'change',
  accordingly: 'so',
  henceforth: 'from now on',
  myriad: 'many',
  plethora: 'lots',
  holistic: 'complete',
  'in order to': 'to',
  'due to the fact that': 'because',
  'at this point in time': 'now',
  'in the event that': 'if',
  'with regard to': 'about',
  'prior to': 'before',
  'circle back': 'come back to',
  'touch base': 'talk',
};

// Note: browser speech recognition often drops "um"/"uh", so counts are a lower bound.
export const FILLERS = [
  'um', 'umm', 'uh', 'uhm', 'er', 'erm', 'ah', 'hmm',
  'you know', 'i mean', 'kind of', 'sort of',
  'basically', 'actually', 'literally', 'so yeah', 'you see',
];

// Words/phrases that show the speaker previewed the structure (rule 3).
export const SIGNPOSTS = [
  'first', 'firstly', 'second', 'secondly', 'third', 'finally', 'lastly', 'next', 'then',
  'two', 'three', 'four', 'five', '2', '3', '4', '5',
  'reasons', 'steps', 'points', 'parts', 'ways', 'options', 'ideas', 'things',
  "i'll cover", 'i will cover', 'let me walk', 'start with', 'end with', 'in short', 'to sum up',
];

// Precise everyday words — powerful, not fancy. None of these are in BIG_WORDS.
export const SUGGESTED_POWER_WORDS = [
  { word: 'crucial', meaning: 'extremely important', example: 'Testing is crucial before launch.' },
  { word: 'trade-off', meaning: 'what you give up to get something else', example: 'The trade-off is speed versus quality.' },
  { word: 'outcome', meaning: 'the result', example: 'What outcome do we want from this meeting?' },
  { word: 'constraint', meaning: 'a limit you must work within', example: 'Our main constraint is time.' },
  { word: 'insight', meaning: 'a useful new understanding', example: 'The survey gave us one key insight.' },
  { word: 'priority', meaning: 'the thing that matters most now', example: 'My top priority this week is hiring.' },
  { word: 'evidence', meaning: 'facts that show something is true', example: 'What evidence do we have?' },
  { word: 'approach', meaning: 'a way of doing something', example: "I'd suggest a simpler approach." },
  { word: 'consistent', meaning: 'the same every time', example: 'Be consistent with your updates.' },
  { word: 'specifically', meaning: 'exactly, in detail', example: 'Specifically, I need two more days.' },
  { word: 'reluctant', meaning: 'not wanting to do something', example: "I'm reluctant to change the plan now." },
  { word: 'thorough', meaning: 'careful and complete', example: 'Thanks for the thorough review.' },
  { word: 'compelling', meaning: 'strong and convincing', example: "That's a compelling argument." },
  { word: 'assumption', meaning: 'something you believe without proof', example: "Let's test that assumption." },
  { word: 'feasible', meaning: 'possible to do', example: 'Is that feasible by Friday?' },
  { word: 'nuance', meaning: 'a small but important difference', example: "There's a nuance here worth noting." },
  { word: 'bottleneck', meaning: 'the slow part that blocks everything else', example: 'Code review is our bottleneck.' },
  { word: 'concise', meaning: 'short and clear', example: 'Keep the summary concise.' },
  { word: 'clarify', meaning: 'make something clear', example: 'Can I clarify one thing?' },
  { word: 'momentum', meaning: 'energy that keeps progress going', example: "Let's keep the momentum going." },
  { word: 'tangible', meaning: 'real and concrete', example: 'We need tangible results by May.' },
  { word: 'deliberately', meaning: 'on purpose', example: 'I deliberately kept it short.' },
  { word: 'anticipate', meaning: 'expect and prepare for', example: 'I anticipate some pushback.' },
  { word: 'straightforward', meaning: 'simple and easy to understand', example: 'The fix is straightforward.' },
];

// Healthy conversational pace range, words per minute.
export const PACE = { min: 110, max: 160 };
