import { matchesJob } from './jobs.mjs';

// These are prospective approaches and interview questions. Never assert a
// duty, achievement, metric, employer practice or credential from a template.
const plans = [
  ['qa', 'which user journeys need better test coverage',
    'I’d start with a recent release and trace a change from the original request to what a customer saw. I’d ask which failures would have changed the decision to ship, then choose a few checks that would have caught those failures early enough to act.'],
  ['devops', 'how your team balances delivery speed and service reliability',
    'I’d follow a change from review through deployment and look for the point where a problem becomes hard to reverse. I’d ask the people who respond to incidents what information they need in those first few minutes and where a clearer signal could save them time.'],
  ['cloud', 'which reliability and cost decisions are most important for your infrastructure',
    'I’d take one service and trace its dependencies, how demand varies and where costs accrue. Before proposing a change, I’d check what an interruption would mean for users and how the team would restore service if the change behaved differently under load.'],
  ['network', 'how you plan network changes while maintaining availability',
    'I’d trace the path of a request across the network with someone who supports it. I’d want to understand the dependencies along that path, what a normal day looks like and how to verify service from the perspective of someone using it after a change.'],
  ['cybersecurity', 'how your team decides which risks need attention first',
    'I’d ask which systems people rely on most and what a disruption would mean for them. I’d then review an example with the people responsible for responding, paying close attention to how quickly they can assess the impact and decide who needs to act.'],
  ['rpa', 'which processes your team sees as the strongest candidates for automation',
    'I’d sit with a colleague who handles the process and follow a typical request from start to finish. Then I’d ask to see an exception. The differences would help me identify where a rule is dependable and where a person still needs to make a decision.'],
  ['inference', 'how your team weighs latency and cost against the quality of a response',
    'I’d want to see representative requests and how the service behaves as demand changes. I’d compare a proposed change against the current approach on the same inputs, including unusual requests, and review both the slowest responses and the usefulness of the output.'],
  ['forward-deployed', 'how customer feedback shapes your engineering priorities',
    'I’d follow a customer through a task they find difficult and ask what they do when the usual path breaks down. I’d use those details to propose a small change we could try together and check whether it made the next attempt easier.'],
  ['business-analyst', 'how your team translates a request into a decision everyone can act on',
    'I’d ask the people who request a change and the people who carry it out to walk me through the same example. Where their accounts differ, I’d clarify the business rule and write down what each person expects to happen in an unusual case.'],
  ['data', 'which decisions your team would like better data to inform',
    'I’d begin with a decision someone has to make regularly and trace the figures they use back to the source. I’d look for changes in definitions, late records and other reasons two reasonable reports might disagree, then check the interpretation with the people using the numbers.'],
  ['ai', 'how your team evaluates whether a model meets a particular user need',
    'I’d collect a small set of representative cases with the people who use the output. Alongside a typical example, I’d include cases where a wrong answer carries a high cost and ask how the user could recognize and correct a mistake.'],
  ['software', 'which parts of the product you most want to make easier to use',
    'I’d follow one customer task through the product and read the code behind it alongside a recent change. That would help me see where to make a small improvement, how to verify the behavior and which other parts of the product might be affected.'],
  ['project', 'how your team resolves competing deadlines',
    'I’d ask each person responsible for a milestone what they need from the rest of the team and when they need it. I’d compare those answers with the plan and bring any conflicting commitments to the people who can decide what should change.'],
  ['product', 'how your team weighs requests from different customer groups',
    'I’d begin with a customer problem and ask what people do today to work around it. I’d compare several accounts of the same problem and agree on a change in customer behavior that would tell us whether a proposed solution helped.'],
  ['design', 'how user research informs your design decisions',
    'I’d watch someone try to complete an important task and note where the design makes them pause or retrace a step. I’d sketch a simpler path and ask another person to try it without coaching so we could see where the design still needs work.'],
  ['support', 'how your team identifies recurring customer issues',
    'I’d follow a customer question from the first message to the final reply. I’d look for details the customer had to repeat and places where we could make the next step clearer, especially when another person needs to take over the case.'],
  ['sales', 'how your team builds relationships with prospective customers',
    'I’d ask a prospective customer what prompted them to consider a change and what would make that change worthwhile. Before recommending a next step, I’d check that I understood the problem, who it affects and what might prevent the customer from acting.'],
  ['marketing', 'how your team decides whether a campaign has reached the right audience',
    'I’d start with a question a prospective customer is trying to answer. I’d compare the language they use with the message we offer and propose a small test to see whether a clearer explanation helps more people take the next step.'],
  ['hr', 'how your team makes the hiring process clear to candidates',
    'I’d follow an application through each decision and look for moments when a candidate might be unsure what happens next. I’d ask the hiring team which information helps them make a consistent decision and where clearer guidance could save a candidate a second round of questions.'],
  ['finance', 'how your team keeps financial reporting accurate and on time',
    'I’d trace a figure from its source to the report where someone uses it. I’d ask who reviews any differences, how adjustments are recorded and where a missing detail could delay a decision. I’d pay particular attention to keeping the reasoning easy for another person to verify.'],
  ['healthcare', 'how your team maintains continuity of care across shifts',
    'I’d learn your procedures for sharing essential information and escalating a concern. Within the scope of the role, I’d ask how colleagues confirm that a request has reached the right person and how patients are kept informed about what will happen next.'],
  ['retail', 'how your team keeps service consistent during busy periods',
    'I’d spend time learning the questions customers ask most often and the points where they have to wait for help. I’d ask experienced colleagues how they divide responsibilities during a rush and how they make sure each customer gets a clear answer.'],
];
const general = ['general', 'what you would most like the person in this role to accomplish in the first few months',
  'I’d ask to follow a recent piece of work from the initial request to the person who used the result. Seeing where a question came up or a decision took longer than expected would help me understand where I could make an early contribution.'];

function perspective(terms) {
  const has = (...skills) => skills.some(skill => terms.includes(skill));
  if (has('Playwright','Cypress','Selenium','Test automation')) return 'A useful automated check should tell a developer which step failed, what happened instead and how to reproduce the problem. I’d pay as much attention to the clarity of that information as to the number of checks running.';
  if (has('JMeter','k6','Gatling','Performance testing')) return 'I’m interested in the difference between an acceptable average and the delays individual users see at busy times. I’d compare results under several realistic conditions and check whether an improvement holds up when demand changes.';
  if (has('WCAG','axe','Accessibility testing')) return 'A useful accessibility review should help someone complete a real task. I’d pair the findings of a tool with a careful walkthrough of the task, including the steps a person takes to recover from an error.';
  if (has('CI/CD','Jenkins','GitHub Actions','Kubernetes','Terraform','Docker')) return 'I’d want anyone reviewing a change to be able to see what changed, how to recognize a problem and when to reverse it. Walking through those decisions before a release can reveal questions that are harder to answer under pressure.';
  if (has('Payroll','Bookkeeping','Accounting','Financial analysis')) return 'For a time-sensitive report, I’d make exceptions easy to spot. A colleague reviewing a difference should be able to see where it arose, who can resolve it and whether it affects the figures needed for a decision that day.';
  if (has('SQL','Tableau','Excel','Power BI','Data analysis')) return 'One question I’d ask early is how the team checks a result that looks plausible but falls outside the usual pattern. I’d want another colleague to be able to follow the reasoning and reproduce the result independently.';
  return 'I’d make the first version of my work easy for a colleague to review. A concrete example gives us something to question together and helps us catch misunderstandings while there is still time to adjust the approach.';
}

function sentence(text) {
  return /[.!?]$/.test(text) ? text : text + '.';
}

function personalIntroduction(profile) {
  if (!profile) return '';
  if (/^\d/.test(profile)) return sentence('I have ' + profile);
  if (/^I\b/.test(profile)) return sentence(profile);
  const role = profile.replace(/^(?:an? )/i, '');
  return sentence('I’m ' + (/^(?:[aeiou]|SDET\b)/i.test(role) ? 'an ' : 'a ') + role);
}

const words = text => text.trim().split(/\s+/).length;

export function makeLetter(title, company, name, result) {
  const role = title ? 'the ' + title + ' position' : 'the open position';
  const intro = sentence('I’m applying for ' + role + (company ? ' at ' + company : ''));
  const [field,topic,plan] = plans.find(([role]) => matchesJob({ title }, { role })) ?? general;
  const focus = result.focus.slice(0,5);
  const skills = new Intl.ListFormat('en').format(focus.map(item=>item.label));
  const opening = [intro, skills && 'Your posting highlights ' + skills + '.',
    'I’d particularly like to understand ' + topic + '.'].filter(Boolean).join(' ');
  const approach = company && company.length <= 60 ? 'At ' + company + ', ' + plan : plan;
  const signoff = name ? 'Sincerely,\n' + name : '';
  const proofs = [...result.proofs];
  let profile = result.profile;
  const closing = 'Thank you for considering my application. I’d welcome the opportunity to discuss your priorities and how I could contribute to the team.';
  const paragraphs = [ 'Dear hiring team,', opening, '', approach, '', closing, signoff ];
  const letter = () => paragraphs.filter(Boolean).join('\n\n');
  // Keep examples intact, including exact measures and qualifications. Allow
  // room for atypically long names and examples by dropping whole sentences.
  function evidence() {
    const work = proofs.map(({body},index) => {
      const firstPerson = body.replace(/^(?:I )?(\w)/i, (_, initial) => initial.toLowerCase());
      return sentence((index === 1 ? 'I also ' : 'I ') + firstPerson);
    });
    paragraphs[2] = [personalIntroduction(profile?.body),...work].filter(Boolean).join(' ');
  }
  evidence();
  if (words(letter()) > 350) { profile = undefined; evidence(); }
  while (words(letter()) > 350 && proofs.length > 1) { proofs.pop(); evidence(); }
  const detail = perspective(focus.map(item=>item.term));
  if (words(letter() + ' ' + detail) <= 350) paragraphs[4] = detail;
  if (words(letter()) < 250 && proofs.length) {
    paragraphs[2] += ' I’d be glad to walk you through the decisions behind ' +
      (proofs.length === 1 ? 'that work' : 'these examples') + ' and discuss what I would adapt to fit your team.';
  }
  if (words(letter()) < 250) {
    paragraphs[4] += field === 'qa'
      ? ' When a check fails repeatedly for different reasons, I’d investigate the pattern before adding another case. That distinction matters when the team has only a short window to decide whether to release.'
      : ' Another useful check is to ask the person who depends on the result what they would still have to do by hand. Their answer could change which improvement is worth making first.';
  }
  if (words(letter()) < 250) {
    paragraphs[3] += field === 'qa'
      ? ' For instance, a change that affects one step of a longer journey may call for a focused check at that step and a separate check that a customer can still finish the whole task.'
      : ' A recent example that the team considers particularly successful would give me a useful point of comparison. I’d want to understand what made that outcome possible and what might be harder to repeat.';
  }
  if (words(letter()) < 250) {
    paragraphs[5] = 'One question I’d bring to our conversation is what you would want a new colleague to take ownership of first. Your answer would help me understand what to learn early and where I could be most useful.\n\n' + closing;
  }
  if (words(letter()) < 250) {
    paragraphs[4] += ' Afterward, I would leave a short account of what we tried, what we learned and what still needs an answer, so the next person could pick up the work easily.';
  }
  return {letterText:letter(), focus, proofs, profile};
}
